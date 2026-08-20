"""
Enhanced timeline (/api/stats/timeline) probes:
  - description + person + next_up fields
  - renewal_window event (28 days pre-expiry)
  - multi-person events
  - edge cases (no visa, exceptional_promise track, fully-expired visa)

Delete trip endpoint (/api/trips/{id}) regressions:
  - 401 without token
  - 404 for missing / other-user trip
  - 200 + no-longer-listed after delete
  - /api/stats/absence recalculates
"""
import os
import uuid
import requests
import pytest


BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://uk-status.preview.emergentagent.com",
).rstrip("/")


def _register(session):
    email = f"qa+tl+{uuid.uuid4().hex[:10]}@example.com"
    r = session.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": "Password12345", "name": "TL User"},
    )
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def _headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _make_premium(session, token):
    """Flip is_premium=true via unsigned webhook (dev mode)."""
    # decode user id from /auth/me
    r = session.get(f"{BASE_URL}/api/auth/me", headers=_headers(token))
    assert r.status_code == 200, r.text
    uid = r.json()["id"]
    r = session.post(
        f"{BASE_URL}/api/billing/webhook",
        json={"type": "checkout.session.completed",
              "data": {"object": {"metadata": {"user_id": uid}}}},
    )
    assert r.status_code == 200


# --------------------------------------------------------------------------
# Timeline enhancement probes
# --------------------------------------------------------------------------

