"""Probes for DELETE /api/auth/me — account deletion feature (iOS 5.1.1(v))."""
import os
import uuid
from datetime import date, timedelta, timezone, datetime
from pathlib import Path

import pytest
from dotenv import load_dotenv
from pymongo import MongoClient

# Load backend/.env so we get MONGO_URL / DB_NAME / JWT_SECRET the server uses.
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

# Sync mongo client for direct DB assertions (motor is async and its loop can
# clash with pytest's per-test event loops).
_MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
_DB_NAME = os.environ.get("DB_NAME", "uk_visas_db")
_mongo = MongoClient(_MONGO_URL)
_db = _mongo[_DB_NAME]


def _now_utc():
    return datetime.now(timezone.utc)


def _register(api_client, base_url, email=None, name="QA Del"):
    email = email or f"qa+del+{uuid.uuid4().hex[:10]}@example.com"
    password = "Password12345"
    r = api_client.post(
        f"{base_url}/api/auth/register",
        json={"email": email, "password": password, "name": name},
    )
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    data = r.json()
    return {
        "email": email,
        "password": password,
        "token": data["access_token"],
        "user_id": data["user"]["id"],
        "headers": {
            "Authorization": f"Bearer {data['access_token']}",
            "Content-Type": "application/json",
        },
    }


