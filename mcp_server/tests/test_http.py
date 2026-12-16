"""Tests for the MCP server over HTTP: the tokens, the OAuth sign-in and the tools behind them.

The app runs in a real uvicorn server on a free port, because the MCP endpoint
needs its lifespan to start. The OAuth sign-in uses the schema mcp_auth.
"""

import base64
import hashlib
import json
import os
import secrets
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

import psycopg
import pytest
import uvicorn

from http_app import create_app, required_password_hash, required_token
from oauth import CLAUDE_CALLBACK
from passwords import hash_password

TOKEN = "t" * 40
HOST = "elmblick.example"
PASSWORD = "richtiges-passwort"
LIST_TOOLS = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
TOOLS = {"call_statistics", "list_calls", "open_requests", "check_availability"}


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


@pytest.fixture(scope="module")
def base_url():
    """Start the HTTP app with test settings and stop it after the tests of this module."""
    clean_mcp_auth()
    port = free_port()
    url = f"http://127.0.0.1:{port}"
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("MCP_API_TOKEN", TOKEN)
        patch.setenv("MCP_ALLOWED_HOSTS", HOST)
        patch.setenv("MCP_PUBLIC_URL", url)
        patch.setenv("MCP_LOGIN_PASSWORD_HASH", hash_password(PASSWORD))
        uvicorn_server = uvicorn.Server(
            uvicorn.Config(create_app(), host="127.0.0.1", port=port, log_level="warning")
        )
        thread = threading.Thread(target=uvicorn_server.run, daemon=True)
        thread.start()
        while not uvicorn_server.started:
            time.sleep(0.05)
        yield url
        uvicorn_server.should_exit = True
        thread.join()
    clean_mcp_auth()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def call(url, body=None, headers=None, form=False) -> tuple[int, Any, Any]:
    """Send a request without following redirects; return status, parsed body and headers."""
    headers = dict(headers or {})
    data = None
    if body is not None:
        data = urllib.parse.urlencode(body).encode() if form else json.dumps(body).encode()
        headers.setdefault(
            "Content-Type", "application/x-www-form-urlencoded" if form else "application/json"
        )
    request = urllib.request.Request(url, data=data, headers=headers)
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(request, timeout=10) as response:
            status, raw, answer_headers = response.status, response.read(), response.headers
    except urllib.error.HTTPError as error:
        status, raw, answer_headers = error.code, error.read(), error.headers
    try:
        parsed = json.loads(raw or b"null")
    except ValueError:
        parsed = raw.decode()
    return status, parsed, answer_headers


def post_mcp(base_url, token: str | None = TOKEN, host=HOST):
    """Send tools/list to /mcp and return the status, the answer and the headers."""
    headers = {"Accept": "application/json, text/event-stream", "Host": host}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    return call(f"{base_url}/mcp", LIST_TOOLS, headers)


def query_of(location):
    return urllib.parse.parse_qs(urllib.parse.urlparse(location).query)


def sign_in(base_url, verifier):
    """Register like Claude, sign in on the login page and return client ID and code."""
    status, client, _ = call(
        f"{base_url}/register",
        {
            "redirect_uris": [CLAUDE_CALLBACK],
            "client_name": "Claude",
            "token_endpoint_auth_method": "none",
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
        },
    )
    assert status == 201
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=")
    authorize = urllib.parse.urlencode(
        {
            "response_type": "code",
            "client_id": client["client_id"],
            "redirect_uri": CLAUDE_CALLBACK,
            "code_challenge": challenge.decode(),
            "code_challenge_method": "S256",
            "state": "state-1",
            "scope": "mcp",
        }
    )
    status, _, headers = call(f"{base_url}/authorize?{authorize}")
    assert status == 302
    login = headers["Location"]
    assert login.startswith(f"{base_url}/oauth/login?request=")
    request = query_of(login)["request"][0]
    status, _, headers = call(login, {"request": request, "password": PASSWORD}, form=True)
    assert status == 303
    assert headers["Location"].startswith(CLAUDE_CALLBACK)
    assert query_of(headers["Location"])["state"] == ["state-1"]
    return client["client_id"], query_of(headers["Location"])["code"][0]


