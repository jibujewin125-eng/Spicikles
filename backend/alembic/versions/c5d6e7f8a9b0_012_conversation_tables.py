"""conversation tables and message enhancements

Creates the conversations and conversation_members tables for the messaging
system, plus adds client_message_id, edited_at, deleted_at to messages.

The conversations table uses normalized user ordering (user_one_id < user_two_id)
with a unique constraint to prevent duplicate conversations between the same
two users.

The conversation_members table tracks per-participant read state for unread
counts and read receipts.

Messages gain client_message_id for deduplication, plus edited_at and
deleted_at for future editing/deletion support.
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op
from app.migration_guards import ensure_column, self_heal_baseline

revision: str = "c5d6e7f8a9b0"
down_revision: str = "d4a7e9b2c6f1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    self_heal_baseline()

    # Check if conversations table exists
    conn = op.get_bind()
    result = conn.execute(
        sa.text("""
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = 'conversations'
        """)
    )
    conversations_exists = result.scalar() is not None

    # Check if conversation_members table exists
    result = conn.execute(
        sa.text("""
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = 'conversation_members'
        """)
    )
    conversation_members_exists = result.scalar() is not None

    # ── conversations table ──
    if not conversations_exists:
        op.create_table(
            "conversations",
            sa.Column(
                "id",
                postgresql.UUID(as_uuid=True),
                primary_key=True,
                server_default=sa.text("gen_random_uuid()"),
            ),
            sa.Column(
                "user_one_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "user_two_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.Column(
                "last_message_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("messages.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.UniqueConstraint(
                "user_one_id", "user_two_id", name="uq_conversations_users"
            ),
        )

        op.create_index("ix_conversations_user_one", "conversations", ["user_one_id"])
        op.create_index("ix_conversations_user_two", "conversations", ["user_two_id"])
        op.create_index("ix_conversations_updated", "conversations", ["updated_at"])

    # ── conversation_members table ──
    if not conversation_members_exists:
        op.create_table(
            "conversation_members",
            sa.Column(
                "id",
                postgresql.UUID(as_uuid=True),
                primary_key=True,
                server_default=sa.text("gen_random_uuid()"),
            ),
            sa.Column(
                "conversation_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("conversations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "joined_at",
                sa.DateTime(timezone=True),
                server_default=sa.text("now()"),
                nullable=False,
            ),
            sa.Column(
                "last_read_at",
                sa.DateTime(timezone=True),
                nullable=True,
            ),
            sa.Column(
                "last_read_message_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("messages.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.UniqueConstraint(
                "conversation_id", "user_id", name="uq_conversation_members"
            ),
        )

        op.create_index(
            "ix_conversation_members_conversation",
            "conversation_members",
            ["conversation_id"],
        )
        op.create_index(
            "ix_conversation_members_user", "conversation_members", ["user_id"]
        )

    # Ensure conversation_members.id has a default value
    # (in case the table was created without the default)
    conn = op.get_bind()
    result = conn.execute(
        sa.text("""
            SELECT column_default FROM information_schema.columns 
            WHERE table_name = 'conversation_members' AND column_name = 'id'
        """)
    )
    default_val = result.scalar()
    if not default_val or "gen_random_uuid" not in str(default_val):
        op.execute(
            sa.text(
                "ALTER TABLE conversation_members ALTER COLUMN id SET DEFAULT gen_random_uuid()"
            )
        )

    # ── Message enhancements ──
    # Add missing columns to messages table (they may already exist)
    ensure_column(
        "messages",
        sa.Column(
            "client_message_id",
            sa.String(64),
            nullable=True,
        ),
    )
    ensure_column(
        "messages",
        sa.Column(
            "edited_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )
    ensure_column(
        "messages",
        sa.Column(
            "deleted_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )

    # Unique constraint for deduplication (sender_id + client_message_id)
    # Using a partial index since client_message_id can be null
    conn = op.get_bind()
    result = conn.execute(
        sa.text("""
            SELECT 1 FROM pg_indexes 
            WHERE indexname = 'ix_messages_sender_client_msg'
        """)
    )
    if not result.scalar():
        op.create_index(
            "ix_messages_sender_client_msg",
            "messages",
            ["sender_id", "client_message_id"],
            unique=True,
            postgresql_where=sa.text("client_message_id IS NOT NULL"),
        )

    # Index for message lookups by expression
    result = conn.execute(
        sa.text("""
            SELECT 1 FROM pg_indexes 
            WHERE indexname = 'ix_messages_expression_created'
        """)
    )
    if not result.scalar():
        op.create_index(
            "ix_messages_expression_created",
            "messages",
            ["expression_id", "created_at"],
        )

    # ── Backfill: create conversations from existing bid_expressions ──
    # This is a data migration to populate conversations from existing bid_expressions
    # We do this inline to avoid a separate migration step
    connection = op.get_bind()

    # Check if conversations table already has data
    result = connection.execute(sa.text("SELECT COUNT(*) FROM conversations"))
    conv_count = result.scalar()

    if conv_count == 0:
        # Get all bid_expressions with their participants
        result = connection.execute(
            sa.text("""
                SELECT id, farmer_id, trader_bid_id
                FROM bid_expressions
            """)
        )
        expressions = result.fetchall()

        for expr in expressions:
            expr_id, farmer_id, trader_bid_id = expr

            # Get trader user_id from trader_bid -> trader -> user
            trader_result = connection.execute(
                sa.text("""
                    SELECT t.user_id
                    FROM trader_bids tb
                    JOIN traders t ON tb.trader_id = t.id
                    WHERE tb.id = :bid_id
                """),
                {"bid_id": trader_bid_id},
            )
            trader = trader_result.fetchone()

            if trader:
                trader_user_id = trader[0]
                # Normalize: lower UUID first
                user_one, user_two = sorted([str(farmer_id), str(trader_user_id)])

                # Check if conversation already exists
                existing = connection.execute(
                    sa.text("""
                        SELECT id FROM conversations
                        WHERE user_one_id = :u1 AND user_two_id = :u2
                    """),
                    {"u1": user_one, "u2": user_two},
                ).fetchone()

                if not existing:
                    # Create conversation
                    conv_result = connection.execute(
                        sa.text("""
                            INSERT INTO conversations (user_one_id, user_two_id, created_at, updated_at)
                            VALUES (:u1, :u2, now(), now())
                            RETURNING id
                        """),
                        {"u1": user_one, "u2": user_two},
                    )
                    conversation_id = str(conv_result.scalar())

                    # Add conversation members with explicit UUID generation
                    connection.execute(
                        sa.text("""
                            INSERT INTO conversation_members (id, conversation_id, user_id, joined_at)
                            VALUES (gen_random_uuid(), :conv_id, :u1, now()), (gen_random_uuid(), :conv_id, :u2, now())
                        """),
                        {"conv_id": conversation_id, "u1": user_one, "u2": user_two},
                    )


def downgrade() -> None:
    # Drop indexes (only if they exist)
    op.drop_index(
        "ix_messages_expression_created", table_name="messages", if_exists=True
    )
    op.drop_index(
        "ix_messages_sender_client_msg", table_name="messages", if_exists=True
    )
    op.drop_index(
        "ix_conversation_members_user",
        table_name="conversation_members",
        if_exists=True,
    )
    op.drop_index(
        "ix_conversation_members_conversation",
        table_name="conversation_members",
        if_exists=True,
    )
    op.drop_index(
        "ix_conversations_updated", table_name="conversations", if_exists=True
    )
    op.drop_index(
        "ix_conversations_user_two", table_name="conversations", if_exists=True
    )
    op.drop_index(
        "ix_conversations_user_one", table_name="conversations", if_exists=True
    )

    # Drop columns from messages
    op.drop_column("messages", "deleted_at")
    op.drop_column("messages", "edited_at")
    op.drop_column("messages", "client_message_id")

    # Drop tables
    op.drop_table("conversation_members")
    op.drop_table("conversations")
