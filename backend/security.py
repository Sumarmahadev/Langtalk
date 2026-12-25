"""Passwords and login tokens for Langtalk.

- Passwords are stored as bcrypt hashes (never as plain text).
- After login the server gives the browser a signed token (JWT). The browser
  sends it on every request, so the server knows who is really calling.
"""
import os
import secrets
import time

import bcrypt
import jwt

TOKEN_HOURS = int(os.getenv("TOKEN_HOURS", "168"))  # 7 days
MAX_PASSWORD_BYTES = 72  # bcrypt cannot use more than this

_SECRET_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".jwt_secret")


def _load_secret() -> str:
    secret = os.getenv("JWT_SECRET", "").strip()
    if secret:
        return secret
    # No JWT_SECRET in .env: create one once and keep it in a file, so that
    # restarting the server does not log everybody out.
    try:
        with open(_SECRET_FILE, "r", encoding="utf-8") as f:
            saved = f.read().strip()
            if saved:
                return saved
    except OSError:
        pass
    secret = secrets.token_hex(32)
    try:
        with open(_SECRET_FILE, "w", encoding="utf-8") as f:
            f.write(secret)
    except OSError:
        print("⚠️ Could not save .jwt_secret; logins will reset when the server restarts")
    return secret


JWT_SECRET = _load_secret()

# a real hash, used to keep login timing the same when the username does not exist
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt()).decode()


def password_too_long(password: str) -> bool:
    return len(password.encode("utf-8")) > MAX_PASSWORD_BYTES


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode()


def is_hashed(stored: str) -> bool:
    return bool(stored) and stored.startswith(("$2a$", "$2b$", "$2y$"))


def verify_password(password: str, stored: str):
    """Returns (ok, needs_upgrade).

    needs_upgrade is True when the stored password is still plain text from
    before this update: the caller should replace it with a hash.
    """
    if stored is None:
        bcrypt.checkpw(b"x", _DUMMY_HASH.encode())
        return False, False
    if is_hashed(stored):
        try:
            return bcrypt.checkpw(password.encode("utf-8"), stored.encode("utf-8")), False
        except ValueError:
            return False, False
    # old account: plain-text password
    ok = secrets.compare_digest(password.encode("utf-8"), stored.encode("utf-8"))
    return ok, ok


def fake_verify():
    """Spend the same time as a real check (unknown username)."""
    bcrypt.checkpw(b"x", _DUMMY_HASH.encode())


def create_token(username: str) -> str:
    now = int(time.time())
    return jwt.encode(
        {"sub": username, "iat": now, "exp": now + TOKEN_HOURS * 3600},
        JWT_SECRET,
        algorithm="HS256",
    )


def username_from_token(token):
    """Returns the username inside a valid token, or None."""
    if not token:
        return None
    try:
        data = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    sub = data.get("sub")
    return sub if isinstance(sub, str) and sub else None