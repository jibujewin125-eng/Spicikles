import asyncio
import logging

logging.basicConfig(level=logging.INFO)


async def run_all():
    from sqlalchemy import select

    from app.core.database import async_session_factory
    from app.models import LiveRate

    # 1. Spices Board (Cardamom)
    print("=== Spices Board (Cardamom) ===")
    try:
        from scrapers.spices_board_scraper import run_spices_board_scrape

        r = await run_spices_board_scrape()
        print(
            f"OK: status={r.get('scrape_status')}, commodities={r.get('commodities_found')}"
        )
    except Exception as e:  # noqa: BLE001 — this is a manual runner: one
        # source failing must not stop the others from being tried.
        print(f"FAIL: {e}")

    # 2. Black Pepper (IPSTA/CML)
    print("\n=== Black Pepper (CML) ===")
    try:
        from app.scrapers.ipsta import IpstaScraper

        s = IpstaScraper()
        async with async_session_factory() as db:
            r = await s.run(db)
        print(f"OK: {r}")
    except Exception as e:  # noqa: BLE001 — this is a manual runner: one
        # source failing must not stop the others from being tried.
        print(f"FAIL: {e}")

    # 3. Turmeric
    print("\n=== Turmeric (CML) ===")
    try:
        from app.scrapers.turmeric_scraper import TurmericScraper

        s = TurmericScraper()
        async with async_session_factory() as db:
            r = await s.run(db)
        print(f"OK: {r}")
    except Exception as e:  # noqa: BLE001 — this is a manual runner: one
        # source failing must not stop the others from being tried.
        print(f"FAIL: {e}")

    # 4. Nutmeg
    print("\n=== Nutmeg (Commodity Online) ===")
    try:
        from app.scrapers.nutmeg_scraper import NutmegScraper

        s = NutmegScraper()
        async with async_session_factory() as db:
            r = await s.run(db)
        print(f"OK: {r}")
    except Exception as e:  # noqa: BLE001 — this is a manual runner: one
        # source failing must not stop the others from being tried.
        print(f"FAIL: {e}")

    # Verify
    print("\n=== Verify DB ===")
    async with async_session_factory() as db:
        result = await db.execute(select(LiveRate))
        rows = result.all()
        for r in rows:
            print(
                f"  {r[0].commodity}: Rs.{r[0].price_per_kg}/kg from {r[0].source} (indicative={r[0].is_indicative})"
            )
        if not rows:
            print("  No rows found")


asyncio.run(run_all())
