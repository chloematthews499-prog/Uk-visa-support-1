"""Backend tests for the strict UKVI rolling 12-month absence calculator.

Covers:
- POST /api/trips creates trips that trigger a peak >180 day rolling window
- GET /api/stats/absence exposes new fields: max_rolling_12_months_days,
  worst_rolling_window { start, end, days }, and populated ilr.worst_window_*.
- GET /api/reminders emits an ilr-risk reminder referencing the peak window.
- Regression: citizenship section still uses fixed 12-month + 5-year windows.
- Regression: /api/stats/timeline, /api/stats/eligibility, /api/visas,
  /api/trips, /api/config all return 200.
"""
import os
import uuid
from datetime import date

import pytest
import requests

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://uk-status.preview.emergentagent.com",
).rstrip("/")


# ---------- fixtures ----------

@pytest.fixture(scope="module")
def user_ctx():
    """Register a fresh user, add two trips triggering peak rolling window."""
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})

    email = f"qa_rolling_{uuid.uuid4().hex[:10]}@example.com"
    r = s.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": "Password12345", "name": "Rolling QA"},
        timeout=30,
    )
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    token = r.json()["access_token"]
    s.headers.update({"Authorization": f"Bearer {token}"})

    trip_a = {
        "country": "India",
        "departure_date": "2023-01-01",
        "return_date": "2023-04-10",
        "reason": "Family visit",
    }
    trip_b = {
        "country": "USA",
        "departure_date": "2023-08-01",
        "return_date": "2023-11-08",
        "reason": "Work",
    }
    ra = s.post(f"{BASE_URL}/api/trips", json=trip_a, timeout=30)
    rb = s.post(f"{BASE_URL}/api/trips", json=trip_b, timeout=30)
    assert ra.status_code == 200, f"trip A failed: {ra.status_code} {ra.text}"
    assert rb.status_code == 200, f"trip B failed: {rb.status_code} {rb.text}"

    # Sanity: each trip should be exactly 100 days inclusive
    assert ra.json()["days_absent"] == 100
    assert rb.json()["days_absent"] == 100

    return {"session": s, "email": email, "trip_a": ra.json(), "trip_b": rb.json()}


# ---------- /api/stats/absence: rolling window fields ----------

class TestRollingAbsence:
    def test_absence_returns_200(self, user_ctx):
        r = user_ctx["session"].get(f"{BASE_URL}/api/stats/absence", timeout=30)
        assert r.status_code == 200, r.text

    def test_absence_has_new_fields(self, user_ctx):
        data = user_ctx["session"].get(f"{BASE_URL}/api/stats/absence").json()
        assert "max_rolling_12_months_days" in data
        assert "worst_rolling_window" in data
        wrw = data["worst_rolling_window"]
        assert set(wrw.keys()) >= {"start", "end", "days"}

    def test_peak_window_is_200_days(self, user_ctx):
        data = user_ctx["session"].get(f"{BASE_URL}/api/stats/absence").json()
        # Two 100-day trips both fall inside a single rolling 12-month
        # window ending 2023-11-08 (start 2022-11-09).
        assert data["max_rolling_12_months_days"] == 200
        assert data["worst_rolling_window"]["days"] == 200
        assert data["worst_rolling_window"]["end"] == "2023-11-08"
        assert data["worst_rolling_window"]["start"] == "2022-11-09"

    def test_ilr_uses_rolling_peak(self, user_ctx):
        data = user_ctx["session"].get(f"{BASE_URL}/api/stats/absence").json()
        ilr = data["ilr"]
        assert ilr["used"] == data["max_rolling_12_months_days"] == 200
        assert ilr["on_track"] is False  # 200 > 180
        assert ilr["remaining"] == 0
        assert ilr["worst_window_start"] == "2022-11-09"
        assert ilr["worst_window_end"] == "2023-11-08"
        # convenience field: used_last_12_months should still be exposed
        assert "used_last_12_months" in ilr

    def test_last_12_months_is_zero_for_old_trips(self, user_ctx):
        data = user_ctx["session"].get(f"{BASE_URL}/api/stats/absence").json()
        # today is well past Nov 2024, so 2023 trips are outside last-12mo
        assert data["last_12_months_days"] == 0

    def test_citizenship_regression(self, user_ctx):
        """Citizenship still uses fixed windows, not rolling."""
        data = user_ctx["session"].get(f"{BASE_URL}/api/stats/absence").json()
        cit = data["citizenship"]
        assert cit["used_12_months"] == data["last_12_months_days"] == 0
        # Both trips (2023) fall within the 5-year window from today (2026)
        assert cit["used_5_years"] == 200
        # 200 days in 5 years is under 450 (citizenship 5y limit), and
        # 12mo usage is 0 under 90, so on_track should be True
        assert cit["on_track"] is True


# ---------- /api/reminders: ilr-risk mentions peak window ----------

class TestIlrRiskReminder:
    def test_ilr_risk_reminder_present(self, user_ctx):
        r = user_ctx["session"].get(f"{BASE_URL}/api/reminders", timeout=30)
        assert r.status_code == 200, r.text
        reminders = r.json().get("reminders", [])
        ilr = next((x for x in reminders if x.get("id") == "ilr-risk"), None)
        assert ilr is not None, f"ilr-risk missing; got: {reminders}"
        assert ilr["severity"] == "critical"
        body = ilr["body"]
        # Body must reference the peak day count and the rolling window
        assert "200" in body, f"expected peak day count in body: {body}"
        assert "12-month" in body or "rolling" in body.lower(), body
        # Body should also reference the window end date (ISO string)
        assert "2023-11-08" in body, f"expected window end in body: {body}"


# ---------- regression: other endpoints still 200 ----------

class TestRegressionEndpoints:
    @pytest.mark.parametrize("path", [
        "/api/stats/timeline",
        "/api/stats/eligibility",
        "/api/visas",
        "/api/trips",
        "/api/config",
    ])
    def test_endpoint_200(self, user_ctx, path):
        r = user_ctx["session"].get(f"{BASE_URL}{path}", timeout=30)
        assert r.status_code == 200, f"{path} -> {r.status_code} {r.text[:200]}"

    def test_trips_persisted(self, user_ctx):
        r = user_ctx["session"].get(f"{BASE_URL}/api/trips").json()
        assert isinstance(r, list) and len(r) == 2
        countries = {t["country"] for t in r}
        assert countries == {"India", "USA"}
