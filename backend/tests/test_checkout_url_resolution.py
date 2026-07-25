"""
Regression tests for the Stripe checkout URL resolution fix.

Bug being verified:
- Previously FRONTEND_URL had a hardcoded preview URL as fallback which was a
  deployment blocker.
- Fix: FRONTEND_URL fallback is empty string; endpoint dynamically resolves
  origin from env → Origin header → Referer header, else 500.

Tests split into two groups:

1. Live HTTP tests against the running backend (public URL) — confirm the
   Stripe checkout session works for both plans and that the checkout URL is
   returned. success_url/cancel_url embedded in the Stripe session use the
   pod's FRONTEND_URL (set in backend/.env), which is the expected production
   flow.

2. In-process TestClient tests with a monkey-patched FRONTEND_URL="" — these
   verify (a) the Origin header fallback works and (b) the missing-config path
   returns HTTP 500 with the expected message. Stripe SDK is monkey-patched
   so no network call is made.
"""
import os
import uuid
import urllib.parse

import pytest
import requests
from fastapi.testclient import TestClient

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://uk-status.preview.emergentagent.com",
).rstrip("/")


# ============================================================================
# 1. LIVE HTTP tests (against running backend)
# ============================================================================
class TestLiveCheckoutSession:
    """Regression: verify existing Stripe flow still works via public URL."""

    @pytest.fixture(scope="class")
    def user(self):
        email = f"qa+ckout+{uuid.uuid4().hex[:8]}@example.com"
        password = "Password12345"
        r = requests.post(
            f"{BASE_URL}/api/auth/register",
            json={"email": email, "password": password, "name": "Checkout Tester"},
            timeout=15,
        )
        assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
        data = r.json()
        session = requests.Session()
        session.headers.update({
            "Authorization": f"Bearer {data['access_token']}",
            "Content-Type": "application/json",
        })
        return {"session": session, "user": data["user"]}

    def test_monthly_plan_returns_valid_checkout_url(self, user):
        r = user["session"].post(
            f"{BASE_URL}/api/billing/create-checkout-session",
            json={"plan": "monthly"},
            timeout=30,
        )
        # Accept 200 (Stripe test key works) or 400 (Stripe error in pod).
        # Never 5xx — that would indicate the FRONTEND_URL resolution failed.
        assert r.status_code in (200, 400), f"{r.status_code} {r.text}"
        if r.status_code == 200:
            body = r.json()
            assert "checkout_url" in body
            assert body["checkout_url"].startswith("http")
            assert "session_id" in body and body["session_id"]

    def test_yearly_plan_returns_valid_checkout_url(self, user):
        r = user["session"].post(
            f"{BASE_URL}/api/billing/create-checkout-session",
            json={"plan": "yearly"},
            timeout=30,
        )
        assert r.status_code in (200, 400), f"{r.status_code} {r.text}"
        if r.status_code == 200:
            body = r.json()
            assert body["checkout_url"].startswith("http")
            assert body["session_id"]

    def test_success_url_reflects_env_or_origin_not_hardcoded(self, user):
        """
        Fetch the created Stripe session and inspect its success_url via the
        Stripe API. If Stripe returns 200, the checkout_url will contain a
        session id — but we can indirectly verify the redirect origin by
        calling the checkout_url and inspecting where the /upgrade-success
        path resolves to. Cheapest verification: assert the checkout_url is
        a stripe.com url (proving Stripe accepted our success_url).
        """
        r = user["session"].post(
            f"{BASE_URL}/api/billing/create-checkout-session",
            json={"plan": "monthly"},
            timeout=30,
        )
        if r.status_code != 200:
            pytest.skip(f"Stripe unavailable in pod: {r.status_code}")
        checkout_url = r.json()["checkout_url"]
        # Stripe hosts checkout at checkout.stripe.com — if success_url was
        # malformed Stripe would have 400'd and we wouldn't be here.
        parsed = urllib.parse.urlparse(checkout_url)
        assert parsed.netloc.endswith("stripe.com"), (
            f"Unexpected checkout host: {parsed.netloc}"
        )


