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

Alembic executes each pending revision exactly once, so the 001 baseline only
bootstraps databases that were never stamped. A database that reaches a later
revision WITHOUT the baseline having executed — for example a database stamped
at 001 by stamp surgery, or an earlier partial flow — would otherwise hit
"relation does not exist" inside the guarded ALTERs. Every incremental
revision therefore opens with :func:`self_heal_baseline`, which re-asserts the
model schema in place before its own statements run.
"""

import logging

import sqlalchemy as sa

from alembic import op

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


def ensure_postgis_extension() -> bool:
    """Ensure the PostGIS extension is enabled before any geography column exists.

    ``traders.location`` is a ``geography(POINT, 4326)`` column (GeoAlchemy2),
    and PostGIS's SQL functions are used for the proximity queries. ``geography``
    is a PostGIS type, so a database without the extension cannot even create
    that column: PostgreSQL fails with
    ``UndefinedObjectError: type "geography" does not exist``.

    Nothing in the application created the extension, so the database had to
    have it pre-installed by whoever provisioned it (production's managed
    PostgreSQL does). A freshly created CI database does not, which is why the
    schema baseline failed there.

    The extension is enabled HERE, in the migration chain, rather than relying
    on the database image's own init scripts: the chain then works on any
    PostgreSQL that has the extension *available*, regardless of how the
    database was created.

    ``CREATE EXTENSION IF NOT EXISTS`` is idempotent, so on a database that
    already has PostGIS (production) this changes nothing.

    Creating an extension requires privileges the application's own role may
    not have. That is fine: the guard only has to act where the extension is
    genuinely missing, and a database that already has PostGIS (production)
    never reaches the DDL at all — it is only inspected. A privilege failure
    is therefore reported and tolerated rather than raised; the schema
    baseline that follows fails loudly anyway if the type really is
    unavailable.
    """
    bind = _bind()

    already_installed = bind.execute(
        sa.text("SELECT 1 FROM pg_extension WHERE extname = 'postgis'")
    ).scalar()
    if already_installed:
        logger.info("postgis extension is already enabled — skipping")
        return False

    try:
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    except Exception as exc:  # noqa: BLE001 — see docstring.
        logger.warning(
            "could not enable the postgis extension (%s); continuing — if the "
            "geography type is genuinely unavailable the schema baseline will "
            "fail with a clear error",
            exc,
        )
        return False

    logger.info("postgis extension is enabled")
    return True


def ensure_supabase_roles() -> bool:
    """Create the ``anon`` and ``authenticated`` roles when they are missing.

    Supabase provisions these two roles on every project: ``anon`` for
    unauthenticated API traffic and ``authenticated`` for a signed-in
    session. The migration chain's privilege statements name them
    directly::

        REVOKE ALL ON TABLE public.app_reviews FROM anon, authenticated

    On a database that is not a Supabase project those roles do not exist,
    and PostgreSQL refuses the statement with
    ``UndefinedObjectError: role "anon" does not exist``. That is not a
    cosmetic difference: the failing statement aborts the whole
    transaction, so the revision never completes, the application never
    finishes startup, and in CI the backend never becomes healthy.

    Creating the roles makes a plain PostgreSQL database behave like the
    production one, so the same privilege statements run everywhere and
    the chain cannot drift between environments.

    ``CREATE ROLE`` needs CREATEROLE, which the application's own role may
    not have. That is fine here: on a database that already has the roles
    (production) nothing is executed at all, and a privilege failure is
    reported and tolerated rather than raised — the privilege statement
    that follows fails loudly anyway if the roles are genuinely unusable.
    """
    bind = _bind()

    try:
        present = set(
            bind.execute(
                sa.text(
                    "SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')"
                )
            ).scalars()
        )
    except Exception as exc:  # noqa: BLE001 — see docstring.
        logger.warning("could not inspect the postgres roles (%s); continuing", exc)
        return False

    missing = [name for name in ("anon", "authenticated") if name not in present]
    if not missing:
        logger.info("the anon and authenticated roles already exist - skipping")
        return False

    created: list[str] = []
    for name in missing:
        try:
            op.execute(
                f"CREATE ROLE {name} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE"
            )
            created.append(name)
        except Exception as exc:  # noqa: BLE001 — a privilege failure is
            # reported and tolerated; the statements that name the role
            # fail loudly if the role really is unusable.
            logger.warning("could not create the %s role (%s); continuing", name, exc)

    if created:
        logger.info("created the postgres roles: %s", ", ".join(created))
    return bool(created)


def self_heal_baseline() -> None:
    """Re-assert the model schema baseline in place (idempotent).

    ``Base.metadata.create_all`` builds every table the models describe that
    the database does not yet have — complete with columns, defaults,
    constraints and indexes, in FK-dependency order — and leaves existing
    tables and every row inside them untouched. It never ALTERs or drops.

    Called at the top of each incremental revision, this makes the whole
    chain self-sufficient on any stamped state: a database recorded at, say,
    8d0af3ac3a79 with no tables gets the full model schema before the first
    guarded ALTER runs, and an up-to-date database spends a few existence
    checks and changes nothing.

    PostGIS is enabled first: the model schema declares a ``geography``
    column, which cannot be created on a database where the extension is
    missing. The Supabase roles ``anon`` and ``authenticated`` are created
    next, because the privilege statements further down the chain name them
    and a missing role aborts the whole revision.
    """
    bind = _bind()
    import app.models  # noqa: F401  # registers every model on Base.metadata
    from app.core.database import Base

    ensure_postgis_extension()
    ensure_supabase_roles()
    Base.metadata.create_all(bind=bind)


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
    bind = _bind()
    if not sa.inspect(bind).has_table(table):
        # alembic's inspector would quietly report zero columns for a missing
        # table and op.add_column would fail deep inside asyncpg with a
        # bare "relation does not exist". The incremental revisions all call
        # self_heal_baseline() first, so reaching this point means the
        # database drifted from every supported state — say so exactly.
        raise RuntimeError(
            f"table {table!r} does not exist; the model baseline "
            "(self_heal_baseline) must run before adding columns. This "
            "indicates database drift outside the guarded chain."
        )
    existing = {c["name"] for c in sa.inspect(bind).get_columns(table)}
    if column.name in existing:
        logger.info("column %s.%s already exists — skipping", table, column.name)
        return False
    op.add_column(table, column)
    return True


def _index_column(spec):
    """Render one index column specification for ``CREATE INDEX``.

    A plain identifier is a column name and is rendered as such. Anything
    else is a SQL fragment — ``"created_at DESC"`` — and must be rendered
    VERBATIM. A bare string would be quoted as an identifier instead
    (``CREATE INDEX ... ON t ("created_at DESC")``), which PostgreSQL
    rejects with ``column "created_at DESC" does not exist``.

    That failure only appears on a database where the index does not exist
    yet, so a database that already carries the index never noticed.
    """
    if isinstance(spec, str) and not spec.isidentifier():
        return sa.text(spec)
    return spec


def ensure_index(table: str, name: str, columns, unique: bool = False) -> bool:
    """Create the named index unless an index of that name already exists."""
    existing = {i["name"] for i in sa.inspect(_bind()).get_indexes(table)}
    if name in existing:
        logger.info("index %s already exists — skipping", name)
        return False
    op.create_index(name, table, [_index_column(c) for c in columns], unique=unique)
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
    op.create_foreign_key(
        name, table, ref_table, local_cols, ref_cols, ondelete=ondelete
    )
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
