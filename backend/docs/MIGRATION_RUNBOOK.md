# Controlled Alembic Migration Runbook

**Rule zero: launching the application never changes the schema.**
`app/main.py` only runs migrations when `RUN_MIGRATIONS_ON_STARTUP` is
explicitly set to `1`/`true`/`yes`/`on` — an opt-in meant for disposable
development containers. Any other value fails startup. `DEBUG` plays no part
whatsoever.

All commands below run from `backend\` in PowerShell with the project venv
(`backend\venv`; note it is `venv`, not `.venv`).

```powershell
cd C:\Users\USER\Desktop\ISpice\i-spice\backend
& 'C:\Users\USER\Desktop\ISpice\i-spice\backend\venv\Scripts\Activate.ps1'
```

---

## 1. Identify the current head and history

```powershell
# Head revision(s) — must be exactly one; two heads mean a merged fork needs attention
python -m alembic heads

# Full migration history, oldest first
python -m alembic history

# What the CURRENT database thinks its revision is (read-only)
python -m alembic current
```

`alembic current` connects to the database configured in `backend/.env`
(`DATABASE_URL`). It is a *read* of `alembic_version`, never schema-touching.

## 2. Inspect a pending migration before doing anything

1. Open the file in `alembic/versions/` and verify the header:
   - `revision` — matches the file prefix.
   - `down_revision` — must be the head you saw in step 1 (or the documented
     parent). **If `down_revision` does not match the real head, stop.**
2. Read §3 of this runbook's specific notes for the pending migration.
3. `python -m alembic history` should show it as a single unbroken chain with
   exactly one head.

### Specific note: `b1f6e2d9c4a7` (password_reset_tokens)

This revision creates the dedicated token table for self-service password
recovery. It uses the guarded helpers (`self_heal_baseline`, `ensure_table`,
`ensure_index`, `ensure_unique_constraint`) and applies the same server-only
RLS posture as `006_app_reviews`: `REVOKE` from `anon`/`authenticated`,
`ENABLE` + `FORCE ROW LEVEL SECURITY`, with no policies. Under FORCE RLS even
the table owner is subject to the deny-by-default posture, so the application
role in `DATABASE_URL` must have `BYPASSRLS` (or be a superuser), as it must for
the other server-only tables. Confirm this before deploying. The unique constraint on `token_hash` and
the composite `(user_id, used_at)` index are part of the replay/race defence —
do not drop them. Downgrade drops the table and all live reset links; see
`PASSWORD_RESET.md` for the API and environment configuration.

## 3. Test the upgrade against an isolated database — NEVER the live one

The live Supabase project is **never** a migration target during review. Use a
disposable local PostgreSQL (Docker example):

```powershell
docker run --name spicikles-migration-test -e POSTGRES_PASSWORD=local_only_test_password -e POSTGRES_DB=spicikles_test -p 5433:5432 -d postgres:15
```

> When Docker is unavailable, any local PostgreSQL service works the same way —
> the essential property is a database whose name contains `test` on
> `localhost`, never a shared/production host. If no isolated PostgreSQL can be
> provisioned, the upgrade-validation step is **blocked** and must not be
> substituted with the configured database.

Since the baseline revision bootstraps the full model schema and every
incremental revision is guarded (`app/migration_guards.py`), validating the
chain is a plain run from an EMPTY database — plus a repeat to prove
idempotency:

```powershell
# 1. Point ONLY this shell at the disposable database
$env:DATABASE_URL = "postgresql+asyncpg://postgres:local_only_test_password@localhost:5433/spicikles_test"

# 2. Full chain on an empty database (now works: 001 creates everything)
python -m alembic upgrade head

# 3. Run it again — the guarded chain must be a complete no-op, including
#    the seeds and backfills (data statements are predicate-limited)
python -m alembic upgrade head

