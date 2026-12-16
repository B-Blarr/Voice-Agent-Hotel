"""The login page of the OAuth sign-in: only the owner's password lets Claude in.

Claude sends the browser here with a one-time request reference. The page names the
client and the host it returns to, asks for the password and hands the request to
the provider, which then redirects to Claude with an authorization code. The password
is stored only as a scrypt hash in MCP_LOGIN_PASSWORD_HASH.

Create the hash without the password ever appearing on screen or in a history:
    python login.py
"""

import asyncio
import base64
import getpass
import hashlib
import hmac
import html
import secrets
import time
from collections import deque

from starlette.requests import Request
from starlette.responses import HTMLResponse, RedirectResponse, Response
from starlette.routing import Route

from oauth import HotelOAuthProvider

LOGIN_PATH = "/oauth/login"

# scrypt with 16 MiB of memory per attempt, which the 128 MB container affords.
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**14, 8, 1

# Only one person signs in, so the lock counts every failure, wherever it comes from.
MAX_FAILURES = 5
LOCK_SECONDS = 15 * 60
FAILURE_DELAY = 1.0

HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": (
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    ),
}


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32
    )


def hash_password(password: str) -> str:
    """Hash a password with a random salt, as scrypt:salt:key.

    Colons instead of dollar signs, because Docker Compose would read $ in .env as a variable.
    """
    salt = secrets.token_bytes(16)
    encode = base64.urlsafe_b64encode
    return f"scrypt:{encode(salt).decode()}:{encode(_scrypt(password, salt)).decode()}"


def verify_password(password: str, stored: str) -> bool:
    """Check a password against the stored hash; a broken hash never matches."""
    try:
        scheme, salt, key = stored.split(":")
        expected = base64.urlsafe_b64decode(key)
        actual = _scrypt(password, base64.urlsafe_b64decode(salt))
    except ValueError:
        return False
    return scheme == "scrypt" and hmac.compare_digest(actual, expected)


class FailureLock:
    """Locks the login for everyone after too many wrong passwords in a short time."""

    def __init__(self) -> None:
        self.failures: deque[float] = deque()

    def _forget_old(self) -> None:
        while self.failures and self.failures[0] < time.monotonic() - LOCK_SECONDS:
            self.failures.popleft()

    def locked(self) -> bool:
        self._forget_old()
        return len(self.failures) >= MAX_FAILURES

    def fail(self) -> None:
        self.failures.append(time.monotonic())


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
<p><strong>{html.escape(info["client_name"])}</strong> möchte die Werkzeuge von Hotel Elmblick
nutzen und kehrt danach zu <strong>{html.escape(info["redirect_host"])}</strong> zurück.</p>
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
    """The login page as GET and POST on one path, with its own failure lock."""
    lock = FailureLock()

    async def show(request: Request) -> Response:
        reference = request.query_params.get("request", "")
        info = await provider.describe_login(reference)
        return page(form(reference, info)) if info else expired()

    async def submit(request: Request) -> Response:
        data = await request.form()
        reference, password = str(data.get("request", "")), str(data.get("password", ""))
        if lock.locked():
            return locked()
        info = await provider.describe_login(reference)
        if not info:
            return expired()
        if not verify_password(password, password_hash):
            lock.fail()
            await asyncio.sleep(FAILURE_DELAY)
            return page(form(reference, info, "Das Passwort stimmt nicht."), status_code=401)
        redirect = await provider.complete_login(reference)
        return RedirectResponse(redirect, status_code=303) if redirect else expired()

    return [
        Route(LOGIN_PATH, show, methods=["GET"]),
        Route(LOGIN_PATH, submit, methods=["POST"]),
    ]


if __name__ == "__main__":
    first = getpass.getpass("Passwort: ")
    if len(first) < 12:
        raise SystemExit("Bitte mindestens 12 Zeichen.")
    if getpass.getpass("Noch einmal: ") != first:
        raise SystemExit("Die beiden Eingaben stimmen nicht überein.")
    print(f"MCP_LOGIN_PASSWORD_HASH={hash_password(first)}")
