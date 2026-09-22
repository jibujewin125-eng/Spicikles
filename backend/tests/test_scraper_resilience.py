"""Tests for scraper resilience: circuit breaker, health tracking, stale data detection."""
import pytest
from unittest.mock import AsyncMock, patch
from datetime import datetime, timedelta, timezone

from app.services.scraper_service import (
    CircuitBreaker,
    CircuitState,
    get_circuit_breaker,
    get_scraper_health,
    record_scrape_result,
    scrape_with_retry,
    check_data_freshness,
    get_all_scrapers_health,
)


class TestCircuitBreaker:
    def test_starts_closed(self):
        cb = CircuitBreaker()
        assert cb.state == CircuitState.CLOSED
        assert cb.allow_request() is True

    def test_opens_after_threshold_failures(self):
        cb = CircuitBreaker(failure_threshold=3)
        for _ in range(3):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN
        assert cb.allow_request() is False

    def test_transitions_to_half_open_after_timeout(self):
        cb = CircuitBreaker(failure_threshold=2, reset_timeout=0.1)
        cb.record_failure()
        cb.record_failure()
        assert cb.state == CircuitState.OPEN
        import time
        time.sleep(0.15)
        assert cb.state == CircuitState.HALF_OPEN
        assert cb.allow_request() is True

    def test_closes_on_success_in_half_open(self):
        cb = CircuitBreaker(failure_threshold=2, reset_timeout=0.1)
        cb.record_failure()
        cb.record_failure()
        import time
        time.sleep(0.15)
        assert cb.state == CircuitState.HALF_OPEN
        cb.record_success()
        assert cb.state == CircuitState.CLOSED

    def test_reopens_on_failure_in_half_open(self):
        cb = CircuitBreaker(failure_threshold=2, reset_timeout=0.1)
        cb.record_failure()
        cb.record_failure()
        import time
        time.sleep(0.15)
        assert cb.state == CircuitState.HALF_OPEN
        cb.record_failure()
        assert cb.state == CircuitState.OPEN

    def test_success_reduces_failure_count(self):
        cb = CircuitBreaker(failure_threshold=5)
        for _ in range(3):
            cb.record_failure()
        cb.record_success()
        assert cb._failure_count == 2

    def test_to_dict(self):
        cb = CircuitBreaker(failure_threshold=5, reset_timeout=300)
        d = cb.to_dict()
        assert d["state"] == "closed"
        assert d["failure_threshold"] == 5
        assert d["reset_timeout"] == 300

    def test_reset(self):
        cb = CircuitBreaker(failure_threshold=2)
        cb.record_failure()
        cb.record_failure()
        assert cb.state == CircuitState.OPEN
        cb.reset()
        assert cb.state == CircuitState.CLOSED


class TestScraperHealthTracking:
    def test_get_scraper_health_initial(self):
        h = get_scraper_health("test_scraper")
        assert h["consecutive_failures"] == 0
        assert h["total_successes"] == 0
        assert h["total_failures"] == 0
        assert h["last_success_at"] is None

    def test_record_success(self):
        record_scrape_result("test_success", True, 150.0)
        h = get_scraper_health("test_success")
        assert h["consecutive_failures"] == 0
        assert h["total_successes"] == 1
        assert h["last_success_at"] is not None

    def test_record_failure(self):
        record_scrape_result("test_fail", False, 5000.0)
        h = get_scraper_health("test_fail")
        assert h["consecutive_failures"] == 1
        assert h["total_failures"] == 1
        assert h["last_failure_at"] is not None

    def test_consecutive_failures_reset_on_success(self):
        record_scrape_result("test_reset", False, 100.0)
        record_scrape_result("test_reset", False, 100.0)
        h = get_scraper_health("test_reset")
        assert h["consecutive_failures"] == 2
        record_scrape_result("test_reset", True, 100.0)
        h = get_scraper_health("test_reset")
        assert h["consecutive_failures"] == 0


class TestScrapeWithRetry:
    @pytest.mark.asyncio
    async def test_success_on_first_attempt(self):
        async def mock_fn():
            return {"scrape_status": "success"}

        result = await scrape_with_retry("test_retry_success", mock_fn, max_retries=3, base_delay_seconds=0)
        assert result["scrape_status"] == "success"
        assert "duration_ms" in result

    @pytest.mark.asyncio
    async def test_success_on_second_attempt(self):
        call_count = 0

        async def mock_fn():
            nonlocal call_count
            call_count += 1
            if call_count == 1:
                raise Exception("Network error")
            return {"scrape_status": "success"}

        result = await scrape_with_retry("test_retry_2nd", mock_fn, max_retries=3, base_delay_seconds=0)
        assert result["scrape_status"] == "success"
        assert call_count == 2

    @pytest.mark.asyncio
    async def test_all_retries_exhausted(self):
        async def mock_fn():
            return {"scrape_status": "failed"}

        result = await scrape_with_retry("test_retry_exhaust", mock_fn, max_retries=2, base_delay_seconds=0)
        assert result["scrape_status"] == "failed"

    @pytest.mark.asyncio
    async def test_circuit_breaker_skips_scrape(self):
        cb = get_circuit_breaker("test_cb_skip")
        for _ in range(5):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN

        async def mock_fn():
            return {"scrape_status": "success"}

        result = await scrape_with_retry("test_cb_skip", mock_fn, max_retries=3, base_delay_seconds=0)
        assert result["scrape_status"] == "failed"
        assert result.get("reason") == "circuit_breaker_open"


class TestAllScrapersHealth:
    def test_returns_all_scrapers(self):
        health = get_all_scrapers_health()
        assert "spices_board" in health
        assert "black_pepper" in health
        assert "turmeric" in health
        assert "nutmeg" in health
        for name, h in health.items():
            assert "circuit_breaker" in h
            assert "consecutive_failures" in h
            assert "total_successes" in h
