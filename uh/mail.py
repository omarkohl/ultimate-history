"""Tells the editors by e-mail that something waits for them in the app."""

import logging
import re
import smtplib
import ssl
import threading
import time
from dataclasses import dataclass, field
from email.message import EmailMessage

PORTS = {"starttls": 587, "tls": 465, "none": 25}
PER_HOUR = 30
TIMEOUT_SECONDS = 30
MAX_SUBJECT = 100
ADDRESS = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+", re.ASCII)

log = logging.getLogger("uvicorn.error")


@dataclass(frozen=True)
class MailSettings:
    host: str
    port: int
    security: str
    sender: str
    to: tuple[str, ...]
    user: str = ""
    password: str = field(default="", repr=False)


class Mailer:
    def __init__(self, settings: MailSettings) -> None:
        self._settings = settings
        self._lock = threading.Lock()
        self._sent: list[float] = []

    def notify(self, subject: str, text: str, reply_to: str = "") -> None:
        """Returns at once: a slow mail server must not delay the visitor."""
        now = time.monotonic()
        with self._lock:
            self._sent = [t for t in self._sent if t > now - 3600]
            if len(self._sent) >= PER_HOUR:
                log.warning("mail: more than %d in an hour, not sent", PER_HOUR)
                return
            self._sent.append(now)
        message = EmailMessage()
        message["Subject"] = " ".join(subject.split())[:MAX_SUBJECT]
        message["From"] = self._settings.sender
        message["To"] = ", ".join(self._settings.to)
        if ADDRESS.fullmatch(reply_to):
            message["Reply-To"] = reply_to
        message.set_content(text)
        threading.Thread(target=self._send, args=(message,)).start()

    def _send(self, message: EmailMessage) -> None:
        try:
            with self._connect() as server:
                if self._settings.user:
                    server.login(self._settings.user, self._settings.password)
                server.send_message(message)
        except (OSError, smtplib.SMTPException) as e:
            log.error("mail: not sent: %s", type(e).__name__)

    def _connect(self) -> smtplib.SMTP:
        host, port = self._settings.host, self._settings.port
        context = ssl.create_default_context()
        if self._settings.security == "tls":
            return smtplib.SMTP_SSL(
                host, port, timeout=TIMEOUT_SECONDS, context=context
            )
        server = smtplib.SMTP(host, port, timeout=TIMEOUT_SECONDS)
        if self._settings.security == "starttls":
            try:
                server.starttls(context=context)
            except (OSError, smtplib.SMTPException):
                server.close()
                raise
        return server
