"""The login page of the OAuth sign-in: only the owner's password lets Claude in.

Claude sends the browser here with a one-time request reference. The page names the
client and the host it returns to, asks for the password and hands the request to
the provider, which then redirects to Claude with an authorization code. The password
is stored only as a scrypt hash in MCP_LOGIN_PASSWORD_HASH (passwords.py).
"""

import asyncio
import html
import time
from collections import deque

from starlette.requests import Request
from starlette.responses import HTMLResponse, RedirectResponse, Response
from starlette.routing import Route

from oauth import HotelOAuthProvider
from passwords import verify_password

LOGIN_PATH = "/oauth/login"

# Within LOCK_SECONDS an address gets MAX_FAILURES wrong passwords, all addresses
# together MAX_TOTAL_FAILURES. Only one person signs in, so both can be strict.
MAX_FAILURES = 5
MAX_TOTAL_FAILURES = 20
LOCK_SECONDS = 15 * 60
FAILURE_DELAY = 1.0

HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": (
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    ),
}


class FailureLock:
    """Locks an address after too many wrong passwords, and the login after many more."""

    def __init__(self) -> None:
        self.failures: deque[tuple[float, str]] = deque()

    def _forget_old(self) -> None:
        while self.failures and self.failures[0][0] < time.monotonic() - LOCK_SECONDS:
            self.failures.popleft()

    def locked(self, address: str) -> bool:
        self._forget_old()
        from_address = sum(1 for _, failed in self.failures if failed == address)
        return from_address >= MAX_FAILURES or len(self.failures) >= MAX_TOTAL_FAILURES

    def fail(self, address: str) -> None:
        self.failures.append((time.monotonic(), address))


def client_address(request: Request) -> str:
    """The visitor's address from Nginx; the container itself only sees the Docker gateway."""
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "")


def page(body: str, status_code: int = 200) -> HTMLResponse:
    """Wrap a part of the page in the plain layout, without any outside resource."""
    return HTMLResponse(
        f"""<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Anmelden: MCP-Server Hotel Elmblick</title>
<style>
body {{ font-family: system-ui, sans-serif; max-width: 30rem; margin: 3rem auto; padding: 0 1rem;
       color: #1f2a24; background: #f7f7f4; line-height: 1.5; }}
.box {{ background: #fff; border: 1px solid #d5d9d2; border-radius: 8px; padding: 1.5rem; }}
h1 {{ font-size: 1.4rem; margin-top: 0; }}
.error {{ color: #a3261b; font-weight: 600; }}
label, input, button {{ display: block; width: 100%; font: inherit; }}
input {{ margin: .25rem 0 1rem; padding: .5rem; box-sizing: border-box; }}
button {{ padding: .6rem; background: #2f5d46; color: #fff; border: 0; border-radius: 6px; }}
</style>
</head>
<body><main class="box">{body}</main></body>
</html>""",
        status_code=status_code,
        headers=HEADERS,
    )


def form(request: str, info: dict[str, str], error: str = "") -> str:
    """The sign-in form, with the client and the host Claude returns to."""
    message = f'<p class="error">{html.escape(error)}</p>' if error else ""
    return f"""<h1>Zugriff auf den MCP-Server</h1>
<p><strong>{html.escape(info["client_name"])}</strong> (so nennt sich der Client selbst)
möchte die Werkzeuge von Hotel Elmblick nutzen und kehrt danach zu
<strong>{html.escape(info["redirect_host"])}</strong> zurück.</p>
<p>Bestätige nur, wenn du die Verbindung gerade selbst in Claude gestartet hast.</p>
{message}
<form method="post" action="{LOGIN_PATH}">
<input type="hidden" name="request" value="{html.escape(request)}">
<label for="password">Passwort</label>
<input id="password" name="password" type="password" autocomplete="current-password" required
       autofocus>
<button type="submit">Anmelden und Zugriff erlauben</button>
</form>"""


def expired() -> HTMLResponse:
    return page(
        "<h1>Anmeldung abgelaufen</h1><p>Starte die Verbindung in Claude bitte noch einmal.</p>",
        status_code=400,
    )


def locked() -> HTMLResponse:
    return page(
        "<h1>Zu viele Fehlversuche</h1><p>Die Anmeldung ist für 15 Minuten gesperrt.</p>",
        status_code=429,
    )


def login_routes(provider: HotelOAuthProvider, password_hash: str) -> list[Route]:
    """The login page as GET and POST on one path, with its own failure lock.

    One password check at a time, outside the event loop: a burst of requests can
    neither slip past the lock nor stall /mcp, and scrypt's 16 MiB are needed once.
    """
    lock = FailureLock()
    check = asyncio.Semaphore(1)

    async def show(request: Request) -> Response:
        reference = request.query_params.get("request", "")
        info = await provider.describe_login(reference)
        return page(form(reference, info)) if info else expired()

    async def submit(request: Request) -> Response:
        data = await request.form()
        reference, password = str(data.get("request", "")), str(data.get("password", ""))
        address = client_address(request)
        info = await provider.describe_login(reference)
        if not info:
            return expired()
        async with check:
            if lock.locked(address):
                return locked()
            right = await asyncio.to_thread(verify_password, password, password_hash)
            if not right:
                lock.fail(address)
        if not right:
            await asyncio.sleep(FAILURE_DELAY)
            return page(form(reference, info, "Das Passwort stimmt nicht."), status_code=401)
        redirect = await provider.complete_login(reference)
        return RedirectResponse(redirect, status_code=303) if redirect else expired()

    return [
        Route(LOGIN_PATH, show, methods=["GET"]),
        Route(LOGIN_PATH, submit, methods=["POST"]),
    ]
