import re
import socketserver
import threading
from collections.abc import Iterator
from email import message_from_bytes, policy
from email.message import EmailMessage
from pathlib import Path
from queue import Empty, Queue
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import make_repo
from tests.test_drafts import edit
from tests.test_feedback import Clock
from tests.test_hosted import ENV, URL, hosting, login
from uh import digest, mail
from uh.api import build_api
from uh.app import create_store, hosted_config
from uh.digest import Digest
from uh.drafts import Drafts
from uh.feedback import Feedback
from uh.mail import Mailer, MailSettings
from uh.model import note_id

HALF_HOUR = 30 * 60
DAY = 24 * 3600


class Inbox(socketserver.ThreadingTCPServer):
    """Speaks as much SMTP as smtplib needs, and keeps what it gets."""

    allow_reuse_address = True
    daemon_threads = True

    def __init__(self) -> None:
        super().__init__(("127.0.0.1", 0), Connection)
        self.received: Queue[tuple[list[str], EmailMessage]] = Queue()

    def next(self) -> tuple[list[str], EmailMessage]:
        return self.received.get(timeout=5)


class Connection(socketserver.StreamRequestHandler):
    server: Inbox

    def handle(self) -> None:
        self.wfile.write(b"220 test\r\n")
        to: list[str] = []
        while line := self.rfile.readline().decode().strip():
            answer = "250 ok"
            if line.upper().startswith("RCPT"):
                to += re.findall(r"<(.+?)>", line)
            elif line.upper() == "QUIT":
                answer = "221 bye"
            elif line.upper() == "DATA":
                self.wfile.write(b"354 go\r\n")
                data = b""
                while (part := self.rfile.readline()) != b".\r\n":
                    data += part
                found = message_from_bytes(data, policy=policy.default)
                self.server.received.put((to, found))
            self.wfile.write(f"{answer}\r\n".encode())


@pytest.fixture
def inbox() -> Iterator[Inbox]:
    with Inbox() as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        yield server
        server.shutdown()


def mailer_to(port: int) -> Mailer:
    return Mailer(
        MailSettings(
            host="127.0.0.1",
            port=port,
            security="none",
            sender="app@example.org",
            to=("one@example.org", "two@example.org"),
        )
    )


class Site:
    def __init__(self, tmp_path: Path, port: int) -> None:
        store = create_store(make_repo(tmp_path / "repo"))
        db = tmp_path / "f.sqlite"
        self.clock = Clock()
        self.feedback = Feedback(db, self.clock)
        mailer = mailer_to(port)
        self.digest = Digest(self.feedback, mailer, store, URL)
        app = build_api(
            store,
            8765,
            hosting=hosting(operator="Test Operator", contact="mail@example.org"),
            feedback=self.feedback,
            drafts=Drafts(db, store),
            mailer=mailer,
        )
        self.client = TestClient(app, base_url=URL, follow_redirects=False)

    def send(self, **body: Any) -> int:
        """One minute after the last message, and looks if a mail is due."""
        self.wait(60)
        return self.client.post("/api/feedback", json=body).status_code

    def wait(self, seconds: float) -> None:
        self.clock.now += seconds
        self.digest.send_due()


def test_editors_get_a_mail_about_feedback(tmp_path: Path, inbox: Inbox) -> None:
    site = Site(tmp_path, inbox.server_address[1])
    about = {"note_id": note_id("p1"), "field": "date_start"}
    assert site.send(text="wrong year", contact="ann@example.org", **about) == 204
    site.wait(HALF_HOUR)

    to, message = inbox.next()

    assert to == ["one@example.org", "two@example.org"]
    assert message["From"] == "app@example.org"
    assert message["Subject"] == "Feedback: Test Person A"
    assert message["Reply-To"] == "ann@example.org"
    text = message.get_content()
    assert "wrong year" in text
    assert "Field: date start" in text
    assert "Contact: ann@example.org" in text
    assert f"{URL}/#/note/{note_id('p1')}" in text


def test_many_messages_are_one_mail_after_the_last_one(
    tmp_path: Path, inbox: Inbox
) -> None:
    site = Site(tmp_path, inbox.server_address[1])
    about = {"note_id": note_id("p1")}
    site.send(text="first", contact="ann@example.org", **about)
    site.wait(HALF_HOUR - 120)
    site.send(text="second", contact="bob@example.org")
    site.wait(HALF_HOUR - 60)
    assert inbox.received.empty()
    site.wait(60)

    _, message = inbox.next()
    assert message["Subject"] == "Feedback: 2 new messages"
    assert message["Reply-To"] is None
    text = message.get_content()
    assert text.index("first") < text.index("second")
    assert "Contact: ann@example.org" in text
    assert "Contact: bob@example.org" in text
    assert f"{URL}/#/note/{note_id('p1')}" in text

    site.wait(DAY)
    with pytest.raises(Empty):
        inbox.received.get(timeout=0.3)


