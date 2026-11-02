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

Known limitation (documented, accepted): `alembic/versions/8d0af3ac3a79_001_initial_schema.py`
is a stamp-only no-op — the base tables were created by `Base.metadata.create_all`,
not by migrations. A chain `upgrade` from an empty database therefore fails at
revision 002. To validate migration **003 (`c3a9e21f7b40`)** — the currently
pending administrative migration — reconstruct a close approximation of the
002-state schema, then run exactly that one revision:

```powershell
# 1. Point the environment at the disposable database for THIS shell only
$env:DATABASE_URL = "postgresql+asyncpg://postgres:local_only_test_password@localhost:5433/spicikles_test"

# 2. Build the model schema (models describe the full current schema)
python scripts/create_local_schema.py

# 3. Drop exactly the objects revision 003 adds, i.e. simulate the schema as it
#    was at 002. (Drop the listing/counted objects of the pending migration —
#    the eight tables below, the users suspension columns, the traders
#    verification columns, and the audit trigger/function.)
psql "postgresql://postgres:local_only_test_password@localhost:5433/spicikles_test" -c "DROP TABLE IF EXISTS announcements, report_notes, content_reports, emergency_controls, feature_flags, platform_settings, audit_logs, admin_assignments CASCADE; ALTER TABLE users DROP COLUMN IF EXISTS suspended_at, DROP COLUMN IF EXISTS suspension_reason, DROP COLUMN IF EXISTS suspension_expires_at, DROP COLUMN IF EXISTS suspended_by; ALTER TABLE traders DROP COLUMN IF EXISTS verification_status, DROP COLUMN IF EXISTS verification_note, DROP COLUMN IF EXISTS verified_at, DROP COLUMN IF EXISTS verified_by;"

# 4. Stamp 002 and run ONLY 003
python -m alembic stamp b7c1f4a92d10
python -m alembic upgrade c3a9e21f7b40

# 5. Verify visually: eight tables present, seeds present, backfill applied
psql "postgresql://postgres:local_only_test_password@localhost:5433/spicikles_test" -c "\dt"  # or information_schema query

# 6. Validate the downgrade path on the disposable DB (expect data loss — see §6)
python -m alembic downgrade b7c1f4a92d10

# 7. Re-run the upgrade once more to confirm reversibility of the mechanics
python -m alembic upgrade c3a9e21f7b40

# 8. Forget the override so later commands cannot hit the test DB by accident
Remove-Item Env:DATABASE_URL
```

Validating revisions 004–007 with the current migration set requires a true
baseline migration (base tables under Alembic). That is a known open gap; see
the release report's "unresolved gaps" section.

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

Each Alembic migration runs inside one transaction (PostgreSQL DDL is
transactional); a failure rolls back the statements of *that* revision. If a
migration fails mid-chain:

1. `python -m alembic current` — record the revision actually reached.
2. Investigate on an isolated copy first; never "fix forward" blind on prod.
3. If a revision must be re-run after schema surgery, fix the underlying
   conflict in a NEW revision rather than hand-editing applied revisions.
4. Do not delete rows out of `alembic_version` directly; use
   `python -m alembic stamp <rev>` after verifying the real schema state.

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
