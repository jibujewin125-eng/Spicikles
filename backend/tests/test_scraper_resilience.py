"""Tests for scraper resilience: circuit breaker, health tracking, stale data detection."""

import asyncio

import httpx
import pytest

from app.services.scraper_service import (
    CircuitBreaker,
    CircuitState,
    get_all_scrapers_health,
    get_circuit_breaker,
    get_scraper_health,
    is_permanent_http_error,
    record_scrape_result,
    scrape_with_retry,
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

        result = await scrape_with_retry(
            "test_retry_success", mock_fn, max_retries=3, base_delay_seconds=0
        )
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

        result = await scrape_with_retry(
            "test_retry_2nd", mock_fn, max_retries=3, base_delay_seconds=0
        )
        assert result["scrape_status"] == "success"
        assert call_count == 2

    @pytest.mark.asyncio
    async def test_all_retries_exhausted(self):
        async def mock_fn():
            return {"scrape_status": "failed"}

        result = await scrape_with_retry(
            "test_retry_exhaust", mock_fn, max_retries=2, base_delay_seconds=0
        )
        assert result["scrape_status"] == "failed"

    @pytest.mark.asyncio
    async def test_circuit_breaker_skips_scrape(self):
        cb = get_circuit_breaker("test_cb_skip")
        for _ in range(5):
            cb.record_failure()
        assert cb.state == CircuitState.OPEN

        async def mock_fn():
            return {"scrape_status": "success"}

        result = await scrape_with_retry(
            "test_cb_skip", mock_fn, max_retries=3, base_delay_seconds=0
        )
        assert result["scrape_status"] == "failed"
        assert result.get("reason") == "circuit_breaker_open"

    @pytest.mark.asyncio
    async def test_partial_is_not_a_success(self):
        """'partial' means every source was reachable and none had a price.

        Recorded as a success it was never retried, the health endpoint
        showed green, and the rate silently went stale.
        """
        call_count = 0

        async def mock_fn():
            nonlocal call_count
            call_count += 1
            return {"scrape_status": "partial"}

        result = await scrape_with_retry(
            "test_retry_partial", mock_fn, max_retries=3, base_delay_seconds=0
        )
        assert result["scrape_status"] == "failed"
        # It is a failure, so it must be retried rather than accepted.
        assert call_count == 3
        health = get_scraper_health("test_retry_partial")
        assert health["consecutive_failures"] >= 1
        assert health["total_successes"] == 0

    @pytest.mark.asyncio
    async def test_permanent_failure_is_not_retried(self):
        """A refusal the server will not lift must not be asked again."""
        call_count = 0

        async def mock_fn():
            nonlocal call_count
            call_count += 1
            return {
                "scrape_status": "failed",
                "permanent": True,
                "error": "Client error '403 Forbidden'",
            }

        result = await scrape_with_retry(
            "test_retry_permanent", mock_fn, max_retries=3, base_delay_seconds=0
        )
        assert result["scrape_status"] == "failed"
        assert call_count == 1

    @pytest.mark.asyncio
    async def test_permanent_exception_is_not_retried(self):
        call_count = 0

        async def mock_fn():
            nonlocal call_count
            call_count += 1
            request = httpx.Request("GET", "https://example.invalid/x")
            response = httpx.Response(403, request=request)
            raise httpx.HTTPStatusError(
                "403 Forbidden", request=request, response=response
            )

        result = await scrape_with_retry(
            "test_retry_permanent_exc", mock_fn, max_retries=3, base_delay_seconds=0
        )
        assert result["scrape_status"] == "failed"
        assert call_count == 1

    @pytest.mark.asyncio
    async def test_transient_failure_is_still_retried(self):
        call_count = 0

        async def mock_fn():
            nonlocal call_count
            call_count += 1
            if call_count < 3:
                return {"scrape_status": "failed"}
            return {"scrape_status": "success"}

        result = await scrape_with_retry(
            "test_retry_transient", mock_fn, max_retries=3, base_delay_seconds=0
        )
        assert result["scrape_status"] == "success"
        assert call_count == 3


class TestPermanentHttpError:
    @staticmethod
    def _error(status: int) -> httpx.HTTPStatusError:
        request = httpx.Request("GET", "https://example.invalid/x")
        response = httpx.Response(status, request=request)
        return httpx.HTTPStatusError(
            f"HTTP {status}", request=request, response=response
        )

    @pytest.mark.parametrize("status", [400, 401, 403, 404, 410, 451])
    def test_client_errors_are_permanent(self, status):
        assert is_permanent_http_error(self._error(status)) is True

    @pytest.mark.parametrize("status", [408, 429, 500, 502, 503, 504])
    def test_retryable_statuses_are_not_permanent(self, status):
        # 408 and 429 ask us to come back later; 5xx is the server's problem.
        assert is_permanent_http_error(self._error(status)) is False

    def test_non_http_errors_are_not_permanent(self):
        assert is_permanent_http_error(TimeoutError("timed out")) is False
        assert is_permanent_http_error(ValueError("bad markup")) is False


class TestScrapeScheduling:
    @pytest.mark.asyncio
    async def test_second_run_is_skipped_while_one_is_in_flight(self):
        """The startup scrape and the cron job must not run at once."""
        from app.scrapers import scheduler as sched

        started = asyncio.Event()
        release = asyncio.Event()
        calls = 0

        async def slow_scrape():
            nonlocal calls
            calls += 1
            started.set()
            await release.wait()
            return {"scrape_status": "success"}

        # Patch the commodity functions so the run blocks mid-flight.
        originals = (
            sched.scrape_spices_board,
            sched.scrape_black_pepper,
            sched.scrape_turmeric,
            sched.scrape_nutmeg,
        )
        sched.scrape_spices_board = slow_scrape
        sched.scrape_black_pepper = slow_scrape
        sched.scrape_turmeric = slow_scrape
        sched.scrape_nutmeg = slow_scrape
        try:
            first = asyncio.create_task(sched.daily_scrape())
            await started.wait()

            second = await sched.daily_scrape()
            assert second["scrape_status"] == "skipped"
            assert second["reason"] == "already_running"

            release.set()
            await first
            # The four commodity functions plus the skipped second run.
            assert calls == 4
        finally:
            (
                sched.scrape_spices_board,
                sched.scrape_black_pepper,
                sched.scrape_turmeric,
                sched.scrape_nutmeg,
            ) = originals
            release.set()

    @pytest.mark.asyncio
    async def test_scheduled_jobs_tolerate_a_late_start(self):
        """APScheduler's default grace is ONE second, which a busy event
        loop blows past — the job is then missed and never runs again."""
        from app.scrapers import scheduler as sched

        sched.scheduler.remove_all_jobs()
        try:
            sched.start_scheduler()
            jobs = {job.id: job for job in sched.scheduler.get_jobs()}
            assert "daily_scrape" in jobs
            assert "hourly_health_check" in jobs
            for job in jobs.values():
                assert job.misfire_grace_time == 600
                assert job.coalesce is True
                assert job.max_instances == 1
        finally:
            sched.scheduler.remove_all_jobs()
            if sched.scheduler.running:
                sched.scheduler.shutdown(wait=False)


class TestAllScrapersHealth:
    def test_returns_all_scrapers(self):
        health = get_all_scrapers_health()
        assert "spices_board" in health
        assert "black_pepper" in health
        assert "turmeric" in health
        assert "nutmeg" in health
        for h in health.values():
            assert "circuit_breaker" in h
            assert "consecutive_failures" in h
            assert "total_successes" in h
