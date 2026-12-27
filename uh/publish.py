import base64
import logging
import os
import re
import subprocess
import threading
from pathlib import Path

from uh.changeset import CreateNote, Result
from uh.codec import short_label
from uh.store import Store

LOCAL_AUTHOR = "local <noreply@localhost>"
COMMITTER = "Ultimate History editor"
PATHS = ("src/data", "src/media")
TIMEOUT_SECONDS = 300
MAX_NAMES = 3
MAX_SUBJECT = 72

log = logging.getLogger("uvicorn.error")


class GitError(Exception):
    pass


def author_of(actor: str) -> str:
    return actor if re.fullmatch(r"[^<>]+ <[^<>\s]+>", actor) else LOCAL_AUTHOR


def _name_of(op: CreateNote) -> str:
    names = (op.fields, *op.translations.values())
    return next((n["name"] for n in names if n.get("name")), "a card")


def message_of(result: Result) -> str:
    notes = [n for guid in result.versions if (n := result.dataset.note(guid))]
    edited = [" ".join(short_label(n).split()) for n in notes]
    deleted = [
        " ".join(_name_of(op).split())
        for op in result.inverse.ops
        if isinstance(op, CreateNote)
    ]
    verb, names = ("delete", deleted) if deleted else ("edit", edited)
    if not names:
        return f"data: {verb} notes"
    for shown in range(min(MAX_NAMES, len(names)), 0, -1):
        more = f" and {len(names) - shown} more" if len(names) > shown else ""
        text = ", ".join(names[:shown])
        room = MAX_SUBJECT - len(f"data: {verb} {more}")
        if len(text) <= room:
            break
    else:
        text = f"{text[: room - 1]}…"
    return f"data: {verb} {text}{more}"


class Publisher:
    """Keeps a clone: each edit is a commit on `branch`, `upstream` is merged in."""

    def __init__(
        self, repo_dir: Path, remote: str, branch: str, upstream: str, token: str
    ) -> None:
        self.repo_dir = repo_dir
        self.remote = remote
        self.branch = branch
        self.upstream = upstream
        self.unpublished = 0
        self.merge_failed = False
        self._store: Store | None = None
        self._wake = threading.Event()
        self._stop = threading.Event()
        config = {"commit.gpgsign": "false", "gc.auto": "0"}
        if token:
            basic = base64.b64encode(f"x-access-token:{token}".encode()).decode()
            config[f"http.{remote}.extraHeader"] = f"Authorization: Basic {basic}"
        self._env = {
            **os.environ,
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_AUTHOR_NAME": COMMITTER,
            "GIT_AUTHOR_EMAIL": "noreply@localhost",
            "GIT_COMMITTER_NAME": COMMITTER,
            "GIT_COMMITTER_EMAIL": "noreply@localhost",
            "GIT_CONFIG_COUNT": str(len(config)),
        }
        for i, (key, value) in enumerate(config.items()):
            self._env[f"GIT_CONFIG_KEY_{i}"] = key
            self._env[f"GIT_CONFIG_VALUE_{i}"] = value

    def _git(self, *args: str, cwd: Path | None = None) -> str:
        try:
            done = subprocess.run(
                ["git", *args],
                cwd=cwd or self.repo_dir,
                env=self._env,
                capture_output=True,
                text=True,
                check=False,
                timeout=TIMEOUT_SECONDS,
            )
        except (OSError, subprocess.TimeoutExpired) as e:
            raise GitError(f"git {args[0]}: {type(e).__name__}") from e
        if done.returncode != 0:
            detail = (done.stderr or done.stdout).strip()[-500:]
            raise GitError(f"git {args[0]}: {detail}")
        return done.stdout.strip()

    def _succeeds(self, *args: str) -> bool:
        try:
            self._git(*args)
        except GitError:
            return False
        return True

    def _known(self, name: str) -> bool:
        ref = f"refs/remotes/origin/{name}"
        return self._succeeds("rev-parse", "--verify", "--quiet", ref)

    def prepare(self) -> None:
        if not (self.repo_dir / ".git").exists():
            self.repo_dir.parent.mkdir(parents=True, exist_ok=True)
            # A stopped clone must not look like a complete one.
            partial = self.repo_dir.with_name(f".{self.repo_dir.name}.{os.getpid()}")
            self._git(
                "clone", "--quiet", self.remote, str(partial), cwd=self.repo_dir.parent
            )
            partial.rename(self.repo_dir)
            start = self.branch if self._known(self.branch) else self.upstream
            self._git("checkout", "--quiet", "-B", self.branch, f"origin/{start}")
        elif self._succeeds("rev-parse", "--verify", "--quiet", "MERGE_HEAD"):
            self._git("merge", "--abort")
        self._count()

    def attach(self, store: Store) -> None:
        self._store = store
        store.on_write = self._record

    def _record(self, result: Result, actor: str, message: str) -> None:
        subject, _, trailer = message.partition("\n")
        text = f"{subject or message_of(result)}\n{trailer}".strip()
        try:
            self._commit(text, author_of(actor))
        except GitError as e:
            log.error("the edit is saved but not committed: %s", e)
        self._wake.set()

    def _commit(self, message: str, author: str) -> None:
        self._git("add", "--all", "--", *PATHS)
        if not self._succeeds("diff", "--cached", "--quiet"):
            self._git("commit", "--quiet", f"--author={author}", f"--message={message}")
            self._count()

    def _count(self) -> None:
        known = [f"^origin/{b}" for b in (self.branch, self.upstream) if self._known(b)]
        count = self._git("rev-list", "--count", "--no-merges", "HEAD", *known)
        self.unpublished = int(count)

    def cycle(self) -> None:
        try:
            self._git("fetch", "--quiet", "--prune", "origin")
            self.merge_failed = not all(
                [self._merge(b) for b in (self.branch, self.upstream) if self._known(b)]
            )
            self._push()
        except GitError as e:
            log.warning("publishing failed, next try later: %s", e)

    def _merge(self, name: str) -> bool:
        ref = f"origin/{name}"
        store = self._store
        assert store is not None
        with store.locked():
            self._commit("data: edit notes", LOCAL_AUTHOR)
            if self._succeeds("merge-base", "--is-ancestor", ref, "HEAD"):
                return True
            before = self._git("rev-parse", "HEAD")
            try:
                self._git("merge", "--quiet", "--no-edit", ref)
            except GitError as e:
                log.error("cannot merge %s: %s", ref, e)
                if self._succeeds("rev-parse", "--verify", "--quiet", "MERGE_HEAD"):
                    self._git("merge", "--abort")
                return False
            store.refresh()
            if store.file_errors:
                log.error("%s makes the data invalid: %s", ref, store.file_errors[0])
                self._git("reset", "--quiet", "--hard", before)
                store.refresh()
                return False
            return True

    def _push(self) -> None:
        behind = self._known(self.branch) and not self._succeeds(
            "diff", "--quiet", f"origin/{self.branch}", "HEAD"
        )
        if behind or self.unpublished:
            self._git("push", "--quiet", "origin", f"HEAD:refs/heads/{self.branch}")
        self._count()

    def run(self, interval: float, pause: float = 5) -> None:
        """Publishes soon after an edit, and looks for upstream changes in between."""
        while not self._stop.is_set():
            try:
                self.cycle()
            except Exception:
                log.exception("publishing stopped unexpectedly, next try later")
            self._wake.wait(interval)
            self._stop.wait(pause)
            self._wake.clear()
        self.cycle()

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