# 4. Forget the override so later commands cannot hit the test DB by accident
Remove-Item Env:DATABASE_URL
```

## 4. Determine the exact database target before ANY change

`alembic` always uses `backend/.env` → `DATABASE_URL` (or the `DATABASE_URL`
you exported in the current shell). Before applying anything on a real host:

```powershell
python -m alembic current          # shows WHERE and WHAT revision you are at
```

If you cannot state with certainty which database a command would modify —
do not run it. Reread §3 and use an isolated DB first.

## 5. Apply a migration deliberately (production sequence)

1. **Back up + verify recovery**: take a Supabase backup/PITR snapshot and
   confirm a restore path exists. Without a verified backup, do not proceed.
2. Review the commit: revision id, parent, §3-validated upgrade, §6-understood
   downgrade.
3. Apply from an operator shell, pinned to the reviewed code:

```powershell
git checkout <reviewed-commit-sha>   # backend code that matches the migration
cd backend
# Explicit target by shell export only — keep the real .env untouched
$env:DATABASE_URL = "<production-asyncpg-url-with-placeholder-credentials>"
python -m alembic upgrade c3a9e21f7b40     # pin the revision; avoid blind `head` until you have re-run step 1
Remove-Item Env:DATABASE_URL
```

4. **Only then** deploy the application (the deploy workflow now runs its
   migrations with `docker compose run --rm backend alembic upgrade head`
   *before* `docker compose up -d`).

## 6. Downgrade reality-check

A `downgrade()` function is not automatically safe. For this migration:

- `c3a9e21f7b40` downgrade **drops `audit_logs` and `announcements` with all
  rows** — permanently discarding the accountability trail and broadcast
  history. It also removes suspension metadata. Treat downgrade as an
  emergency schema-exit, and pair it with an explicit data-export step first.
- `d4e5f6a7b8c9_004` downgrade removes `token_version`/`deleted_at` and all
  `active_sessions` revocation columns — sessions stop being revocable.
- The append-only trigger (`trg_audit_logs_append_only` /
  `prevent_audit_log_mutation`) protects against row UPDATE/DELETE by the
  application and non-superuser roles. **Limits:** the table owner can still
  `DROP TRIGGER`, and row-level triggers do not fire on `TRUNCATE`. This is a
  strong application-level guarantee, not a defense against a database
  superuser. State that honestly in any threat-model discussion.

## 7. Handle a failed migration

The pending `upgrade` run executes inside one transaction (PostgreSQL DDL is
transactional): a failure mid-chain rolls back the *entire* run, including the
`alembic_version` stamp of earlier revisions in the same run. That is exactly
what the production `trader_bids` failure did — 001 and 002 both rolled back,
leaving the stamp clean for a retry. If anything was added in an earlier,
already-committed run, it stays. If a
migration fails mid-chain:

1. `python -m alembic current` — record the revision actually reached.
2. Investigate on an isolated copy first; never "fix forward" blind on prod.
3. If a revision must be re-run after schema surgery, fix the underlying
   conflict in a NEW revision rather than hand-editing applied revisions.
4. Do not delete rows out of `alembic_version` directly; use
   `python -m alembic stamp <rev>` after verifying the real schema state.

### Stamp/schema desync

A database whose `alembic_version` row and real tables disagree (for example:
stamped at a revision without its statements having executed). Diagnose with
`python -m alembic current` (read-only), then:

1. **stamp below head, tables missing** — just `python -m alembic upgrade
   head`. Every pending revision opens with
   `app/migration_guards.self_heal_baseline()`, which builds ANY missing
   tables (full model structure, dependency-ordered) before the revision's
   own statements, so the chain heals itself.
2. **stamp AT head, tables missing** — one-time repair touching only the
   `alembic_version` row: `python -m alembic stamp base`, then
   `python -m alembic upgrade head` (the full guarded chain replays; the
   baseline creates the schema, the revisions guard-skip).

Never `DROP`/hand-delete versions from `alembic_version` directly; lex the
stamp path above instead.

## 8. Tests that enforce startup safety

`backend/tests/test_startup_safety.py` verifies, offline and without any DB:

- importing the app runs no Alembic invocation;
- the lifespan with no opt-in (and even `DEBUG=true`) invokes nothing;
- opt-in runs exactly one `alembic upgrade head` with the pinned argv/cwd;
- opt-in failure raises and stops startup instead of logging a warning;
- an unrecognised boolean value fails fast rather than guessing.

Run them with:

```powershell
venv\Scripts\python.exe -m pytest tests/test_startup_safety.py -v
```
