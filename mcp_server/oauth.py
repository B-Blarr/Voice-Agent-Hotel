"""The OAuth sign-in of the MCP server on the VPS, so Claude Desktop and claude.ai can connect.

The SDK serves the OAuth endpoints and checks PKCE, redirect URIs and client secrets.
This provider decides who may register, keeps everything in the schema mcp_auth as
hotel_mcp_auth and stores codes, tokens and sign-in requests only as SHA-256 hashes.
Next to the OAuth tokens it accepts the fixed token of the portfolio assistant.
"""

import asyncio
import hashlib
import hmac
import os
import re
import secrets
import time
import weakref
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

import psycopg
from mcp.server.auth.provider import (
    AccessToken,
    AuthorizationCode,
    AuthorizationParams,
    AuthorizeError,
    RefreshToken,
    RegistrationError,
    TokenError,
    construct_redirect_uri,
)
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken
from psycopg.rows import DictRow, dict_row
from psycopg.types.json import Jsonb

from db import DatabaseUnavailable, setting

SCOPE = "mcp"
PORTFOLIO_CLIENT = "portfolio"
ACCESS_SECONDS = 60 * 60
REFRESH_SECONDS = 30 * 24 * 60 * 60
CODE_SECONDS = 5 * 60
LOGIN_SECONDS = 5 * 60
MAX_CLIENTS = 50
MAX_PENDING_LOGINS = 100

# Fewer at a time than the role's CONNECTION LIMIT of 5 in sql/014: a burst of
# requests waits here instead of failing on the database.
DB_CONNECTIONS = 4
_db_slots: weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = (
    weakref.WeakKeyDictionary()
)

# Every token this server issues looks like this, so anything else needs no lookup.
TOKEN_SHAPE = re.compile(r"[A-Za-z0-9_-]{43}")

# The hosted Claude apps return here; Claude Code uses a loopback address on any port.
CLAUDE_CALLBACK = "https://claude.ai/api/mcp/auth_callback"
LOOPBACK_CALLBACK = re.compile(r"http://(localhost|127\.0\.0\.1)(:\d{1,5})?/callback")


def digest(secret: str) -> str:
    """Hash a code, token or request, so the database never holds the value itself."""
    return hashlib.sha256(secret.encode()).hexdigest()


def is_allowed_redirect(uri: str) -> bool:
    """Accept only Claude's callback and a loopback callback for Claude Code."""
    return uri == CLAUDE_CALLBACK or LOOPBACK_CALLBACK.fullmatch(uri) is not None


def db_slots() -> asyncio.Semaphore:
    """The connection slots of the running event loop."""
    loop = asyncio.get_running_loop()
    if loop not in _db_slots:
        _db_slots[loop] = asyncio.Semaphore(DB_CONNECTIONS)
    return _db_slots[loop]


@asynccontextmanager
async def connect() -> AsyncGenerator[psycopg.AsyncConnection[DictRow]]:
    """Open one transaction as hotel_mcp_auth, which reaches only the schema mcp_auth."""
    async with db_slots(), _open() as connection:
        yield connection


@asynccontextmanager
async def _open() -> AsyncGenerator[psycopg.AsyncConnection[DictRow]]:
    try:
        connection = await psycopg.AsyncConnection[DictRow].connect(
            host=setting("MCP_DB_HOST"),
            port=int(setting("MCP_DB_PORT")),
            dbname=os.getenv("MCP_DB_NAME", "hotel"),
            user=os.getenv("MCP_AUTH_DB_USER", "hotel_mcp_auth"),
            password=setting("MCP_AUTH_DB_PASSWORD"),
            connect_timeout=5,
            row_factory=dict_row,
        )
    except psycopg.OperationalError as error:
        raise DatabaseUnavailable("The sign-in storage cannot be reached.") from error
    async with connection:
        yield connection


