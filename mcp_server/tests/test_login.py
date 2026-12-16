"""Tests for the login page of the OAuth sign-in, in a real uvicorn server against mcp_auth."""

import asyncio
import os
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest
import uvicorn
from mcp.server.auth.provider import AuthorizationParams
from mcp.shared.auth import OAuthClientInformationFull
from pydantic import AnyUrl
from starlette.applications import Starlette

import login
from login import (
    LOGIN_PATH,
    MAX_FAILURES,
    MAX_TOTAL_FAILURES,
    hash_password,
    login_routes,
    verify_password,
)
from oauth import CLAUDE_CALLBACK, HotelOAuthProvider

PASSWORD = "richtiges-passwort"
PASSWORD_HASH = hash_password(PASSWORD)


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def clean_mcp_auth():
    with psycopg.connect(
        host=os.environ["MCP_DB_HOST"],
        port=int(os.environ["MCP_DB_PORT"]),
        dbname=os.getenv("MCP_DB_NAME", "hotel"),
        user=os.environ["TEST_DB_SUPERUSER"],
        password=os.environ["TEST_DB_SUPERUSER_PASSWORD"],
        autocommit=True,
    ) as connection:
        connection.execute("DELETE FROM mcp_auth.clients")


@pytest.fixture
def provider():
    clean_mcp_auth()
    yield HotelOAuthProvider("http://127.0.0.1/oauth/login", "p" * 40)
    clean_mcp_auth()


@pytest.fixture
def base_url(provider, monkeypatch):
    """A fresh login page, so every test starts with an open failure lock."""
    monkeypatch.setattr(login, "FAILURE_DELAY", 0)
    app = Starlette(routes=login_routes(provider, PASSWORD_HASH))
    port = free_port()
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    while not server.started:
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join()


def pending_request(provider, client_name="Claude") -> str:
    """Register a client, start a sign-in and return the reference from the login URL."""
    client = OAuthClientInformationFull(
        client_id="claude",
        client_name=client_name,
        redirect_uris=[AnyUrl(CLAUDE_CALLBACK)],
        token_endpoint_auth_method="none",
    )
    params = AuthorizationParams(
        state="state-1",
        scopes=["mcp"],
        code_challenge="c" * 43,
        redirect_uri=AnyUrl(CLAUDE_CALLBACK),
        redirect_uri_provided_explicitly=True,
    )

    async def start():
        await provider.register_client(client)
        return await provider.authorize(client, params)

    login_url = asyncio.run(start())
    return urllib.parse.parse_qs(urllib.parse.urlparse(login_url).query)["request"][0]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def call(url: str, data: dict | None = None, address: str | None = None):
    """GET or POST without following redirects; return status, headers and body."""
    body = urllib.parse.urlencode(data).encode() if data is not None else None
    headers = {"X-Real-IP": address} if address else {}
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(urllib.request.Request(url, data=body, headers=headers)) as response:
            return response.status, response.headers, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read().decode()


def test_a_hash_matches_only_its_password():
    stored = hash_password(PASSWORD)
    assert "$" not in stored
    assert verify_password(PASSWORD, stored)
    assert not verify_password("falsch", stored)
    assert not verify_password(PASSWORD, "kaputt")
    assert hash_password(PASSWORD) != stored


def test_an_unknown_request_shows_that_it_expired(base_url):
    status, _, body = call(f"{base_url}{LOGIN_PATH}?request=unbekannt")
    assert status == 400
    assert "abgelaufen" in body


def test_the_page_names_client_and_host_and_escapes_them(base_url, provider):
    reference = pending_request(provider, client_name="<script>alert(1)</script>")

    status, headers, body = call(f"{base_url}{LOGIN_PATH}?request={reference}")

    assert status == 200
    assert "&lt;script&gt;" in body
    assert "<script>" not in body
    assert "claude.ai" in body
    assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
    assert headers["Cache-Control"] == "no-store"


def test_the_right_password_redirects_to_claude_with_a_code(base_url, provider):
    reference = pending_request(provider)

    status, headers, _ = call(
        f"{base_url}{LOGIN_PATH}", {"request": reference, "password": PASSWORD}
    )

    assert status == 303
    location = urllib.parse.urlparse(headers["Location"])
    query = urllib.parse.parse_qs(location.query)
    assert f"{location.scheme}://{location.netloc}{location.path}" == CLAUDE_CALLBACK
    assert query["state"] == ["state-1"]
    assert len(query["code"][0]) > 30


def test_a_wrong_password_keeps_the_request_open(base_url, provider):
    reference = pending_request(provider)

    status, _, body = call(f"{base_url}{LOGIN_PATH}", {"request": reference, "password": "falsch"})
    assert status == 401
    assert "stimmt nicht" in body

    status, _, _ = call(f"{base_url}{LOGIN_PATH}", {"request": reference, "password": PASSWORD})
    assert status == 303


def test_a_request_can_be_used_only_once(base_url, provider):
    reference = pending_request(provider)
    data = {"request": reference, "password": PASSWORD}

    assert call(f"{base_url}{LOGIN_PATH}", data)[0] == 303
    assert call(f"{base_url}{LOGIN_PATH}", data)[0] == 400


def test_too_many_failures_lock_even_the_right_password(base_url, provider):
    reference = pending_request(provider)
    for _ in range(MAX_FAILURES):
        call(f"{base_url}{LOGIN_PATH}", {"request": reference, "password": "falsch"})

    status, _, body = call(f"{base_url}{LOGIN_PATH}", {"request": reference, "password": PASSWORD})

    assert status == 429
    assert "gesperrt" in body


def test_the_lock_of_one_address_leaves_the_others_open(base_url, provider):
    reference = pending_request(provider)
    for _ in range(MAX_FAILURES):
        call(f"{base_url}{LOGIN_PATH}", {"request": reference, "password": "x"}, "203.0.113.1")

    right = {"request": reference, "password": PASSWORD}
    assert call(f"{base_url}{LOGIN_PATH}", right, "203.0.113.1")[0] == 429
    assert call(f"{base_url}{LOGIN_PATH}", right, "198.51.100.7")[0] == 303


def test_many_addresses_together_lock_the_login(base_url, provider):
    reference = pending_request(provider)
    for number in range(MAX_TOTAL_FAILURES):
        address = f"203.0.113.{number // MAX_FAILURES + 1}"
        call(f"{base_url}{LOGIN_PATH}", {"request": reference, "password": "x"}, address)

    right = {"request": reference, "password": PASSWORD}
    assert call(f"{base_url}{LOGIN_PATH}", right, "198.51.100.7")[0] == 429


def test_a_burst_of_guesses_cannot_slip_past_the_lock(base_url, provider):
    reference = pending_request(provider)
    wrong = {"request": reference, "password": "x"}
    with ThreadPoolExecutor(max_workers=12) as pool:
        statuses = list(pool.map(lambda _: call(f"{base_url}{LOGIN_PATH}", wrong)[0], range(12)))

    assert statuses.count(401) == MAX_FAILURES
    assert statuses.count(429) == 12 - MAX_FAILURES
