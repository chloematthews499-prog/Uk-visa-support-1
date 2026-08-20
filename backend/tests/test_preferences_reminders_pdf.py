"""Probes for the new backend features:
1. Preferences endpoints (GET/PATCH /api/preferences)
2. Enhanced reminders that read user's reminder_days_advance preference
3. PDF Immigration Report (GET /api/stats/report.pdf) — premium-only, reportlab

Test users register through the public API, then premium is toggled directly
in Mongo (mirrors the pattern in test_free_tier_and_support.py) to avoid
Stripe round-trips. Each test class cleans up its own user + owned rows.
"""
import io
import os
import uuid
from datetime import date, timedelta
from pathlib import Path

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://uk-status.preview.emergentagent.com",
).rstrip("/")


# ---------- helpers ----------
def _load_env():
    mongo_url = os.environ.get("MONGO_URL")
    db_name = os.environ.get("DB_NAME")
    if not mongo_url or not db_name:
        for line in Path("/app/backend/.env").read_text().splitlines():
            if line.startswith("MONGO_URL="):
                mongo_url = line.split("=", 1)[1].strip().strip('"').strip("'")
            elif line.startswith("DB_NAME="):
                db_name = line.split("=", 1)[1].strip().strip('"').strip("'")
    return mongo_url, db_name


@pytest.fixture(scope="module")
def mongo():
    mongo_url, db_name = _load_env()
    cli = MongoClient(mongo_url)
    yield cli[db_name]
    cli.close()


def _register(session, tag="pref"):
    email = f"qa_{tag}_{uuid.uuid4().hex[:10]}@example.com"
    r = session.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": "Password12345", "name": "Prefs QA"},
        timeout=30,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    session.headers.update({"Authorization": f"Bearer {data['access_token']}"})
    return {"email": email, "token": data["access_token"], "user": data["user"]}


def _visa_payload(days_until_expiry: int, start_offset_days: int = 100):
    today = date.today()
    return {
        "visa_type": "skilled_worker",
        "visa_name": f"TEST_PREF_{days_until_expiry}",
        "start_date": (today - timedelta(days=start_offset_days)).isoformat(),
        "expiry_date": (today + timedelta(days=days_until_expiry)).isoformat(),
        "is_active": True,
    }


# =============================================================
# 1. Preferences endpoints
# =============================================================
class TestPreferencesEndpoints:
    @pytest.fixture(scope="class")
    def user(self, mongo):
        s = requests.Session()
        s.headers.update({"Content-Type": "application/json"})
        info = _register(s, "prefs")
        yield {"session": s, **info}
        mongo.users.delete_one({"id": info["user"]["id"]})

    def test_a_get_defaults(self, user):
        r = user["session"].get(f"{BASE_URL}/api/preferences")
        assert r.status_code == 200, r.text
        body = r.json()
        # Order-insensitive default check; endpoint should sort desc but the
        # PR text says defaults are [30, 60, 90] as an unsorted list.
        assert sorted(body["reminder_days_advance"]) == [30, 60, 90]
        assert body["push_expiry_alerts"] is True
        assert body["push_ilr_alerts"] is True

    def test_b_patch_valid_two_values_sorted_desc(self, user):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences",
            json={"reminder_days_advance": [30, 90]},
        )
        assert r.status_code == 200, r.text
        assert r.json()["reminder_days_advance"] == [90, 30]

        # Round-trip: GET returns the same saved list
        r2 = user["session"].get(f"{BASE_URL}/api/preferences")
        assert r2.json()["reminder_days_advance"] == [90, 30]

    def test_c_patch_invalid_value_filtered_falls_back(self, user):
        # 15 is not in ALLOWED_REMINDER_DAYS so should be filtered.
        # After filtering the list is empty -> fall back to default [90,60,30].
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences",
            json={"reminder_days_advance": [15]},
        )
        # Either 200 with defaults, or 400 (per PR spec both acceptable, no crash).
        assert r.status_code in (200, 400), r.text
        if r.status_code == 200:
            got = r.json()["reminder_days_advance"]
            # Should not contain 15 and must be non-empty valid set
            assert 15 not in got
            assert set(got).issubset({30, 60, 90, 180})
            assert len(got) >= 1
            # sorted descending
            assert got == sorted(got, reverse=True)

    def test_d_patch_mixed_valid_and_invalid(self, user):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences",
            json={"reminder_days_advance": [15, 60, 180, 999]},
        )
        assert r.status_code == 200, r.text
        got = r.json()["reminder_days_advance"]
        assert got == [180, 60]  # sorted desc, invalids filtered

    def test_e_patch_empty_body_400(self, user):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={}
        )
        assert r.status_code == 400, r.text
        assert "no preferences" in r.json().get("detail", "").lower()

    def test_f_patch_boolean_toggles_persist(self, user):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences",
            json={"push_expiry_alerts": False, "push_ilr_alerts": False},
        )
        assert r.status_code == 200
        body = r.json()
        assert body["push_expiry_alerts"] is False
        assert body["push_ilr_alerts"] is False

        # Toggle back on
        r2 = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={"push_expiry_alerts": True}
        )
        assert r2.status_code == 200
        assert r2.json()["push_expiry_alerts"] is True
        # ilr toggle remains False from previous call
        assert r2.json()["push_ilr_alerts"] is False

    def test_g_auth_required_get(self):
        r = requests.get(f"{BASE_URL}/api/preferences")
        assert r.status_code in (401, 403)

    def test_h_auth_required_patch(self):
        r = requests.patch(
            f"{BASE_URL}/api/preferences",
            json={"reminder_days_advance": [30]},
        )
        assert r.status_code in (401, 403)