def exchange(base_url, client_id, code, verifier):
    return call(
        f"{base_url}/token",
        {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": CLAUDE_CALLBACK,
            "client_id": client_id,
            "code_verifier": verifier,
        },
        form=True,
    )


def test_request_without_token_points_to_the_sign_in(base_url):
    status, _, headers = post_mcp(base_url, token=None)

    assert status == 401
    assert "application/json" in headers["Content-Type"]
    assert (
        f'resource_metadata="{base_url}/.well-known/oauth-protected-resource/mcp"'
        in headers["WWW-Authenticate"]
    )


def test_request_with_wrong_token_is_refused(base_url):
    status, _, _ = post_mcp(base_url, token="x" * 40)

    assert status == 401


def test_the_portfolio_token_lists_the_four_tools(base_url):
    status, answer, _ = post_mcp(base_url)

    assert status == 200
    assert {tool["name"] for tool in answer["result"]["tools"]} == TOOLS


def test_request_for_another_host_is_refused(base_url):
    status, _, _ = post_mcp(base_url, host="attacker.example")

    assert status != 200


def test_the_metadata_names_this_server(base_url):
    _, resource, _ = call(f"{base_url}/.well-known/oauth-protected-resource/mcp")
    _, server, _ = call(f"{base_url}/.well-known/oauth-authorization-server")

    assert resource["resource"] == f"{base_url}/mcp"
    assert resource["authorization_servers"] == [base_url]
    assert server["registration_endpoint"] == f"{base_url}/register"
    assert server["code_challenge_methods_supported"] == ["S256"]


def test_registration_with_a_foreign_redirect_is_refused(base_url):
    status, answer, _ = call(
        f"{base_url}/register",
        {"redirect_uris": ["https://evil.example/callback"], "client_name": "Evil"},
    )

    assert status == 400
    assert answer["error"] == "invalid_redirect_uri"


def test_the_whole_sign_in_gives_a_token_for_the_tools(base_url):
    verifier = secrets.token_urlsafe(48)
    client_id, code = sign_in(base_url, verifier)

    status, tokens, _ = exchange(base_url, client_id, code, verifier)
    assert status == 200
    status, answer, _ = post_mcp(base_url, token=tokens["access_token"])
    assert status == 200
    assert {tool["name"] for tool in answer["result"]["tools"]} == TOOLS

    refresh = {"grant_type": "refresh_token", "client_id": client_id}
    refresh["refresh_token"] = tokens["refresh_token"]
    status, renewed, _ = call(f"{base_url}/token", refresh, form=True)
    assert status == 200
    assert post_mcp(base_url, token=renewed["access_token"])[0] == 200
    assert call(f"{base_url}/token", refresh, form=True)[0] == 400


def test_a_wrong_code_verifier_gets_no_token(base_url):
    client_id, code = sign_in(base_url, secrets.token_urlsafe(48))

    status, answer, _ = exchange(base_url, client_id, code, secrets.token_urlsafe(48))

    assert status == 400
    assert answer["error"] == "invalid_grant"


@pytest.mark.parametrize("token", ["", "short"])
def test_server_refuses_to_start_without_a_long_token(monkeypatch, token):
    monkeypatch.setenv("MCP_API_TOKEN", token)

    with pytest.raises(RuntimeError, match="MCP_API_TOKEN"):
        required_token()


def test_server_refuses_to_start_without_a_password_hash(monkeypatch):
    monkeypatch.setenv("MCP_LOGIN_PASSWORD_HASH", "")

    with pytest.raises(RuntimeError, match="MCP_LOGIN_PASSWORD_HASH"):
        required_password_hash()
