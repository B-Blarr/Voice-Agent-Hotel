"""Tests for the OAuth provider against the schema mcp_auth, as hotel_mcp_auth."""

import os
from urllib.parse import parse_qs, urlparse

import psycopg
import pytest
from mcp.server.auth.provider import (
    AuthorizationParams,
    AuthorizeError,
    RegistrationError,
    TokenError,
)
from mcp.shared.auth import OAuthClientInformationFull
from pydantic import AnyUrl

import oauth
from oauth import CLAUDE_CALLBACK, MAX_CLIENTS, HotelOAuthProvider, digest, is_allowed_redirect

pytestmark = pytest.mark.anyio

LOGIN_URL = "https://elmblick.example/oauth/login"
PORTFOLIO_TOKEN = "p" * 40


@pytest.fixture
def anyio_backend():
    return "asyncio"


def superuser():
    """Connect as the superuser, to look into mcp_auth and to clean up."""
    return psycopg.connect(
        host=os.environ["MCP_DB_HOST"],
        port=int(os.environ["MCP_DB_PORT"]),
        dbname=os.getenv("MCP_DB_NAME", "hotel"),
        user=os.environ["TEST_DB_SUPERUSER"],
        password=os.environ["TEST_DB_SUPERUSER_PASSWORD"],
        autocommit=True,
    )


@pytest.fixture
def provider():
    """A provider on an empty mcp_auth, emptied again afterwards."""
    with superuser() as connection:
        connection.execute("DELETE FROM mcp_auth.clients")
        yield HotelOAuthProvider(LOGIN_URL, PORTFOLIO_TOKEN)
        connection.execute("DELETE FROM mcp_auth.clients")


def client(client_id="claude", redirect_uri=CLAUDE_CALLBACK):
    return OAuthClientInformationFull(
        client_id=client_id,
        client_name="Claude",
        redirect_uris=[AnyUrl(redirect_uri)],
        token_endpoint_auth_method="none",
    )


def params(redirect_uri=CLAUDE_CALLBACK):
    return AuthorizationParams(
        state="state-1",
        scopes=["mcp"],
        code_challenge="c" * 43,
        redirect_uri=AnyUrl(redirect_uri),
        redirect_uri_provided_explicitly=True,
        resource="https://elmblick.example/mcp",
    )


async def sign_in(provider, registered):
    """Run authorize and the login, return the code from the redirect."""
    login = await provider.authorize(registered, params())
    request = parse_qs(urlparse(login).query)["request"][0]
    redirect = await provider.complete_login(request)
    query = parse_qs(urlparse(redirect).query)
    assert query["state"] == ["state-1"]
    return query["code"][0]


async def tokens_for(provider):
    registered = client()
    await provider.register_client(registered)
    code = await provider.load_authorization_code(registered, await sign_in(provider, registered))
    return registered, await provider.exchange_authorization_code(registered, code)


@pytest.mark.parametrize(
    "uri",
    [CLAUDE_CALLBACK, "http://localhost:3118/callback", "http://127.0.0.1/callback"],
)
def test_claudes_redirect_uris_are_allowed(uri):
    assert is_allowed_redirect(uri)


@pytest.mark.parametrize(
    "uri",
    [
        "https://evil.example/api/mcp/auth_callback",
        "https://claude.ai.evil.example/api/mcp/auth_callback",
        "https://claude.ai/api/mcp/auth_callback/../steal",
        "http://localhost.evil.example/callback",
        "http://localhost:3118/other",
        "https://localhost/callback",
    ],
)
def test_other_redirect_uris_are_refused(uri):
    assert not is_allowed_redirect(uri)


async def test_registration_refuses_a_foreign_redirect_uri(provider):
    with pytest.raises(RegistrationError):
        await provider.register_client(client(redirect_uri="https://evil.example/callback"))
    assert await provider.get_client("claude") is None


async def test_registration_stops_at_the_limit(provider):
    for number in range(MAX_CLIENTS):
        await provider.register_client(client(f"claude-{number}"))
    with pytest.raises(RegistrationError):
        await provider.register_client(client("one-too-many"))


async def test_sign_in_issues_tokens_that_work(provider):
    registered, tokens = await tokens_for(provider)

    access = await provider.load_access_token(tokens.access_token)
    assert access.client_id == "claude"
    assert access.scopes == ["mcp"]
    assert tokens.expires_in == 3600
    assert await provider.load_refresh_token(registered, tokens.refresh_token) is not None


