"""Per-request RLS context (F-05).

The database enables ``FORCE ROW LEVEL SECURITY`` (003_rls_hardening.sql), so
policies bind even the table-owner connection. What was missing is binding the
request principal: ``auth.uid()`` (Supabase) reads ``request.jwt.claims``.
This module carries the user id in a contextvar set by middleware and applied
as ``SET LOCAL`` at the start of each request transaction in ``get_db``.
Anonymous requests leave the claim unset, so anon-only policies apply.
"""

from __future__ import annotations

import contextvars
import json

_current_user_id: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "rls_current_user_id", default=None
)


def set_current_user_id(user_id: str | None) -> contextvars.Token:
    return _current_user_id.set(user_id)


def reset_current_user_id(token: contextvars.Token) -> None:
    _current_user_id.reset(token)


def get_current_user_id() -> str | None:
    return _current_user_id.get()


def claims_sql(user_id: str | None) -> tuple[str, dict]:
    if user_id:
        claims = json.dumps({"sub": user_id, "role": "authenticated"})
        return (
            "SELECT set_config('request.jwt.claims', :claims, true)",
            {"claims": claims},
        )
    return ("SELECT set_config('request.jwt.claims', NULL, true)", {})
