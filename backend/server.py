"""UK Visas backend - immigration tracking app."""
import os
import logging
import uuid
from pathlib import Path
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Literal

import httpx
import jwt
import bcrypt
import stripe
from bs4 import BeautifulSoup
import html2text
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Header
from fastapi.responses import HTMLResponse
from fastapi.security import OAuth2PasswordBearer
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# Config
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRES_HOURS = int(os.environ.get("JWT_EXPIRES_HOURS", "720"))
EMERGENT_PUSH_KEY = os.environ.get("EMERGENT_PUSH_KEY", "placeholder")
PUSH_BASE_URL = "https://integrations.emergentagent.com"
STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY", "")
PREMIUM_MONTHLY_AMOUNT = float(os.environ.get("PREMIUM_MONTHLY_AMOUNT", "4.99"))
PREMIUM_YEARLY_AMOUNT = float(os.environ.get("PREMIUM_YEARLY_AMOUNT", "50.00"))
PREMIUM_PRICE_CURRENCY = os.environ.get("PREMIUM_PRICE_CURRENCY", "gbp")
# Back-compat: keep PREMIUM_PRICE_AMOUNT pointing at monthly
PREMIUM_PRICE_AMOUNT = PREMIUM_MONTHLY_AMOUNT
FRONTEND_URL = os.environ.get("FRONTEND_URL", "").rstrip("/")

# Emergent-managed email (Resend) — for support contact form
EMAIL_BASE_URL = "https://integrations.emergentagent.com"
EMAIL_KEY = os.environ.get("EMERGENT_EMAIL_KEY", "")
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "UK Visas Checklist")
SUPPORT_INBOX = os.environ.get("SUPPORT_INBOX", "ukvisasupport1@gmail.com")

stripe.api_key = STRIPE_API_KEY

# DB
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("uk_visas")

_push_client = httpx.AsyncClient(
    base_url=PUSH_BASE_URL,
    headers={"X-Push-Key": EMERGENT_PUSH_KEY},
    timeout=10.0,
)

# ---------------------------------------------------------------------------
# Emergent-managed email (Resend) — hard guardrail gate + send helper.
# ---------------------------------------------------------------------------
import re as _re
import ipaddress as _ipaddress
from html import escape as _html_escape
from html.parser import HTMLParser as _HTMLParser
from urllib.parse import urlparse as _urlparse

_SHORTENERS_EMAIL = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK_EMAIL = (
    "reply with your password", "reply with the code", "send your password", "cvv",
    "send us your password", "enter your password below", "confirm your card number",
    "your full card number", "seed phrase", "recovery phrase", "verify your card",
    "social security number", "confirm your bank details",
)
_HOSTISH_EMAIL = _re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", _re.I)


def _email_host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        _ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS_EMAIL)


def _email_same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)