# ---------------- Basic delete flow ----------------
class TestDeleteAccountBasic:
    def test_delete_returns_status_deleted(self, api_client, base_url):
        u = _register(api_client, base_url)
        r = api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        assert r.status_code == 200, r.text
        assert r.json() == {"status": "deleted"}

    def test_token_rejected_after_delete(self, api_client, base_url):
        u = _register(api_client, base_url)
        api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        # Same token should now be invalid (user record purged)
        r = api_client.get(f"{base_url}/api/auth/me", headers=u["headers"])
        assert r.status_code == 401

    def test_email_released_reusable_after_delete(self, api_client, base_url):
        u = _register(api_client, base_url)
        api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        # Re-register with same email should succeed
        r = api_client.post(
            f"{base_url}/api/auth/register",
            json={"email": u["email"], "password": "Password12345", "name": "Re"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["user"]["email"] == u["email"]
        # cleanup
        new_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
        api_client.delete(f"{base_url}/api/auth/me", headers=new_headers)

    def test_login_with_old_password_fails_after_delete(self, api_client, base_url):
        u = _register(api_client, base_url)
        api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        r = api_client.post(
            f"{base_url}/api/auth/login",
            json={"email": u["email"], "password": u["password"]},
        )
        assert r.status_code == 400  # server returns 400 for bad credentials

    def test_delete_without_token_returns_401(self, api_client, base_url):
        r = api_client.delete(f"{base_url}/api/auth/me")
        assert r.status_code == 401

    def test_delete_with_bogus_token_returns_401(self, api_client, base_url):
        r = api_client.delete(
            f"{base_url}/api/auth/me",
            headers={"Authorization": "Bearer not-a-valid-jwt-abcxyz"},
        )
        assert r.status_code == 401

    def test_stats_absence_with_dead_token_returns_401_not_500(self, api_client, base_url):
        u = _register(api_client, base_url)
        api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        r = api_client.get(f"{base_url}/api/stats/absence", headers=u["headers"])
        assert r.status_code == 401, f"expected 401, got {r.status_code}: {r.text}"


# ---------------- Data purge + isolation ----------------
class TestDeleteAccountDataIsolation:
    def _seed_user_data(self, api_client, base_url, headers):
        today = date.today()
        vr = api_client.post(
            f"{base_url}/api/visas",
            headers=headers,
            json={
                "visa_type": "skilled_worker",
                "visa_name": f"TEST_del_{uuid.uuid4().hex[:6]}",
                "start_date": (today - timedelta(days=400)).isoformat(),
                "expiry_date": (today + timedelta(days=200)).isoformat(),
                "is_active": True,
            },
        )
        assert vr.status_code == 200, vr.text
        tr = api_client.post(
            f"{base_url}/api/trips",
            headers=headers,
            json={
                "country": f"TEST_{uuid.uuid4().hex[:4]}",
                "departure_date": (today - timedelta(days=30)).isoformat(),
                "return_date": (today - timedelta(days=20)).isoformat(),
            },
        )
        assert tr.status_code == 200, tr.text
        dr = api_client.post(
            f"{base_url}/api/documents",
            headers=headers,
            json={"name": f"TEST_doc_{uuid.uuid4().hex[:6]}", "doc_type": "brp"},
        )
        assert dr.status_code == 200, dr.text
        return vr.json()["id"], tr.json()["id"], dr.json()["id"]

    def test_delete_purges_owner_data_and_leaves_others_intact(self, api_client, base_url):
        a = _register(api_client, base_url)
        b = _register(api_client, base_url)
        a_visa, a_trip, a_doc = self._seed_user_data(api_client, base_url, a["headers"])
        b_visa, b_trip, b_doc = self._seed_user_data(api_client, base_url, b["headers"])

        # sanity — both users see their own data
        assert any(v["id"] == a_visa for v in api_client.get(f"{base_url}/api/visas", headers=a["headers"]).json())
        assert any(v["id"] == b_visa for v in api_client.get(f"{base_url}/api/visas", headers=b["headers"]).json())

        # delete A
        r = api_client.delete(f"{base_url}/api/auth/me", headers=a["headers"])
        assert r.status_code == 200

        # A's data is gone (verified via DB directly)
        assert _db.users.count_documents({"id": a["user_id"]}) == 0
        assert _db.visas.count_documents({"user_id": a["user_id"]}) == 0
        assert _db.trips.count_documents({"user_id": a["user_id"]}) == 0
        assert _db.documents.count_documents({"user_id": a["user_id"]}) == 0
        assert _db.devices.count_documents({"user_id": a["user_id"]}) == 0

        # B's data intact
        b_visas = api_client.get(f"{base_url}/api/visas", headers=b["headers"]).json()
        b_trips = api_client.get(f"{base_url}/api/trips", headers=b["headers"]).json()
        b_docs = api_client.get(f"{base_url}/api/documents", headers=b["headers"]).json()
        assert any(v["id"] == b_visa for v in b_visas)
        assert any(t["id"] == b_trip for t in b_trips)
        assert any(d["id"] == b_doc for d in b_docs)

        # cleanup B
        api_client.delete(f"{base_url}/api/auth/me", headers=b["headers"])

    def test_push_device_token_purged_on_delete(self, api_client, base_url):
        u = _register(api_client, base_url)
        token = f"TEST_DEVICE_{uuid.uuid4().hex[:10]}"
        rp = api_client.post(
            f"{base_url}/api/register-push",
            headers=u["headers"],
            json={"platform": "ios", "device_token": token},
        )
        assert rp.status_code == 201

        # confirm device row exists
        before = _db.devices.count_documents({"user_id": u["user_id"]})
        assert before >= 1, "device row not persisted"

        # delete
        r = api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        assert r.status_code == 200

        after = _db.devices.count_documents({"user_id": u["user_id"]})
        assert after == 0, f"devices not purged: {after} remain"


# ---------------- Stripe graceful degradation ----------------
class TestDeleteAccountStripe:
    def test_delete_succeeds_when_no_stripe_customer(self, api_client, base_url):
        """Fresh user has stripe_customer_id=None → no stripe calls, delete succeeds."""
        u = _register(api_client, base_url)
        # No billing checkout → stripe_customer_id remains None
        r = api_client.delete(f"{base_url}/api/auth/me", headers=u["headers"])
        assert r.status_code == 200
        assert r.json() == {"status": "deleted"}

    def test_delete_swallows_stripe_error_with_fake_customer_id(self, api_client, base_url):
        """Integration probe: seed user directly with a bogus stripe_customer_id.
        The live server will call stripe.Subscription.list() with a non-existent
        customer, which raises. The endpoint must swallow and still return 200.
        """
        import bcrypt as _bcrypt
        import jwt as _jwt

        uid = str(uuid.uuid4())
        email = f"qa+stripe+{uuid.uuid4().hex[:8]}@example.com"
        pwd_hash = _bcrypt.hashpw(b"Password12345", _bcrypt.gensalt()).decode("utf-8")
        _db.users.insert_one({
            "id": uid,
            "email": email,
            "name": "Stripe QA",
            "password_hash": pwd_hash,
            "is_premium": True,
            "stripe_customer_id": f"cus_nonexistent_{uuid.uuid4().hex[:12]}",
            "subscription_status": "active",
            "created_at": _now_utc(),
        })
        _db.visas.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": uid,
            "visa_type": "skilled_worker",
            "start_date": "2023-01-01",
            "expiry_date": "2027-01-01",
            "is_active": True,
            "created_at": _now_utc(),
        })

        jwt_secret = os.environ.get("JWT_SECRET", "change_me_super_secret_uk_visas_jwt_signing_key_2026")
        jwt_alg = os.environ.get("JWT_ALGORITHM", "HS256")
        payload = {
            "sub": uid,
            "exp": _now_utc() + timedelta(hours=1),
            "iat": _now_utc(),
        }
        token = _jwt.encode(payload, jwt_secret, algorithm=jwt_alg)
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

        r = api_client.delete(f"{base_url}/api/auth/me", headers=headers)
        assert r.status_code == 200, f"delete failed despite Stripe error: {r.status_code} {r.text}"
        assert r.json() == {"status": "deleted"}

        # data purged
        assert _db.users.count_documents({"id": uid}) == 0
        assert _db.visas.count_documents({"user_id": uid}) == 0

    @pytest.mark.skip(reason="Live stripe.Subscription.delete mocking not effective against out-of-process server; graceful-degradation is exercised by the fake-customer probe above.")
    def test_delete_swallows_stripe_delete_failure_placeholder(self):
        pass
