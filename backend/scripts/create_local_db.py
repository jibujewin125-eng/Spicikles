"""Create the local development database if it does not already exist.

The PostgreSQL build used for local development ships server binaries only, so
there is no `createdb` client to call. This reaches the cluster over asyncpg,
which the application already depends on.

Run from the ``backend`` directory:

    python scripts/create_local_db.py
"""

import asyncio
import os
import sys

import asyncpg

HOST = os.getenv("LOCAL_PG_HOST", "127.0.0.1")
PORT = int(os.getenv("LOCAL_PG_PORT", "5432"))
USER = os.getenv("LOCAL_PG_USER", "postgres")
PASSWORD = os.getenv("LOCAL_PG_PASSWORD") or None
DATABASE = os.getenv("LOCAL_PG_DATABASE", "spicikles")


async def main() -> int:
    try:
        conn = await asyncpg.connect(
            host=HOST, port=PORT, user=USER, password=PASSWORD, database="postgres"
        )
    except OSError as exc:
        print(f"Cannot reach PostgreSQL at {HOST}:{PORT} - {exc}")
        print("Start it first, then re-run this script.")
        return 1

    try:
        exists = await conn.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1", DATABASE
        )
        if exists:
            print(f"Database '{DATABASE}' already exists.")
        else:
            # CREATE DATABASE cannot be parameterised, so the identifier is
            # quoted rather than bound. The name comes from an env var, not from
            # user input, and is restricted to a safe pattern below.
            safe = DATABASE.replace('"', "")
            if safe != DATABASE or not safe.replace("_", "").isalnum():
                print(f"Refusing unsafe database name: {DATABASE!r}")
                return 1
            await conn.execute(f'CREATE DATABASE "{safe}"')
            print(f"Created database '{safe}'.")

        version = await conn.fetchval("SELECT version()")
        print(f"Server: {version.split(',')[0]}")
        return 0
    finally:
        await conn.close()


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
