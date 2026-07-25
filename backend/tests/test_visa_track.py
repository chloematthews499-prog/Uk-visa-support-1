"""Tests for the new visa_track (Exceptional Talent vs Exceptional Promise) feature
on Global Talent visas. Track affects the ILR eligible date (3y vs 5y).
"""
from datetime import date, timedelta


def _cleanup_visas(api_client, base_url, auth_headers):
    """Remove all existing visas so eligibility is deterministic per test."""
    r = api_client.get(f"{base_url}/api/visas", headers=auth_headers)
    if r.status_code == 200:
        for v in r.json():
            api_client.delete(f"{base_url}/api/visas/{v['id']}", headers=auth_headers)


class TestVisaTrackGlobalTalent:
    """Global Talent + visa_track drives ILR path (3y talent vs 5y promise)."""

    def test_global_talent_exceptional_talent_is_3_years(
        self, api_client, base_url, auth_headers
    ):
        _cleanup_visas(api_client, base_url, auth_headers)
        payload = {
            "visa_type": "global_talent",
            "visa_name": "TEST_GT_TALENT",
            "visa_track": "exceptional_talent",
            "start_date": "2024-01-01",
            "expiry_date": "2029-01-01",
            "is_active": True,
        }
        r = api_client.post(f"{base_url}/api/visas", headers=auth_headers, json=payload)
        assert r.status_code == 200, r.text
        v = r.json()
        assert v["visa_track"] == "exceptional_talent"
        vid = v["id"]

        r = api_client.get(f"{base_url}/api/stats/eligibility", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["has_visa"] is True
        assert body["active_visa_type"] == "global_talent"
        assert body["active_visa_track"] == "exceptional_talent"
        assert body["ilr_required_years"] == 3
        # 2024-01-01 + int(365.25*3)=1095 days → 2026-12-31
        assert body["ilr_eligible_date"] in ("2026-12-31", "2027-01-01")

        api_client.delete(f"{base_url}/api/visas/{vid}", headers=auth_headers)

    def test_global_talent_exceptional_promise_is_5_years(
        self, api_client, base_url, auth_headers
    ):
        _cleanup_visas(api_client, base_url, auth_headers)
        payload = {
            "visa_type": "global_talent",
            "visa_name": "TEST_GT_PROMISE",
            "visa_track": "exceptional_promise",
            "start_date": "2024-01-01",
            "expiry_date": "2029-01-01",
            "is_active": True,
        }
        r = api_client.post(f"{base_url}/api/visas", headers=auth_headers, json=payload)
        assert r.status_code == 200, r.text
        v = r.json()
        assert v["visa_track"] == "exceptional_promise"
        vid = v["id"]

        r = api_client.get(f"{base_url}/api/stats/eligibility", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["active_visa_type"] == "global_talent"
        assert body["active_visa_track"] == "exceptional_promise"
        assert body["ilr_required_years"] == 5
        # 2024-01-01 + int(365.25*5)=1826 days → 2028-12-31
        assert body["ilr_eligible_date"] in ("2028-12-31", "2029-01-01")

        api_client.delete(f"{base_url}/api/visas/{vid}", headers=auth_headers)

    def test_global_talent_without_track_defaults_to_3_years(
        self, api_client, base_url, auth_headers
    ):
        """Backwards compatibility: pre-existing visas with no track = 3y talent."""
        _cleanup_visas(api_client, base_url, auth_headers)
        payload = {
            "visa_type": "global_talent",
            "visa_name": "TEST_GT_NOTRACK",
            "start_date": "2024-01-01",
            "expiry_date": "2029-01-01",
            "is_active": True,
        }
        r = api_client.post(f"{base_url}/api/visas", headers=auth_headers, json=payload)
        assert r.status_code == 200, r.text
        v = r.json()
        assert v.get("visa_track") is None
        vid = v["id"]

        r = api_client.get(f"{base_url}/api/stats/eligibility", headers=auth_headers)
        body = r.json()
        assert body["ilr_required_years"] == 3
        assert body["active_visa_track"] is None

        api_client.delete(f"{base_url}/api/visas/{vid}", headers=auth_headers)

    def test_skilled_worker_ignores_visa_track(self, api_client, base_url, auth_headers):
        """Non-Global-Talent visas should ignore the track modifier."""
        _cleanup_visas(api_client, base_url, auth_headers)
        payload = {
            "visa_type": "skilled_worker",
            "visa_name": "TEST_SW_TRACK",
            "visa_track": "exceptional_promise",  # nonsensical but accepted
            "start_date": "2024-01-01",
            "expiry_date": "2029-01-01",
            "is_active": True,
        }
        r = api_client.post(f"{base_url}/api/visas", headers=auth_headers, json=payload)
        assert r.status_code == 200, r.text
        vid = r.json()["id"]

        r = api_client.get(f"{base_url}/api/stats/eligibility", headers=auth_headers)
        body = r.json()
        # Skilled worker stays at 5y regardless of track
        assert body["ilr_required_years"] == 5
        assert body["active_visa_type"] == "skilled_worker"

        api_client.delete(f"{base_url}/api/visas/{vid}", headers=auth_headers)

    def test_list_visas_includes_visa_track_field(
        self, api_client, base_url, auth_headers
    ):
        _cleanup_visas(api_client, base_url, auth_headers)
        r = api_client.post(
            f"{base_url}/api/visas",
            headers=auth_headers,
            json={
                "visa_type": "global_talent",
                "visa_track": "exceptional_promise",
                "start_date": "2024-01-01",
                "expiry_date": "2029-01-01",
                "is_active": True,
            },
        )
        assert r.status_code == 200
        vid = r.json()["id"]

        r = api_client.get(f"{base_url}/api/visas", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        target = next((x for x in items if x["id"] == vid), None)
        assert target is not None
        assert "visa_track" in target
        assert target["visa_track"] == "exceptional_promise"

        api_client.delete(f"{base_url}/api/visas/{vid}", headers=auth_headers)

    def test_patch_visa_track_recomputes_eligibility(
        self, api_client, base_url, auth_headers
    ):
        _cleanup_visas(api_client, base_url, auth_headers)
        # Start as exceptional_talent → 3y
        r = api_client.post(
            f"{base_url}/api/visas",
            headers=auth_headers,
            json={
                "visa_type": "global_talent",
                "visa_track": "exceptional_talent",
                "start_date": "2024-01-01",
                "expiry_date": "2029-01-01",
                "is_active": True,
            },
        )
        assert r.status_code == 200
        vid = r.json()["id"]

        r = api_client.get(f"{base_url}/api/stats/eligibility", headers=auth_headers)
        assert r.json()["ilr_required_years"] == 3

        # PATCH → exceptional_promise
        r = api_client.patch(
            f"{base_url}/api/visas/{vid}",
            headers=auth_headers,
            json={"visa_track": "exceptional_promise"},
        )
        assert r.status_code == 200, r.text
        assert r.json()["visa_track"] == "exceptional_promise"

        # Now eligibility should recompute to 5 years
        r = api_client.get(f"{base_url}/api/stats/eligibility", headers=auth_headers)
        body = r.json()
        assert body["ilr_required_years"] == 5
        assert body["active_visa_track"] == "exceptional_promise"
        assert body["ilr_eligible_date"] in ("2028-12-31", "2029-01-01")

        api_client.delete(f"{base_url}/api/visas/{vid}", headers=auth_headers)


class TestVisaTrackValidation:
    def test_invalid_visa_track_rejected(self, api_client, base_url, auth_headers):
        """Pydantic Literal must reject unknown values."""
        _cleanup_visas(api_client, base_url, auth_headers)
        r = api_client.post(
            f"{base_url}/api/visas",
            headers=auth_headers,
            json={
                "visa_type": "global_talent",
                "visa_track": "unknown_track",
                "start_date": "2024-01-01",
                "expiry_date": "2029-01-01",
                "is_active": True,
            },
        )
        assert r.status_code == 422
