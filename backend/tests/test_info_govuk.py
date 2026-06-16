"""Tests for /api/info/* gov.uk live content integration."""
import os
import pytest
from pymongo import MongoClient


# ---------------- DB helper for cache assertions ----------------
@pytest.fixture(scope="module")
def info_cache_col():
    mongo_url = os.environ.get("MONGO_URL")
    db_name = os.environ.get("DB_NAME")
    if not mongo_url or not db_name:
        # Fallback: try reading from backend/.env
        from pathlib import Path
        env_path = Path("/app/backend/.env")
        for line in env_path.read_text().splitlines():
            if line.startswith("MONGO_URL="):
                mongo_url = line.split("=", 1)[1].strip().strip('"').strip("'")
            elif line.startswith("DB_NAME="):
                db_name = line.split("=", 1)[1].strip().strip('"').strip("'")
    assert mongo_url and db_name, "MONGO_URL/DB_NAME unavailable"
    cli = MongoClient(mongo_url)
    yield cli[db_name].info_cache
    cli.close()


EXPECTED_CATALOG_SLUGS = {
    "skilled-worker-visa",
    "uk-family-visa",
    "graduate-visa",
    "global-talent",
    "student-visa",
    "indefinite-leave-to-remain",
    "british-citizenship",
    "visa-fees",
}


# ---------------- Catalog ----------------
class TestInfoCatalog:
    def test_catalog_requires_auth(self, api_client, base_url):
        r = api_client.get(f"{base_url}/api/info/catalog")
        assert r.status_code == 401

    def test_catalog_returns_all_8_topics(self, api_client, base_url, auth_headers):
        r = api_client.get(f"{base_url}/api/info/catalog", headers=auth_headers)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "items" in body
        items = body["items"]
        assert isinstance(items, list)
        assert len(items) == 8, f"Expected 8 catalog items, got {len(items)}"
        slugs = {it["slug"] for it in items}
        assert slugs == EXPECTED_CATALOG_SLUGS, f"slug mismatch: {slugs ^ EXPECTED_CATALOG_SLUGS}"
        # Required fields per item
        for it in items:
            for field in ("key", "slug", "title", "category"):
                assert field in it, f"missing {field} in {it}"
            assert "visa_type" in it  # may be None for ilr/citizenship/fees


# ---------------- Topic fetch ----------------
class TestInfoTopic:
    def test_topic_requires_auth(self, api_client, base_url):
        r = api_client.get(f"{base_url}/api/info/topic/skilled-worker-visa")
        assert r.status_code == 401

    def test_unknown_slug_returns_404(self, api_client, base_url, auth_headers):
        r = api_client.get(f"{base_url}/api/info/topic/not-a-real-slug", headers=auth_headers)
        assert r.status_code == 404

    def test_skilled_worker_guide_doc(self, api_client, base_url, auth_headers, info_cache_col):
        # Wipe cache so we hit gov.uk fresh
        info_cache_col.delete_one({"slug": "skilled-worker-visa"})
        r = api_client.get(
            f"{base_url}/api/info/topic/skilled-worker-visa", headers=auth_headers
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["title"] == "Skilled Worker visa"
        assert body["source_url"].endswith("/skilled-worker-visa")
        assert "Open Government Licence" in body["attribution"]
        assert isinstance(body["sections"], list)
        assert len(body["sections"]) > 0, "guide doc must have parts"
        # Each section has required structure
        for sec in body["sections"]:
            assert "id" in sec and "title" in sec and "body_md" in sec
            assert isinstance(sec["body_md"], str)
            # body_md should not be raw HTML (html2text strips tags)
            assert "<p>" not in sec["body_md"]
            assert "<div" not in sec["body_md"]
        assert body.get("updated_at"), "updated_at should be populated"

    def test_british_citizenship_answer_doc(self, api_client, base_url, auth_headers, info_cache_col):
        info_cache_col.delete_one({"slug": "british-citizenship"})
        r = api_client.get(
            f"{base_url}/api/info/topic/british-citizenship", headers=auth_headers
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["source_url"].endswith("/british-citizenship")
        assert len(body["sections"]) > 0, "answer doc must have at least 1 section"
        # Should not be raw HTML
        first_body = body["sections"][0]["body_md"]
        assert isinstance(first_body, str) and len(first_body) > 0
        assert "<body>" not in first_body

    def test_visa_fees_transaction_doc(self, api_client, base_url, auth_headers, info_cache_col):
        info_cache_col.delete_one({"slug": "visa-fees"})
        r = api_client.get(
            f"{base_url}/api/info/topic/visa-fees", headers=auth_headers
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["source_url"].endswith("/visa-fees")
        sections = body["sections"]
        assert len(sections) > 0, "transaction doc must parse to >=1 section"
        # Combined section ids may include intro/more/start - at least one of them
        section_ids = {s["id"] for s in sections}
        assert section_ids & {"intro", "more", "start", "overview"}, (
            f"transaction parser should emit intro/more/start sections, got {section_ids}"
        )


# ---------------- Caching ----------------
class TestInfoCaching:
    def test_second_call_served_from_cache(
        self, api_client, base_url, auth_headers, info_cache_col
    ):
        slug = "graduate-visa"
        # Reset cache for this slug
        info_cache_col.delete_one({"slug": slug})

        # First call → populates cache
        r1 = api_client.get(f"{base_url}/api/info/topic/{slug}", headers=auth_headers)
        assert r1.status_code == 200
        body1 = r1.json()

        # Cache doc count for this slug should be exactly 1
        count_after_first = info_cache_col.count_documents({"slug": slug})
        assert count_after_first == 1

        cached_doc_after_first = info_cache_col.find_one({"slug": slug})
        fetched_at_first = cached_doc_after_first["fetched_at"]

        # Second call → must come from cache
        r2 = api_client.get(f"{base_url}/api/info/topic/{slug}", headers=auth_headers)
        assert r2.status_code == 200
        body2 = r2.json()

        # Same payload
        assert body1 == body2

        # Still exactly 1 doc, and fetched_at unchanged
        count_after_second = info_cache_col.count_documents({"slug": slug})
        assert count_after_second == 1, "second call must not create a new cache doc"

        cached_doc_after_second = info_cache_col.find_one({"slug": slug})
        assert cached_doc_after_second["fetched_at"] == fetched_at_first, (
            "fetched_at should not change on cache hit"
        )