class TestTimelineEnhanced:
    """Probes for the enhanced /api/stats/timeline response."""

    def _s(self):
        return requests.Session()

    def test_no_visa_returns_empty_events(self):
        s = self._s()
        token = _register(s)
        r = s.get(f"{BASE_URL}/api/stats/timeline", headers=_headers(token))
        assert r.status_code == 200
        body = r.json()
        assert "events" in body and body["events"] == []

    def test_single_visa_produces_expected_event_types_and_dates(self):
        s = self._s()
        token = _register(s)
        # Create a skilled_worker visa starting 2022-06-01, expiring 2029-06-01
        r = s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "skilled_worker",
            "start_date": "2022-06-01",
            "expiry_date": "2029-06-01",
            "person": "Me",
        })
        assert r.status_code == 200, r.text

        r = s.get(f"{BASE_URL}/api/stats/timeline", headers=_headers(token))
        assert r.status_code == 200
        events = r.json()["events"]
        by_type = {e["type"]: e for e in events}

        # 5 event types expected
        for t in ("visa_granted", "renewal_window", "visa_expiry",
                  "ilr_eligible", "citizenship_eligible"):
            assert t in by_type, f"missing {t}, got {list(by_type)}"

        # Exact dates
        assert by_type["visa_granted"]["date"] == "2022-06-01"
        assert by_type["renewal_window"]["date"] == "2029-05-04"  # 28d before 2029-06-01
        assert by_type["visa_expiry"]["date"] == "2029-06-01"

        # ILR ~ 5 years after start (skilled_worker) — allow small drift for 365.25
        assert by_type["ilr_eligible"]["date"].startswith("2027-05") or \
               by_type["ilr_eligible"]["date"].startswith("2027-06")
        # Citizenship = ILR + 1 year
        assert by_type["citizenship_eligible"]["date"].startswith("2028-05") or \
               by_type["citizenship_eligible"]["date"].startswith("2028-06")

        # Completed flags
        assert by_type["visa_granted"]["completed"] is True   # past
        assert by_type["renewal_window"]["completed"] is False  # future
        assert by_type["visa_expiry"]["completed"] is False
        assert by_type["ilr_eligible"]["completed"] is False   # 2027 > today
        assert by_type["citizenship_eligible"]["completed"] is False

    def test_every_event_has_description_and_person(self):
        s = self._s()
        token = _register(s)
        s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "skilled_worker",
            "start_date": "2022-06-01",
            "expiry_date": "2029-06-01",
            "person": "Me",
        })
        events = s.get(f"{BASE_URL}/api/stats/timeline",
                       headers=_headers(token)).json()["events"]
        assert events
        for e in events:
            assert isinstance(e.get("description"), str) and len(e["description"]) > 10, \
                f"missing/empty description on {e}"
            assert isinstance(e.get("person"), str) and e["person"], \
                f"missing person on {e}"

    def test_next_up_marks_exactly_one_earliest_incomplete_event(self):
        s = self._s()
        token = _register(s)
        s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "skilled_worker",
            "start_date": "2022-06-01",
            "expiry_date": "2029-06-01",
            "person": "Me",
        })
        events = s.get(f"{BASE_URL}/api/stats/timeline",
                       headers=_headers(token)).json()["events"]
        next_ups = [e for e in events if e.get("next_up") is True]
        assert len(next_ups) == 1, f"expected exactly 1 next_up, got {len(next_ups)}"
        # It must be the earliest incomplete event
        incomplete_sorted = sorted(
            [e for e in events if not e["completed"]], key=lambda e: e["date"]
        )
        assert next_ups[0]["id"] == incomplete_sorted[0]["id"]
        # For today (2026) with start 2022-06-01 → ILR (2027-06) is before renewal (2029-05)
        assert next_ups[0]["type"] == "ilr_eligible"
        # All others must be next_up=false
        for e in events:
            if e is next_ups[0]:
                continue
            assert e.get("next_up") is False, f"unexpected next_up=true on {e['id']}"

    def test_events_sorted_by_date_ascending(self):
        s = self._s()
        token = _register(s)
        s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "skilled_worker",
            "start_date": "2022-06-01",
            "expiry_date": "2029-06-01",
            "person": "Me",
        })
        events = s.get(f"{BASE_URL}/api/stats/timeline",
                       headers=_headers(token)).json()["events"]
        dates = [e["date"] for e in events]
        assert dates == sorted(dates)

    def test_multi_person_timeline_has_correct_person_labels(self):
        s = self._s()
        token = _register(s)
        _make_premium(s, token)
        s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "skilled_worker",
            "start_date": "2022-06-01",
            "expiry_date": "2029-06-01",
            "person": "Me",
        })
        s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "spouse",
            "start_date": "2023-01-15",
            "expiry_date": "2028-01-15",
            "person": "Partner",
        })
        events = s.get(f"{BASE_URL}/api/stats/timeline",
                       headers=_headers(token)).json()["events"]
        persons = {e["person"] for e in events}
        assert "Me" in persons and "Partner" in persons, persons
        # Every visa-scoped event must be labelled with the visa's person
        for e in events:
            if e["type"] in ("visa_granted", "renewal_window", "visa_expiry"):
                assert e["person"] in ("Me", "Partner")

    def test_exceptional_promise_5_years_to_ilr(self):
        s = self._s()
        token = _register(s)
        r = s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "global_talent",
            "visa_track": "exceptional_promise",
            "start_date": "2022-06-01",
            "expiry_date": "2027-06-01",
            "person": "Me",
        })
        assert r.status_code == 200, r.text
        elig = s.get(f"{BASE_URL}/api/stats/eligibility",
                     headers=_headers(token)).json()
        assert elig["ilr_required_years"] == 5
        # 5y after 2022-06-01 → around 2027-05/06
        assert elig["ilr_eligible_date"].startswith("2027-05") or \
               elig["ilr_eligible_date"].startswith("2027-06")

    def test_fully_expired_visa_all_three_events_completed(self):
        s = self._s()
        token = _register(s)
        r = s.post(f"{BASE_URL}/api/visas", headers=_headers(token), json={
            "visa_type": "skilled_worker",
            "start_date": "2015-01-01",
            "expiry_date": "2020-01-01",
            "person": "Me",
        })
        assert r.status_code == 200
        events = s.get(f"{BASE_URL}/api/stats/timeline",
                       headers=_headers(token)).json()["events"]
        # Filter to visa-scoped events (not ILR/citizenship which are Me-scoped)
        visa_events = [e for e in events
                       if e["type"] in ("visa_granted", "renewal_window", "visa_expiry")]
        assert len(visa_events) == 3
        for e in visa_events:
            assert e["completed"] is True, f"{e['type']} should be completed"
            assert e.get("next_up") is False, \
                f"{e['type']} should not be next_up when completed"


