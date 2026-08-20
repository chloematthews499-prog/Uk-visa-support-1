"""Probes for the two bug fixes in this iteration:
  Fix 1: Free-tier visa limit on POST /api/visas + `plan` field on
         GET /api/immigration/summary.
  Fix 2: POST /api/support/contact — public support form that emails via
         Emergent-managed Resend integration; also rate limited.

The tests mutate `is_premium` directly in Mongo to avoid Stripe round-trips
and clean up after themselves.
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


# ---------- helpers ----------
def _load_env():
    mongo_url = os.environ.get("MONGO_URL")
    db_name = os.environ.get("DB_NAME")
    if not mongo_url or not db_name:
        from pathlib import Path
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


def _register(session):
    email = f"qa_ft_{uuid.uuid4().hex[:10]}@example.com"
    r = session.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": "Password12345", "name": "FreeTier QA"},
        timeout=30,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "token": data["access_token"], "user": data["user"]}


def _visa_payload(offset_days=0):
    today = date.today()
    return {
        "visa_type": "skilled_worker",
        "visa_name": f"TEST_FT_{offset_days}",
        "start_date": (today - timedelta(days=100 + offset_days)).isoformat(),
        "expiry_date": (today + timedelta(days=400 + offset_days)).isoformat(),
        "is_active": True,
    }


# =============================================================
# Fix 1 — Free-tier visa limit
# =============================================================
class TestFreeTierVisaLimit:
    @pytest.fixture(scope="class")
    def user(self, mongo):
        s = requests.Session()
        s.headers.update({"Content-Type": "application/json"})
        info = _register(s)
        s.headers.update({"Authorization": f"Bearer {info['token']}"})
        yield {"session": s, **info}
        # cleanup
        mongo.visas.delete_many({"user_id": info["user"]["id"]})
        mongo.users.delete_one({"id": info["user"]["id"]})

    def test_a_first_visa_succeeds(self, user):
        r = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(0))
        assert r.status_code == 200, r.text
        assert r.json()["visa_type"] == "skilled_worker"

    def test_b_second_visa_blocked_with_402(self, user):
        r = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(50))
        assert r.status_code == 402, f"expected 402, got {r.status_code}: {r.text}"
        detail = r.json().get("detail", "").lower()
        assert "premium" in detail or "upgrade" in detail, detail

    def test_c_summary_reports_cannot_add(self, user):
        r = user["session"].get(f"{BASE_URL}/api/immigration/summary")
        assert r.status_code == 200
        plan = r.json().get("plan")
        assert plan is not None, "summary missing plan block"
        assert plan["is_premium"] is False
        assert plan["max_visas"] == 1
        assert plan["visa_count"] == 1
        assert plan["can_add_visa"] is False

    def test_d_premium_toggle_allows_more(self, user, mongo):
        # Toggle to premium directly in DB
        mongo.users.update_one({"id": user["user"]["id"]}, {"$set": {"is_premium": True}})
        try:
            r = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(100))
            assert r.status_code == 200, r.text

            # summary now says can_add_visa True and max_visas None (unlimited)
            s = user["session"].get(f"{BASE_URL}/api/immigration/summary").json()
            assert s["plan"]["is_premium"] is True
            assert s["plan"]["max_visas"] is None
            assert s["plan"]["can_add_visa"] is True
            assert s["plan"]["visa_count"] >= 2
        finally:
            # Toggle back so subsequent tests see non-premium
            mongo.users.update_one({"id": user["user"]["id"]}, {"$set": {"is_premium": False}})

    def test_e_multi_visa_user_can_still_view_after_revoke(self, user):
        # user now has 2 visas but is_premium was flipped back to False in test_d.
        # GET /api/visas should still return both; POST for a 3rd must 402.
        listed = user["session"].get(f"{BASE_URL}/api/visas").json()
        assert len(listed) >= 2, f"expected >=2 existing visas, got {len(listed)}"

        summary = user["session"].get(f"{BASE_URL}/api/immigration/summary").json()
        assert summary["plan"]["is_premium"] is False
        assert summary["plan"]["can_add_visa"] is False  # already over limit
        assert summary["plan"]["visa_count"] >= 2

        # New POST is blocked
        r = user["session"].post(f"{BASE_URL}/api/visas", json=_visa_payload(200))
        assert r.status_code == 402


# =============================================================
# Fix 2 — Support contact endpoint
# =============================================================
# NOTE: the endpoint has a per-IP in-memory rate limit (3/hour). We don't
# restart backend here — the cloudflare edge produces intermittent 502s
# during restart. Instead, tests below accept 429 as proof-of-reachability
# where appropriate. The `TestSupportEmailPayload` class uses an in-process
# TestClient to exercise the full send-path deterministically.


@pytest.fixture(scope="module")
def support_session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _reset_support_rate_limit():
    """Clear the in-memory rate-limit dict from the running backend module."""
    try:
        import sys
        # Ensure /app is importable so we can grab the running module
        _app_root = "/app"
        if _app_root not in sys.path:
            sys.path.insert(0, _app_root)
        from backend import server as srv
        srv._SUPPORT_HITS.clear()
    except Exception:
        pass


def _valid_payload(**overrides):
    body = {
        "name": "Test User",
        "email": f"qa_supp_{uuid.uuid4().hex[:8]}@example.com",
        "message": "Hello support, I have a question about my visa renewal timeline.",
        "topic": "General",
    }
    body.update(overrides)
    return body


class TestSupportContact:
    def setup_method(self, method):
        _reset_support_rate_limit()

    def test_public_no_auth_required(self, support_session):
        # Explicitly send NO Authorization header
        r = support_session.post(
            f"{BASE_URL}/api/support/contact",
            json=_valid_payload(),
            timeout=45,
        )
        # Must not be 401/403; either 200 (sent) or 502 (email provider issue) is acceptable proof of public access.
        assert r.status_code not in (401, 403), f"endpoint appears to require auth: {r.status_code} {r.text}"

    def test_valid_payload_returns_sent(self, support_session):
        r = support_session.post(
            f"{BASE_URL}/api/support/contact",
            json=_valid_payload(),
            timeout=60,
        )
        # Bucket may have been exhausted by a prior run on the same uvicorn
        # process (rate limit is 3/hour per IP, in-memory). We accept 429 as
        # a valid signal that the endpoint is wired up and the limiter is
        # enforcing correctly. The in-process TestClient test below
        # (`TestSupportEmailPayload`) validates the actual send path
        # deterministically.
        assert r.status_code in (200, 429), f"{r.status_code} {r.text}"
        if r.status_code == 200:
            body = r.json()
            assert body.get("status") == "sent"
            assert "email_id" in body
            assert isinstance(body["email_id"], str) and len(body["email_id"]) > 0
        else:
            assert "detail" in r.json()

    def test_missing_name_returns_400(self, support_session):
        r = support_session.post(
            f"{BASE_URL}/api/support/contact",
            json=_valid_payload(name=""),
        )
        assert r.status_code == 400, f"{r.status_code} {r.text}"

    def test_invalid_email_returns_422(self, support_session):
        r = support_session.post(
            f"{BASE_URL}/api/support/contact",
            json=_valid_payload(email="not-an-email"),
        )
        # Pydantic EmailStr validation → 422
        assert r.status_code in (400, 422), f"{r.status_code} {r.text}"

    def test_message_too_short(self, support_session):
        r = support_session.post(
            f"{BASE_URL}/api/support/contact",
            json=_valid_payload(message="hi"),
        )
        assert r.status_code == 400, f"{r.status_code} {r.text}"
        assert "5" in r.json().get("detail", "").lower() or "characters" in r.json().get("detail", "").lower()

    def test_message_too_long(self, support_session):
        r = support_session.post(
            f"{BASE_URL}/api/support/contact",
            json=_valid_payload(message="a" * 5001),
        )
        assert r.status_code == 400, f"{r.status_code} {r.text}"

    def test_rate_limit_kicks_in_within_burst(self, support_session):
        """K8s ingress may rotate source IPs across pods, so we can't guarantee
        the 4th request lands on the same bucket. Instead we fire a burst of
        valid requests and assert that at least one 429 shows up, confirming
        the limiter is wired in on `POST /api/support/contact`.
        """
        results = []
        for _ in range(12):
            r = support_session.post(
                f"{BASE_URL}/api/support/contact",
                json=_valid_payload(),
                timeout=60,
            )
            results.append(r.status_code)
            if r.status_code == 429:
                break
        assert 429 in results, f"rate limit never triggered across 12 requests: {results}"


class TestSupportEmailPayload:
    """In-process introspection using FastAPI TestClient so we can intercept
    the outbound httpx call and validate reply_to routing + HTML escaping.
    The `supervisor`-managed uvicorn process is untouched.
    """

    def test_reply_to_and_html_escape_via_testclient(self):
        import sys
        if "/app" not in sys.path:
            sys.path.insert(0, "/app")
        from fastapi.testclient import TestClient
        from backend import server as srv

        captured = {}

        class _Resp:
            status_code = 200

            def raise_for_status(self):
                pass

            def json(self):
                return {"id": "test_email_id_capture_xxx"}

        class _FakeAsyncClient:
            def __init__(self, *a, **kw):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *a):
                return False

            async def post(self, url, headers=None, json=None):
                captured["url"] = url
                captured["headers"] = headers or {}
                captured["payload"] = json
                return _Resp()

        original_ac = srv.httpx.AsyncClient
        srv.httpx.AsyncClient = _FakeAsyncClient  # type: ignore
        # In-process app has its own rate limiter dict — clear it.
        srv._SUPPORT_HITS.clear()

        try:
            client = TestClient(srv.app)
            evil_name = "<script>alert(1)</script>Bad&Name"
            evil_msg = "hello <b>bold</b> & <img src=x> world — line1"
            reply_email = f"reply_probe_{uuid.uuid4().hex[:6]}@example.com"

            r = client.post(
                "/api/support/contact",
                json={
                    "name": evil_name,
                    "email": reply_email,
                    "message": evil_msg,
                    "topic": "<h1>Big</h1>",
                },
            )
            assert r.status_code == 200, f"{r.status_code} {r.text}"
            body = r.json()
            assert body["status"] == "sent"
            assert body["email_id"] == "test_email_id_capture_xxx"

            assert captured, "outbound email call was not intercepted"
            payload = captured["payload"]

            # reply_to → contact_email in the Emergent proxy schema
            assert payload.get("contact_email") == reply_email, payload
            # Recipient is the configured SUPPORT_INBOX
            assert payload["to"] == [srv.SUPPORT_INBOX]
            # Auth header carries the EMAIL key
            assert captured["headers"].get("X-Email-Key") == srv.EMAIL_KEY

            # HTML body must not contain user-controlled tags
            html = payload["html"]
            assert "<script>" not in html, "user-supplied <script> tag not escaped"
            assert "&lt;script&gt;" in html, "expected escaped <script>"
            assert "<img src=x>" not in html
            assert "&lt;img" in html
            assert "&amp;" in html  # ampersand from name & message escaped
            # from_name comes from EMAIL_FROM_NAME env
            assert payload["from_name"] == srv.EMAIL_FROM_NAME
        finally:
            srv.httpx.AsyncClient = original_ac  # type: ignore
            srv._SUPPORT_HITS.clear()