class HotelOAuthProvider:
    """Registers Claude as a client, hands out codes after the password and issues tokens."""

    def __init__(self, login_url: str, portfolio_token: str) -> None:
        """Keep the address of the login page and the fixed token of the portfolio."""
        self.login_url = login_url
        self.portfolio_token = portfolio_token

    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:
        """Load a registered client."""
        async with connect() as connection:
            row = await (
                await connection.execute(
                    "SELECT info FROM mcp_auth.clients WHERE client_id = %s", (client_id,)
                )
            ).fetchone()
        return OAuthClientInformationFull.model_validate(row["info"]) if row else None

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:
        """Register a client, but only with Claude's redirect URIs and only up to MAX_CLIENTS."""
        uris = [str(uri) for uri in client_info.redirect_uris or []]
        if not uris or not all(is_allowed_redirect(uri) for uri in uris):
            raise RegistrationError(
                "invalid_redirect_uri", "Only Claude's redirect URIs are accepted."
            )
        full = False
        async with connect() as connection:
            await self._clean_up(connection)
            row = await (
                await connection.execute("SELECT count(*) AS n FROM mcp_auth.clients")
            ).fetchone()
            full = row is not None and row["n"] >= MAX_CLIENTS
            if not full:
                await connection.execute(
                    "INSERT INTO mcp_auth.clients (client_id, info) VALUES (%s, %s)",
                    (client_info.client_id, Jsonb(client_info.model_dump(mode="json"))),
                )
        # Raised outside the connection: the SDK's errors are frozen and cannot pass through it.
        if full:
            raise RegistrationError("invalid_client_metadata", "Too many registered clients.")

    @staticmethod
    async def _clean_up(connection: psycopg.AsyncConnection[Any]) -> None:
        """Delete everything expired, and clients that got no token within an hour."""
        await connection.execute("DELETE FROM mcp_auth.pending_logins WHERE expires_at < now()")
        await connection.execute("DELETE FROM mcp_auth.codes WHERE expires_at < now()")
        await connection.execute("DELETE FROM mcp_auth.tokens WHERE expires_at < now()")
        await connection.execute(
            "DELETE FROM mcp_auth.used_refresh_tokens WHERE expires_at < now()"
        )
        await connection.execute(
            """
            DELETE FROM mcp_auth.clients AS c
            WHERE c.created_at < now() - interval '1 hour'
              AND NOT EXISTS (SELECT 1 FROM mcp_auth.tokens AS t WHERE t.client_id = c.client_id)
            """
        )

    async def authorize(
        self, client: OAuthClientInformationFull, params: AuthorizationParams
    ) -> str:
        """Park the request and send the browser to the login page with a one-time reference."""
        request = secrets.token_urlsafe(32)
        async with connect() as connection:
            await self._clean_up(connection)
            row = await (
                await connection.execute("SELECT count(*) AS n FROM mcp_auth.pending_logins")
            ).fetchone()
            full = row is not None and row["n"] >= MAX_PENDING_LOGINS
            if not full:
                await connection.execute(
                    """
                    INSERT INTO mcp_auth.pending_logins
                        (request_hash, client_id, params, expires_at)
                    VALUES (%s, %s, %s, now() + make_interval(secs => %s))
                    """,
                    (
                        digest(request),
                        client.client_id,
                        Jsonb(params.model_dump(mode="json")),
                        LOGIN_SECONDS,
                    ),
                )
        if full:
            raise AuthorizeError("temporarily_unavailable", "Too many sign-ins at once.")
        return construct_redirect_uri(self.login_url, request=request)

    async def describe_login(self, request: str) -> dict[str, str] | None:
        """Name the client and the host Claude returns to, for the login page."""
        async with connect() as connection:
            row = await (
                await connection.execute(
                    """
                    SELECT c.info, p.params FROM mcp_auth.pending_logins AS p
                    JOIN mcp_auth.clients AS c USING (client_id)
                    WHERE p.request_hash = %s AND p.expires_at > now()
                    """,
                    (digest(request),),
                )
            ).fetchone()
        if not row:
            return None
        params = AuthorizationParams.model_validate(row["params"])
        return {
            "client_name": row["info"].get("client_name") or "Unknown client",
            "redirect_host": params.redirect_uri.host or "",
        }

    async def complete_login(self, request: str) -> str | None:
        """After the right password: use the request up and return the redirect with a new code."""
        code = secrets.token_urlsafe(32)
        async with connect() as connection:
            row = await (
                await connection.execute(
                    """
                    DELETE FROM mcp_auth.pending_logins
                    WHERE request_hash = %s AND expires_at > now()
                    RETURNING client_id, params
                    """,
                    (digest(request),),
                )
            ).fetchone()
            if not row:
                return None
            params = AuthorizationParams.model_validate(row["params"])
            stored = AuthorizationCode(
                code="",
                scopes=params.scopes or [SCOPE],
                expires_at=time.time() + CODE_SECONDS,
                client_id=row["client_id"],
                code_challenge=params.code_challenge,
                redirect_uri=params.redirect_uri,
                redirect_uri_provided_explicitly=params.redirect_uri_provided_explicitly,
                resource=params.resource,
            )
            await connection.execute(
                """
                INSERT INTO mcp_auth.codes (code_hash, client_id, params, expires_at)
                VALUES (%s, %s, %s, now() + make_interval(secs => %s))
                """,
                (
                    digest(code),
                    row["client_id"],
                    Jsonb(stored.model_dump(mode="json")),
                    CODE_SECONDS,
                ),
            )
        return construct_redirect_uri(str(params.redirect_uri), code=code, state=params.state)

    async def load_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: str
    ) -> AuthorizationCode | None:
        """Load a code that belongs to this client and has not expired."""
        async with connect() as connection:
            row = await (
                await connection.execute(
                    """
                    SELECT params FROM mcp_auth.codes
                    WHERE code_hash = %s AND client_id = %s AND expires_at > now()
                    """,
                    (digest(authorization_code), client.client_id),
                )
            ).fetchone()
        if not row:
            return None
        return AuthorizationCode.model_validate({**row["params"], "code": authorization_code})

    async def exchange_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: AuthorizationCode
    ) -> OAuthToken:
        """Use the code up, so it works only once, and issue the first pair of tokens."""
        async with connect() as connection:
            deleted = await connection.execute(
                "DELETE FROM mcp_auth.codes WHERE code_hash = %s AND client_id = %s",
                (digest(authorization_code.code), client.client_id),
            )
            tokens = None
            if deleted.rowcount == 1:
                tokens = await self._issue(
                    connection,
                    client.client_id,
                    authorization_code.scopes,
                    authorization_code.resource,
                )
        if tokens is None:
            raise TokenError("invalid_grant", "The authorization code was already used.")
        return tokens

    async def load_refresh_token(
        self, client: OAuthClientInformationFull, refresh_token: str
    ) -> RefreshToken | None:
        """Load a refresh token of this client; a used one ends the whole connection."""
        if not TOKEN_SHAPE.fullmatch(refresh_token):
            return None
        if await self._was_used(refresh_token):
            await self._end_connection(client.client_id)
            return None
        row = await self._load_token(refresh_token, "refresh", client.client_id)
        return RefreshToken(token=refresh_token, **row) if row else None

    async def exchange_refresh_token(
        self, client: OAuthClientInformationFull, refresh_token: RefreshToken, scopes: list[str]
    ) -> OAuthToken:
        """Replace the refresh token on every use, remember the old one and issue a new pair."""
        async with connect() as connection:
            deleted = await connection.execute(
                "DELETE FROM mcp_auth.tokens WHERE token_hash = %s AND kind = 'refresh'",
                (digest(refresh_token.token),),
            )
            tokens = None
            if deleted.rowcount == 1:
                await connection.execute(
                    """
                    INSERT INTO mcp_auth.used_refresh_tokens (token_hash, client_id, expires_at)
                    VALUES (%s, %s, now() + make_interval(secs => %s))
                    """,
                    (digest(refresh_token.token), client.client_id, REFRESH_SECONDS),
                )
                tokens = await self._issue(
                    connection,
                    client.client_id,
                    scopes or refresh_token.scopes,
                    refresh_token.resource,
                )
        if tokens is None:
            raise TokenError("invalid_grant", "The refresh token was already used.")
        return tokens

    async def load_access_token(self, token: str) -> AccessToken | None:
        """Accept the fixed token of the portfolio assistant or a valid OAuth access token."""
        if self.portfolio_token and hmac.compare_digest(
            token.encode(), self.portfolio_token.encode()
        ):
            return AccessToken(token=token, client_id=PORTFOLIO_CLIENT, scopes=[SCOPE])
        if not TOKEN_SHAPE.fullmatch(token):
            return None
        row = await self._load_token(token, "access")
        return AccessToken(token=token, **row) if row else None

    async def revoke_token(self, token: AccessToken | RefreshToken) -> None:
        """End the whole connection of the client: its access and refresh tokens."""
        if token.client_id != PORTFOLIO_CLIENT:
            await self._end_connection(token.client_id)

    @staticmethod
    async def _end_connection(client_id: str) -> None:
        async with connect() as connection:
            await connection.execute(
                "DELETE FROM mcp_auth.tokens WHERE client_id = %s", (client_id,)
            )

    @staticmethod
    async def _was_used(refresh_token: str) -> bool:
        async with connect() as connection:
            row = await (
                await connection.execute(
                    "SELECT 1 FROM mcp_auth.used_refresh_tokens WHERE token_hash = %s",
                    (digest(refresh_token),),
                )
            ).fetchone()
        return row is not None

    @staticmethod
    async def _load_token(
        token: str, kind: str, client_id: str | None = None
    ) -> dict[str, Any] | None:
        """Look a token up by its hash; with client_id only one that belongs to that client."""
        async with connect() as connection:
            return await (
                await connection.execute(
                    """
                    SELECT client_id, scopes, resource,
                           floor(extract(epoch FROM expires_at))::int AS expires_at
                    FROM mcp_auth.tokens
                    WHERE token_hash = %s AND kind = %s AND expires_at > now()
                      AND (%s::text IS NULL OR client_id = %s)
                    """,
                    (digest(token), kind, client_id, client_id),
                )
            ).fetchone()

    @staticmethod
    async def _issue(
        connection: psycopg.AsyncConnection[Any],
        client_id: str,
        scopes: list[str],
        resource: str | None,
    ) -> OAuthToken:
        """Store a new access and refresh token as hashes and return them in plain text once."""
        access, refresh = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        for token, kind, seconds in (
            (access, "access", ACCESS_SECONDS),
            (refresh, "refresh", REFRESH_SECONDS),
        ):
            await connection.execute(
                """
                INSERT INTO mcp_auth.tokens
                    (token_hash, kind, client_id, scopes, resource, expires_at)
                VALUES (%s, %s, %s, %s, %s, now() + make_interval(secs => %s))
                """,
                (digest(token), kind, client_id, scopes, resource, seconds),
            )
        return OAuthToken(
            access_token=access,
            expires_in=ACCESS_SECONDS,
            refresh_token=refresh,
            scope=" ".join(scopes),
        )