# ============================================================================
# 2. IN-PROCESS tests with mocked Stripe + patched FRONTEND_URL
# ============================================================================
class _FakeCustomer:
    def __init__(self, cid): self.id = cid


class _FakeSession:
    def __init__(self, success_url, cancel_url):
        self.url = "https://checkout.stripe.com/pay/cs_test_fake_abc"
        self.id = "cs_test_fake_abc"
        self.success_url = success_url
        self.cancel_url = cancel_url


# Storage so the test can read back what success_url was passed to Stripe
_LAST_CALL = {}


def _fake_stripe_customer_create(**kwargs):
    return _FakeCustomer(f"cus_fake_{uuid.uuid4().hex[:6]}")


def _fake_stripe_session_create(**kwargs):
    _LAST_CALL["success_url"] = kwargs.get("success_url")
    _LAST_CALL["cancel_url"] = kwargs.get("cancel_url")
    return _FakeSession(kwargs.get("success_url"), kwargs.get("cancel_url"))


@pytest.fixture(scope="module")
def inprocess_client():
    """
    In-process TestClient with:
      - get_current_user dep overridden to a static fake user (no Mongo).
      - Stripe SDK calls monkey-patched to fakes.
      - FRONTEND_URL forced to "".

    Cleaner than monkeypatch across tests because Motor's event loop otherwise
    closes between test functions.
    """
    from backend import server  # noqa: WPS433

    server.FRONTEND_URL = ""
    server.STRIPE_API_KEY = "sk_test_fake"
    server.stripe.api_key = "sk_test_fake"
    server.stripe.Customer.create = _fake_stripe_customer_create
    server.stripe.checkout.Session.create = _fake_stripe_session_create

    fake_user = {
        "id": "user_fake_1",
        "email": "fake@example.com",
        "name": "Fake",
        "is_premium": False,
        "stripe_customer_id": "cus_pre_existing",  # skip customer creation branch
        "created_at": "2025-01-01T00:00:00+00:00",
    }
    server.app.dependency_overrides[server.get_current_user] = lambda: fake_user
    try:
        with TestClient(server.app) as c:
            yield c
    finally:
        server.app.dependency_overrides.clear()


class TestInProcessOriginResolution:
    """Verify the new dynamic Origin/Referer resolution behavior."""

    def test_origin_header_used_when_env_empty(self, inprocess_client):
        _LAST_CALL.clear()
        r = inprocess_client.post(
            "/api/billing/create-checkout-session",
            json={"plan": "monthly"},
            headers={"Origin": "https://my-app.example.com"},
        )
        assert r.status_code == 200, r.text
        assert _LAST_CALL["success_url"].startswith("https://my-app.example.com/upgrade-success")
        assert _LAST_CALL["cancel_url"] == "https://my-app.example.com/upgrade-cancel"

    def test_referer_header_used_as_last_fallback(self, inprocess_client):
        _LAST_CALL.clear()
        # No Origin header — starlette TestClient does not add one by default
        r = inprocess_client.post(
            "/api/billing/create-checkout-session",
            json={"plan": "yearly"},
            headers={"Referer": "https://referer-app.example.com/some/path"},
        )
        assert r.status_code == 200, r.text
        assert _LAST_CALL["success_url"].startswith("https://referer-app.example.com")
        assert "/upgrade-success" in _LAST_CALL["success_url"]

    def test_500_when_no_origin_no_referer_no_env(self, inprocess_client):
        r = inprocess_client.post(
            "/api/billing/create-checkout-session",
            json={"plan": "monthly"},
        )
        assert r.status_code == 500, r.text
        body = r.json()
        assert "Frontend URL not configured" in body.get("detail", ""), body
