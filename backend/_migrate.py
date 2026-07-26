# PAYMENT_GATE_REMOVED — Migration file removed on 2026-07-24
# Previously added token_version column to users table.
# All payment/token columns (tier, tokens_remaining, token_version) have been removed.
# To reinstate, see the migration SQL in models/__init__.py comments.
