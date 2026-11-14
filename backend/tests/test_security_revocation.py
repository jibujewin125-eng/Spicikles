"""Run-1 audit regression tests that need no database (F-01/F-02/F-25/F-30).

DB-backed negative cases (revocation across logout/refresh/password-change,
anonymous map 401, deleted-account invisibility, cross-tenant RLS denial)
belong in the integration suite once Postgres is available; these pin the
token contract that makes those guarantees possible.
"""

from app.core.auth import create_access_token, create_refresh_token, decode_token


def test_pending_type_preserved():
    token = create_access_token({"sub": "user-1", "type": "2fa_pending"})
    assert decode_token(token)["type"] == "2fa_pending"


def test_default_type_is_access():
    assert decode_token(create_access_token({"sub": "user-1"}))["type"] == "access"


def test_access_tokens_carry_jti_and_ver():
    payload = decode_token(create_access_token({"sub": "user-1", "ver": 3}))
    assert payload["jti"]
    assert payload["ver"] == 3


def test_refresh_tokens_carry_jti_ver_and_type():
    payload = decode_token(
        create_refresh_token({"sub": "user-1", "ver": 0, "jti": "abc"})
    )
    assert payload["type"] == "refresh"
    assert payload["jti"] == "abc"
    assert payload["ver"] == 0


def test_pending_and_refresh_never_validate_as_access():
    pending = decode_token(create_access_token({"sub": "u", "type": "2fa_pending"}))
    refresh = decode_token(create_refresh_token({"sub": "u", "ver": 0, "jti": "x"}))
    assert pending["type"] != "access"
    assert refresh["type"] != "access"


def test_session_hash_is_stable_and_opaque():
    from app.services.session_service import hash_refresh_token

    h1 = hash_refresh_token("token-value")
    assert h1 == hash_refresh_token("token-value")
    assert "token-value" not in h1
    assert len(h1) == 64
