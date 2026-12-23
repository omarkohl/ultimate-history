from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

SAFE_METHODS = ("GET", "HEAD", "OPTIONS")


def error_body(
    code: str, message: str, field: str = ""
) -> dict[str, list[dict[str, object]]]:
    return {"errors": [{"op": None, "field": field, "code": code, "message": message}]}


class SecurityMiddleware:
    """Host and Origin checks (design 4, Security) and request body size caps."""

    def __init__(self, app: ASGIApp, port: int, max_json: int, max_upload: int) -> None:
        self.app = app
        self.hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        self.origins = {f"http://{host}" for host in self.hosts}
        self.max_json = max_json
        self.max_upload = max_upload

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = {
            k.decode("latin-1"): v.decode("latin-1") for k, v in scope["headers"]
        }
        refusal = self.refusal(scope["method"], headers)
        if refusal is None and scope["method"] not in SAFE_METHODS:
            limit = (
                self.max_upload
                if headers.get("content-type", "").startswith("multipart/")
                else self.max_json
            )
            declared = headers.get("content-length") or "0"
            if not declared.isdigit():
                refusal = JSONResponse(
                    error_body("bad_request", "invalid Content-Length"), 400
                )
            elif int(declared) > limit:
                refusal = self.too_large(limit)
            else:
                body = await self.read_body(receive, limit)
                if body is None:
                    refusal = self.too_large(limit)
                else:
                    receive = self.replay(body, receive)
        if refusal is not None:
            await refusal(scope, receive, send)
            return
        await self.app(scope, receive, send)

    def refusal(self, method: str, headers: dict[str, str]) -> JSONResponse | None:
        if headers.get("host") not in self.hosts:
            return JSONResponse(
                error_body("forbidden_host", "unexpected Host header"), 403
            )
        origin = headers.get("origin")
        if (
            method not in SAFE_METHODS
            and origin is not None
            and origin not in self.origins
        ):
            return JSONResponse(error_body("forbidden_origin", "foreign Origin"), 403)
        return None

    @staticmethod
    def too_large(limit: int) -> JSONResponse:
        return JSONResponse(
            error_body("too_large", f"request body over {limit} bytes"), 413
        )

    @staticmethod
    async def read_body(receive: Receive, limit: int) -> bytes | None:
        chunks: list[bytes] = []
        size = 0
        while True:
            message = await receive()
            if message["type"] != "http.request":
                return b"".join(chunks)
            chunks.append(message.get("body", b""))
            size += len(chunks[-1])
            if size > limit:
                return None
            if not message.get("more_body", False):
                return b"".join(chunks)

    @staticmethod
    def replay(body: bytes, receive: Receive) -> Receive:
        sent = False

        async def replayed() -> Message:
            nonlocal sent
            if not sent:
                sent = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        return replayed
