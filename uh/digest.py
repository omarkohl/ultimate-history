"""One e-mail for all new messages of visitors, when they stop to come."""

import logging
import threading
from collections.abc import Sequence

from uh.feedback import Feedback, Message
from uh.mail import Mailer
from uh.model import note_id, title_of
from uh.store import Store

QUIET_SECONDS = 30 * 60
LONGEST_SECONDS = 24 * 3600
CHECK_SECONDS = 60
MAX_IN_MAIL = 50

log = logging.getLogger("uvicorn.error")


class Digest:
    """Without a mailer it only forgets the addresses of the visitors."""

    def __init__(
        self,
        feedback: Feedback,
        mailer: Mailer | None,
        store: Store,
        url: str,
        quiet: float = QUIET_SECONDS,
    ) -> None:
        self._feedback = feedback
        self._mailer = mailer
        self._store = store
        self._url = url
        self._quiet = quiet
        self._stop = threading.Event()

    def run(self) -> None:
        while not self._stop.wait(min(CHECK_SECONDS, max(1, self._quiet))):
            try:
                self._feedback.forget()
                self.send_due()
            except Exception:
                log.exception("the mail about feedback failed, next try later")

    def stop(self) -> None:
        self._stop.set()

    def send_due(self) -> None:
        if self._mailer is None:
            return
        messages = self._feedback.take_due(self._quiet, LONGEST_SECONDS)
        if not messages:
            return
        first, *others = messages
        if others:
            self._mailer.notify(
                f"Feedback: {len(messages)} new messages", self._list(messages)
            )
            return
        title = self._title(first)
        subject = f"Feedback: {title}" if title else "Feedback"
        self._mailer.notify(subject, self._text(first), first.contact)

    def _list(self, messages: Sequence[Message]) -> str:
        parts = [self._text(m) for m in messages[:MAX_IN_MAIL]]
        if len(messages) > MAX_IN_MAIL:
            parts.append(f"{len(messages) - MAX_IN_MAIL} more: {self._url}")
        return f"\n\n{'-' * 40}\n\n".join(parts)

    def _title(self, message: Message) -> str:
        note = self._store.dataset.note(message.note)
        return title_of(note) if note else ""

    def _text(self, message: Message) -> str:
        title = self._title(message)
        lines = [
            message.text,
            "",
            f"Note: {title}" if title else "",
            f"Field: {message.field.replace('_', ' ')}" if message.field else "",
            f"Contact: {message.contact}" if message.contact else "",
            f"{self._url}/#/note/{note_id(message.note)}" if title else self._url,
        ]
        return "\n".join(lines)
