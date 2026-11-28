import hashlib
from datetime import UTC, datetime, timedelta, timezone

import bcrypt as _bcrypt
from jose import jwt

from app.core.config import settings

IST = timezone(timedelta(hours=5, minutes=30))


# bcrypt 4.x refuses inputs longer than 72 bytes. The public password policy
# allows 128 characters (which can be more bytes), so pre-hash only over-long
# inputs. Passwords within the limit are unchanged: existing hashes stay valid.
_BCRYPT_MAX_BYTES = 72


def _password_bytes(password: str) -> bytes:
    raw = password.encode("utf-8")
    if len(raw) > _BCRYPT_MAX_BYTES:
        return hashlib.sha256(raw).hexdigest().encode("ascii")
    return raw


def hash_password(password: str) -> str:
    return _bcrypt.hashpw(_password_bytes(password), _bcrypt.gensalt()).decode()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return _bcrypt.checkpw(_password_bytes(plain_password), hashed_password.encode())


def create_access_token(
    data: dict, expires_delta: timedelta | None = None, token_type: str = "access"
) -> str:
    import uuid as _uuid

    to_encode = data.copy()
    # Preserve caller-supplied type for 2FA pending tokens; never overwrite it.
    # Default is "access" for normal sessions.
    to_encode.setdefault("type", token_type)
    to_encode.setdefault("jti", str(_uuid.uuid4()))
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(
        to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm
    )


def create_refresh_token(data: dict) -> str:
    import uuid as _uuid

    to_encode = data.copy()
    to_encode.setdefault("type", "refresh")
    to_encode.setdefault("jti", str(_uuid.uuid4()))
    expire = datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days)
    to_encode.update({"exp": expire})
    return jwt.encode(
        to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm
    )


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(
            token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm]
        )
        return payload
    except Exception:  # noqa: BLE001 — single chokepoint for every decode site;
        # the JWT lib raises heterogeneous errors (signature, expiry, subject,
        # malformed claims) on untrusted input — all mean "no valid payload".
        return {}