# --------------------------------------------------------------------------
# Delete trip endpoint regression
# --------------------------------------------------------------------------

class TestDeleteTripEndpoint:
    """Regression suite for DELETE /api/trips/{id}."""

    def _s(self):
        return requests.Session()

    def test_delete_trip_requires_auth(self):
        s = self._s()
        r = s.delete(f"{BASE_URL}/api/trips/does-not-exist")
        assert r.status_code == 401

    def test_delete_returns_404_when_trip_missing(self):
        s = self._s()
        token = _register(s)
        r = s.delete(
            f"{BASE_URL}/api/trips/{uuid.uuid4()}",
            headers=_headers(token),
        )
        assert r.status_code == 404

    def test_cannot_delete_another_users_trip(self):
        s = self._s()
        token_a = _register(s)
        r = s.post(f"{BASE_URL}/api/trips", headers=_headers(token_a), json={
            "country": "France",
            "departure_date": "2024-01-05",
            "return_date": "2024-01-15",
        })
        assert r.status_code == 200
        tid = r.json()["id"]

        # User B tries to delete User A's trip
        s2 = requests.Session()
        token_b = _register(s2)
        r = s2.delete(f"{BASE_URL}/api/trips/{tid}", headers=_headers(token_b))
        assert r.status_code == 404

    def test_delete_removes_trip_and_updates_absence_stats(self):
        s = self._s()
        token = _register(s)
        # Create two trips
        r1 = s.post(f"{BASE_URL}/api/trips", headers=_headers(token), json={
            "country": "Spain",
            "departure_date": "2024-05-01",
            "return_date": "2024-05-10",  # 10 days
        })
        r2 = s.post(f"{BASE_URL}/api/trips", headers=_headers(token), json={
            "country": "Italy",
            "departure_date": "2024-06-01",
            "return_date": "2024-06-05",  # 5 days
        })
        assert r1.status_code == 200 and r2.status_code == 200
        tid1 = r1.json()["id"]

        before = s.get(f"{BASE_URL}/api/stats/absence",
                       headers=_headers(token)).json()
        assert before["total_days_absent"] == 15

        # Delete the first (10-day) trip
        r = s.delete(f"{BASE_URL}/api/trips/{tid1}", headers=_headers(token))
        assert r.status_code == 200
        assert r.json().get("status") == "deleted"

        # It should no longer appear in list
        listed = s.get(f"{BASE_URL}/api/trips",
                       headers=_headers(token)).json()
        assert all(t["id"] != tid1 for t in listed)
        assert len(listed) == 1

        # Absence stats recalc
        after = s.get(f"{BASE_URL}/api/stats/absence",
                      headers=_headers(token)).json()
        assert after["total_days_absent"] == 5, f"expected 5, got {after}"

        # Second delete of same id → 404
        r = s.delete(f"{BASE_URL}/api/trips/{tid1}", headers=_headers(token))
        assert r.status_code == 404


# --------------------------------------------------------------------------
# /api/config sanity (used by upgrade screen)
# --------------------------------------------------------------------------

def test_config_returns_pricing_shape():
    r = requests.get(f"{BASE_URL}/api/config")
    assert r.status_code == 200
    body = r.json()
    assert "premium_price_amount" in body
    assert body["premium_price_currency"]
    plans = body.get("plans") or {}
    assert "monthly" in plans and "yearly" in plans
    assert plans["monthly"]["interval"] == "month"
    assert plans["yearly"]["interval"] == "year"
    # yearly must have savings meta
    assert "savings_amount" in plans["yearly"]
    assert "savings_percent" in plans["yearly"]
    assert "equivalent_monthly" in plans["yearly"]
