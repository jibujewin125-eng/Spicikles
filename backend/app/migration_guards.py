"""Idempotent guards for Alembic migrations.

Why this exists
---------------
``alembic/versions/8d0af3ac3a79_001_initial_schema.py`` builds the whole schema
from the SQLAlchemy models (``Base.metadata.create_all``). Every incremental
migration then describes schema changes the models ALSO describe, so when the
chain runs against a freshly bootstrapped database each later step would fail
with "duplicate column / table / index / constraint".

These guards make every schema op conditional: on any database state (empty,
legacy, partial, or up to date) a migration performs only the work that is
actually missing. The chain is therefore safe to run repeatedly, safe to run on
a data-bearing database, and self-heals inconsistencies such as the production
startup failure ``relation "trader_bids" does not exist``.

Every helper is model-driven or name-checked; nothing is created blindly.

Offline mode (``alembic upgrade --sql``) only renders DDL as text and has no
live connection to inspect, so the guards refuse it with an explicit error;
the documented workflows (``RUN_MIGRATIONS_ON_STARTUP`` and
``python -m alembic upgrade head``) always run online.
"""

import logging

from alembic import op
import sqlalchemy as sa

logger = logging.getLogger("alembic.migration_guards")


def _bind():
    if _is_offline():
        raise RuntimeError(
            "app.migration_guards needs a live connection to inspect the "
            "database. Run the migration online (RUN_MIGRATIONS_ON_STARTUP "
            "or `python -m alembic upgrade head`); offline (`--sql`) "
            "rendering is not supported by the guarded chain."
        )
    return op.get_bind()


def _is_offline() -> bool:
    try:
        from alembic import context

        return context.is_offline_mode()
    except NameError:
        # The Alembic proxy is only established inside a real migration run;
        # anywhere else (unit tests, bare Operations contexts) the chain runs
        # online, so the offline refusal does not apply.
        return False


def ensure_table(name: str) -> bool:
    """Create ``name`` from the SQLAlchemy metadata if it is absent.

    Model-driven: the table definition comes from ``app.models`` (including its
    columns, defaults, indexes and foreign keys), never from hand-written SQL.
    A missing model definition is an error rather than an invitation to invent
    structure, per the "no blind empty tables" contract.
    """
    bind = _bind()
    if sa.inspect(bind).has_table(name):
        logger.info("table %s already exists — skipping create", name)
        return False
    # Defensive: metadata is populated only once app.models has been imported.
    # env.py does this, but the guard must not depend on that import ordering.
    import app.models  # noqa: F401
    from app.core.database import Base

    table = Base.metadata.tables.get(name)
    if table is None:
        raise RuntimeError(
            f"Table {name!r} is not defined in app.models; refusing to create "
            "a blind structure. Add the model first."
        )
    table.create(bind)
    logger.info("created table %s from model metadata", name)
    return True


def ensure_column(table: str, column: sa.Column) -> bool:
    """Add ``column`` to ``table`` unless the database already has it."""
    existing = {c["name"] for c in sa.inspect(_bind()).get_columns(table)}
    if column.name in existing:
        logger.info("column %s.%s already exists — skipping", table, column.name)
        return False
    op.add_column(table, column)
    return True


def ensure_index(table: str, name: str, columns, unique: bool = False) -> bool:
    """Create the named index unless an index of that name already exists."""
    existing = {i["name"] for i in sa.inspect(_bind()).get_indexes(table)}
    if name in existing:
        logger.info("index %s already exists — skipping", name)
        return False
    op.create_index(name, table, columns, unique=unique)
    return True


def ensure_unique_constraint(table: str, name: str, columns) -> bool:
    """Create the named UNIQUE constraint unless it already exists."""
    constrained = [c["name"] for c in sa.inspect(_bind()).get_unique_constraints(table)]
    if name in constrained:
        logger.info("unique constraint %s already exists — skipping", name)
        return False
    op.create_unique_constraint(name, table, columns)
    return True


def ensure_check_constraint(table: str, name: str, expression: str) -> bool:
    """Create the named CHECK constraint unless it already exists."""
    constrained = [c["name"] for c in sa.inspect(_bind()).get_check_constraints(table)]
    if name in constrained:
        logger.info("check constraint %s already exists — skipping", name)
        return False
    op.create_check_constraint(name, table, expression)
    return True


def _fk_matches(fk: dict, name: str | None, local_cols, ref_table: str) -> bool:
    """Compare one inspected foreign key against the one we want.

    Declared-name first: our name already on the table is a match when the
    referent agrees, a collision (raised loudly) when a same-named key points
    elsewhere. Postgres auto-names constraints it builds from models (e.g.
    ``users_suspended_by_fkey``), so an equivalent key under a different name
    still counts: re-adding it would only duplicate the enforcement.
    Unnamed foreign keys — the model/create_all shape — are matched purely
    structurally by column set and referred table.
    """
    fk_name = fk.get("name")
    referred = fk.get("referred_table")
    if name and fk_name == name:
        if referred != ref_table:
            raise RuntimeError(
                f"foreign key {name!r} already exists on this table but refers "
                f"to {referred!r} instead of {ref_table!r}; resolve the "
                "collision manually before migrating."
            )
        return True
    if referred != ref_table:
        return False
    return sorted(fk.get("constrained_columns") or []) == sorted(local_cols)


def ensure_foreign_key(
    table: str,
    name: str | None,
    local_cols,
    ref_table: str,
    ref_cols,
    ondelete: str | None = None,
) -> bool:
    """Create the named foreign key unless an equivalent one already exists."""
    fks = sa.inspect(_bind()).get_foreign_keys(table)
    if any(_fk_matches(fk, name, local_cols, ref_table) for fk in fks):
        logger.info("foreign key %s already exists — skipping", name)
        return False
    op.create_foreign_key(name, table, ref_table, local_cols, ref_cols, ondelete=ondelete)
    return True


def ensure_trigger(trigger_name: str, qualified_table: str, create_sql: str) -> bool:
    """Install a trigger idempotently.

    PostgreSQL has no ``CREATE TRIGGER IF NOT EXISTS``, so the trigger is
    dropped first only when it is actually absent. ``create_sql`` must be the
    complete ``CREATE TRIGGER ...`` statement.
    """
    bind = _bind()
    # to_regclass() returns NULL for a missing table, which makes the equality
    # NULL as well, so the row is filtered out and the caller's CREATE TRIGGER
    # fails loudly on the missing table — the desired behaviour.
    existing = bind.execute(
        sa.text(
            "SELECT 1 FROM pg_trigger WHERE tgname = :name "
            "AND tgrelid = to_regclass(:table)"
        ),
        {"name": trigger_name, "table": qualified_table},
    ).first()
    if existing:
        logger.info("trigger %s already exists — skipping", trigger_name)
        return False
    bind.execute(sa.text(create_sql))
    logger.info("created trigger %s", trigger_name)
    return True