class _EmailScan(_HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []

    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []


def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan()
    scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK_EMAIL:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = _urlparse(low).hostname or ""
        if not _email_host_ok(host) or _urlparse(low).username is not None:
            raise ValueError(f"Shortened/numeric-host/credential URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = _urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH_EMAIL.finditer(text):
            if not _email_same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != real link host {real!r} (G3)")


async def send_email(*, to: str, subject: str, html: str, reply_to: Optional[str] = None) -> Optional[str]:
    _assert_safe_email(subject, html)
    if not EMAIL_KEY:
        raise HTTPException(500, "Email integration not configured")
    payload = {"to": [to], "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if reply_to:
        payload["contact_email"] = reply_to
    try:
        async with httpx.AsyncClient(timeout=30) as email_client:
            resp = await email_client.post(
                f"{EMAIL_BASE_URL}/api/v1/email/send",
                headers={"X-Email-Key": EMAIL_KEY},
                json=payload,
            )
        resp.raise_for_status()
        return resp.json().get("id")
    except httpx.HTTPStatusError as e:
        logger.error(f"Email send failed: {e.response.status_code} {e.response.text}")
        raise HTTPException(status_code=502, detail="Failed to send email")
    except Exception as e:
        logger.error(f"Email send error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to send email")




def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": now_utc() + timedelta(hours=JWT_EXPIRES_HOURS),
        "iat": now_utc(),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def parse_date(s: str) -> date:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).date() if "T" in s else date.fromisoformat(s)


# Models
VisaType = Literal["skilled_worker", "spouse", "graduate", "global_talent", "student", "other"]
# Track modifiers for visas whose ILR path depends on endorsement/subtype:
#  - "exceptional_talent"  : Global Talent → 3 years to ILR (default)
#  - "exceptional_promise" : Global Talent → 5 years to ILR
VisaTrack = Literal["exceptional_talent", "exceptional_promise"]


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: Optional[str] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserPublic(BaseModel):
    id: str
    email: EmailStr
    name: Optional[str] = None
    is_premium: bool = False
    created_at: datetime


DEFAULT_REMINDER_DAYS = [30, 60, 90]
ALLOWED_REMINDER_DAYS = {30, 60, 90, 180}


class PreferencesUpdate(BaseModel):
    reminder_days_advance: Optional[List[int]] = None
    push_expiry_alerts: Optional[bool] = None
    push_ilr_alerts: Optional[bool] = None


class PreferencesPublic(BaseModel):
    reminder_days_advance: List[int] = DEFAULT_REMINDER_DAYS
    push_expiry_alerts: bool = True
    push_ilr_alerts: bool = True


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class VisaCreate(BaseModel):
    visa_type: VisaType
    visa_name: Optional[str] = None
    visa_track: Optional[VisaTrack] = None
    person: Optional[str] = None  # "Me", "Partner", "Child", or a custom family member name
    country: Optional[str] = None
    start_date: str
    expiry_date: str
    application_date: Optional[str] = None
    grant_date: Optional[str] = None
    visa_number: Optional[str] = None
    notes: Optional[str] = None
    is_active: bool = True


class VisaUpdate(BaseModel):
    visa_type: Optional[VisaType] = None
    visa_name: Optional[str] = None
    visa_track: Optional[VisaTrack] = None
    person: Optional[str] = None
    country: Optional[str] = None
    start_date: Optional[str] = None
    expiry_date: Optional[str] = None
    application_date: Optional[str] = None
    grant_date: Optional[str] = None
    visa_number: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None


class VisaPublic(BaseModel):
    id: str
    visa_type: VisaType
    visa_name: Optional[str] = None
    visa_track: Optional[VisaTrack] = None
    person: Optional[str] = None
    country: Optional[str] = None
    start_date: str
    expiry_date: str
    application_date: Optional[str] = None
    grant_date: Optional[str] = None
    visa_number: Optional[str] = None
    notes: Optional[str] = None
    is_active: bool
    created_at: datetime


class TripCreate(BaseModel):
    country: str
    departure_date: str
    return_date: Optional[str] = None
    reason: Optional[str] = None
    notes: Optional[str] = None


class TripUpdate(BaseModel):
    country: Optional[str] = None
    departure_date: Optional[str] = None
    return_date: Optional[str] = None
    reason: Optional[str] = None
    notes: Optional[str] = None


class TripPublic(BaseModel):
    id: str
    country: str
    departure_date: str
    return_date: Optional[str] = None
    days_absent: int
    reason: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime


class DocumentCreate(BaseModel):
    name: str
    doc_type: str
    file_base64: Optional[str] = None
    notes: Optional[str] = None
    expiry_date: Optional[str] = None


class DocumentPublic(BaseModel):
    id: str
    name: str
    doc_type: str
    file_base64: Optional[str] = None
    notes: Optional[str] = None
    expiry_date: Optional[str] = None
    created_at: datetime


class RegisterPushBody(BaseModel):
    platform: str
    device_token: str


class PlannedTripBody(BaseModel):
    country: str
    departure_date: str
    return_date: str


class SupportContactBody(BaseModel):
    name: str
    email: EmailStr
    message: str
    topic: Optional[str] = None


class DeletionRequestBody(BaseModel):
    email: EmailStr
    name: Optional[str] = None
    reason: Optional[str] = None
    confirm: bool = False


class CheckoutSessionResponse(BaseModel):
    checkout_url: str
    session_id: str


class CheckoutSessionRequest(BaseModel):
    plan: Literal["monthly", "yearly"] = "monthly"


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


async def get_current_user(token: Optional[str] = Depends(oauth2_scheme)) -> dict:
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


ILR_REQUIRED_YEARS = {
    "skilled_worker": 5,
    "spouse": 5,
    "graduate": 0,
    "global_talent": 3,
    "student": 0,
    "other": 5,
}

ILR_MAX_DAYS_PER_YEAR = 180
CITIZENSHIP_MAX_DAYS_12_MONTHS = 90
CITIZENSHIP_MAX_DAYS_5_YEARS = 450


def trip_overlap_days(dep: date, ret: Optional[date], window_start: date, window_end: date) -> int:
    if ret is None:
        ret = date.today()
    start = max(dep, window_start)
    end = min(ret, window_end)
    if end < start:
        return 0
    return (end - start).days + 1


def max_rolling_12_month_absence(trips: list, until: date) -> dict:
    """
    Compute the maximum days absent from the UK across ANY rolling 12-month
    window ending on or before `until`. This matches the strict UKVI rule for
    ILR: "no more than 180 days in any 12-month period" during the qualifying
    period.

    Returns dict with:
      - max_days: the maximum absence found in any rolling 12-month window
      - window_end: date the worst window ended (ISO string) or None
      - window_start: date the worst window started (ISO string) or None

    Algorithm: absence in [d-365, d] as a function of d changes only when a
    trip endpoint enters/leaves the window. Its local maxima therefore occur
    at trip return dates (or `until` for ongoing/recent trips). We evaluate
    the window sum at each candidate anchor and take the largest.
    """
    if not trips:
        return {"max_days": 0, "window_end": None, "window_start": None}

    # Candidate window-end anchors: each trip's return date (or `until` if
    # the trip is ongoing), plus `until` itself to include the latest window.
    anchors: set = {until}
    for t in trips:
        ret = parse_date(t["return_date"]) if t.get("return_date") else until
        # clamp: no anchor beyond `until` (can't evaluate future rolling windows)
        if ret > until:
            ret = until
        anchors.add(ret)

    best_days = 0
    best_anchor: Optional[date] = None
    for anchor in sorted(anchors):
        window_start = anchor - timedelta(days=364)  # 365-day inclusive window
        days_in_window = 0
        for t in trips:
            dep = parse_date(t["departure_date"])
            ret = parse_date(t["return_date"]) if t.get("return_date") else until
            days_in_window += trip_overlap_days(dep, ret, window_start, anchor)
        if days_in_window > best_days:
            best_days = days_in_window
            best_anchor = anchor

    return {
        "max_days": best_days,
        "window_end": best_anchor.isoformat() if best_anchor else None,
        "window_start": (best_anchor - timedelta(days=364)).isoformat() if best_anchor else None,
    }


async def calculate_absence_stats(user_id: str) -> dict:
    today = date.today()
    year_ago = today - timedelta(days=365)
    five_years_ago = today - timedelta(days=365 * 5)

    cur = db.trips.find({"user_id": user_id}, {"_id": 0})
    trips = await cur.to_list(length=1000)

    last_12 = 0
    last_5y = 0
    total = 0
    for t in trips:
        dep = parse_date(t["departure_date"])
        ret = parse_date(t["return_date"]) if t.get("return_date") else None
        total += trip_overlap_days(dep, ret, date(1900, 1, 1), today)
        last_12 += trip_overlap_days(dep, ret, year_ago, today)
        last_5y += trip_overlap_days(dep, ret, five_years_ago, today)

    # Strict UKVI rolling 12-month check for ILR: any 12-month window across
    # the user's entire trip history must not exceed 180 days.
    rolling = max_rolling_12_month_absence(trips, today)
    worst_12 = rolling["max_days"]

    return {
        "total_days_absent": total,
        "last_12_months_days": last_12,
        "last_5_years_days": last_5y,
        "max_rolling_12_months_days": worst_12,
        "worst_rolling_window": {
            "start": rolling["window_start"],
            "end": rolling["window_end"],
            "days": worst_12,
        },
        "ilr": {
            "max_per_year": ILR_MAX_DAYS_PER_YEAR,
            "used": worst_12,
            "used_last_12_months": last_12,
            "remaining": max(0, ILR_MAX_DAYS_PER_YEAR - worst_12),
            "on_track": worst_12 <= ILR_MAX_DAYS_PER_YEAR,
            "worst_window_start": rolling["window_start"],
            "worst_window_end": rolling["window_end"],
        },
        "citizenship": {
            "max_12_months": CITIZENSHIP_MAX_DAYS_12_MONTHS,
            "used_12_months": last_12,
            "remaining_12_months": max(0, CITIZENSHIP_MAX_DAYS_12_MONTHS - last_12),
            "max_5_years": CITIZENSHIP_MAX_DAYS_5_YEARS,
            "used_5_years": last_5y,
            "remaining_5_years": max(0, CITIZENSHIP_MAX_DAYS_5_YEARS - last_5y),
            "on_track": last_12 <= CITIZENSHIP_MAX_DAYS_12_MONTHS
            and last_5y <= CITIZENSHIP_MAX_DAYS_5_YEARS,
        },
    }


async def calculate_eligibility_dates(user_id: str, person: str = "Me") -> dict:
    """
    Compute ILR / citizenship eligibility for a given person under this user account.
    Uses only visas belonging to that person. For "Me", also includes legacy visas
    that don't have a `person` field set (backwards compat).
    """
    if person == "Me":
        query = {
            "user_id": user_id,
            "$or": [{"person": "Me"}, {"person": None}, {"person": {"$exists": False}}],
        }
    else:
        query = {"user_id": user_id, "person": person}

    cur = db.visas.find(query, {"_id": 0}).sort("start_date", 1)
    visas = await cur.to_list(length=100)
    if not visas:
        return {"has_visa": False, "person": person}

    earliest_start = min(parse_date(v["start_date"]) for v in visas)
    active = next((v for v in visas if v.get("is_active")), visas[-1])
    active_type = active["visa_type"]
    active_track = active.get("visa_track")
    ilr_years = ILR_REQUIRED_YEARS.get(active_type, 5)
    # Global Talent: 3 years for Exceptional Talent, 5 years for Exceptional Promise
    if active_type == "global_talent" and active_track == "exceptional_promise":
        ilr_years = 5
    ilr_date = earliest_start + timedelta(days=int(365.25 * ilr_years)) if ilr_years > 0 else None
    citizenship_date = ilr_date + timedelta(days=int(365.25 * 1)) if ilr_date else None
    today = date.today()
    return {
        "has_visa": True,
        "person": person,
        "active_visa_type": active_type,
        "active_visa_track": active_track,
        "ilr_required_years": ilr_years,
        "uk_residence_start": earliest_start.isoformat(),
        "ilr_eligible_date": ilr_date.isoformat() if ilr_date else None,
        "ilr_days_remaining": (ilr_date - today).days if ilr_date else None,
        "citizenship_eligible_date": citizenship_date.isoformat() if citizenship_date else None,
        "citizenship_days_remaining": (citizenship_date - today).days if citizenship_date else None,
    }


def visa_status(visa: dict) -> dict:
    today = date.today()
    expiry = parse_date(visa["expiry_date"])
    start = parse_date(visa["start_date"])
    days_remaining = (expiry - today).days
    total_days = (expiry - start).days
    elapsed = (today - start).days
    progress = max(0.0, min(1.0, elapsed / total_days)) if total_days > 0 else 0.0
    renewal_window_opens = expiry - timedelta(days=90)
    renewal_window_open = today >= renewal_window_opens
    renewal_days_until_open = (renewal_window_opens - today).days

    if days_remaining < 0:
        risk, risk_label = "expired", "URGENT: Visa Expired"
    elif days_remaining < 30:
        risk, risk_label = "critical", "Critical - Renew Now"
    elif days_remaining < 90:
        risk, risk_label = "high", "Renewal Window Open"
    elif days_remaining < 180:
        risk, risk_label = "medium", "Plan Renewal"
    else:
        risk, risk_label = "low", "Low Risk - No Action Needed"

    return {
        "days_remaining": days_remaining,
        "progress": round(progress, 4),
        "renewal_window_opens": renewal_window_opens.isoformat(),
        "renewal_window_open": renewal_window_open,
        "renewal_days_until_open": max(0, renewal_days_until_open),
        "risk": risk,
        "risk_label": risk_label,
        "is_expired": days_remaining < 0,
    }


# App + routers
app = FastAPI(title="UK Visas API")
api = APIRouter(prefix="/api")


@api.get("/")
async def root():
    return {"name": "UK Visas API", "status": "ok"}


@api.get("/config")
async def config():
    monthly_total = PREMIUM_MONTHLY_AMOUNT * 12
    savings = max(0.0, monthly_total - PREMIUM_YEARLY_AMOUNT)
    savings_pct = int(round((savings / monthly_total) * 100)) if monthly_total > 0 else 0
    return {
        "premium_price_amount": PREMIUM_MONTHLY_AMOUNT,
        "premium_price_currency": PREMIUM_PRICE_CURRENCY,
        "plans": {
            "monthly": {"amount": PREMIUM_MONTHLY_AMOUNT, "interval": "month", "currency": PREMIUM_PRICE_CURRENCY},
            "yearly": {
                "amount": PREMIUM_YEARLY_AMOUNT,
                "interval": "year",
                "currency": PREMIUM_PRICE_CURRENCY,
                "savings_amount": round(savings, 2),
                "savings_percent": savings_pct,
                "equivalent_monthly": round(PREMIUM_YEARLY_AMOUNT / 12, 2),
            },
        },
    }


# ---------------------------------------------------------------------------
# Gov.uk Visa Information (live-fetched, cached)
# ---------------------------------------------------------------------------
GOVUK_BASE = "https://www.gov.uk"
GOVUK_API_BASE = "https://www.gov.uk/api/content"
GOVUK_CACHE_TTL_SECONDS = 60 * 60 * 24  # 24 hours

# Catalog: which gov.uk slugs to surface, mapped to our visa types
INFO_CATALOG: List[dict] = [
    {"key": "skilled_worker", "slug": "skilled-worker-visa", "title": "Skilled Worker visa", "category": "visa", "visa_type": "skilled_worker"},
    {"key": "spouse", "slug": "uk-family-visa", "title": "UK family visa", "category": "visa", "visa_type": "spouse"},
    {"key": "graduate", "slug": "graduate-visa", "title": "Graduate visa", "category": "visa", "visa_type": "graduate"},
    {"key": "global_talent", "slug": "global-talent", "title": "Global Talent visa", "category": "visa", "visa_type": "global_talent"},
    {"key": "student", "slug": "student-visa", "title": "Student visa", "category": "visa", "visa_type": "student"},
    {"key": "ilr", "slug": "indefinite-leave-to-remain", "title": "Indefinite Leave to Remain", "category": "settlement", "visa_type": None},
    {"key": "citizenship", "slug": "british-citizenship", "title": "Check if you can become a British citizen", "category": "citizenship", "visa_type": None},
    {"key": "fees", "slug": "visa-fees", "title": "Visa fees", "category": "fees", "visa_type": None},
]

_html2md = html2text.HTML2Text()
_html2md.body_width = 0  # no hard wrapping
_html2md.ignore_images = True
_html2md.ignore_links = False
_html2md.bypass_tables = False


def _html_to_markdown(html: str) -> str:
    if not html:
        return ""
    # Make sure links from gov.uk are absolute
    soup = BeautifulSoup(html, "html.parser")
    for a in soup.find_all("a"):
        href = a.get("href", "")
        if href.startswith("/"):
            a["href"] = f"{GOVUK_BASE}{href}"
    return _html2md.handle(str(soup)).strip()


def _parse_govuk_content(raw: dict, slug: str) -> dict:
    title = raw.get("title", slug.replace("-", " ").title())
    description = raw.get("description") or ""
    updated_at = raw.get("public_updated_at") or raw.get("updated_at")
    details = raw.get("details") or {}
    sections: List[dict] = []

    parts = details.get("parts") or []
    if parts:
        for p in parts:
            sections.append({
                "id": p.get("slug") or p.get("title", ""),
                "title": p.get("title", ""),
                "body_md": _html_to_markdown(p.get("body", "")),
            })
    else:
        body_html = details.get("body") or ""
        if body_html:
            sections.append({
                "id": "overview",
                "title": "Overview",
                "body_md": _html_to_markdown(body_html),
            })
        # Transaction document type (e.g. visa-fees)
        intro = details.get("introductory_paragraph") or ""
        if intro:
            sections.append({
                "id": "intro",
                "title": "Overview",
                "body_md": _html_to_markdown(intro),
            })
        more = details.get("more_information") or ""
        if more:
            sections.append({
                "id": "more",
                "title": "More information",
                "body_md": _html_to_markdown(more),
            })
        start_link = details.get("transaction_start_link")
        start_text = details.get("start_button_text") or "Start now"
        if start_link:
            sections.append({
                "id": "start",
                "title": "Apply",
                "body_md": f"[{start_text}]({start_link})\n\nContinues on {details.get('will_continue_on') or 'gov.uk'}.",
            })

    return {
        "slug": slug,
        "title": title,
        "description": description,
        "source_url": f"{GOVUK_BASE}/{slug}",
        "updated_at": updated_at,
        "attribution": "Content from gov.uk under the Open Government Licence v3.0",
        "sections": sections,
    }


@api.get("/info/catalog")
async def info_catalog_route(user: dict = Depends(get_current_user)):
    return {"items": INFO_CATALOG}


@api.get("/info/topic/{slug}")
async def info_get(slug: str, user: dict = Depends(get_current_user)):
    # Reject slugs not in our allowlist to prevent abuse
    allowed_slugs = {item["slug"] for item in INFO_CATALOG}
    if slug not in allowed_slugs:
        raise HTTPException(404, "Topic not in catalog")

    cached = await db.info_cache.find_one({"slug": slug}, {"_id": 0})
    now = now_utc()
    if cached:
        fetched_at = cached["fetched_at"]
        if fetched_at.tzinfo is None:
            fetched_at = fetched_at.replace(tzinfo=timezone.utc)
        if (now - fetched_at).total_seconds() < GOVUK_CACHE_TTL_SECONDS:
            return cached["data"]

    try:
        async with httpx.AsyncClient(timeout=15.0) as gov:
            resp = await gov.get(f"{GOVUK_API_BASE}/{slug}")
            if resp.status_code == 404:
                raise HTTPException(404, "Topic not found on gov.uk")
            resp.raise_for_status()
            raw = resp.json()
    except httpx.HTTPError as e:
        logger.warning(f"gov.uk fetch failed for {slug}: {e}")
        if cached:
            return cached["data"]
        raise HTTPException(503, "Could not reach gov.uk")

    parsed = _parse_govuk_content(raw, slug)
    await db.info_cache.update_one(
        {"slug": slug},
        {"$set": {"slug": slug, "data": parsed, "fetched_at": now}},
        upsert=True,
    )
    return parsed


# ---------------------------------------------------------------------------


# Auth
@api.post("/auth/register", response_model=AuthResponse)
async def register(body: UserRegister):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": body.email.lower(),
        "name": body.name,
        "password_hash": hash_password(body.password),
        "is_premium": False,
        "stripe_customer_id": None,
        "subscription_status": None,
        "created_at": now_utc(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(user_id)
    return AuthResponse(
        access_token=token,
        user=UserPublic(id=user_id, email=doc["email"], name=doc["name"], is_premium=False, created_at=doc["created_at"]),
    )


@api.post("/auth/login", response_model=AuthResponse)
async def login(body: UserLogin):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    token = create_access_token(user["id"])
    return AuthResponse(
        access_token=token,
        user=UserPublic(
            id=user["id"],
            email=user["email"],
            name=user.get("name"),
            is_premium=user.get("is_premium", False),
            created_at=user["created_at"],
        ),
    )


@api.get("/auth/me", response_model=UserPublic)
async def me(user: dict = Depends(get_current_user)):
    return UserPublic(
        id=user["id"],
        email=user["email"],
        name=user.get("name"),
        is_premium=user.get("is_premium", False),
        created_at=user["created_at"],
    )


@api.delete("/auth/me")
async def delete_account(user: dict = Depends(get_current_user)):
    """
    Permanently delete the authenticated user's account and all associated data.
    Required for iOS App Store compliance (Guideline 5.1.1(v)).

    Purges: user record, visas, trips, documents, push device tokens.
    Also attempts to cancel any active Stripe subscription (best-effort).
    """
    user_id = user["id"]

    # Best-effort Stripe cleanup — cancel active subscription if we have one
    stripe_customer_id = user.get("stripe_customer_id")
    if stripe_customer_id and STRIPE_API_KEY:
        try:
            subs = stripe.Subscription.list(customer=stripe_customer_id, status="active", limit=10)
            for sub in subs.data:
                try:
                    stripe.Subscription.delete(sub.id)
                except Exception as e:
                    logger.warning(f"Stripe subscription cancel failed for {sub.id}: {e}")
        except Exception as e:
            logger.warning(f"Stripe subscription list failed during delete for user {user_id}: {e}")

    # Purge all app data
    await db.visas.delete_many({"user_id": user_id})
    await db.trips.delete_many({"user_id": user_id})
    await db.documents.delete_many({"user_id": user_id})
    await db.devices.delete_many({"user_id": user_id})
    await db.users.delete_one({"id": user_id})

    logger.info(f"Account deleted: user_id={user_id}")
    return {"status": "deleted"}


# Visas
@api.get("/visas", response_model=List[VisaPublic])
async def list_visas(user: dict = Depends(get_current_user)):
    cur = db.visas.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("created_at", -1)
    return await cur.to_list(length=100)


# Free tier limit: how many visas a non-premium user can create in total.
FREE_MAX_VISAS = 1


@api.post("/visas", response_model=VisaPublic)
async def create_visa(body: VisaCreate, user: dict = Depends(get_current_user)):
    # Free tier: only 1 visa total. Premium: unlimited.
    if not user.get("is_premium"):
        existing_count = await db.visas.count_documents({"user_id": user["id"]})
        if existing_count >= FREE_MAX_VISAS:
            raise HTTPException(
                status_code=402,
                detail=(
                    "Free plan allows one visa. Upgrade to Premium to track multiple visas "
                    "and family members."
                ),
            )
    person = (body.person or "Me").strip() or "Me"
    if body.is_active:
        # Only one active visa per person (allows different people to each have their own active visa)
        await db.visas.update_many(
            {"user_id": user["id"], "person": person},
            {"$set": {"is_active": False}},
        )
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        **body.model_dump(),
        "person": person,
        "created_at": now_utc(),
    }
    await db.visas.insert_one(doc)
    return await db.visas.find_one({"id": doc["id"]}, {"_id": 0, "user_id": 0})


@api.patch("/visas/{visa_id}", response_model=VisaPublic)
async def update_visa(visa_id: str, body: VisaUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    if updates.get("is_active") is True:
        # Only clear active flag for the SAME person, not everyone else's visas
        existing = await db.visas.find_one({"id": visa_id, "user_id": user["id"]}, {"person": 1})
        target_person = (updates.get("person") or (existing or {}).get("person") or "Me")
        await db.visas.update_many(
            {"user_id": user["id"], "person": target_person, "id": {"$ne": visa_id}},
            {"$set": {"is_active": False}},
        )
    res = await db.visas.update_one({"id": visa_id, "user_id": user["id"]}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Visa not found")
    return await db.visas.find_one({"id": visa_id}, {"_id": 0, "user_id": 0})


@api.delete("/visas/{visa_id}")
async def delete_visa(visa_id: str, user: dict = Depends(get_current_user)):
    res = await db.visas.delete_one({"id": visa_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Visa not found")
    return {"status": "deleted"}


@api.get("/visas/{visa_id}/status")
async def get_visa_status(visa_id: str, user: dict = Depends(get_current_user)):
    visa = await db.visas.find_one({"id": visa_id, "user_id": user["id"]}, {"_id": 0, "user_id": 0})
    if not visa:
        raise HTTPException(status_code=404, detail="Visa not found")
    return {**visa, "status": visa_status(visa)}


# Trips
@api.get("/trips", response_model=List[TripPublic])
async def list_trips(user: dict = Depends(get_current_user)):
    cur = db.trips.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("departure_date", -1)
    trips = await cur.to_list(length=1000)
    out = []
    for t in trips:
        dep = parse_date(t["departure_date"])
        ret = parse_date(t["return_date"]) if t.get("return_date") else None
        out.append({**t, "days_absent": trip_overlap_days(dep, ret, date(1900, 1, 1), date.today())})
    return out


@api.post("/trips", response_model=TripPublic)
async def create_trip(body: TripCreate, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        **body.model_dump(),
        "created_at": now_utc(),
    }
    await db.trips.insert_one(doc)
    saved = await db.trips.find_one({"id": doc["id"]}, {"_id": 0, "user_id": 0})
    dep = parse_date(saved["departure_date"])
    ret = parse_date(saved["return_date"]) if saved.get("return_date") else None
    saved["days_absent"] = trip_overlap_days(dep, ret, date(1900, 1, 1), date.today())
    return saved


@api.patch("/trips/{trip_id}", response_model=TripPublic)
async def update_trip(trip_id: str, body: TripUpdate, user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    res = await db.trips.update_one({"id": trip_id, "user_id": user["id"]}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Trip not found")
    saved = await db.trips.find_one({"id": trip_id}, {"_id": 0, "user_id": 0})
    dep = parse_date(saved["departure_date"])
    ret = parse_date(saved["return_date"]) if saved.get("return_date") else None
    saved["days_absent"] = trip_overlap_days(dep, ret, date(1900, 1, 1), date.today())
    return saved


@api.delete("/trips/{trip_id}")
async def delete_trip(trip_id: str, user: dict = Depends(get_current_user)):
    res = await db.trips.delete_one({"id": trip_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Trip not found")
    return {"status": "deleted"}


# Documents
@api.get("/documents", response_model=List[DocumentPublic])
async def list_documents(user: dict = Depends(get_current_user)):
    cur = db.documents.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("created_at", -1)
    return await cur.to_list(length=200)


@api.post("/documents", response_model=DocumentPublic)
async def create_document(body: DocumentCreate, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        **body.model_dump(),
        "created_at": now_utc(),
    }
    await db.documents.insert_one(doc)
    return await db.documents.find_one({"id": doc["id"]}, {"_id": 0, "user_id": 0})


@api.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, user: dict = Depends(get_current_user)):
    res = await db.documents.delete_one({"id": doc_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"status": "deleted"}


# Stats
@api.get("/stats/absence")
async def get_absence_stats(user: dict = Depends(get_current_user)):
    return await calculate_absence_stats(user["id"])


@api.get("/stats/eligibility")
async def get_eligibility(user: dict = Depends(get_current_user)):
    return await calculate_eligibility_dates(user["id"])


@api.get("/immigration/summary")
async def immigration_summary(user: dict = Depends(get_current_user)):
    """
    Consolidated overview for the Premium dashboard: grouped visas by person,
    the primary person's eligibility, absence stats, and a headline status.
    """
    cur = db.visas.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("start_date", -1)
    visas = await cur.to_list(length=200)

    # Group by person (default legacy visas to "Me")
    from collections import OrderedDict
    groups: "OrderedDict[str, list]" = OrderedDict()
    # Ensure "Me" appears first even if empty
    groups["Me"] = []
    for v in visas:
        p = v.get("person") or "Me"
        groups.setdefault(p, []).append({**v, "status": visa_status(v)})

    absence = await calculate_absence_stats(user["id"])
    eligibility = await calculate_eligibility_dates(user["id"], person="Me")

    # Headline status
    today = date.today()
    me_visas = groups.get("Me", [])
    active_me = next((v for v in me_visas if v.get("is_active")), me_visas[0] if me_visas else None)

    status_key = "on_track"
    status_label = "You're on track"
    next_action = "Nothing required right now"

    if not active_me:
        status_key = "no_visa"
        status_label = "Add your visa to get started"
        next_action = "Tap + Add Visa to begin tracking"
    else:
        s = active_me["status"]
        if s.get("is_expired"):
            status_key = "attention"
            status_label = "Action needed"
            next_action = "Your visa has expired — speak to an immigration adviser"
        elif s.get("days_remaining", 999) < 30:
            status_key = "attention"
            status_label = "Action needed"
            next_action = f"Renew your visa (expires in {s['days_remaining']} days)"
        elif s.get("renewal_window_open"):
            status_key = "warn"
            status_label = "Renewal window open"
            next_action = "You can now apply for your visa renewal"
        elif not absence["ilr"]["on_track"]:
            status_key = "warn"
            status_label = "Absence limit exceeded"
            next_action = f"You spent {absence['ilr']['used']} days abroad in a rolling 12-month window"

    return {
        "plan": {
            "is_premium": bool(user.get("is_premium")),
            "max_visas": None if user.get("is_premium") else FREE_MAX_VISAS,
            "visa_count": len(visas),
            "can_add_visa": bool(user.get("is_premium")) or len(visas) < FREE_MAX_VISAS,
        },
        "status": {"key": status_key, "label": status_label, "next_action": next_action},
        "current_visa": active_me and {
            "id": active_me["id"],
            "visa_type": active_me["visa_type"],
            "visa_name": active_me.get("visa_name"),
            "expiry_date": active_me["expiry_date"],
            "start_date": active_me["start_date"],
            "days_remaining": active_me["status"]["days_remaining"],
        },
        "next_milestone": eligibility.get("ilr_eligible_date") and {
            "type": "ilr",
            "label": "ILR eligibility",
            "date": eligibility["ilr_eligible_date"],
            "days_remaining": eligibility["ilr_days_remaining"],
        },
        "travel": {
            "total_days": absence["total_days_absent"],
            "last_12_months_days": absence["last_12_months_days"],
            "max_rolling_12_months_days": absence["max_rolling_12_months_days"],
            "ilr_on_track": absence["ilr"]["on_track"],
        },
        "groups": [{"person": person, "visas": items} for person, items in groups.items()],
        "eligibility": eligibility,
        "today": today.isoformat(),
    }


@api.post("/stats/absence/simulate")
async def simulate_absence(body: PlannedTripBody, user: dict = Depends(get_current_user)):
    """
    Simulate the effect of a planned future trip on absence limits.
    Adds the hypothetical trip to the user's existing trips and reruns the
    rolling 12-month check. Does NOT persist any data.
    """
    # Validate dates
    try:
        dep = parse_date(body.departure_date)
        ret = parse_date(body.return_date)
    except Exception:
        raise HTTPException(400, "Invalid date. Use YYYY-MM-DD.")
    if ret < dep:
        raise HTTPException(400, "Return date can't be before departure date.")

    cur = db.trips.find({"user_id": user["id"]}, {"_id": 0})
    real_trips = await cur.to_list(length=1000)
    hypothetical = {"departure_date": body.departure_date, "return_date": body.return_date, "country": body.country}
    combined = real_trips + [hypothetical]

    # Anchor the rolling window at the later of "today" and the planned return date.
    anchor = max(date.today(), ret)
    rolling = max_rolling_12_month_absence(combined, anchor)

    trip_days = trip_overlap_days(dep, ret, date(1900, 1, 1), date.today() + timedelta(days=365 * 10))
    peak_days = rolling["max_days"]
    limit = ILR_MAX_DAYS_PER_YEAR
    remaining = max(0, limit - peak_days)

    if peak_days > limit:
        verdict = "danger"
        headline = "This trip would push you over the 180-day limit"
    elif peak_days > limit * 0.8:
        verdict = "warn"
        headline = "This trip is close to the 180-day limit"
    else:
        verdict = "ok"
        headline = "Within your current tracked allowance"

    return {
        "verdict": verdict,
        "headline": headline,
        "trip_days": trip_days,
        "peak_12_month_days_with_trip": peak_days,
        "peak_window_start": rolling["window_start"],
        "peak_window_end": rolling["window_end"],
        "limit": limit,
        "remaining_after_trip": remaining,
        "advisory": "Estimates only. Please verify current UKVI rules at gov.uk before booking travel.",
    }


# Simple in-memory rate limit for the public support form.
_SUPPORT_HITS: dict[str, list[float]] = {}
_SUPPORT_MAX_PER_HOUR = 3


def _support_rate_ok(key: str) -> bool:
    import time
    now = time.time()
    hits = [t for t in _SUPPORT_HITS.get(key, []) if now - t < 3600]
    if len(hits) >= _SUPPORT_MAX_PER_HOUR:
        _SUPPORT_HITS[key] = hits
        return False
    hits.append(now)
    _SUPPORT_HITS[key] = hits
    return True


@api.post("/support/contact")
async def support_contact(body: SupportContactBody, request: Request):
    """
    Public support contact form. Sends the user's message to the support inbox.
    Server-side template only; caller supplies name/email/message strings that
    are HTML-escaped before rendering. Rate-limited per client IP.
    """
    name = body.name.strip()
    message = body.message.strip()
    if not name or len(name) > 120:
        raise HTTPException(400, "Name is required (max 120 chars)")
    if not message or len(message) < 5:
        raise HTTPException(400, "Please write a message of at least 5 characters")
    if len(message) > 5000:
        raise HTTPException(400, "Message is too long (max 5000 chars)")
    topic = (body.topic or "General").strip()[:80]

    client_ip = (request.client.host if request.client else "unknown") or "unknown"
    if not _support_rate_ok(client_ip):
        raise HTTPException(429, "Too many messages. Please try again later.")

    safe_name = _html_escape(name)
    safe_email = _html_escape(str(body.email))
    safe_topic = _html_escape(topic)
    safe_message_lines = "".join(
        f"<p style=\"margin:0 0 8px 0\">{_html_escape(line)}</p>" if line.strip() else "<br/>"
        for line in message.splitlines()
    ) or f"<p>{_html_escape(message)}</p>"

    subject = f"[UK Visas Support] {topic} — from {name}"
    html = (
        '<table role="presentation" width="100%" style="font-family:Arial,sans-serif;color:#0F172A">'
        '<tr><td style="padding:24px">'
        '<h2 style="margin:0 0 12px 0;color:#4F46E5">New support message</h2>'
        f'<p style="margin:0 0 4px 0"><strong>Name:</strong> {safe_name}</p>'
        f'<p style="margin:0 0 4px 0"><strong>Email:</strong> {safe_email}</p>'
        f'<p style="margin:0 0 16px 0"><strong>Topic:</strong> {safe_topic}</p>'
        '<hr style="border:none;border-top:1px solid #E2E8F0;margin:16px 0"/>'
        f'<div style="line-height:1.55">{safe_message_lines}</div>'
        '<p style="margin-top:24px;font-size:12px;color:#64748B">'
        f'Sent via {_html_escape(EMAIL_FROM_NAME)} in-app support form. '
        'Reply directly to reach the user.'
        '</p>'
        '</td></tr></table>'
    )

    email_id = await send_email(
        to=SUPPORT_INBOX,
        subject=subject,
        html=html,
        reply_to=str(body.email),
    )
    logger.info(f"Support email queued id={email_id} from={body.email}")
    return {"status": "sent", "email_id": email_id}


@api.post("/support/deletion-request")
async def deletion_request(body: DeletionRequestBody, request: Request):
    """
    Public account-deletion request endpoint (no auth required).

    Required by Google Play & Apple App Store account-deletion policies so users
    can request permanent erasure without needing to log in or reinstall the app.
    Sends a formatted email to the support inbox; support then executes the
    deletion within the 30-day window described in the Privacy Policy.
    """
    if not body.confirm:
        raise HTTPException(400, "You must confirm you want to permanently delete your account")

    client_ip = (request.client.host if request.client else "unknown") or "unknown"
    if not _support_rate_ok(client_ip):
        raise HTTPException(429, "Too many requests. Please try again later.")

    email_str = str(body.email).strip().lower()
    safe_email = _html_escape(email_str)
    safe_name = _html_escape((body.name or "").strip()[:120] or "—")
    reason = (body.reason or "").strip()[:2000]
    safe_reason_lines = "".join(
        f"<p style=\"margin:0 0 8px 0\">{_html_escape(line)}</p>" if line.strip() else "<br/>"
        for line in reason.splitlines()
    ) or '<p style="margin:0;color:#64748B">(no reason provided)</p>'

    # Check if the account exists (non-blocking hint for support agent)
    exists = await db.users.find_one({"email": email_str}, {"_id": 0, "id": 1, "created_at": 1})
    exists_note = (
        f'<span style="color:#059669;font-weight:600">✓ Account found</span> (created {exists.get("created_at")})'
        if exists else
        '<span style="color:#DC2626;font-weight:600">⚠ No account found with this email</span> — user may have already deleted or mistyped'
    )

    subject = f"[UK Visas] Account deletion request — {email_str}"
    html = (
        '<table role="presentation" width="100%" style="font-family:Arial,sans-serif;color:#0F172A">'
        '<tr><td style="padding:24px">'
        '<h2 style="margin:0 0 12px 0;color:#DC2626">Account deletion request</h2>'
        '<p style="margin:0 0 16px 0;color:#64748B">A user has requested permanent deletion of their UK Visas Checklist account and all associated data.</p>'
        f'<p style="margin:0 0 4px 0"><strong>Email:</strong> {safe_email}</p>'
        f'<p style="margin:0 0 4px 0"><strong>Name:</strong> {safe_name}</p>'
        f'<p style="margin:0 0 16px 0"><strong>Status:</strong> {exists_note}</p>'
        '<hr style="border:none;border-top:1px solid #E2E8F0;margin:16px 0"/>'
        '<p style="margin:0 0 6px 0;font-weight:700">Reason (optional):</p>'
        f'<div style="line-height:1.55">{safe_reason_lines}</div>'
        '<hr style="border:none;border-top:1px solid #E2E8F0;margin:16px 0"/>'
        '<p style="margin:0;font-size:13px;color:#475569">'
        'Please delete this user\'s account, visas, trips, documents, devices and reminders within '
        '<strong>30 days</strong> per our Privacy Policy. Reply to confirm completion.'
        '</p>'
        '<p style="margin-top:20px;font-size:12px;color:#94A3B8">'
        f'Submitted from IP {_html_escape(client_ip)} via the public /delete-account page.'
        '</p>'
        '</td></tr></table>'
    )

    email_id = await send_email(
        to=SUPPORT_INBOX,
        subject=subject,
        html=html,
        reply_to=email_str,
    )
    logger.info(f"Deletion request queued id={email_id} email={email_str} exists={bool(exists)}")
    return {"status": "sent", "email_id": email_id}


# ---------------------------------------------------------------------------
# Public HTML pages (privacy policy + account deletion)
# Reachable in any browser at /api/pages/privacy and /api/pages/delete-account —
# required for App Store & Play Store account-deletion compliance.
# ---------------------------------------------------------------------------
from public_pages import PRIVACY_HTML, DELETE_ACCOUNT_HTML  # noqa: E402


@api.get("/pages/privacy", response_class=HTMLResponse, include_in_schema=False)
async def public_privacy_page():
    return HTMLResponse(content=PRIVACY_HTML, status_code=200)


@api.get("/pages/delete-account", response_class=HTMLResponse, include_in_schema=False)
async def public_delete_account_page():
    return HTMLResponse(content=DELETE_ACCOUNT_HTML, status_code=200)




@api.get("/stats/timeline")
async def get_timeline(user: dict = Depends(get_current_user)):
    cur = db.visas.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("start_date", 1)
    visas = await cur.to_list(length=100)
    eligibility = await calculate_eligibility_dates(user["id"])
    today = date.today()
    events = []
    for v in visas:
        vname = v.get("visa_name") or v["visa_type"].replace("_", " ").title()
        person = v.get("person") or "Me"
        events.append({
            "id": f"v-start-{v['id']}",
            "type": "visa_granted",
            "title": f"{vname} granted",
            "date": v["start_date"],
            "person": person,
            "icon": "calendar",
            "completed": parse_date(v["start_date"]) <= today,
            "description": (
                f"Your {vname} was granted on this date. Keep your Home Office decision "
                "letter and BRP/eVisa details safe — you'll need them for future applications."
            ),
        })
        # Renewal window opens ~28 days before expiry for most work/family routes
        try:
            renewal_date = (parse_date(v["expiry_date"]) - timedelta(days=28)).isoformat()
            events.append({
                "id": f"v-renew-{v['id']}",
                "type": "renewal_window",
                "title": f"{vname} renewal window opens",
                "date": renewal_date,
                "person": person,
                "icon": "calendar",
                "completed": parse_date(renewal_date) <= today,
                "description": (
                    "You can typically submit an in-country extension application from 28 days "
                    "before your current visa expires. Prepare your supporting documents and "
                    "check current fees on gov.uk."
                ),
            })
        except Exception:
            pass
        events.append({
            "id": f"v-end-{v['id']}",
            "type": "visa_expiry",
            "title": f"{vname} expires",
            "date": v["expiry_date"],
            "person": person,
            "icon": "alert-circle",
            "completed": parse_date(v["expiry_date"]) < today,
            "description": (
                "Your visa expires on this date. You must have submitted a renewal, switched "
                "to ILR, or left the UK by then to remain compliant with immigration rules."
            ),
        })
    if eligibility.get("ilr_eligible_date"):
        events.append({
            "id": "ilr-eligible",
            "type": "ilr_eligible",
            "title": "Eligible to apply for ILR",
            "date": eligibility["ilr_eligible_date"],
            "person": "Me",
            "icon": "award",
            "completed": parse_date(eligibility["ilr_eligible_date"]) <= today,
            "description": (
                "Estimated earliest date you can apply for Indefinite Leave to Remain based "
                "on your visa route. You'll typically need to pass the Life in the UK Test, "
                "meet the English language requirement, and evidence continuous residence."
            ),
        })
    if eligibility.get("citizenship_eligible_date"):
        events.append({
            "id": "citizenship-eligible",
            "type": "citizenship_eligible",
            "title": "Eligible to apply for citizenship",
            "date": eligibility["citizenship_eligible_date"],
            "person": "Me",
            "icon": "flag",
            "completed": parse_date(eligibility["citizenship_eligible_date"]) <= today,
            "description": (
                "Estimated earliest date you can apply for British citizenship — normally "
                "one year after ILR (or immediately after ILR if married to a British "
                "citizen). Check current gov.uk guidance before applying."
            ),
        })
    events.sort(key=lambda e: e["date"])
    # Mark the first non-completed event as "next_up"
    marked_next = False
    for ev in events:
        if not ev["completed"] and not marked_next:
            ev["next_up"] = True
            marked_next = True
        else:
            ev["next_up"] = False
    return {"events": events}


def _sanitize_reminder_days(days: List[int]) -> List[int]:
    """Filter to allowed values, dedupe, sort descending (largest advance first)."""
    if not days:
        return list(DEFAULT_REMINDER_DAYS)
    filtered = sorted({int(d) for d in days if int(d) in ALLOWED_REMINDER_DAYS}, reverse=True)
    return filtered or list(DEFAULT_REMINDER_DAYS)


@api.get("/preferences", response_model=PreferencesPublic)
async def get_preferences(user: dict = Depends(get_current_user)):
    prefs = user.get("preferences") or {}
    return PreferencesPublic(
        reminder_days_advance=_sanitize_reminder_days(prefs.get("reminder_days_advance") or DEFAULT_REMINDER_DAYS),
        push_expiry_alerts=prefs.get("push_expiry_alerts", True),
        push_ilr_alerts=prefs.get("push_ilr_alerts", True),
    )


@api.patch("/preferences", response_model=PreferencesPublic)
async def update_preferences(body: PreferencesUpdate, user: dict = Depends(get_current_user)):
    updates: dict = {}
    if body.reminder_days_advance is not None:
        updates["reminder_days_advance"] = _sanitize_reminder_days(body.reminder_days_advance)
    if body.push_expiry_alerts is not None:
        updates["push_expiry_alerts"] = bool(body.push_expiry_alerts)
    if body.push_ilr_alerts is not None:
        updates["push_ilr_alerts"] = bool(body.push_ilr_alerts)
    if not updates:
        raise HTTPException(400, "No preferences supplied")
    dot = {f"preferences.{k}": v for k, v in updates.items()}
    await db.users.update_one({"id": user["id"]}, {"$set": dot})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0, "preferences": 1})
    prefs = (fresh or {}).get("preferences") or {}
    return PreferencesPublic(
        reminder_days_advance=_sanitize_reminder_days(prefs.get("reminder_days_advance") or DEFAULT_REMINDER_DAYS),
        push_expiry_alerts=prefs.get("push_expiry_alerts", True),
        push_ilr_alerts=prefs.get("push_ilr_alerts", True),
    )


@api.get("/reminders")
async def get_reminders(user: dict = Depends(get_current_user)):
    cur = db.visas.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0})
    visas = await cur.to_list(length=100)
    today = date.today()
    reminders = []
    prefs = user.get("preferences") or {}
    reminder_days = _sanitize_reminder_days(prefs.get("reminder_days_advance") or DEFAULT_REMINDER_DAYS)
    max_advance = max(reminder_days) if reminder_days else 30

    def _pick_window(days_remaining: int) -> Optional[int]:
        """Return the most-relevant reminder window (largest that has been reached)."""
        for d in reminder_days:  # sorted descending
            if days_remaining <= d:
                return d
        return None

    for v in visas:
        s = visa_status(v)
        vname = v.get("visa_name") or v["visa_type"].replace("_", " ").title()
        person = v.get("person") or "Me"
        person_prefix = "" if person == "Me" else f"{person}'s "
        if s["is_expired"]:
            reminders.append({
                "id": f"exp-{v['id']}",
                "severity": "urgent",
                "title": f"URGENT: {person_prefix}{vname} has expired",
                "body": "Contact an immigration advisor immediately to discuss your options",
                "date": v["expiry_date"],
            })
            continue
        if s["days_remaining"] < 30:
            reminders.append({
                "id": f"crit-{v['id']}",
                "severity": "critical",
                "title": f"{person_prefix}{vname} expires in {s['days_remaining']} days",
                "body": "Renew immediately to maintain your status",
                "date": v["expiry_date"],
            })
            # No need to add advance/renewal reminders too — critical covers it.
            continue
        # Not expiring urgently — emit renewal-window AND/OR advance-window reminders.
        if s["renewal_window_open"]:
            reminders.append({
                "id": f"ren-{v['id']}",
                "severity": "info",
                "title": f"{person_prefix}{vname} renewal window is open",
                "body": "You can now apply for your visa renewal",
                "date": s["renewal_window_opens"],
            })
        picked = _pick_window(s["days_remaining"])
        if picked is not None:
            reminders.append({
                "id": f"adv-{picked}-{v['id']}",
                "severity": "info" if picked > 30 else "high",
                "title": f"{person_prefix}{vname} expires in {s['days_remaining']} days",
                "body": f"You asked us to warn you {picked} days before your visa expires.",
                "date": v["expiry_date"],
            })

    # ILR / citizenship advance reminders
    eligibility = await calculate_eligibility_dates(user["id"])
    if eligibility.get("ilr_eligible_date") and (eligibility.get("ilr_days_remaining") or 0) > 0:
        picked = _pick_window(eligibility["ilr_days_remaining"])
        if picked is not None:
            reminders.append({
                "id": f"ilr-adv-{picked}",
                "severity": "info",
                "title": f"ILR eligibility in {eligibility['ilr_days_remaining']} days",
                "body": f"Get your Life in the UK test, English language evidence and continuous residence records ready.",
                "date": eligibility["ilr_eligible_date"],
            })

    absence = await calculate_absence_stats(user["id"])
    if not absence["ilr"]["on_track"]:
        worst = absence["ilr"].get("used", absence["last_12_months_days"])
        window_end = absence["ilr"].get("worst_window_end")
        body = (
            f"You had {worst} days outside the UK in a 12-month window"
            f"{' ending ' + window_end if window_end else ''}. "
            "UKVI allows up to 180 days in any rolling 12 months."
        )
        reminders.append({
            "id": "ilr-risk",
            "severity": "critical",
            "title": "ILR eligibility at risk",
            "body": body,
            "date": today.isoformat(),
        })
    if not absence["citizenship"]["on_track"]:
        reminders.append({
            "id": "cit-risk",
            "severity": "high",
            "title": "Citizenship absence threshold approaching",
            "body": f"{absence['last_12_months_days']} days outside UK in last 12 months",
            "date": today.isoformat(),
        })
    return {"reminders": reminders, "reminder_days_advance": reminder_days}


@api.get("/stats/export")
async def export_csv(user: dict = Depends(get_current_user)):
    if not user.get("is_premium"):
        raise HTTPException(status_code=402, detail="Premium subscription required")
    cur = db.trips.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("departure_date", -1)
    trips = await cur.to_list(length=10000)

    def _fmt_uk(iso: Optional[str]) -> str:
        if not iso:
            return ""
        try:
            d = parse_date(iso)
            return f"{d.day:02d}/{d.month:02d}/{d.year:04d}"
        except Exception:
            return iso

    def _csv_escape(val: str) -> str:
        val = (val or "").replace("\r", " ").replace("\n", " ")
        if any(ch in val for ch in [",", '"', "\n"]):
            val = '"' + val.replace('"', '""') + '"'
        return val

    # UTF-8 BOM so Excel opens as UTF-8 without garbling special characters
    header = "Destination,Departure,Return,Days,Reason,Notes"
    lines = [header]
    for t in trips:
        dep = parse_date(t["departure_date"])
        ret = parse_date(t["return_date"]) if t.get("return_date") else None
        days = trip_overlap_days(dep, ret, date(1900, 1, 1), date.today())
        lines.append(
            ",".join([
                _csv_escape(t.get("country", "")),
                _fmt_uk(t.get("departure_date")),
                _fmt_uk(t.get("return_date")),
                str(days),
                _csv_escape(t.get("reason") or ""),
                _csv_escape(t.get("notes") or ""),
            ])
        )
    body = "\ufeff" + "\r\n".join(lines) + "\r\n"
    from fastapi.responses import Response
    filename = f"uk-visas-travel-history-{date.today().isoformat()}.csv"
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )



@api.get("/stats/report.pdf")
async def export_pdf_report(user: dict = Depends(get_current_user)):
    """Premium PDF Immigration Report — a clean printable summary."""
    if not user.get("is_premium"):
        raise HTTPException(status_code=402, detail="Premium subscription required")

    # Import inside function so a missing dependency doesn't break other endpoints.
    from io import BytesIO
    from reportlab.lib import colors as rl_colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether,
    )
    from reportlab.lib.enums import TA_LEFT, TA_CENTER

    def _fmt(iso: Optional[str]) -> str:
        if not iso:
            return "—"
        try:
            d = parse_date(iso)
            return f"{d.day:02d} {d.strftime('%b')} {d.year}"
        except Exception:
            return iso

    # Data collection
    visas_cur = db.visas.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("start_date", -1)
    visas = await visas_cur.to_list(length=200)
    trips_cur = db.trips.find({"user_id": user["id"]}, {"_id": 0, "user_id": 0}).sort("departure_date", -1)
    trips = await trips_cur.to_list(length=1000)
    absence = await calculate_absence_stats(user["id"])
    eligibility = await calculate_eligibility_dates(user["id"])
    tl = await get_timeline(user)
    timeline_events = tl["events"]

    # Compute days per trip for the report
    for t in trips:
        dep = parse_date(t["departure_date"])
        ret = parse_date(t["return_date"]) if t.get("return_date") else None
        t["_days"] = trip_overlap_days(dep, ret, date(1900, 1, 1), date.today())

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=18 * mm, rightMargin=18 * mm,
        topMargin=18 * mm, bottomMargin=18 * mm,
        title="UK Visas — Immigration Report",
        author="UK Visas Checklist",
    )
    styles = getSampleStyleSheet()
    ink = rl_colors.HexColor("#0F172A")
    accent = rl_colors.HexColor("#4F46E5")
    muted = rl_colors.HexColor("#64748B")
    accent_soft = rl_colors.HexColor("#E0E7FF")

    styles.add(ParagraphStyle(name="H1", parent=styles["Heading1"], textColor=ink, fontSize=20, spaceAfter=6, leading=24))
    styles.add(ParagraphStyle(name="H2", parent=styles["Heading2"], textColor=accent, fontSize=13, spaceBefore=10, spaceAfter=6, leading=16))
    styles.add(ParagraphStyle(name="Body", parent=styles["BodyText"], textColor=ink, fontSize=10, leading=14))
    styles.add(ParagraphStyle(name="Muted", parent=styles["BodyText"], textColor=muted, fontSize=8, leading=12))
    styles.add(ParagraphStyle(name="Meta", parent=styles["BodyText"], textColor=muted, fontSize=9, leading=13))

    story = []
    from html import escape as h

    # Header block
    header_tbl = Table([[
        Paragraph(f"<font color='#4F46E5'><b>UK Visas Checklist</b></font><br/>"
                  "<font color='#64748B' size=8>Immigration report</font>",
                  styles["Body"]),
        Paragraph(f"<font color='#64748B' size=8>Generated</font><br/>"
                  f"<b>{_fmt(date.today().isoformat())}</b>",
                  ParagraphStyle(name="hdrRight", parent=styles["Body"], alignment=TA_LEFT))
    ]], colWidths=[110 * mm, 60 * mm])
    header_tbl.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story.append(header_tbl)
    story.append(Spacer(1, 6 * mm))
    story.append(Paragraph(h(user.get("name") or user["email"]), styles["H1"]))
    story.append(Paragraph(h(user["email"]), styles["Meta"]))
    story.append(Spacer(1, 8 * mm))

    # Current status summary card
    active = next((v for v in visas if v.get("is_active") and (v.get("person") in ("Me", None))), None)
    if active:
        active_name = active.get("visa_name") or active["visa_type"].replace("_", " ").title()
        s = visa_status(active)
        status_txt = "Expired" if s["is_expired"] else f"{s['days_remaining']} days remaining"
        summary_data = [
            [Paragraph("<b>Current visa</b>", styles["Body"]), Paragraph(h(active_name), styles["Body"])],
            [Paragraph("<b>Visa expires</b>", styles["Body"]), Paragraph(_fmt(active["expiry_date"]) + f"  ({status_txt})", styles["Body"])],
            [Paragraph("<b>Started</b>", styles["Body"]), Paragraph(_fmt(active["start_date"]), styles["Body"])],
        ]
    else:
        summary_data = [[Paragraph("<b>Current visa</b>", styles["Body"]), Paragraph("No active visa on record", styles["Body"])]]

    if eligibility.get("ilr_eligible_date"):
        summary_data.append([Paragraph("<b>ILR eligibility</b>", styles["Body"]),
                             Paragraph(_fmt(eligibility["ilr_eligible_date"]) +
                                       f"  ({eligibility.get('ilr_days_remaining', 0)} days)", styles["Body"])])
    if eligibility.get("citizenship_eligible_date"):
        summary_data.append([Paragraph("<b>Citizenship eligibility</b>", styles["Body"]),
                             Paragraph(_fmt(eligibility["citizenship_eligible_date"]) +
                                       f"  ({eligibility.get('citizenship_days_remaining', 0)} days)", styles["Body"])])
    summary_data.append([Paragraph("<b>Days abroad (rolling 12mo peak)</b>", styles["Body"]),
                         Paragraph(f"{absence['max_rolling_12_months_days']} / 180 days", styles["Body"])])

    story.append(Paragraph("Personal Immigration Summary", styles["H2"]))
    tbl = Table(summary_data, colWidths=[65 * mm, 105 * mm])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), rl_colors.HexColor("#F8FAFC")),
        ("BOX", (0, 0), (-1, -1), 0.5, rl_colors.HexColor("#E2E8F0")),
        ("INNERGRID", (0, 0), (-1, -1), 0.25, rl_colors.HexColor("#E2E8F0")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(tbl)
    story.append(Spacer(1, 6 * mm))

    # All Visas
    if visas:
        story.append(Paragraph("Visas & Immigration Profiles", styles["H2"]))
        rows = [["Person", "Visa type", "Start", "Expiry", "Status"]]
        for v in visas:
            person = v.get("person") or "Me"
            vname = v.get("visa_name") or v["visa_type"].replace("_", " ").title()
            s = visa_status(v)
            status = "Expired" if s["is_expired"] else ("Active" if v.get("is_active") else "Previous")
            rows.append([person, vname, _fmt(v["start_date"]), _fmt(v["expiry_date"]), status])
        vtable = Table(rows, colWidths=[25 * mm, 55 * mm, 30 * mm, 30 * mm, 30 * mm], repeatRows=1)
        vtable.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), accent),
            ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("ALIGN", (0, 0), (-1, -1), "LEFT"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("BOX", (0, 0), (-1, -1), 0.5, rl_colors.HexColor("#E2E8F0")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, rl_colors.HexColor("#E2E8F0")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [rl_colors.white, rl_colors.HexColor("#F8FAFC")]),
            ("PADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(vtable)
        story.append(Spacer(1, 6 * mm))

    # Upcoming Dates
    upcoming = [e for e in timeline_events if not e["completed"]][:8]
    if upcoming:
        story.append(Paragraph("Upcoming Immigration Dates", styles["H2"]))
        rows = [["Milestone", "Date", "Person"]]
        for e in upcoming:
            rows.append([e["title"], _fmt(e["date"]), e.get("person") or "Me"])
        etable = Table(rows, colWidths=[95 * mm, 45 * mm, 30 * mm], repeatRows=1)
        etable.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), accent),
            ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("BOX", (0, 0), (-1, -1), 0.5, rl_colors.HexColor("#E2E8F0")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, rl_colors.HexColor("#E2E8F0")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [rl_colors.white, rl_colors.HexColor("#F8FAFC")]),
            ("PADDING", (0, 0), (-1, -1), 5),
        ]))
        story.append(etable)
        story.append(Spacer(1, 6 * mm))

    # Travel history
    if trips:
        story.append(PageBreak())
        story.append(Paragraph("Travel History", styles["H2"]))
        totals = [
            ["Total trips", str(len(trips))],
            ["Total days outside UK", str(absence["total_days_absent"])],
            ["Days in last 12 months", str(absence["last_12_months_days"])],
            ["Peak rolling 12-month window", f"{absence['max_rolling_12_months_days']} days"],
        ]
        totals_tbl = Table(totals, colWidths=[65 * mm, 105 * mm])
        totals_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), rl_colors.HexColor("#F8FAFC")),
            ("BOX", (0, 0), (-1, -1), 0.5, rl_colors.HexColor("#E2E8F0")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, rl_colors.HexColor("#E2E8F0")),
            ("PADDING", (0, 0), (-1, -1), 5),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
        ]))
        story.append(totals_tbl)
        story.append(Spacer(1, 4 * mm))
        rows = [["Country", "Departure", "Return", "Days", "Reason"]]
        for t in trips[:200]:
            rows.append([
                t.get("country", ""),
                _fmt(t.get("departure_date")),
                _fmt(t.get("return_date")) if t.get("return_date") else "Still away",
                str(t.get("_days", 0)),
                (t.get("reason") or "")[:24],
            ])
        ttable = Table(rows, colWidths=[45 * mm, 30 * mm, 30 * mm, 20 * mm, 45 * mm], repeatRows=1)
        ttable.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), accent),
            ("TEXTCOLOR", (0, 0), (-1, 0), rl_colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("BOX", (0, 0), (-1, -1), 0.5, rl_colors.HexColor("#E2E8F0")),
            ("INNERGRID", (0, 0), (-1, -1), 0.25, rl_colors.HexColor("#E2E8F0")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [rl_colors.white, rl_colors.HexColor("#F8FAFC")]),
            ("PADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(ttable)

    # Footer / disclaimer
    story.append(Spacer(1, 8 * mm))
    story.append(Paragraph(
        "This report is generated by <b>UK Visas Checklist</b> for personal record-keeping only. "
        "It is not legal or immigration advice. All dates are estimates based on the information "
        "you have provided and current UK immigration guidance at time of generation. "
        "Please verify against official UK Government guidance at gov.uk and consult a qualified "
        "immigration adviser before taking any application decisions.",
        styles["Meta"],
    ))

    doc.build(story)
    body = buf.getvalue()
    buf.close()

    filename = f"uk-visas-immigration-report-{date.today().isoformat()}.pdf"
    from fastapi.responses import Response
    return Response(
        content=body,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )



# Push notifications
@api.post("/register-push", status_code=201)
async def register_push(body: RegisterPushBody, user: dict = Depends(get_current_user)):
    try:
        resp = await _push_client.post(
            "/api/v1/push/users/register",
            json={"user_id": user["id"], "platform": body.platform, "device_token": body.device_token},
        )
        if resp.status_code >= 500:
            raise HTTPException(502, "Push provider unavailable")
        if resp.status_code not in (200, 201, 401):
            resp.raise_for_status()
    except (httpx.HTTPError, HTTPException) as e:
        logger.warning(f"Push register relay failed (non-blocking): {e}")
    await db.devices.update_one(
        {"user_id": user["id"], "device_token": body.device_token},
        {"$set": {
            "user_id": user["id"],
            "device_token": body.device_token,
            "platform": body.platform,
            "updated_at": now_utc(),
        }},
        upsert=True,
    )
    return {"status": "registered"}


async def send_push(recipients: list, data: dict, idempotency_key: Optional[str] = None) -> None:
    if not recipients:
        return
    payload = {"recipients": recipients, "data": data}
    if idempotency_key:
        payload["$idempotency_key"] = idempotency_key
    try:
        resp = await _push_client.post("/api/v1/push/trigger", json=payload)
        if resp.status_code >= 500:
            logger.warning("Push provider unavailable")
            return
        if resp.status_code not in (200, 201, 401):
            resp.raise_for_status()
    except Exception as e:
        logger.warning(f"Push trigger failed (non-blocking): {e}")


# Stripe billing
@api.post("/billing/create-checkout-session", response_model=CheckoutSessionResponse)
async def create_checkout_session(
    request: Request,
    body: CheckoutSessionRequest = CheckoutSessionRequest(),
    user: dict = Depends(get_current_user),
):
    if not STRIPE_API_KEY:
        raise HTTPException(500, "Stripe not configured")
    # Resolve frontend base URL for Stripe redirects. Preference order:
    # 1) explicit FRONTEND_URL env var (production)
    # 2) request's Origin header (dev/preview)
    # 3) referer header
    origin = (
        FRONTEND_URL
        or (request.headers.get("origin") or "").rstrip("/")
        or (request.headers.get("referer") or "").rstrip("/")
    )
    if not origin:
        raise HTTPException(500, "Frontend URL not configured (set FRONTEND_URL env var)")
    try:
        customer_id = user.get("stripe_customer_id")
        if not customer_id:
            customer = stripe.Customer.create(
                email=user["email"],
                metadata={"app_user_id": user["id"]},
            )
            customer_id = customer.id
            await db.users.update_one(
                {"id": user["id"]},
                {"$set": {"stripe_customer_id": customer_id}},
            )

        if body.plan == "yearly":
            amount = PREMIUM_YEARLY_AMOUNT
            interval = "year"
            product_name = "UK Visas Checklist Premium (Yearly)"
        else:
            amount = PREMIUM_MONTHLY_AMOUNT
            interval = "month"
            product_name = "UK Visas Checklist Premium (Monthly)"

        amount_minor = int(round(amount * 100))
        session = stripe.checkout.Session.create(
            mode="subscription",
            customer=customer_id,
            payment_method_types=["card"],
            line_items=[{
                "price_data": {
                    "currency": PREMIUM_PRICE_CURRENCY,
                    "product_data": {"name": product_name},
                    "unit_amount": amount_minor,
                    "recurring": {"interval": interval},
                },
                "quantity": 1,
            }],
            metadata={"user_id": user["id"], "plan": body.plan},
            subscription_data={"metadata": {"user_id": user["id"], "plan": body.plan}},
            success_url=f"{origin}/upgrade-success?session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{origin}/upgrade-cancel",
        )
        return CheckoutSessionResponse(checkout_url=session.url, session_id=session.id)
    except stripe.error.StripeError as e:
        logger.error(f"Stripe error: {e}")
        raise HTTPException(400, str(e))


@api.get("/billing/session/{session_id}")
async def get_session_status(session_id: str, user: dict = Depends(get_current_user)):
    try:
        session = stripe.checkout.Session.retrieve(session_id)
        paid = session.payment_status == "paid" or session.status == "complete"
        if paid:
            await db.users.update_one(
                {"id": user["id"]}, {"$set": {"is_premium": True, "subscription_status": "active"}}
            )
        return {
            "session_id": session_id,
            "payment_status": session.payment_status,
            "status": session.status,
            "is_premium": paid,
        }
    except stripe.error.StripeError as e:
        raise HTTPException(400, str(e))


@api.post("/billing/dev-toggle-premium")
async def dev_toggle_premium(user: dict = Depends(get_current_user)):
    """Preview-only: flip is_premium without going through Stripe.
    Lets users try premium features in the preview environment.
    """
    new_value = not user.get("is_premium", False)
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {
            "is_premium": new_value,
            "subscription_status": "preview" if new_value else "canceled",
        }},
    )
    return {"is_premium": new_value, "preview_mode": True}


