"""Premium Overhaul Phase 1-3 probes.

Covers the backend changes shipped for the new Premium tier:
  * Multi-visa profiles per person (Me / Partner / Child / custom)
  * GET /api/immigration/summary (new dashboard rollup)
  * POST /api/stats/absence/simulate (planned-trip absence check)
  * GET /api/stats/export new CSV format (UK dates, BOM, quoting, CRLF)
  * Backwards compatibility for legacy visas without `person`
"""
import os
import uuid
from datetime import date, timedelta

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://uk-status.preview.emergentagent.com",
).rstrip("/")


# ---------------- helpers ----------------
def _fresh_session():
    email = f"qa_prem_{uuid.uuid4().hex[:10]}@example.com"
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    r = s.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": "Password12345", "name": "Prem QA"},
        timeout=30,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['access_token']}"})
    return s, data["user"], email


def _make_premium(session, user_id):
    """Flip premium via unsigned webhook (dev mode)."""
    event = {
        "id": f"evt_prem_{uuid.uuid4().hex[:8]}",
        "type": "checkout.session.completed",
        "data": {"object": {"metadata": {"user_id": user_id}, "customer": "cus_probe"}},
    }
    r = session.post(f"{BASE_URL}/api/billing/webhook", json=event)
    assert r.status_code == 200


@pytest.fixture(scope="module")
def db():
    mongo_url = os.environ.get("MONGO_URL")
    db_name = os.environ.get("DB_NAME")
    if not mongo_url or not db_name:
        from pathlib import Path
        for line in Path("/app/backend/.env").read_text().splitlines():
            if line.startswith("MONGO_URL="):
                mongo_url = line.split("=", 1)[1].strip().strip('"').strip("'")
            elif line.startswith("DB_NAME="):
                db_name = line.split("=", 1)[1].strip().strip('"').strip("'")
    cli = MongoClient(mongo_url)
    yield cli[db_name]
    cli.close()


# =====================================================================
# Multi-visa per person
# =====================================================================
class TestMultiVisaPerPerson:
    def test_me_and_partner_can_each_have_active_visa(self):
        s, user, _ = _fresh_session()
        _make_premium(s, user["id"])  # multi-visa requires premium (FREE_MAX_VISAS=1)
        today = date.today()

        # Me / skilled_worker / active
        r1 = s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Me",
                "visa_type": "skilled_worker",
                "visa_name": "TEST_ME_SW",
                "start_date": (today - timedelta(days=200)).isoformat(),
                "expiry_date": (today + timedelta(days=500)).isoformat(),
                "is_active": True,
            },
        )
        assert r1.status_code == 200, r1.text
        me_sw = r1.json()
        assert me_sw["person"] == "Me"
        assert me_sw["is_active"] is True

        # Partner / spouse / active
        r2 = s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Partner",
                "visa_type": "spouse",
                "visa_name": "TEST_PARTNER_SP",
                "start_date": (today - timedelta(days=100)).isoformat(),
                "expiry_date": (today + timedelta(days=400)).isoformat(),
                "is_active": True,
            },
        )
        assert r2.status_code == 200, r2.text
        partner_sp = r2.json()
        assert partner_sp["person"] == "Partner"
        assert partner_sp["is_active"] is True

        # Both must still be active
        visas = s.get(f"{BASE_URL}/api/visas").json()
        active = {v["id"] for v in visas if v["is_active"]}
        assert me_sw["id"] in active
        assert partner_sp["id"] in active

        # Second Me visa (graduate) - should deactivate first Me visa, keep Partner active
        r3 = s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Me",
                "visa_type": "graduate",
                "visa_name": "TEST_ME_GRAD",
                "start_date": today.isoformat(),
                "expiry_date": (today + timedelta(days=700)).isoformat(),
                "is_active": True,
            },
        )
        assert r3.status_code == 200, r3.text
        me_grad = r3.json()

        visas = s.get(f"{BASE_URL}/api/visas").json()
        assert len(visas) == 3

        by_id = {v["id"]: v for v in visas}
        assert by_id[me_sw["id"]]["is_active"] is False, "old Me visa should be deactivated"
        assert by_id[partner_sp["id"]]["is_active"] is True, "Partner should remain active"
        assert by_id[me_grad["id"]]["is_active"] is True, "new Me visa should be active"

        active_count = sum(1 for v in visas if v["is_active"])
        assert active_count == 2

        # cleanup
        for v in visas:
            s.delete(f"{BASE_URL}/api/visas/{v['id']}")

    def test_visa_defaults_person_to_me_when_omitted(self):
        s, user, _ = _fresh_session()
        today = date.today()
        r = s.post(
            f"{BASE_URL}/api/visas",
            json={
                "visa_type": "skilled_worker",
                "start_date": (today - timedelta(days=50)).isoformat(),
                "expiry_date": (today + timedelta(days=500)).isoformat(),
                "is_active": True,
            },
        )
        assert r.status_code == 200, r.text
        assert r.json()["person"] == "Me"
        s.delete(f"{BASE_URL}/api/visas/{r.json()['id']}")

    def test_visa_track_still_works_on_global_talent(self):
        s, user, _ = _fresh_session()
        today = date.today()
        r = s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Me",
                "visa_type": "global_talent",
                "visa_track": "exceptional_promise",
                "start_date": (today - timedelta(days=30)).isoformat(),
                "expiry_date": (today + timedelta(days=1000)).isoformat(),
                "is_active": True,
            },
        )
        assert r.status_code == 200, r.text
        assert r.json()["visa_track"] == "exceptional_promise"

        el = s.get(f"{BASE_URL}/api/stats/eligibility").json()
        # exceptional_promise → 5 years ILR
        assert el["ilr_required_years"] == 5
        s.delete(f"{BASE_URL}/api/visas/{r.json()['id']}")