# =============================================================
# 2. Enhanced /api/reminders using preferences
# =============================================================
class TestRemindersRespectPreferences:
    @pytest.fixture(scope="class")
    def user(self, mongo):
        s = requests.Session()
        s.headers.update({"Content-Type": "application/json"})
        info = _register(s, "rem")
        yield {"session": s, **info}
        mongo.trips.delete_many({"user_id": info["user"]["id"]})
        mongo.visas.delete_many({"user_id": info["user"]["id"]})
        mongo.users.delete_one({"id": info["user"]["id"]})

    def _clear_visas(self, session, uid, mongo):
        mongo.visas.delete_many({"user_id": uid})

    # NOTE ON ACTUAL SERVER BEHAVIOUR (server.py L1392-1433, updated Jan 2026):
    #   The reminder logic short-circuits on is_expired and <30d critical, but
    #   otherwise emits BOTH a renewal_window (ren-*) reminder (if the visa is
    #   within 90 days of expiry) AND a _pick_window advance (adv-*) reminder
    #   (if the user's largest matching window is reached). Both can appear in
    #   the same response.

    def test_a_pref_180_only_150day_visa_triggers_180_window(self, user, mongo):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={"reminder_days_advance": [180]}
        )
        assert r.status_code == 200
        assert r.json()["reminder_days_advance"] == [180]

        # Add visa expiring in 150 days (renewal window not yet open)
        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(
            f"{BASE_URL}/api/visas", json=_visa_payload(150, start_offset_days=400)
        )
        assert v.status_code == 200, v.text

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("reminder_days_advance") == [180]

        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        assert len(adv) == 1, f"expected 1 advance reminder, got {adv}"
        assert "adv-180-" in adv[0]["id"]
        assert "180 days" in adv[0]["body"]

    def test_b_pref_30_only_150day_visa_no_advance(self, user, mongo):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={"reminder_days_advance": [30]}
        )
        assert r.status_code == 200

        # visa still 150 days out from previous test
        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()
        assert body["reminder_days_advance"] == [30]
        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        assert adv == [], f"expected no advance reminders (150 > 30), got {adv}"

    def test_c_60day_visa_prefs_90_emits_both_ren_and_adv(self, user, mongo):
        # After the Jan 2026 branch-split: with prefs=[90] and a 60-day-out visa,
        # renewal_window_open (60 <= 90) fires ren-*, AND _pick_window(60) picks
        # 90 (largest window reached), so adv-90-* also fires. Both allowed.
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={"reminder_days_advance": [90]}
        )
        assert r.status_code == 200

        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(60))
        assert v.status_code == 200

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()

        ren = [x for x in body["reminders"] if x["id"].startswith("ren-")]
        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        crit = [x for x in body["reminders"] if x["id"].startswith("crit-")]
        assert len(ren) == 1, f"expected renewal_window reminder, got {body}"
        assert len(adv) == 1, f"expected advance reminder (fix landed), got {body}"
        assert "adv-90-" in adv[0]["id"], f"expected adv-90 window, got {adv[0]['id']}"
        assert "90 days before" in adv[0]["body"]
        assert crit == [], f"critical branch should NOT fire (60 >= 30), got {crit}"

    def test_c2_60day_visa_prefs_30_no_advance_but_renewal_present(self, user, mongo):
        # prefs=[30] + 60-day visa: _pick_window(60) with [30] → 60 > 30, returns
        # None → no adv-*. But 60 <= 90 so ren-* still fires.
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={"reminder_days_advance": [30]}
        )
        assert r.status_code == 200

        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(60))
        assert v.status_code == 200

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()

        ren = [x for x in body["reminders"] if x["id"].startswith("ren-")]
        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        assert len(ren) == 1, f"expected ren-* (60 <= 90), got {body}"
        assert adv == [], f"expected NO adv-* (60 > 30), got {adv}"

    def test_c3_45day_visa_prefs_all_picks_largest_window(self, user, mongo):
        # prefs=[30,60,90] + 45-day visa: _pick_window iterates [90,60,30]
        # descending, returns first d where 45 <= d → 90. So adv-90-* fires
        # (largest window reached), plus ren-* (45 <= 90).
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences", json={"reminder_days_advance": [30, 60, 90]}
        )
        assert r.status_code == 200

        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(45))
        assert v.status_code == 200

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()

        ren = [x for x in body["reminders"] if x["id"].startswith("ren-")]
        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        crit = [x for x in body["reminders"] if x["id"].startswith("crit-")]
        assert len(ren) == 1, f"expected ren-* (45 <= 90), got {body}"
        assert len(adv) == 1, f"expected 1 adv reminder, got {adv}"
        # _pick_window returns the FIRST descending window that days_remaining <= d.
        # For [90,60,30] and 45d: 45 <= 90 → 90. (Not 60 — that would require
        # a different tie-break rule.)
        assert "adv-90-" in adv[0]["id"], f"expected adv-90, got {adv[0]['id']}"
        assert crit == [], f"critical branch should NOT fire (45 >= 30), got {crit}"

    def test_c4_missing_prefs_fall_back_to_defaults(self, user, mongo):
        # If user has no reminder_days_advance saved (empty list), server should
        # fall back to DEFAULT_REMINDER_DAYS = [90, 60, 30]. With a 60-day visa,
        # _pick_window returns 90.
        # Force-clear prefs directly in Mongo to simulate a fresh/legacy user.
        mongo.users.update_one(
            {"id": user["user"]["id"]},
            {"$set": {"preferences.reminder_days_advance": []}},
        )

        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(60))
        assert v.status_code == 200

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()
        # Server should echo defaults
        assert body["reminder_days_advance"] == [90, 60, 30], body
        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        assert len(adv) == 1, f"expected 1 adv with default prefs, got {adv}"
        assert "adv-90-" in adv[0]["id"]

    def test_c5_10day_visa_only_critical_no_ren_or_adv(self, user, mongo):
        # Regression: <30 days short-circuits and returns ONLY crit-*, no
        # ren-* or adv-* even though the visa is inside the renewal window.
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences",
            json={"reminder_days_advance": [30, 60, 90]},
        )
        assert r.status_code == 200

        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(10))
        assert v.status_code == 200

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()

        crit = [x for x in body["reminders"] if x["id"].startswith("crit-")]
        ren = [x for x in body["reminders"] if x["id"].startswith("ren-")]
        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        assert len(crit) == 1, f"expected critical reminder, got {body}"
        assert ren == [], f"critical branch should short-circuit ren, got {ren}"
        assert adv == [], f"critical branch should short-circuit adv, got {adv}"

    def test_d_pref_all_150day_visa_picks_largest_reached(self, user, mongo):
        r = user["session"].patch(
            f"{BASE_URL}/api/preferences",
            json={"reminder_days_advance": [30, 60, 90, 180]},
        )
        assert r.status_code == 200
        assert r.json()["reminder_days_advance"] == [180, 90, 60, 30]

        self._clear_visas(user["session"], user["user"]["id"], mongo)
        v = user["session"].post(
            f"{BASE_URL}/api/visas", json=_visa_payload(150, start_offset_days=400)
        )
        assert v.status_code == 200

        r = user["session"].get(f"{BASE_URL}/api/reminders")
        assert r.status_code == 200
        body = r.json()
        assert body["reminder_days_advance"] == [180, 90, 60, 30]

        adv = [x for x in body["reminders"] if x["id"].startswith("adv-")]
        # 150 <= 180 (yes), 150 <= 90 (no) → picks 180 (largest reached)
        assert len(adv) == 1, f"expected 1 advance reminder, got {adv}"
        assert "adv-180-" in adv[0]["id"]
        assert "180 days" in adv[0]["body"]