@api.post("/billing/webhook")
async def stripe_webhook(request: Request, stripe_signature: Optional[str] = Header(None)):
    payload = await request.body()
    webhook_secret = os.environ.get("STRIPE_WEBHOOK_SECRET")
    try:
        if webhook_secret:
            event = stripe.Webhook.construct_event(payload, stripe_signature, webhook_secret)
        else:
            import json as _json
            event = _json.loads(payload.decode("utf-8"))
    except Exception as e:
        logger.warning(f"Webhook parse failed: {e}")
        raise HTTPException(400, "Invalid webhook")

    event_type = event["type"]
    obj = event["data"]["object"]
    metadata = obj.get("metadata") or {}
    user_id = metadata.get("user_id") or metadata.get("app_user_id")
    customer_id = obj.get("customer")
    user_filter = {"id": user_id} if user_id else ({"stripe_customer_id": customer_id} if customer_id else None)

    if event_type in ("checkout.session.completed", "customer.subscription.created", "invoice.paid", "customer.subscription.updated"):
        if user_filter:
            await db.users.update_one(user_filter, {"$set": {"is_premium": True, "subscription_status": "active"}})
    elif event_type in ("customer.subscription.deleted", "invoice.payment_failed"):
        if user_filter:
            await db.users.update_one(user_filter, {"$set": {"is_premium": False, "subscription_status": "canceled"}})
    return {"received": True}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