# =====================================================================
# Backwards compat: visas without person field
# =====================================================================
class TestBackwardsCompatLegacyVisa:
    def test_legacy_visa_without_person_treated_as_Me(self, db):
        s, user, _ = _fresh_session()
        today = date.today()
        # Insert directly bypassing the API to mimic a legacy record with
        # no `person` field at all.
        legacy_id = str(uuid.uuid4())
        db.visas.insert_one({
            "id": legacy_id,
            "user_id": user["id"],
            "visa_type": "skilled_worker",
            "visa_name": "TEST_LEGACY",
            "start_date": (today - timedelta(days=365)).isoformat(),
            "expiry_date": (today + timedelta(days=500)).isoformat(),
            "is_active": True,
            # NOTE: intentionally NO 'person' key
        })

        el = s.get(f"{BASE_URL}/api/stats/eligibility").json()
        assert el["has_visa"] is True, f"legacy visa not picked up: {el}"
        assert el["active_visa_type"] == "skilled_worker"

        # cleanup
        db.visas.delete_one({"id": legacy_id})


# =====================================================================
# Immigration summary
# =====================================================================
class TestImmigrationSummary:
    def test_fresh_user_no_visa(self):
        s, user, _ = _fresh_session()
        r = s.get(f"{BASE_URL}/api/immigration/summary")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"]["key"] == "no_visa"
        assert body["current_visa"] is None
        # Groups includes Me (empty) first
        assert len(body["groups"]) >= 1
        assert body["groups"][0]["person"] == "Me"
        assert body["groups"][0]["visas"] == []
        # travel rollup present
        assert "travel" in body
        assert "max_rolling_12_months_days" in body["travel"]

    def test_on_track_status(self):
        s, user, _ = _fresh_session()
        today = date.today()
        s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Me",
                "visa_type": "skilled_worker",
                "start_date": (today - timedelta(days=100)).isoformat(),
                "expiry_date": (today + timedelta(days=500)).isoformat(),
                "is_active": True,
            },
        )
        body = s.get(f"{BASE_URL}/api/immigration/summary").json()
        assert body["status"]["key"] == "on_track"
        assert body["current_visa"] is not None
        assert body["current_visa"]["visa_type"] == "skilled_worker"

    def test_attention_status_expiring_soon(self):
        s, user, _ = _fresh_session()
        today = date.today()
        s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Me",
                "visa_type": "skilled_worker",
                "start_date": (today - timedelta(days=1000)).isoformat(),
                "expiry_date": (today + timedelta(days=15)).isoformat(),
                "is_active": True,
            },
        )
        body = s.get(f"{BASE_URL}/api/immigration/summary").json()
        assert body["status"]["key"] == "attention", body

    def test_warn_status_absence_over_180(self):
        s, user, _ = _fresh_session()
        today = date.today()
        # Active visa >90d out
        s.post(
            f"{BASE_URL}/api/visas",
            json={
                "person": "Me",
                "visa_type": "skilled_worker",
                "start_date": (today - timedelta(days=1000)).isoformat(),
                "expiry_date": (today + timedelta(days=400)).isoformat(),
                "is_active": True,
            },
        )
        # 200 days abroad in rolling 12-month window
        s.post(
            f"{BASE_URL}/api/trips",
            json={
                "country": "TEST_ES",
                "departure_date": (today - timedelta(days=250)).isoformat(),
                "return_date": (today - timedelta(days=51)).isoformat(),
            },
        )
        body = s.get(f"{BASE_URL}/api/immigration/summary").json()
        assert body["status"]["key"] == "warn", body

    def test_groups_me_first_and_ordering(self):
        s, user, _ = _fresh_session()
        today = date.today()
        # Create Partner first, then Me — Me should still come first
        s.post(f"{BASE_URL}/api/visas", json={
            "person": "Partner", "visa_type": "spouse",
            "start_date": (today - timedelta(days=50)).isoformat(),
            "expiry_date": (today + timedelta(days=500)).isoformat(),
            "is_active": True,
        })
        s.post(f"{BASE_URL}/api/visas", json={
            "person": "Me", "visa_type": "skilled_worker",
            "start_date": (today - timedelta(days=50)).isoformat(),
            "expiry_date": (today + timedelta(days=500)).isoformat(),
            "is_active": True,
        })
        body = s.get(f"{BASE_URL}/api/immigration/summary").json()
        people = [g["person"] for g in body["groups"]]
        assert people[0] == "Me", f"Me must come first: {people}"
        assert "Partner" in people

    def test_requires_auth(self):
        r = requests.get(f"{BASE_URL}/api/immigration/summary")
        assert r.status_code == 401


