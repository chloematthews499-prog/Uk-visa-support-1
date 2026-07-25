"""Shared fixtures for UK Visas backend tests."""
import os
import sys
import uuid
import requests
import pytest

# Ensure `/app` is on sys.path so `from backend import server` works
# regardless of pytest invocation cwd.
_APP_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if _APP_ROOT not in sys.path:
    sys.path.insert(0, _APP_ROOT)

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://uk-status.preview.emergentagent.com",
).rstrip("/")


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def registered_user(api_client):
    """Register a fresh user once per session and return token + user."""
    email = f"qa+e2e+{uuid.uuid4().hex[:8]}@example.com"
    password = "Password12345"
    r = api_client.post(
        f"{BASE_URL}/api/auth/register",
        json={"email": email, "password": password, "name": "QA User"},
    )
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    data = r.json()
    return {
        "email": email,
        "password": password,
        "token": data["access_token"],
        "user": data["user"],
    }


@pytest.fixture(scope="session")
def auth_headers(registered_user):
    return {
        "Authorization": f"Bearer {registered_user['token']}",
        "Content-Type": "application/json",
    }
