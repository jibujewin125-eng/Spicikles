// TOKEN_SYSTEM_REMOVED — UpgradeModal component removed.
// Previously showed a premium upsell modal for out-of-tokens and
// called /api/payments/subscription/create with Razorpay integration.
// All payment/token gating has been removed — everything is free.
// To reinstate, restore the original implementation that calls
// /api/payments/subscription/create and opens Razorpay checkout.
