"""The MCP server over HTTP, as it runs on the server behind Nginx.

Locally Claude starts server.py over stdio. On the server the same tools are
served over streamable HTTP for the assistant on the portfolio, and every
request has to carry the token from MCP_API_TOKEN as a bearer token.

Start: uvicorn http_app:create_app --factory --host 0.0.0.0 --port 8004
"""

import hmac
import os

from mcp.server.transport_security import TransportSecuritySettings
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from server import server

MIN_TOKEN_LENGTH = 32


class BearerTokenMiddleware:
    """Answers every HTTP request without the right bearer token with 401."""

    def __init__(self, app: ASGIApp, token: str) -> None:
        self.app = app
        self.expected = f"Bearer {token}".encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            given = dict(scope["headers"]).get(b"authorization", b"")
            # compare_digest takes as long for a wrong token as for a right one,
            # so the time of an answer gives nothing away.
            if not hmac.compare_digest(given, self.expected):
                response = JSONResponse(
                    {"error": "A valid bearer token is required."},
                    status_code=401,
                    headers={"WWW-Authenticate": "Bearer"},
                )
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


def required_token() -> str:
    """Read the token, and refuse to start without a long enough one."""
    token = os.getenv("MCP_API_TOKEN", "")
    if len(token) < MIN_TOKEN_LENGTH:
        raise RuntimeError(
            f"MCP_API_TOKEN must be set and at least {MIN_TOKEN_LENGTH} characters long."
        )
    return token


def create_app() -> ASGIApp:
    """Build the HTTP app: one stateless JSON endpoint at /mcp behind the token check."""
    allowed_hosts = os.getenv("MCP_ALLOWED_HOSTS", "elmblick.benjaminblarr.de").split(",")
    mcp_app = server.streamable_http_app(
        streamable_http_path="/mcp",
        # Every request stands on its own: no session to keep, and plain JSON
        # answers instead of an event stream.
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(
            allowed_hosts=[host.strip() for host in allowed_hosts]
        ),
    )
    return BearerTokenMiddleware(mcp_app, required_token())