# =============================================================
# 3. PDF Immigration Report
# =============================================================
class TestPdfReport:
    @pytest.fixture(scope="class")
    def user(self, mongo):
        s = requests.Session()
        s.headers.update({"Content-Type": "application/json"})
        info = _register(s, "pdf")
        yield {"session": s, **info}
        mongo.trips.delete_many({"user_id": info["user"]["id"]})
        mongo.visas.delete_many({"user_id": info["user"]["id"]})
        mongo.users.delete_one({"id": info["user"]["id"]})

    def test_a_non_premium_returns_402(self, user):
        r = user["session"].get(f"{BASE_URL}/api/stats/report.pdf")
        assert r.status_code == 402, r.text
        assert "premium" in r.json().get("detail", "").lower()

    def test_b_no_auth_returns_401(self):
        r = requests.get(f"{BASE_URL}/api/stats/report.pdf")
        assert r.status_code in (401, 403)

    def test_c_premium_empty_state_returns_valid_pdf(self, user, mongo):
        mongo.users.update_one(
            {"id": user["user"]["id"]}, {"$set": {"is_premium": True}}
        )
        try:
            # Ensure truly empty state
            mongo.visas.delete_many({"user_id": user["user"]["id"]})
            mongo.trips.delete_many({"user_id": user["user"]["id"]})

            r = user["session"].get(f"{BASE_URL}/api/stats/report.pdf")
            assert r.status_code == 200, r.text
            assert "pdf" in r.headers.get("content-type", "").lower()
            body = r.content
            assert body.startswith(b"%PDF-"), body[:20]
            assert len(body) > 500, "PDF too small to be real"

            cd = r.headers.get("content-disposition", "")
            today = date.today().isoformat()
            assert f"uk-visas-immigration-report-{today}.pdf" in cd, cd

            # Optional parse
            try:
                from pypdf import PdfReader

                reader = PdfReader(io.BytesIO(body))
                assert len(reader.pages) >= 1
            except ImportError:
                pass
        finally:
            # Keep premium ON — test_d needs it
            pass

    def test_d_premium_with_data_returns_valid_pdf(self, user, mongo):
        # premium is already ON from test_c
        mongo.users.update_one(
            {"id": user["user"]["id"]}, {"$set": {"is_premium": True}}
        )

        # Seed: 1 visa + a few trips
        v = user["session"].post(
            f"{BASE_URL}/api/visas", json=_visa_payload(400, start_offset_days=200)
        )
        assert v.status_code == 200, v.text

        today = date.today()
        for i, country in enumerate(["France", "Germany", "Spain"], start=1):
            trip = {
                "country": country,
                "departure_date": (today - timedelta(days=90 + i * 10)).isoformat(),
                "return_date": (today - timedelta(days=85 + i * 10)).isoformat(),
                "reason": "Holiday",
                "notes": f"trip-{i}",
            }
            tr = user["session"].post(f"{BASE_URL}/api/trips", json=trip)
            assert tr.status_code == 200, tr.text

        r = user["session"].get(f"{BASE_URL}/api/stats/report.pdf")
        assert r.status_code == 200, r.text
        assert r.headers.get("content-type", "").lower().startswith("application/pdf")
        body = r.content
        assert body.startswith(b"%PDF-")
        assert len(body) > 1500  # non-empty report should be bigger than the empty one

        cd = r.headers.get("content-disposition", "")
        today_iso = date.today().isoformat()
        assert f"uk-visas-immigration-report-{today_iso}.pdf" in cd

        # Try parsing
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(body))
            assert len(reader.pages) >= 1
            # Extract text from first page — should contain at least one seeded value
            text = "\n".join((p.extract_text() or "") for p in reader.pages)
            assert "UK Visas" in text or "Immigration" in text or "France" in text
        except ImportError:
            pass

    def test_e_premium_revoked_returns_402_again(self, user, mongo):
        mongo.users.update_one(
            {"id": user["user"]["id"]}, {"$set": {"is_premium": False}}
        )
        r = user["session"].get(f"{BASE_URL}/api/stats/report.pdf")
        assert r.status_code == 402, r.text
