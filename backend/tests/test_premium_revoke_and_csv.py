"""
Verification probes for:
  * Fix 1: Premium revoked for chloematthews499@gmail.com (id e902dcba-9a52-477d-a46b-be04c8fcb9dd)
  * Fix 2: CSV export improvements (BOM, DD/MM/YYYY, CRLF, quoting, headers)
"""
import os
import uuid
from datetime import date

import bcrypt
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL", "https://uk-status.preview.emergentagent.com"
).rstrip("/")

CHLOE_ID = "e902dcba-9a52-477d-a46b-be04c8fcb9dd"
CHLOE_EMAIL = "chloematthews499@gmail.com"


@pytest.fixture(scope="module")
def mongo():
    client = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
    db = client[os.environ.get("DB_NAME", "uk_visas_db")]
    yield db
    client.close()


# ============================================================
# Fix 1 - Premium revoked for chloe
# ============================================================
class TestPremiumRevoked:
    def test_db_state_is_revoked(self, mongo):
        u = mongo.users.find_one({"id": CHLOE_ID})
        assert u is not None, "User with expected id must still exist"
        assert u["email"] == CHLOE_EMAIL
        assert u.get("is_premium") is False, f"is_premium should be False, got {u.get('is_premium')!r}"
        assert u.get("subscription_status") == "canceled", (
            f"subscription_status should be 'canceled', got {u.get('subscription_status')!r}"
        )
        # Sanity: other fields intact
        assert u.get("name") == "Chloe"
        assert u.get("stripe_customer_id") == "cus_UwyesaoEhNTH3y"
        assert "password_hash" in u  # still has creds

    def test_authenticated_call_returns_402(self, mongo):
        """Reset password temporarily so we can log in as chloe, hit /stats/export, then restore."""
        original = mongo.users.find_one({"id": CHLOE_ID})
        assert original is not None
        original_hash = original["password_hash"]
        temp_password = f"Temp!{uuid.uuid4().hex[:12]}"
        temp_hash = bcrypt.hashpw(temp_password.encode(), bcrypt.gensalt()).decode()

        try:
            # Swap hash
            mongo.users.update_one({"id": CHLOE_ID}, {"$set": {"password_hash": temp_hash}})

            r = requests.post(
                f"{BASE_URL}/api/auth/login",
                json={"email": CHLOE_EMAIL, "password": temp_password},
                timeout=15,
            )
            assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
            token = r.json()["access_token"]

            r2 = requests.get(
                f"{BASE_URL}/api/stats/export",
                headers={"Authorization": f"Bearer {token}"},
                timeout=15,
            )
            assert r2.status_code == 402, (
                f"Expected 402 (premium required), got {r2.status_code}: {r2.text[:200]}"
            )
            assert "Premium" in r2.text or "premium" in r2.text
        finally:
            # Always restore original hash + confirm revoke fields untouched
            mongo.users.update_one(
                {"id": CHLOE_ID},
                {"$set": {
                    "password_hash": original_hash,
                    "is_premium": False,
                    "subscription_status": "canceled",
                }},
            )
            after = mongo.users.find_one({"id": CHLOE_ID})
            assert after["password_hash"] == original_hash
            assert after.get("is_premium") is False
            assert after.get("subscription_status") == "canceled"


