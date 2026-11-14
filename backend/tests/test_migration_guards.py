"""app.migration_guards unit tests.

The guards' inspection logic is dialect-neutral, so it is exercised here on an
in-memory SQLite database with small dedicated tables — deliberately NOT the
app models, whose JSONB columns do not compile on SQLite.

SQLite also cannot ALTER TABLE ADD CONSTRAINT or ADD FOREIGN KEY, so:

* ``ensure_column`` (True-add and False-skip) and ``ensure_index`` are fully
  round-tripped;
* the constraint helpers are tested along their skip path, with the named
  constraint pre-declared in the table definition, exactly like a database
  this migration would find already up to date;
* the PostgreSQL-only paths (constraint ADD, ``ensure_trigger``'s
  ``pg_trigger`` lookup, ``ensure_table``'s model-driven creation) are
  exercised by the disposable-database full-chain run documented in
  ``docs/MIGRATION_RUNBOOK.md``, section 3.
"""

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

from app import migration_guards as mg

GUARDS_METADATA = sa.MetaData()

sa.Table(
    "guard_items",
    GUARDS_METADATA,
    sa.Column("id", sa.Integer(), primary_key=True),
    sa.Column("name", sa.String(60), nullable=False),
    sa.Column("amount", sa.Integer(), nullable=True),
    sa.UniqueConstraint("name", name="uq_guard_items_name"),
    sa.CheckConstraint("amount >= 0", name="ck_guard_items_amount"),
)

sa.Table(
    "guard_child",
    GUARDS_METADATA,
    sa.Column("id", sa.Integer(), primary_key=True),
    # Unnamed foreign key — exactly the shape create_all builds from models.
    sa.Column("item_id", sa.Integer(), sa.ForeignKey("guard_items.id")),
)


@pytest.fixture()
def ops():
    engine = sa.create_engine("sqlite://")
    GUARDS_METADATA.create_all(engine)
    with engine.connect() as connection:
        context = MigrationContext.configure(connection)
        with Operations.context(context):
            yield connection
    engine.dispose()


def test_ensure_column_adds_once_then_skips(ops):
    assert (
        mg.ensure_column("guard_items", sa.Column("note", sa.String(30), nullable=True))
        is True
    )
    columns = {c["name"] for c in sa.inspect(ops).get_columns("guard_items")}
    assert "note" in columns

    # A second run must see the column and emit nothing.
    assert (
        mg.ensure_column("guard_items", sa.Column("note", sa.String(30), nullable=True))
        is False
    )


def test_ensure_column_skips_a_column_the_table_already_has(ops):
    assert (
        mg.ensure_column(
            "guard_items", sa.Column("name", sa.String(60), nullable=False)
        )
        is False
    )


def test_ensure_index_adds_once_then_skips(ops):
    assert mg.ensure_index("guard_items", "ix_guard_items_name", ["name"]) is True
    indexes = {i["name"] for i in sa.inspect(ops).get_indexes("guard_items")}
    assert "ix_guard_items_name" in indexes

    assert mg.ensure_index("guard_items", "ix_guard_items_name", ["name"]) is False


def test_ensure_unique_constraint_skips_when_it_exists(ops):
    again = mg.ensure_unique_constraint("guard_items", "uq_guard_items_name", ["name"])
    assert again is False


def test_ensure_check_constraint_skips_when_it_exists(ops):
    again = mg.ensure_check_constraint(
        "guard_items", "ck_guard_items_amount", "amount >= 0"
    )
    assert again is False


def test_ensure_foreign_key_matches_an_unnamed_fk_structurally(ops):
    # The unnamed {item_id -> guard_items.id} foreign key must satisfy a
    # structural match, so the helper reports "nothing to do" without ever
    # reaching the ALTER that SQLite could not perform anyway.
    result = mg.ensure_foreign_key(
        "guard_child", None, ["item_id"], "guard_items", ["id"]
    )
    assert result is False


def test_ensure_foreign_key_detects_a_naming_collision():
    # A declared name that already exists on the table but refers to a
    # different table is a collision: skipping would leave the real FK
    # missing, adding would fail on the duplicate name.
    inspected = {
        "name": "fk_users_suspended_by_users",
        "referred_table": "other_table",
        "constrained_columns": ["suspended_by"],
    }
    with pytest.raises(RuntimeError, match="collision"):
        assert mg._fk_matches(
            inspected, "fk_users_suspended_by_users", ["suspended_by"], "users"
        )


def test_ensure_table_skips_existing_table(ops):
    # The database really has the table, so no model lookup is ever reached.
    assert mg.ensure_table("guard_items") is False


def test_ensure_table_refuses_a_table_the_models_do_not_define(ops):
    with pytest.raises(RuntimeError, match="blind"):
        mg.ensure_table("not_defined_anywhere_xyzzy")


def test_fk_matching_by_declared_name():
    named = {
        "name": "fk_users_suspended_by_users",
        "referred_table": "users",
        "constrained_columns": ["suspended_by"],
    }
    assert mg._fk_matches(
        named, "fk_users_suspended_by_users", ["suspended_by"], "users"
    )

    # An explicitly named foreign key with the same columns and referent is a
    # functional twin even under a different identifier: skipping beats
    # stacking a duplicate constraint that does the same thing. The guard's
    # declared name only decides collision detection, not twin-hunting.
    assert mg._fk_matches(named, "another_name", ["suspended_by"], "users")

    # A dropped-in-by-create_all foreign key under Postgres' auto naming
    # ("users_suspended_by_fkey") is a functional twin of the guarded one and
    # must satisfy the match, or a redundant second constraint would be added.
    auto_named = {
        "name": "users_suspended_by_fkey",
        "referred_table": "users",
        "constrained_columns": ["suspended_by"],
    }
    assert mg._fk_matches(
        auto_named, "fk_users_suspended_by_users", ["suspended_by"], "users"
    )

    # A structural match for an unnamed foreign key (the create_all shape).
    unnamed = {
        "name": None,
        "referred_table": "guard_items",
        "constrained_columns": ["item_id"],
    }
    assert mg._fk_matches(unnamed, None, ["item_id"], "guard_items")

    # An unnamed foreign key pointing elsewhere is never a structural match.
    assert not mg._fk_matches(unnamed, None, ["id"], "users")
