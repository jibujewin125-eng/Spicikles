# PAYMENT_GATE_REMOVED — Payments router removed on 2026-07-24
# This file previously handled:
# 1. POST /payments/subscription/create — Razorpay subscription creation
# 2. POST /payments/webhook — Razorpay webhook for subscription lifecycle events
#
# To reinstate payments:
# 1. Restore the full payments.py with Razorpay integration
# 2. Add `_fastapi_app.include_router(payments.router)` in main.py
# 3. Set these env vars in backend/.env:
#    RAZORPAY_KEY_ID=<your_key_id>
#    RAZORPAY_KEY_SECRET=<your_key_secret>
#    RAZORPAY_WEBHOOK_SECRET=<your_webhook_secret>
#    RAZORPAY_PREMIUM_PLAN_ID=<your_plan_id>
# 4. Restore SubscriptionEvent model in models/__init__.py
# 5. Restore tier/tokens_remaining/token_version columns on User model
# 6. Restore token_guard.py middleware
# 7. Restore UpgradeModal.tsx in frontend
