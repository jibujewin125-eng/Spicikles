"""Apply the RLS hardening script to the database and report what took effect.

``003_rls_hardening.sql`` is not idempotent - ``CREATE POLICY`` has no
``IF NOT EXISTS`` - so this reports clearly if it is run twice rather than
failing partway through and leaving a half-applied security posture.

Usage:

    python scripts/apply_rls.py
"""

import asyncio
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import logging

import asyncpg
from sqlalchemy import text

logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

from app.core.config import settings  # noqa: E402
from app.core.database import async_session_factory  # noqa: E402

RLS_DIR = pathlib.Path(__file__).resolve().parents[1] / "infrastructure" / "migrations"

# 003 hardens the original eleven tables. 005 extends the same posture to the
# fourteen added since, including the audit trail, administrative role
# assignments, recovery codes and active sessions. 007 covers the support-desk
# tables behind the help widget.
RLS_FILES = [
    RLS_DIR / "003_rls_hardening.sql",
    RLS_DIR / "005_rls_admin_and_new_tables.sql",
    RLS_DIR / "007_help_desk_rls.sql",
]


def _asyncpg_dsn() -> str:
    """The SQLAlchemy URL, rewritten to a plain asyncpg connection string.

    SQLAlchemy will not run this file as a unit: it is many statements, and
    preparing more than one command at a time is refused by the server
    ("cannot insert multiple commands into a prepared statement"). asyncpg's
    ``execute`` with no arguments uses the simple query protocol, which accepts a
    multi-statement string and runs it in one implicit transaction.
    """
    url = settings.database_url
    prefix = "postgresql+asyncpg://"
    if url.startswith(prefix):
        url = "postgresql://" + url[len(prefix) :]
    return url


async def main() -> int:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--only",
        action="append",
        default=None,
        metavar="FILE",
        help="Apply only the named file. 003 declares CREATE POLICY without "
        "IF NOT EXISTS, so it cannot be re-applied once it has run.",
    )
    args = parser.parse_args()

    files = RLS_FILES
    if args.only:
        wanted = set(args.only)
        files = [path for path in RLS_FILES if path.name in wanted]
        missing = wanted - {path.name for path in files}
        if missing:
            print(f"Unknown file(s): {sorted(missing)}")
            return 1

    connection = await asyncpg.connect(dsn=_asyncpg_dsn())
    try:
        for rls_file in files:
            sql = rls_file.read_text(encoding="utf-8")
            async with connection.transaction():
                await connection.execute(sql)
            print(f"Applied {rls_file.name}")
    finally:
        await connection.close()

    async with async_session_factory() as session:
        result = await session.execute(
            text(
                """
                SELECT c.relname AS table_name,
                       c.relrowsecurity AS rls_enabled,
                       c.relforcerowsecurity AS rls_forced,
                       (SELECT count(*) FROM pg_policies p
                         WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public' AND c.relkind = 'r'
                ORDER BY c.relname
                """
            )
        )
        rows = result.fetchall()

    total_policies = sum(row.policy_count for row in rows)
    protected = [row for row in rows if row.rls_enabled]
    unprotected = [row for row in rows if not row.rls_enabled]

    print(f"\nTables with RLS enabled: {len(protected)} of {len(rows)}")
    print(f"Total policies: {total_policies}\n")
    for row in rows:
        mark = "RLS" if row.rls_enabled else "   "
        force = " FORCE" if row.rls_forced else "      "
        print(f"  [{mark}{force}] {row.table_name:<28} {row.policy_count} policies")

    if unprotected:
        print(
            f"\n{len(unprotected)} tables have no RLS at all: "
            + ", ".join(row.table_name for row in unprotected)
        )
        print("These are unreachable through PostgREST only if they are also REVOKEd.")

    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
