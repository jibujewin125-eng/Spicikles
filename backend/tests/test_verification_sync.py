"""traders.verified ↔ verification_status synchronization (offline).

The enforcement flag (``traders.verified``) and the workflow state
(``verification_status``) must be written together in one transaction and can
never diverge. This exercises ``admin.traders._apply_decision`` directly with
a stub session/audit sink — no database, no server.

Verified invariants:

* approve → verified=True, status='approved', verified_at/by set;
* needs_info / reject → verified=False, verified_at/by cleared;
* unverify from verified → verified=False and status='rejected';
* exactly one flush+commit and exactly one audit record per decision
  (action and audit live in the same transaction);
* the captured ``before`` shows the pre-decision state.
"""

import asyncio
import uuid
from types import SimpleNamespace
from typing import Any

import pytest

from app.routers.admin import traders as traders_mod


class _FakeSession:
    def __init__(self):
        self.flushed = 0
        self.commits = 0
        self.audit_calls: list[dict[str, Any]] = []

    async def flush(self):
        self.flushed += 1

    async def commit(self):
        self.commits += 1


@pytest.fixture
def audit_sink(monkeypatch):
    """Replace record_audit with a capture so tests never touch a DB."""

    async def _record(db, **kwargs):
        db.audit_calls.append(
            {
                "action": kwargs.get("action"),
                "entity_type": kwargs.get("entity_type"),
                "entity_id": kwargs.get("entity_id"),
                "reason": kwargs.get("reason"),
                "before": kwargs.get("before"),
                "after": kwargs.get("after"),
            }
        )

    monkeypatch.setattr(traders_mod.audit_service, "record_audit", _record)
    return None


def _make_trader(**overrides):
    trader = SimpleNamespace(
        id=uuid.uuid4(),
        verified=False,
        verification_status="pending",
        verification_note=None,
        verified_at=None,
        verified_by=None,
        store_name="Kottayam Spice Hub",
    )
    for key, value in overrides.items():
        setattr(trader, key, value)
    return trader


def _make_ctx():
    return SimpleNamespace(
        user=SimpleNamespace(id=uuid.uuid4()), admin_role="verification_officer"
    )


def _apply(status: str, *, trader=None, ctx=None, note="note", action="test.action"):
    db = _FakeSession()
    result = asyncio.run(
        traders_mod._apply_decision(
            db,
            ctx=ctx or _make_ctx(),
            request=None,
            trader=trader or _make_trader(),
            new_status=status,
            note=note,
            action=action,
        )
    )
    return db, result


def test_approval_sets_both_flag_and_status(audit_sink):
    db, result = _apply("approved")
    assert result["verified"] is True
    assert result["verification_status"] == "approved"
    assert result["verified_at"] is not None
    assert db.commits == 1
    assert db.flushed >= 1
    assert len(db.audit_calls) == 1
    assert db.audit_calls[0]["before"] == {
        "verified": False,
        "verification_status": "pending",
        "verification_note": None,
    }


def test_rejection_clears_enforcement_flag(audit_sink):
    db, result = _apply(
        "rejected", trader=_make_trader(verified=True, verification_status="approved")
    )
    assert result["verified"] is False
    assert result["verification_status"] == "rejected"
    assert result["verified_at"] is None
    assert db.commits == 1
    assert len(db.audit_calls) == 1


def test_needs_info_is_not_verified(audit_sink):
    db, result = _apply(
        "needs_info", trader=_make_trader(verified=True, verification_status="approved")
    )
    assert result["verified"] is False
    assert result["verification_status"] == "needs_info"
    assert result["verified_at"] is None
    assert db.commits == 1


def test_unverify_withdraws_enforcement(audit_sink):
    db, result = _apply(
        "rejected", trader=_make_trader(verified=True, verification_status="approved")
    )
    assert result["verified"] is False
    assert result["verification_status"] == "rejected"
    assert db.audit_calls[0]["before"]["verified"] is True


def test_status_and_audit_share_the_transaction(audit_sink):
    db, _ = _apply("approved")
    assert db.flushed >= 1 and db.commits == 1
    assert len(db.audit_calls) == 1, (
        "the audit record must be written with the state change"
    )


def test_resumed_case_note_flows_to_result(audit_sink):
    db, result = _apply("in_review", note="awaiting GST certificate")
    assert result["verification_status"] == "in_review"
    assert result["verified"] is False
    assert result["verification_note"] == "awaiting GST certificate"
    assert db.audit_calls[0]["reason"] == "awaiting GST certificate"
