# UK Visas — PRD

## Summary
UK Visas is a React Native Expo (SDK 54) + FastAPI + MongoDB app that helps UK visa holders track their journey to ILR (Indefinite Leave to Remain) and British citizenship.

## Core Features
- Email + password auth (JWT, bcrypt)
- Multiple visas per user (Skilled Worker, Spouse, Graduate, Global Talent, Student, Other) with swipeable visa countdown carousel
- UK absence tracker computing ILR (max 180 days / rolling 12 mo) and Citizenship (max 90 days / 12 mo, 450 days / 5 yr) eligibility
- Trip logging (departure / return / country / reason / notes), supports "still away"
- Immigration timeline (visa start, visa expiry, ILR eligible, citizenship eligible)
- Documents storage (BRP, Passport, Visa Letter, etc.)
- Reminders feed (auto-computed urgency from visa state + absence breach)
- Push notifications via Emergent-managed relay (FCM/APNs native tokens; works only on deployed builds)
- Stripe-based Premium subscription (£4.99/mo) unlocking CSV exports & advanced analytics

## Backend Endpoints (prefixed `/api`)
- `GET /` health, `GET /config`
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `GET/POST/PATCH/DELETE /visas`, `GET /visas/{id}/status`
- `GET/POST/PATCH/DELETE /trips`
- `GET/POST/DELETE /documents`
- `GET /stats/absence`, `GET /stats/eligibility`, `GET /stats/timeline`, `GET /stats/export` (premium)
- `GET /reminders`
- `POST /register-push`
- `POST /billing/create-checkout-session`, `GET /billing/session/{id}`, `POST /billing/webhook`

## Frontend Routes (expo-router)
- `/` splash (auth-aware router)
- `/landing`, `/login`, `/register`
- `/dashboard` (visa carousel + 5 tabs)
- `/add-visa`, `/add-trip`, `/add-document`
- `/upgrade`, `/upgrade-success`, `/upgrade-cancel`
- `/settings`, `/notifications-prefs`, `/support`

## Design Tokens
- Background gradient: #E0EAFF → #F3F6FF
- Primary text / dark CTA: #0B1733
- Indigo accent / metrics: #4F46E5
- Success / On-track: #10B981
- Danger / Urgent: #EF4444
- Cards: white, 24px radius, subtle shadow
- Tabs: horizontal scrollable chip row (per design spec)
- Icons: lucide-react-native (no emojis)

## Notes
- Push notifications require deployed iOS/Android build (Expo Go cannot test).
- Android push needs `google-services.json` in `frontend/` (user to provide).
- Stripe test key configured; checkout opens hosted Stripe page via expo-web-browser.