def test_a_mail_comes_after_a_day_when_the_messages_do_not_stop(
    tmp_path: Path, inbox: Inbox
) -> None:
    site = Site(tmp_path, inbox.server_address[1])
    for _ in range(24 * 4 + 1):
        site.wait(14 * 60)
        site.send(text="again")
    inbox.next()
    assert inbox.received.empty()


def test_a_closed_message_is_not_mailed_and_a_long_list_is_cut(
    tmp_path: Path, inbox: Inbox, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(digest, "MAX_IN_MAIL", 2)
    site = Site(tmp_path, inbox.server_address[1])
    for i in range(4):
        site.send(text=f"text {i}")
    site.feedback.close([1])
    site.wait(HALF_HOUR)
    text = inbox.next()[1].get_content()
    assert "text 0" not in text
    assert "text 2" in text
    assert "text 3" not in text
    assert "1 more" in text


def test_messages_from_before_a_restart_are_mailed_once(
    tmp_path: Path, inbox: Inbox
) -> None:
    site = Site(tmp_path, inbox.server_address[1])
    site.send(text="hello")
    again = Feedback(tmp_path / "f.sqlite", site.clock)
    site.clock.now += HALF_HOUR
    assert [m.text for m in again.take_due(HALF_HOUR)] == ["hello"]
    assert again.take_due(HALF_HOUR) == []


@pytest.mark.parametrize("contact", ["", "@ann", "a@b.org, c@d.org", "a@b.org\nBcc: x"])
def test_only_one_address_is_an_address_for_the_answer(
    tmp_path: Path, inbox: Inbox, contact: str
) -> None:
    site = Site(tmp_path, inbox.server_address[1])
    assert site.send(text="hello", contact=contact) == 204
    site.wait(HALF_HOUR)
    to, message = inbox.next()
    assert to == ["one@example.org", "two@example.org"]
    assert message["Subject"] == "Feedback"
    assert message["Reply-To"] is None
    assert message["Bcc"] is None


def test_editors_get_a_mail_about_a_draft_for_review(
    tmp_path: Path, inbox: Inbox
) -> None:
    site = Site(tmp_path, inbox.server_address[1])
    login(site.client, "guest")
    edit(site.client, notes="a guess")
    sent = site.client.post("/api/draft/send", json={"message": "from a book"})
    assert sent.status_code == 204
    _, message = inbox.next()
    assert message["Subject"] == "Suggestion of guest"
    assert "from a book" in message.get_content()


def test_feedback_is_kept_when_the_mail_server_is_down(tmp_path: Path) -> None:
    site = Site(tmp_path, 1)
    assert site.send(text="hello") == 204
    site.wait(HALF_HOUR)
    login(site.client)
    assert [m["text"] for m in site.client.get("/api/feedback").json()] == ["hello"]


def test_the_number_of_mails_has_a_limit(
    inbox: Inbox, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(mail, "PER_HOUR", 2)
    mailer = mailer_to(inbox.server_address[1])
    for _ in range(3):
        mailer.notify("Feedback", "text")
    inbox.next()
    inbox.next()
    with pytest.raises(Empty):
        inbox.received.get(timeout=0.3)


def test_the_privacy_notice_knows_about_the_mails(tmp_path: Path) -> None:
    privacy = Site(tmp_path, 1).client.get("/api/session").json()["privacy"]
    assert privacy["mail"] is True


MAIL = {
    "UH_SMTP_HOST": "smtp.example.org",
    "UH_MAIL_FROM": "app@example.org",
    "UH_MAIL_TO": "one@example.org, two@example.org",
}


def test_mail_is_off_without_a_server() -> None:
    assert hosted_config(ENV).mail is None


def test_the_mail_settings_come_from_the_environment() -> None:
    login = {"UH_SMTP_USER": "app", "UH_SMTP_PASSWORD": "geheim"}
    settings = hosted_config({**ENV, **MAIL, **login}).mail
    assert settings is not None
    assert (settings.host, settings.port) == ("smtp.example.org", 587)
    assert settings.security == "starttls"
    assert settings.to == ("one@example.org", "two@example.org")
    assert (settings.user, settings.password) == ("app", "geheim")
    assert "geheim" not in repr(settings)
    tls = hosted_config({**ENV, **MAIL, "UH_SMTP_SECURITY": "tls"}).mail
    assert tls is not None
    assert tls.port == 465


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"UH_MAIL_TO": ""}, "UH_MAIL_TO"),
        ({"UH_MAIL_FROM": ""}, "UH_MAIL_FROM"),
        ({"UH_SMTP_USER": "app"}, "UH_SMTP_PASSWORD"),
        ({"UH_SMTP_SECURITY": "ssl"}, "UH_SMTP_SECURITY"),
        (
            {
                "UH_SMTP_SECURITY": "none",
                "UH_SMTP_USER": "app",
                "UH_SMTP_PASSWORD": "geheim",
            },
            "without encryption",
        ),
    ],
)
def test_wrong_mail_settings_stop_the_start(
    change: dict[str, str], message: str
) -> None:
    with pytest.raises(SystemExit, match=message):
        hosted_config({**ENV, **MAIL, **change})