async def test_login_page_names_client_and_redirect_host(provider):
    registered = client()
    await provider.register_client(registered)
    login = await provider.authorize(registered, params())
    request = parse_qs(urlparse(login).query)["request"][0]

    assert await provider.describe_login(request) == {
        "client_name": "Claude",
        "redirect_host": "claude.ai",
    }
    assert await provider.describe_login("unknown") is None


async def test_a_login_request_works_only_once(provider):
    registered = client()
    await provider.register_client(registered)
    login = await provider.authorize(registered, params())
    request = parse_qs(urlparse(login).query)["request"][0]

    assert await provider.complete_login(request) is not None
    assert await provider.complete_login(request) is None


async def test_an_expired_login_request_is_refused(provider):
    registered = client()
    await provider.register_client(registered)
    login = await provider.authorize(registered, params())
    request = parse_qs(urlparse(login).query)["request"][0]
    with superuser() as connection:
        connection.execute(
            "UPDATE mcp_auth.pending_logins SET expires_at = now() - interval '1 second'"
        )

    assert await provider.complete_login(request) is None


async def test_a_code_works_only_once_and_only_for_its_client(provider):
    registered = client()
    other = client("other")
    await provider.register_client(registered)
    await provider.register_client(other)
    code_value = await sign_in(provider, registered)

    assert await provider.load_authorization_code(other, code_value) is None
    code = await provider.load_authorization_code(registered, code_value)
    await provider.exchange_authorization_code(registered, code)
    with pytest.raises(TokenError):
        await provider.exchange_authorization_code(registered, code)
    assert await provider.load_authorization_code(registered, code_value) is None


async def test_refresh_replaces_the_refresh_token(provider):
    registered, tokens = await tokens_for(provider)
    old = await provider.load_refresh_token(registered, tokens.refresh_token)

    new = await provider.exchange_refresh_token(registered, old, [])

    assert await provider.load_refresh_token(registered, new.refresh_token) is not None
    assert await provider.load_access_token(new.access_token) is not None
    with pytest.raises(TokenError):
        await provider.exchange_refresh_token(registered, old, [])


async def test_a_reused_refresh_token_ends_the_whole_connection(provider):
    registered, tokens = await tokens_for(provider)
    old = await provider.load_refresh_token(registered, tokens.refresh_token)
    new = await provider.exchange_refresh_token(registered, old, [])

    assert await provider.load_refresh_token(registered, tokens.refresh_token) is None

    assert await provider.load_refresh_token(registered, new.refresh_token) is None
    assert await provider.load_access_token(new.access_token) is None


async def test_tokens_of_a_foreign_shape_need_no_lookup(provider):
    assert await provider.load_access_token("x" * 42) is None
    assert await provider.load_access_token("a b" * 15) is None


async def test_sign_ins_stop_at_the_limit(provider, monkeypatch):
    monkeypatch.setattr(oauth, "MAX_PENDING_LOGINS", 2)
    registered = client()
    await provider.register_client(registered)
    await provider.authorize(registered, params())
    await provider.authorize(registered, params())

    with pytest.raises(AuthorizeError):
        await provider.authorize(registered, params())


async def test_a_refresh_token_is_no_access_token(provider):
    _, tokens = await tokens_for(provider)
    assert await provider.load_access_token(tokens.refresh_token) is None


async def test_revoking_ends_the_whole_connection(provider):
    registered, tokens = await tokens_for(provider)
    access = await provider.load_access_token(tokens.access_token)

    await provider.revoke_token(access)

    assert await provider.load_access_token(tokens.access_token) is None
    assert await provider.load_refresh_token(registered, tokens.refresh_token) is None


async def test_expired_access_token_is_refused(provider):
    _, tokens = await tokens_for(provider)
    with superuser() as connection:
        connection.execute("UPDATE mcp_auth.tokens SET expires_at = now() - interval '1 second'")

    assert await provider.load_access_token(tokens.access_token) is None


async def test_only_hashes_are_stored(provider):
    _, tokens = await tokens_for(provider)
    with superuser() as connection:
        stored = connection.execute("SELECT token_hash FROM mcp_auth.tokens").fetchall()

    hashes = {row[0] for row in stored}
    assert hashes == {digest(tokens.access_token), digest(tokens.refresh_token)}
    assert tokens.access_token not in hashes


async def test_the_portfolio_token_is_accepted(provider):
    access = await provider.load_access_token(PORTFOLIO_TOKEN)
    assert access.client_id == "portfolio"
    assert await provider.load_access_token("p" * 39) is None
