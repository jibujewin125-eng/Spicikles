"""Startup-migration safety (offline, no DB, no network).

These tests verify BEHAVIOUR, not the presence of a configuration variable:

* importing the application must not invoke Alembic;
* running the lifespan without an explicit opt-in must not invoke Alembic —
  regardless of DEBUG;
* the explicit opt-in must run exactly one `alembic upgrade head` with the
  intended argv/cwd/timeout;
* an opt-in that fails must stop the process (raise) instead of logging a
  warning and starting with a mismatched schema;
* an unrecognised boolean value must fail startup rather than be guessed.

`subprocess.run` is replaced by a recorder in every test, so no test ever
touches a real database or a real Alembic.
"""

import asyncio
import importlib
import os
import sys

import pytest

import app.main as main_mod

OPT_IN_ENV = "RUN_MIGRATIONS_ON_STARTUP"
EXPECTED_ARGV = [sys.executable, "-m", "alembic", "upgrade", "head"]


class _FakeResult:
    def __init__(self, returncode=0, stderr="", stdout=""):
        self.returncode = returncode
        self.stderr = stderr
        self.stdout = stdout


@pytest.fixture
def migration_calls(monkeypatch):
    """Record every subprocess.run call instead of executing anything."""
    calls = []

    def _record(argv, **kwargs):
        calls.append({"argv": list(argv), "kwargs": kwargs})
        return _FakeResult(returncode=0, stderr="", stdout="all done")

    monkeypatch.setattr(main_mod.subprocess, "run", _record)
    return calls


def _clear_opt_in(monkeypatch):
    monkeypatch.delenv(OPT_IN_ENV, raising=False)


def test_opt_in_defaults_to_off(monkeypatch, migration_calls):
    _clear_opt_in(monkeypatch)
    assert main_mod._migration_opt_in() is False
    main_mod.maybe_run_startup_migrations()
    assert migration_calls == [], (
        "startup must not invoke Alembic without explicit opt-in"
    )


def test_debug_true_alone_cannot_enable_migrations(monkeypatch, migration_calls):
    _clear_opt_in(monkeypatch)
    monkeypatch.setattr(main_mod.settings, "debug", True)
    main_mod.maybe_run_startup_migrations()
    assert migration_calls == []


def test_unrecognised_boolean_fails_startup(monkeypatch, migration_calls):
    _clear_opt_in(monkeypatch)
    monkeypatch.setenv(OPT_IN_ENV, " maybe ")
    with pytest.raises(RuntimeError) as excinfo:
        main_mod._migration_opt_in()
    assert OPT_IN_ENV in str(excinfo.value)
    main_mod.maybe_run_startup_migrations.__doc__  # noqa: B018 - exists
    with pytest.raises(RuntimeError):
        main_mod.maybe_run_startup_migrations()
    assert migration_calls == []


def test_import_does_not_invoke_alembic(monkeypatch, migration_calls):
    _clear_opt_in(monkeypatch)
    monkeypatch.setattr(main_mod.settings, "debug", True)  # DEBUG must not matter
    importlib.reload(main_mod)
    assert migration_calls == [], "importing app.main ran Alembic"


def test_explicit_opt_in_runs_alembic_once(monkeypatch, migration_calls):
    _clear_opt_in(monkeypatch)
    monkeypatch.setenv(OPT_IN_ENV, "1")
    main_mod.maybe_run_startup_migrations()
    assert len(migration_calls) == 1
    call = migration_calls[0]
    assert call["argv"] == EXPECTED_ARGV
    backend_root = os.path.dirname(os.path.dirname(os.path.abspath(main_mod.__file__)))
    assert call["kwargs"].get("cwd") == backend_root
    assert call["kwargs"].get("timeout") == main_mod._MIGRATION_TIMEOUT_SECONDS


def test_opt_in_failure_stops_startup(monkeypatch, migration_calls):
    _clear_opt_in(monkeypatch)
    monkeypatch.setenv(OPT_IN_ENV, "true")

    def _failing(argv, **kwargs):
        return _FakeResult(returncode=1, stderr="boom: migration refused")

    monkeypatch.setattr(main_mod.subprocess, "run", _failing)
    with pytest.raises(RuntimeError) as excinfo:
        main_mod.maybe_run_startup_migrations()
    assert "failed" in str(excinfo.value)


@pytest.fixture
def patched_scheduler(monkeypatch):
    import app.scrapers.scheduler as scheduler_mod

    monkeypatch.setattr(scheduler_mod, "start_scheduler", lambda: None)

    async def _noop_daily_scrape():
        return None

    monkeypatch.setattr(scheduler_mod, "daily_scrape", _noop_daily_scrape)


def _run_lifespan_once():
    async def scenario():
        async with main_mod.lifespan(main_mod._fastapi_app):
            pass

    asyncio.run(scenario())


def test_lifespan_default_does_not_migrate(
    monkeypatch, migration_calls, patched_scheduler
):
    _clear_opt_in(monkeypatch)
    monkeypatch.setattr(main_mod.settings, "debug", True)
    _run_lifespan_once()
    assert migration_calls == [], "lifespan started with DEBUG=true and still migrated"


def test_lifespan_opt_in_runs_migrations(
    monkeypatch, migration_calls, patched_scheduler
):
    _clear_opt_in(monkeypatch)
    monkeypatch.setenv(OPT_IN_ENV, "yes")
    _run_lifespan_once()
    assert len(migration_calls) == 1