async def ensure_tester_account():
    """Seed a mandatory App Store / Play Store review tester account with Premium access.

    Idempotent: safe to run on every startup. Only sets password / premium flag on the
    first run so subsequent restarts don't overwrite the reviewer's data.
    """
    tester_email = "tester@ukvisas.app"
    tester_password = "tester22"
    try:
        existing = await db.users.find_one({"email": tester_email})
        if existing:
            # Ensure premium stays on but don't touch anything else (data preservation).
            if not existing.get("is_premium"):
                await db.users.update_one(
                    {"email": tester_email},
                    {"$set": {"is_premium": True, "subscription_status": "active"}},
                )
                logger.info("Tester account promoted to premium")
            return

        user_id = str(uuid.uuid4())
        doc = {
            "id": user_id,
            "email": tester_email,
            "name": "App Store Reviewer",
            "password_hash": hash_password(tester_password),
            "is_premium": True,
            "subscription_status": "active",
            "stripe_customer_id": None,
            "created_at": now_utc(),
        }
        await db.users.insert_one(doc)
        logger.info(f"Seeded tester account: {tester_email}")
    except Exception as e:
        logger.warning(f"ensure_tester_account failed (non-blocking): {e}")


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.visas.create_index([("user_id", 1), ("created_at", -1)])
    await db.trips.create_index([("user_id", 1), ("departure_date", -1)])
    await db.documents.create_index([("user_id", 1)])
    await db.devices.create_index([("user_id", 1), ("device_token", 1)], unique=True)
    await ensure_tester_account()
    logger.info("UK Visas API started")


@app.on_event("shutdown")
async def shutdown():
    client.close()
    await _push_client.aclose()
