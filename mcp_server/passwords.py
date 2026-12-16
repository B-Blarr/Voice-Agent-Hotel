"""The login password of the OAuth sign-in, stored only as a scrypt hash.

Only the standard library, so the hash can be created on any computer with Python,
without the packages of the server. The password never appears on screen or in a
shell history:

    python passwords.py

The line it prints goes into .env on the server as MCP_LOGIN_PASSWORD_HASH.
"""

import base64
import getpass
import hashlib
import hmac
import secrets

# scrypt with 16 MiB of memory per attempt, which the 128 MB container affords.
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**14, 8, 1
MIN_LENGTH = 12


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


if __name__ == "__main__":
    first = getpass.getpass("Passwort: ")
    if len(first) < MIN_LENGTH:
        raise SystemExit(f"Bitte mindestens {MIN_LENGTH} Zeichen.")
    if getpass.getpass("Noch einmal: ") != first:
        raise SystemExit("Die beiden Eingaben stimmen nicht überein.")
    print(f"MCP_LOGIN_PASSWORD_HASH={hash_password(first)}")
