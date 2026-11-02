from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

engine = create_async_engine(
    settings.database_url,
    pool_size=10,
    max_overflow=20,
    pool_pre_ping=True,
    echo=settings.debug,
    connect_args={"statement_cache_size": 0},
)

async_session_factory = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    from sqlalchemy import text as _text

    from app.core import rls as _rls

    async with async_session_factory() as session:
        try:
            # F-05: bind the request principal for FORCE RLS policies that
            # read auth.uid() / request.jwt.claims. Runs inside the request
            # transaction so SET LOCAL scopes correctly.
            try:
                stmt, params = _rls.claims_sql(_rls.get_current_user_id())
                await session.execute(_text(stmt), params)
            except Exception:  # noqa: BLE001 — best-effort RLS binding (F-05):
                # a claims helper defect must not 500 every request; the RLS
                # policies still apply, just without the session-bound claims.
                pass
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