# =====================================================================
# Planned trip simulator
# =====================================================================
class TestPlannedTripSimulate:
    def test_ok_verdict_short_trip_no_history(self):
        s, user, _ = _fresh_session()
        today = date.today()
        dep = (today + timedelta(days=30)).isoformat()
        ret = (today + timedelta(days=41)).isoformat()  # 12 days inclusive
        r = s.post(
            f"{BASE_URL}/api/stats/absence/simulate",
            json={"country": "TEST_FR", "departure_date": dep, "return_date": ret},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["verdict"] == "ok", body
        assert body["trip_days"] == 12
        assert body["limit"] == 180
        assert "advisory" in body

    def test_danger_verdict_pushes_over_180(self):
        s, user, _ = _fresh_session()
        today = date.today()
        # Existing 170-day trip in rolling window
        s.post(
            f"{BASE_URL}/api/trips",
            json={
                "country": "TEST_DE",
                "departure_date": (today - timedelta(days=200)).isoformat(),
                "return_date": (today - timedelta(days=31)).isoformat(),  # 170 days
            },
        )
        # Plan a 15-day trip in near future → pushes into >180 territory
        r = s.post(
            f"{BASE_URL}/api/stats/absence/simulate",
            json={
                "country": "TEST_IT",
                "departure_date": (today + timedelta(days=5)).isoformat(),
                "return_date": (today + timedelta(days=19)).isoformat(),
            },
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["verdict"] == "danger", body
        assert body["peak_12_month_days_with_trip"] > 180, body
        assert "over" in body["headline"].lower() or "180" in body["headline"]

    def test_invalid_dates_return_before_departure(self):
        s, user, _ = _fresh_session()
        today = date.today()
        r = s.post(
            f"{BASE_URL}/api/stats/absence/simulate",
            json={
                "country": "TEST_FR",
                "departure_date": (today + timedelta(days=10)).isoformat(),
                "return_date": (today + timedelta(days=5)).isoformat(),
            },
        )
        assert r.status_code == 400

    def test_requires_auth(self):
        r = requests.post(
            f"{BASE_URL}/api/stats/absence/simulate",
            json={"country": "X", "departure_date": "2026-01-01", "return_date": "2026-01-05"},
        )
        assert r.status_code == 401

    def test_does_not_persist(self):
        s, user, _ = _fresh_session()
        today = date.today()
        before = len(s.get(f"{BASE_URL}/api/trips").json())
        s.post(
            f"{BASE_URL}/api/stats/absence/simulate",
            json={
                "country": "TEST_NONPERSIST",
                "departure_date": (today + timedelta(days=10)).isoformat(),
                "return_date": (today + timedelta(days=15)).isoformat(),
            },
        )
        after = s.get(f"{BASE_URL}/api/trips").json()
        assert len(after) == before
        assert not any("TEST_NONPERSIST" in t.get("country", "") for t in after)


# =====================================================================
# CSV export new format
# =====================================================================
class TestCsvExportNewFormat:
    def test_non_premium_gets_402(self):
        s, user, _ = _fresh_session()
        r = s.get(f"{BASE_URL}/api/stats/export")
        assert r.status_code == 402

    def test_premium_csv_headers_and_format(self):
        s, user, _ = _fresh_session()
        today = date.today()
        # Seed 3 trips, one with a comma in country and one with a quote
        trips = [
            {"country": "France", "departure_date": (today - timedelta(days=100)).isoformat(),
             "return_date": (today - timedelta(days=95)).isoformat(), "reason": "leisure",
             "notes": "beach"},
            {"country": "Paris, France", "departure_date": (today - timedelta(days=80)).isoformat(),
             "return_date": (today - timedelta(days=75)).isoformat(), "reason": "business",
             "notes": "work \"trip\""},
            {"country": "Germany", "departure_date": (today - timedelta(days=60)).isoformat(),
             "return_date": (today - timedelta(days=58)).isoformat()},
        ]
        for t in trips:
            r = s.post(f"{BASE_URL}/api/trips", json=t)
            assert r.status_code == 200

        _make_premium(s, user["id"])

        r = s.get(f"{BASE_URL}/api/stats/export")
        assert r.status_code == 200
        # Content-Type
        assert "text/csv" in r.headers.get("content-type", "").lower()
        assert "charset=utf-8" in r.headers.get("content-type", "").lower()

        # Content-Disposition
        cd = r.headers.get("content-disposition", "")
        assert "attachment" in cd.lower()
        assert 'filename="uk-visas-travel-history-' in cd
        assert cd.endswith('.csv"')

        text = r.text
        # BOM present
        assert text.startswith("\ufeff"), "must start with UTF-8 BOM"

        # Header row (after BOM)
        assert text.split("\r\n")[0].lstrip("\ufeff") == \
            "Destination,Departure,Return,Days,Reason,Notes"

        # CRLF line endings
        assert "\r\n" in text
        # Row must have ended with CRLF (final row too)
        assert text.endswith("\r\n")

        # UK date format DD/MM/YYYY - not ISO
        # Look for a date matching DD/MM/YYYY
        import re
        assert re.search(r"\d{2}/\d{2}/\d{4}", text), "expected DD/MM/YYYY dates"
        # No ISO dates in body
        rows = [ln for ln in text.split("\r\n") if ln and not ln.lstrip("\ufeff").startswith("Destination")]
        for ln in rows:
            assert not re.search(r"\d{4}-\d{2}-\d{2}", ln), \
                f"body should not contain ISO date: {ln}"

        # Comma in country → must be quoted with double quotes
        assert '"Paris, France"' in text, f"country with comma must be quoted: {text}"

        # Escaped quotes in notes
        assert '"work ""trip"""' in text, f"quotes must be doubled: {text}"

    def test_csv_empty_trips_still_returns_valid_csv(self):
        s, user, _ = _fresh_session()
        _make_premium(s, user["id"])
        r = s.get(f"{BASE_URL}/api/stats/export")
        assert r.status_code == 200
        assert r.text.startswith("\ufeffDestination,Departure,Return,Days,Reason,Notes")
