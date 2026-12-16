"""The MCP server over HTTP, as it runs on the server behind Nginx.

Locally Claude starts server.py over stdio. On the server the same tools are
served over streamable HTTP, and every request to /mcp needs a bearer token:
either the fixed token from MCP_API_TOKEN, which the assistant on the portfolio
sends, or an OAuth access token, which Claude Desktop and claude.ai get after
the owner signed in on the login page (oauth.py, login.py).

Start: uvicorn http_app:create_app --factory --host 0.0.0.0 --port 8004
"""

import os

from mcp.server.auth.settings import AuthSettings, ClientRegistrationOptions, RevocationOptions
from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette

from login import LOGIN_PATH, login_routes
from oauth import SCOPE, HotelOAuthProvider
from server import build_server

MIN_TOKEN_LENGTH = 32


def required_token() -> str:
    """Read the token of the portfolio, and refuse to start without a long enough one."""
    token = os.getenv("MCP_API_TOKEN", "")
    if len(token) < MIN_TOKEN_LENGTH:
        raise RuntimeError(
            f"MCP_API_TOKEN must be set and at least {MIN_TOKEN_LENGTH} characters long."
        )
    return token


def required_password_hash() -> str:
    """Read the hash of the login password, and refuse to start without one."""
    password_hash = os.getenv("MCP_LOGIN_PASSWORD_HASH", "")
    if not password_hash.startswith("scrypt:"):
        raise RuntimeError(
            "MCP_LOGIN_PASSWORD_HASH must be set, create it with: python passwords.py"
        )
    return password_hash


def auth_settings(public_url: str) -> AuthSettings:
    """This server is its own authorization server, with registration for Claude.

    Validated from plain strings, so the issuer keeps its form without a trailing slash.
    """
    return AuthSettings.model_validate(
        {
            "issuer_url": public_url,
            "resource_server_url": f"{public_url}/mcp",
            "client_registration_options": ClientRegistrationOptions(
                enabled=True, valid_scopes=[SCOPE], default_scopes=[SCOPE]
            ),
            "revocation_options": RevocationOptions(enabled=True),
            "required_scopes": [SCOPE],
            # The tokens come from this server alone and are good only here, so there is
            # no token for another resource that could slip in.
            "validate_token_resource": False,
        }
    )


def create_app() -> Starlette:
    """Build the HTTP app: /mcp, the OAuth endpoints of the SDK and the login page."""
    public_url = os.getenv("MCP_PUBLIC_URL", "https://elmblick.benjaminblarr.de")
    allowed_hosts = os.getenv("MCP_ALLOWED_HOSTS", "elmblick.benjaminblarr.de").split(",")
    provider = HotelOAuthProvider(f"{public_url}{LOGIN_PATH}", required_token())
    server = build_server(auth_server_provider=provider, auth=auth_settings(public_url))
    app = server.streamable_http_app(
        streamable_http_path="/mcp",
        # Every request stands on its own: no session to keep, and plain JSON
        # answers instead of an event stream.
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(
            allowed_hosts=[host.strip() for host in allowed_hosts]
        ),
    )
    app.router.routes.extend(login_routes(provider, required_password_hash()))
    return app
