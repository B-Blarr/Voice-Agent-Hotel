"""Tests for the MCP server over HTTP: the token check and the tools behind it.

The app runs in a real uvicorn server on a free port, because the MCP endpoint
needs its lifespan to start. None of these requests reaches the database.
"""

import json
import socket
import threading
import time
import urllib.error
import urllib.request

import pytest
import uvicorn

from http_app import create_app, required_token

TOKEN = "t" * 40
HOST = "elmblick.example"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@pytest.fixture(scope="module")
def base_url():
    """Start the HTTP app with a test token and stop it after the tests of this module."""
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("MCP_API_TOKEN", TOKEN)
        patch.setenv("MCP_ALLOWED_HOSTS", HOST)
        port = free_port()
        uvicorn_server = uvicorn.Server(
            uvicorn.Config(create_app(), host="127.0.0.1", port=port, log_level="warning")
        )
        thread = threading.Thread(target=uvicorn_server.run, daemon=True)
        thread.start()
        while not uvicorn_server.started:
            time.sleep(0.05)
        yield f"http://127.0.0.1:{port}"
        uvicorn_server.should_exit = True
        thread.join()


def post(base_url: str, body: dict, token: str | None = TOKEN, host: str = HOST):
    """Send one JSON-RPC message to /mcp and return the status and the parsed answer."""
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Host": host,
    }
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        f"{base_url}/mcp", data=json.dumps(body).encode(), headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return response.status, json.loads(response.read() or b"null"), response.headers
    except urllib.error.HTTPError as error:
        return error.code, None, error.headers


LIST_TOOLS = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}


def test_request_without_token_is_refused(base_url):
    status, _, headers = post(base_url, LIST_TOOLS, token=None)

    assert status == 401
    assert headers["WWW-Authenticate"] == "Bearer"


def test_request_with_wrong_token_is_refused(base_url):
    status, _, _ = post(base_url, LIST_TOOLS, token="x" * 40)

    assert status == 401


def test_request_with_token_lists_the_four_tools(base_url):
    status, answer, _ = post(base_url, LIST_TOOLS)

    assert status == 200
    names = {tool["name"] for tool in answer["result"]["tools"]}
    assert names == {"call_statistics", "list_calls", "open_requests", "check_availability"}


def test_request_for_another_host_is_refused(base_url):
    status, _, _ = post(base_url, LIST_TOOLS, host="attacker.example")

    assert status != 200


@pytest.mark.parametrize("token", ["", "short"])
def test_server_refuses_to_start_without_a_long_token(monkeypatch, token):
    monkeypatch.setenv("MCP_API_TOKEN", token)

    with pytest.raises(RuntimeError, match="MCP_API_TOKEN"):
        required_token()
