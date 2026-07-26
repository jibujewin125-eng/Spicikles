# PAYMENT_GATE_REMOVED — Payment/token gating system removed on 2026-07-24
# All features are currently free. To reinstate payments with token gating:
#
# 1. Restore the deduct_token() function below:
#    async def deduct_token(user_id: uuid.UUID, feature_key: str, db: AsyncSession) -> bool:
#        result = await db.execute(select(User).where(User.id == user_id))
#        user = result.scalar_one_or_none()
#        if not user: return False
#        if user.tier == "premium": return True
#        if user.tokens_remaining <= 0: return False
#        stmt = update(User).where(User.id == user_id, User.tokens_remaining > 0) \
#                           .values(tokens_remaining=User.tokens_remaining - 1)
#        result = await db.execute(stmt)
#        if result.rowcount == 0: return False
#        usage = UserUsageLog(user_id=user_id, feature_key=feature_key, tokens_deducted=1)
#        db.add(usage)
#        redis_conn = await get_redis()
#        if redis_conn: await redis_conn.decr(f"token_balance:{user_id}")
#        return True
#
# 2. Restore the token_gate() dependency factory:
#    def token_gate(feature_key: str):
#        async def gate(current_user=Depends(get_current_user), db=Depends(get_db)):
#            allowed = await deduct_token(current_user.id, feature_key, db)
#            if not allowed: raise HTTPException(status_code=402, detail={
#                "detail": "This feature requires a premium subscription or available tokens.",
#                "code": "TOKEN_EXHAUSTED", "upgrade_required": True, "feature": feature_key,
#            })
#            return current_user
#        return gate
#
# 3. Add tier/tokens_remaining/token_version columns back to User model.
# 4. Add UserUsageLog and SubscriptionEvent models back.
# 5. Restore app/routers/payments.py for Razorpay integration.
# 6. Set RAZORPAY_* env vars in backend/.env.
