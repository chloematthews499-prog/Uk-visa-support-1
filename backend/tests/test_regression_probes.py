"""Supplementary regression probes on top of the standing 45-test suite.

Covers items called out in the health-check request that were only partially
tested previously:
  - All 6 visa types can be created + list back
  - Data isolation between two users
  - Yearly plan checkout session (or Stripe-error 400 tolerated in pod)
  - Webhook idempotency (same event replayed → still 200, still premium)
  - Info topics: global-talent + uk-family-visa fetched successfully and
    then served from cache (fetched_at unchanged)
  - Eligibility dates for all 6 visa types
  - CSV export returns >=header+1 row when user has trips and is premium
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
def _register(session: requests.Session) -> dict:
    email = f"qa_probe_{uuid.uuid4().hex[:10]}@example.com"
    r = session.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": "Password12345", "name": "Probe QA"},
        timeout=30,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "token": data["access_token"], "user": data["user"]}


@pytest.fixture(scope="module")
def user_a():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    info = _register(s)
    s.headers.update({"Authorization": f"Bearer {info['token']}"})
    return {"session": s, **info}


@pytest.fixture(scope="module")
def user_b():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    info = _register(s)
    s.headers.update({"Authorization": f"Bearer {info['token']}"})
    return {"session": s, **info}


@pytest.fixture(scope="module")
def info_cache_col():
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
    yield cli[db_name].info_cache
    cli.close()


# ---------------- All 6 visa types ----------------
VISA_TYPES = ["skilled_worker", "spouse", "graduate", "global_talent", "student", "other"]
EXPECTED_ILR_YEARS = {
    "skilled_worker": 5,
    "spouse": 5,
    "graduate": 0,
    "global_talent": 3,
    "student": 0,
    "other": 5,
}


class TestAllVisaTypes:
    @pytest.mark.parametrize("vtype", VISA_TYPES)
    def test_create_each_visa_type(self, user_a, vtype):
        today = date.today()
        r = user_a["session"].post(
            f"{BASE_URL}/api/visas",
            json={
                "visa_type": vtype,
                "visa_name": f"TEST_{vtype}",
                "start_date": (today - timedelta(days=200)).isoformat(),
                "expiry_date": (today + timedelta(days=500)).isoformat(),
                "is_active": True,
            },
            timeout=30,
        )
        assert r.status_code == 200, f"{vtype}: {r.status_code} {r.text}"
        v = r.json()
        assert v["visa_type"] == vtype
        assert v["is_active"] is True  # setting it active flips others off

        # Eligibility must respect required-years for this active type
        el = user_a["session"].get(f"{BASE_URL}/api/stats/eligibility").json()
        assert el["has_visa"] is True
        assert el["active_visa_type"] == vtype
        assert el["ilr_required_years"] == EXPECTED_ILR_YEARS[vtype]
        if EXPECTED_ILR_YEARS[vtype] > 0:
            assert el["ilr_eligible_date"] is not None
            assert el["citizenship_eligible_date"] is not None
        else:
            assert el["ilr_eligible_date"] is None
            assert el["citizenship_eligible_date"] is None

        # cleanup
        user_a["session"].delete(f"{BASE_URL}/api/visas/{v['id']}")


# ---------------- Data isolation ----------------
class TestDataIsolation:
    def test_users_cannot_see_each_others_data(self, user_a, user_b):
        # A creates a visa + trip
        today = date.today()
        va = user_a["session"].post(
            f"{BASE_URL}/api/visas",
            json={
                "visa_type": "skilled_worker",
                "visa_name": "TEST_ISO_A",
                "start_date": (today - timedelta(days=100)).isoformat(),
                "expiry_date": (today + timedelta(days=300)).isoformat(),
                "is_active": True,
            },
        )
        assert va.status_code == 200
        vid_a = va.json()["id"]

        ta = user_a["session"].post(
            f"{BASE_URL}/api/trips",
            json={
                "country": "TEST_ISO_A_COUNTRY",
                "departure_date": (today - timedelta(days=30)).isoformat(),
                "return_date": (today - timedelta(days=25)).isoformat(),
            },
        )
        assert ta.status_code == 200
        tid_a = ta.json()["id"]

        # B lists visas/trips → must not include A's items
        bv = user_b["session"].get(f"{BASE_URL}/api/visas").json()
        assert all(v["id"] != vid_a for v in bv), "user B sees user A's visa"
        bt = user_b["session"].get(f"{BASE_URL}/api/trips").json()
        assert all(t["id"] != tid_a for t in bt), "user B sees user A's trip"

        # B tries to fetch/delete A's items → 404
        r = user_b["session"].get(f"{BASE_URL}/api/visas/{vid_a}/status")
        assert r.status_code == 404
        r = user_b["session"].delete(f"{BASE_URL}/api/visas/{vid_a}")
        assert r.status_code == 404
        r = user_b["session"].delete(f"{BASE_URL}/api/trips/{tid_a}")
        assert r.status_code == 404

        # A's own delete still works
        assert user_a["session"].delete(f"{BASE_URL}/api/visas/{vid_a}").status_code == 200
        assert user_a["session"].delete(f"{BASE_URL}/api/trips/{tid_a}").status_code == 200


# ---------------- Billing: yearly plan + webhook idempotency + CSV ----------------
class TestBillingExtras:
    def test_yearly_checkout_session(self, user_a):
        r = user_a["session"].post(
            f"{BASE_URL}/api/billing/create-checkout-session",
            json={"plan": "yearly"},
            timeout=30,
        )
        # Pod may have a valid or an expired stripe key; both are acceptable
        # so long as it isn't a 5xx.
        assert r.status_code in (200, 400), f"{r.status_code} {r.text}"
        if r.status_code == 200:
            body = r.json()
            assert body["checkout_url"].startswith("http")
            assert body["session_id"]

    def test_monthly_checkout_session(self, user_a):
        r = user_a["session"].post(
            f"{BASE_URL}/api/billing/create-checkout-session",
            json={"plan": "monthly"},
            timeout=30,
        )
        assert r.status_code in (200, 400), f"{r.status_code} {r.text}"

    def test_webhook_idempotent_and_csv_export(self, user_a):
        # Fire same premium-activation event twice → still 200, still premium
        event = {
            "id": f"evt_dup_{uuid.uuid4().hex[:8]}",
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "metadata": {"user_id": user_a["user"]["id"]},
                    "customer": "cus_probe",
                }
            },
        }
        r1 = user_a["session"].post(f"{BASE_URL}/api/billing/webhook", json=event)
        r2 = user_a["session"].post(f"{BASE_URL}/api/billing/webhook", json=event)
        assert r1.status_code == 200 and r2.status_code == 200
        assert r1.json()["received"] is True and r2.json()["received"] is True

        me = user_a["session"].get(f"{BASE_URL}/api/auth/me").json()
        assert me["is_premium"] is True

        # Add a trip so CSV has data
        today = date.today()
        tr = user_a["session"].post(
            f"{BASE_URL}/api/trips",
            json={
                "country": "TEST_CSV_FR",
                "departure_date": (today - timedelta(days=20)).isoformat(),
                "return_date": (today - timedelta(days=15)).isoformat(),
                "reason": "leisure",
                "notes": "hello, world\nline2",
            },
        )
        assert tr.status_code == 200
        tid = tr.json()["id"]

        # CSV should now include header + at least 1 data row (new format)
        r = user_a["session"].get(f"{BASE_URL}/api/stats/export")
        assert r.status_code == 200
        # UTF-8 BOM prefix + new header row
        assert r.text.startswith("\ufeffDestination,Departure,Return,Days,Reason,Notes")
        # CRLF line endings
        assert "\r\n" in r.text
        lines = r.text.split("\r\n")
        # strip BOM
        header = lines[0].lstrip("\ufeff")
        assert header == "Destination,Departure,Return,Days,Reason,Notes"
        assert any("TEST_CSV_FR" in ln for ln in lines[1:]), r.text

        # Revert premium
        rev = {
            "id": f"evt_rev_{uuid.uuid4().hex[:8]}",
            "type": "customer.subscription.deleted",
            "data": {"object": {"metadata": {"user_id": user_a["user"]["id"]}}},
        }
        user_a["session"].post(f"{BASE_URL}/api/billing/webhook", json=rev)
        user_a["session"].delete(f"{BASE_URL}/api/trips/{tid}")


# ---------------- Config endpoint plan structure ----------------
class TestConfig:
    def test_config_plans_structure(self):
        r = requests.get(f"{BASE_URL}/api/config", timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert "plans" in body
        assert "monthly" in body["plans"] and "yearly" in body["plans"]
        m = body["plans"]["monthly"]
        y = body["plans"]["yearly"]
        assert m["interval"] == "month" and m["currency"] == "gbp"
        assert y["interval"] == "year" and y["currency"] == "gbp"
        assert "savings_amount" in y and "savings_percent" in y
        assert "equivalent_monthly" in y
        assert y["amount"] < m["amount"] * 12  # yearly must be cheaper than 12x monthly


# ---------------- Info topics: additional slugs ----------------
class TestExtraInfoTopics:
    @pytest.mark.parametrize("slug", ["global-talent", "uk-family-visa", "indefinite-leave-to-remain"])
    def test_topic_fetch_and_cache(self, user_a, info_cache_col, slug):
        info_cache_col.delete_one({"slug": slug})
        r1 = user_a["session"].get(f"{BASE_URL}/api/info/topic/{slug}", timeout=30)
        assert r1.status_code == 200, f"{slug}: {r1.status_code} {r1.text[:200]}"
        b1 = r1.json()
        assert b1["source_url"].endswith(f"/{slug}")
        assert isinstance(b1["sections"], list) and len(b1["sections"]) > 0

        first_fetched_at = info_cache_col.find_one({"slug": slug})["fetched_at"]

        # Cache hit
        r2 = user_a["session"].get(f"{BASE_URL}/api/info/topic/{slug}")
        assert r2.status_code == 200 and r2.json() == b1
        second_fetched_at = info_cache_col.find_one({"slug": slug})["fetched_at"]
        assert first_fetched_at == second_fetched_at
