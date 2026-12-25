import json
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urlencode, urlparse

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from uh.middleware import SAFE_METHODS, error_body

AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
TOKEN_URL = "https://github.com/login/oauth/access_token"
USER_URL = "https://api.github.com/user"
TIMEOUT_SECONDS = 10

LOCAL_ONLY = {"/api/sync", "/api/query"}
EDITOR_READS = {"/api/validate", "/api/feedback", "/api/reviews"}
# For everybody who can sign in. All other writes are for editors.
SUGGEST = re.compile(
    r"/api/(events|draft(/(discard|keep|send|take-back|dismiss))?"
    r"|notes(/.*)?|changesets|uploads(/.*)?)"
)
SUGGEST_READS = re.compile(r"/api/(events|draft|uploads/.*)")
OPEN_WRITES = {("POST", "/api/feedback"), ("POST", "/auth/logout")}
CSP = "; ".join(
    (
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "style-src 'self' 'unsafe-inline'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    )
)


def needs_sign_in(path: str) -> bool:
    return path in EDITOR_READS or SUGGEST_READS.fullmatch(path) is not None


class LoginError(Exception):
    pass


@dataclass(frozen=True)
class GithubUser:
    login: str
    id: int

    @property
    def author(self) -> str:
        """Git author with the private address that GitHub links to the account."""
        return f"{self.login} <{self.id}+{self.login}@users.noreply.github.com>"


@dataclass(frozen=True)
class Hosting:
    public_url: str
    session_secret: str = field(repr=False)
    client_id: str
    editors: frozenset[str]
    fetch_user: Callable[[str], GithubUser] = field(repr=False)
    operator: str = ""
    contact: str = ""

    @property
    def https(self) -> bool:
        return self.public_url.startswith("https://")

    @property
    def host(self) -> str:
        return urlparse(self.public_url).netloc

    def may_edit(self, user: GithubUser | None) -> bool:
        return user is not None and (
            "*" in self.editors or user.login.lower() in self.editors
        )

    def may_suggest(self, user: GithubUser | None) -> bool:
        """A draft has personal data, so the site needs a privacy notice."""
        return self.may_edit(user) or (user is not None and self.operator != "")


def user_of(scope: Scope) -> GithubUser | None:
    saved = scope.get("session", {}).get("user")
    return GithubUser(saved["login"], saved["id"]) if saved else None


def github_fetcher(client_id: str, client_secret: str) -> Callable[[str], GithubUser]:
    def call(url: str, data: dict[str, str] | None, token: str) -> dict[str, Any]:
        request = urllib.request.Request(
            url,
            data=urlencode(data).encode() if data else None,
            headers={
                "Accept": "application/json",
                "User-Agent": "ultimate-history",
                **({"Authorization": f"Bearer {token}"} if token else {}),
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                body = json.load(response)
        except (OSError, ValueError) as e:
            raise LoginError("GitHub did not answer; try again") from e
        return body if isinstance(body, dict) else {}

    def fetch(code: str) -> GithubUser:
        secret = {"client_id": client_id, "client_secret": client_secret}
        token = call(TOKEN_URL, {**secret, "code": code}, "").get("access_token")
        if not token:
            raise LoginError("GitHub refused the login; try again")
        user = call(USER_URL, None, str(token))
        if not user.get("login") or not user.get("id"):
            raise LoginError("GitHub sent no user")
        return GithubUser(str(user["login"]), int(user["id"]))

    return fetch


def auth_router(hosting: Hosting) -> APIRouter:
    router = APIRouter(prefix="/auth", include_in_schema=False)

    def failed(message: str) -> JSONResponse:
        return JSONResponse(error_body("login_failed", message), 400)

    @router.get("/login")
    def login(request: Request) -> Response:
        state = secrets.token_urlsafe(32)
        request.session["state"] = state
        query = {
            "client_id": hosting.client_id,
            "redirect_uri": f"{hosting.public_url}/auth/callback",
            "state": state,
        }
        return RedirectResponse(f"{AUTHORIZE_URL}?{urlencode(query)}", 303)

    @router.get("/callback")
    def callback(
        request: Request, code: str = "", state: str = "", error: str = ""
    ) -> Response:
        expected = request.session.pop("state", "")
        if error:
            return RedirectResponse("/", 303)
        if not expected or not secrets.compare_digest(
            expected.encode(), state.encode()
        ):
            return failed("the login was not started in this browser; try again")
        try:
            user = hosting.fetch_user(code)
        except LoginError as e:
            return failed(str(e))
        request.session["user"] = {"login": user.login, "id": user.id}
        return RedirectResponse("/", 303)

    @router.post("/logout")
    def logout(request: Request) -> Response:
        request.session.clear()
        return Response(status_code=204)

    return router


class AccessMiddleware:
    """Decides who may call what on a public server, before a body is read."""

    def __init__(self, app: ASGIApp, hosting: Hosting) -> None:
        self.app = app
        self.hosting = hosting
        self.headers = {
            "Content-Security-Policy": CSP,
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "same-origin",
        }
        if hosting.https:
            self.headers["Strict-Transport-Security"] = "max-age=31536000"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path: str = scope["path"]

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers.update(self.headers)
                if "Cache-Control" in headers:
                    pass
                elif path.startswith("/assets/"):
                    headers["Cache-Control"] = "public, max-age=31536000, immutable"
                elif path.startswith("/media/"):
                    headers["Cache-Control"] = "public, max-age=3600"
            await send(message)

        refusal = self.refusal(scope, path)
        await (refusal or self.app)(scope, receive, send_with_headers)

    def refusal(self, scope: Scope, path: str) -> JSONResponse | None:
        if path in LOCAL_ONLY:
            return JSONResponse(
                error_body("local_only", "only available in the local app"), 403
            )
        read = scope["method"] in SAFE_METHODS and not needs_sign_in(path)
        if read or (scope["method"], path) in OPEN_WRITES:
            return None
        user = user_of(scope)
        if user is None:
            return JSONResponse(error_body("login_required", "sign in to edit"), 401)
        suggests = SUGGEST.fullmatch(path) and self.hosting.may_suggest(user)
        if not (suggests or self.hosting.may_edit(user)):
            message = f"{user.login} is not in the list of editors"
            return JSONResponse(error_body("not_an_editor", message), 403)
        return None