# ============================================================
# Fix 2 - CSV export re-verification with special chars
# ============================================================
class TestCsvExportFresh:
    @pytest.fixture(scope="class")
    def premium_user(self, mongo):
        email = f"qa_csv_{uuid.uuid4().hex[:8]}@example.com"
        password = "Password12345"
        r = requests.post(
            f"{BASE_URL}/api/auth/register",
            json={"email": email, "password": password, "name": "QA CSV"},
            timeout=15,
        )
        assert r.status_code == 200, r.text
        data = r.json()
        uid = data["user"]["id"]
        token = data["access_token"]

        # Mark premium via direct DB update
        mongo.users.update_one({"id": uid}, {"$set": {"is_premium": True, "subscription_status": "active"}})

        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

        # Add 3 trips with special chars
        trips = [
            {
                "country": "Paris, France",
                "departure_date": "2025-01-05",
                "return_date": "2025-01-15",
                "reason": "Holiday",
                "notes": "trip A",
            },
            {
                "country": "São Paulo",
                "departure_date": "2025-03-10",
                "return_date": "2025-03-20",
                "reason": "Business",
                "notes": "trip B, second one",
            },
            {
                "country": 'Kyiv "UA"',
                "departure_date": "2025-05-01",
                "return_date": "2025-05-08",
                "reason": "Family",
                "notes": 'quote"inside',
            },
        ]
        for t in trips:
            rr = requests.post(f"{BASE_URL}/api/trips", json=t, headers=headers, timeout=15)
            assert rr.status_code in (200, 201), f"trip create failed: {rr.status_code} {rr.text}"

        yield {"email": email, "token": token, "user_id": uid, "trips": trips}

        # Cleanup
        mongo.trips.delete_many({"user_id": uid})
        mongo.users.delete_one({"id": uid})

    def test_headers_and_body(self, premium_user):
        r = requests.get(
            f"{BASE_URL}/api/stats/export",
            headers={"Authorization": f"Bearer {premium_user['token']}"},
            timeout=15,
        )
        assert r.status_code == 200, f"{r.status_code} {r.text[:200]}"

        # Content-Type: text/csv; charset=utf-8
        ctype = r.headers.get("Content-Type", "")
        assert "text/csv" in ctype.lower(), f"Content-Type = {ctype!r}"
        assert "charset=utf-8" in ctype.lower(), f"Content-Type = {ctype!r}"

        # Content-Disposition: attachment; filename="uk-visas-travel-history-YYYY-MM-DD.csv"
        cdisp = r.headers.get("Content-Disposition", "")
        today = date.today().isoformat()
        expected_disp = f'attachment; filename="uk-visas-travel-history-{today}.csv"'
        assert cdisp == expected_disp, f"Content-Disposition = {cdisp!r}, expected {expected_disp!r}"

        raw = r.content  # bytes for BOM check
        assert raw.startswith(b"\xef\xbb\xbf"), f"CSV must start with UTF-8 BOM, got {raw[:6]!r}"

        text = raw.decode("utf-8")
        assert text.startswith("\ufeff"), "Decoded text must start with BOM char"

        # CRLF line endings
        body_after_bom = text[1:]
        first_break = body_after_bom.find("\n")
        assert first_break > 0, "no line break in body"
        assert body_after_bom[first_break - 1] == "\r", "line endings must be CRLF"
        # Ensure NO bare \n exists that is not preceded by \r
        for i, ch in enumerate(body_after_bom):
            if ch == "\n":
                assert body_after_bom[i - 1] == "\r", f"bare LF at position {i}"

        # Header row is exactly 'Destination,Departure,Return,Days,Reason,Notes' (after BOM, before first CRLF)
        header_line = body_after_bom.split("\r\n", 1)[0]
        assert header_line == "Destination,Departure,Return,Days,Reason,Notes", (
            f"header row = {header_line!r}"
        )

        rows = body_after_bom.split("\r\n")
        # trailing empty (file ends with CRLF) + header + 3 data rows
        data_rows = [r for r in rows[1:] if r]
        assert len(data_rows) == 3, f"expected 3 data rows, got {len(data_rows)}: {data_rows}"

        # Rows sorted by departure_date DESC — so first row is Kyiv 2025-05-01
        first, second, third = data_rows

        # Row 1: Kyiv "UA" — dep 01/05/2025, ret 08/05/2025, 8 days
        # quoting: "Kyiv ""UA"""
        assert first.startswith('"Kyiv ""UA""'), f"first row quoting wrong: {first!r}"
        assert ",01/05/2025,08/05/2025,8," in first, f"first row dates/days wrong: {first!r}"
        assert first.endswith(',Family,"quote""inside"') or ',Family,"quote""inside"' in first, (
            f"notes escaping wrong: {first!r}"
        )

        # Row 2: São Paulo — dep 10/03/2025, ret 20/03/2025, 11 days
        # No comma/quote in destination, so unquoted
        assert second.startswith("São Paulo,"), f"second row starts wrong: {second!r}"
        assert ",10/03/2025,20/03/2025,11," in second, f"second row dates wrong: {second!r}"
        # Notes 'trip B, second one' contains comma -> quoted
        assert '"trip B, second one"' in second, f"notes with comma not quoted: {second!r}"

        # Row 3: Paris, France — dep 05/01/2025, ret 15/01/2025, 11 days
        # destination has comma -> quoted
        assert third.startswith('"Paris, France",'), f"third row destination not quoted: {third!r}"
        assert ",05/01/2025,15/01/2025,11," in third, f"third row dates wrong: {third!r}"
