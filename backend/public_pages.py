"""
Public HTML pages served by the FastAPI backend at /api/pages/*.

These pages exist so that App Store / Play Store reviewers (and users who have
lost app access) can view the Privacy Policy and request account deletion via
a plain, publicly-accessible URL that does NOT require installing the app.

Everything is hand-written HTML+CSS+JS with zero external deps so the pages
load fast, work everywhere, and never break.
"""
from __future__ import annotations

SUPPORT_EMAIL = "ukvisasupport1@gmail.com"
OPERATOR_NAME = "UK Visas Checklist"
LAST_UPDATED = "29 June 2026"


_BASE_CSS = """
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    background: linear-gradient(180deg, #F5F3FF 0%, #EEF2FF 100%);
    color: #0F172A;
    line-height: 1.55;
    min-height: 100vh;
  }
  .wrap { max-width: 760px; margin: 0 auto; padding: 24px 20px 64px; }
  .brand { display:flex; align-items:center; gap:10px; margin-bottom: 20px; }
  .brand-dot { width: 36px; height: 36px; border-radius: 10px; background: linear-gradient(135deg,#6366F1,#8B5CF6); display:flex; align-items:center; justify-content:center; color:#fff; font-weight:800; }
  .brand-name { font-weight: 800; font-size: 15px; color:#0F172A; }
  .card { background: #FFFFFF; border-radius: 20px; padding: 24px; box-shadow: 0 4px 24px rgba(15, 23, 42, 0.06); margin-bottom: 16px; }
  h1 { font-size: 28px; font-weight: 900; letter-spacing: -0.5px; margin: 0 0 8px 0; }
  h2 { font-size: 18px; font-weight: 800; margin: 20px 0 8px 0; }
  h3 { font-size: 15px; font-weight: 700; margin: 14px 0 6px 0; }
  p { margin: 0 0 12px 0; color: #334155; font-size: 15px; }
  ul, ol { padding-left: 22px; color:#334155; }
  li { margin-bottom: 6px; }
  a { color: #4F46E5; text-decoration: none; font-weight: 600; }
  a:hover { text-decoration: underline; }
  .muted { color:#64748B; font-size: 13px; }
  .lead { color:#475569; font-size: 15px; }
  .pill { display:inline-block; font-size:12px; font-weight:700; padding:4px 10px; border-radius:999px; background:#EEF2FF; color:#4F46E5; }
  table { width:100%; border-collapse: collapse; margin: 8px 0 16px; font-size:14px; }
  th, td { text-align:left; padding: 10px 12px; border-bottom: 1px solid #E2E8F0; vertical-align: top; }
  th { background: #F8FAFC; font-weight:700; }
  hr { border: none; border-top: 1px solid #E2E8F0; margin: 20px 0; }
  .footer { text-align:center; color:#94A3B8; font-size:12px; margin-top: 24px; }
  .btn { display:inline-flex; align-items:center; justify-content:center; gap:8px; padding:14px 20px; border-radius: 14px; border:none; font-weight:700; font-size:15px; cursor:pointer; transition: transform .05s ease, box-shadow .15s ease; }
  .btn-danger { background: #DC2626; color:#fff; box-shadow: 0 4px 16px rgba(220,38,38,0.25); }
  .btn-danger:hover { background:#B91C1C; }
  .btn-danger:disabled { background:#94A3B8; cursor:not-allowed; box-shadow:none; }
  .btn-ghost { background:#EEF2FF; color:#4F46E5; }
  .input, .textarea { width:100%; padding: 12px 14px; border-radius: 12px; border:1px solid #E2E8F0; font-size:15px; font-family: inherit; background:#F8FAFC; color:#0F172A; }
  .input:focus, .textarea:focus { outline:none; border-color:#6366F1; background:#fff; }
  .textarea { min-height: 96px; resize: vertical; }
  label { display:block; font-weight:600; font-size:13px; color:#334155; margin: 12px 0 6px; }
  .warn { background: rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25); border-radius: 14px; padding:14px 16px; color:#7F1D1D; font-size:14px; margin: 12px 0; }
  .ok { background: rgba(16,185,129,0.10); border:1px solid rgba(16,185,129,0.30); border-radius: 14px; padding:14px 16px; color:#064E3B; font-size:14px; margin: 12px 0; }
  .checkrow { display:flex; align-items:flex-start; gap:12px; padding:12px 14px; border-radius:12px; background:rgba(239,68,68,0.06); border:1px solid rgba(239,68,68,0.25); margin: 14px 0; }
  .checkrow input { width:20px; height:20px; margin-top: 2px; accent-color:#DC2626; }
  .checkrow label { margin:0; color:#7F1D1D; font-weight:500; font-size:13px; line-height:1.4; }
  .row { display:flex; gap:12px; flex-wrap:wrap; }
  .row > * { flex:1; min-width: 240px; }
"""


PRIVACY_HTML = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="index,follow" />
  <title>Privacy Policy — {OPERATOR_NAME}</title>
  <style>{_BASE_CSS}</style>
</head>
<body>
  <div class="wrap">
    <div class="brand">
      <div class="brand-dot">UK</div>
      <div class="brand-name">{OPERATOR_NAME}</div>
    </div>

    <div class="card">
      <span class="pill">Privacy</span>
      <h1 style="margin-top:12px">Privacy Policy</h1>
      <p class="lead">We collect the minimum needed to track your UK immigration journey.
      We never sell your data and never share it for advertising.</p>
      <p class="muted">Last updated: {LAST_UPDATED}</p>
    </div>

    <div class="card">
      <h2>1. Who we are</h2>
      <p>{OPERATOR_NAME} ("we", "us", "our") operates the <strong>UK Visas Checklist</strong> mobile application ("the App").</p>
      <p>For UK data protection law (UK GDPR + Data Protection Act 2018), we are the <strong>data controller</strong> for personal data you provide.</p>
      <p><strong>Privacy contact:</strong> <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a></p>

      <h2>2. What data we collect</h2>
      <h3>Account data</h3>
      <ul>
        <li>Email address</li>
        <li>Password (stored as a one-way bcrypt hash — we never see your actual password)</li>
        <li>Optional display name</li>
      </ul>
      <h3>Immigration data you enter</h3>
      <ul>
        <li>Visa type, start and expiry dates, BRP / visa numbers, notes</li>
        <li>Travel history: dates, destinations, reasons for travel</li>
        <li>Document records (name, type, expiry, optional files you choose to upload)</li>
      </ul>
      <h3>Device data</h3>
      <ul>
        <li>Push notification token (if you enable notifications) — used solely to deliver reminders</li>
        <li>Platform identifier (iOS / Android)</li>
      </ul>
      <h3>Payment data</h3>
      <ul>
        <li>We use <a href="https://stripe.com/gb/privacy" target="_blank" rel="noopener">Stripe</a> to process subscription payments. Card details are sent directly from your device to Stripe and never reach our servers.</li>
        <li>We store only the Stripe customer ID and subscription status returned by Stripe.</li>
      </ul>
      <h3>Usage data</h3>
      <ul><li>Basic technical logs (timestamps, error traces). These do not contain your immigration data.</li></ul>

      <h2>3. What we don't collect</h2>
      <ul>
        <li>We do <strong>not</strong> sell or share your data with advertisers or data brokers.</li>
        <li>We do <strong>not</strong> collect biometric data, location data, contacts, or browsing history.</li>
        <li>We do <strong>not</strong> send your personal data to gov.uk or any government body.</li>
      </ul>

      <h2>4. Why we process your data (lawful bases)</h2>
      <table>
        <thead><tr><th>Purpose</th><th>Lawful basis (UK GDPR)</th></tr></thead>
        <tbody>
          <tr><td>Create and run your account, store your visa records</td><td>Contract (Art. 6(1)(b))</td></tr>
          <tr><td>Send visa-expiry and ILR-milestone reminders</td><td>Consent (Art. 6(1)(a))</td></tr>
          <tr><td>Bill subscriptions via Stripe</td><td>Contract (Art. 6(1)(b))</td></tr>
          <tr><td>Detect abuse, keep the service secure</td><td>Legitimate interest (Art. 6(1)(f))</td></tr>
          <tr><td>Comply with legal obligations</td><td>Legal obligation (Art. 6(1)(c))</td></tr>
        </tbody>
      </table>

      <h2>5. Who we share data with</h2>
      <ul>
        <li><strong>MongoDB Atlas / our managed database host</strong> — stores your account and immigration records</li>
        <li><strong>Stripe Payments Europe Ltd</strong> — processes subscription payments</li>
        <li><strong>Apple / Google push services (APNs / FCM)</strong> — delivers push notifications</li>
        <li><strong>gov.uk Content API</strong> — we fetch public guidance pages only. No personal data is sent.</li>
      </ul>

      <h2>6. International transfers</h2>
      <p>If any processor stores data outside the UK or EEA, we rely on the UK International Data Transfer Agreement (IDTA) or Standard Contractual Clauses (SCCs) to ensure equivalent protection.</p>

      <h2>7. How long we keep your data</h2>
      <ul>
        <li>Account + immigration records: <strong>for as long as your account exists</strong></li>
        <li>After you delete your account: we permanently delete your data within <strong>30 days</strong></li>
        <li>Stripe payment records: retained by Stripe per their legal/tax obligations (typically 7 years)</li>
        <li>Technical logs: rotated within <strong>90 days</strong></li>
      </ul>

      <h2>8. Your rights (UK GDPR)</h2>
      <ul>
        <li><strong>Access</strong> the personal data we hold about you</li>
        <li><strong>Rectify</strong> inaccurate data</li>
        <li><strong>Erase</strong> your data ("right to be forgotten") — see our <a href="/api/pages/delete-account">Delete Account</a> page</li>
        <li><strong>Restrict</strong> or <strong>object</strong> to processing</li>
        <li><strong>Portability</strong> — receive your data in a machine-readable format</li>
        <li><strong>Withdraw consent</strong> at any time</li>
        <li><strong>Lodge a complaint</strong> with the UK Information Commissioner's Office: <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener">ico.org.uk</a></li>
      </ul>
      <p>To exercise these rights, email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>. We respond within 30 days.</p>

      <h2>9. Security</h2>
      <ul>
        <li>Passwords are hashed with bcrypt</li>
        <li>Auth tokens are stored in your device's secure storage (Keychain on iOS, Keystore on Android)</li>
        <li>All API traffic is over HTTPS / TLS</li>
      </ul>

      <h2>10. Children</h2>
      <p>The App is not directed at children under 13. We do not knowingly collect data from children under 13.</p>

      <h2>11. Disclaimer</h2>
      <p>UK Visas Checklist is an <strong>information and tracking tool</strong>. It is <strong>not</strong> legal advice, and we are <strong>not</strong> affiliated with UK Visas and Immigration, the Home Office, or any UK government body.</p>

      <h2>12. Changes to this policy</h2>
      <p>We may update this policy from time to time. When we make material changes we will notify you in-app and update the "Last updated" date above.</p>

      <h2>13. Contact</h2>
      <p>Questions about this policy or your data: <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a></p>
    </div>

    <div class="footer">
      © {OPERATOR_NAME} · <a href="/api/pages/delete-account">Delete my account</a> · <a href="mailto:{SUPPORT_EMAIL}">Contact</a>
    </div>
  </div>
</body>
</html>
"""


DELETE_ACCOUNT_HTML = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="index,follow" />
  <title>Delete Account — {OPERATOR_NAME}</title>
  <style>{_BASE_CSS}</style>
</head>
<body>
  <div class="wrap">
    <div class="brand">
      <div class="brand-dot">UK</div>
      <div class="brand-name">{OPERATOR_NAME}</div>
    </div>

    <div class="card">
      <span class="pill" style="background:rgba(220,38,38,0.10); color:#DC2626">Account deletion</span>
      <h1 style="margin-top:12px">Delete your account</h1>
      <p class="lead">You can permanently delete your {OPERATOR_NAME} account and all associated data
      at any time. Choose whichever option is easiest for you.</p>
    </div>

    <div class="card">
      <h2>Option 1 — Delete inside the app (instant)</h2>
      <ol>
        <li>Open the <strong>{OPERATOR_NAME}</strong> app on your phone</li>
        <li>Sign in to your account</li>
        <li>Go to <strong>Settings → Delete my account</strong></li>
        <li>Confirm — your data is removed immediately</li>
      </ol>
    </div>

    <div class="card">
      <h2>Option 2 — Request deletion here (if you can't sign in)</h2>
      <p>Submit this form and our support team will permanently delete your account and all data within
      <strong>30 days</strong>. You'll receive an email confirmation once it's done.</p>

      <form id="delform" novalidate>
        <label for="email">Your account email *</label>
        <input class="input" id="email" name="email" type="email" required placeholder="you@example.com" autocomplete="email" />

        <label for="name">Your name (optional)</label>
        <input class="input" id="name" name="name" type="text" placeholder="Jane Doe" autocomplete="name" />

        <label for="reason">Reason (optional)</label>
        <textarea class="textarea" id="reason" name="reason" placeholder="Tell us why you're leaving — helps us improve."></textarea>

        <div class="checkrow">
          <input id="confirm" name="confirm" type="checkbox" />
          <label for="confirm">
            I understand this will <strong>permanently delete</strong> my account, visas, trips,
            documents and reminders. This cannot be undone.
          </label>
        </div>

        <div id="msg"></div>

        <button type="submit" id="submitBtn" class="btn btn-danger" style="width:100%; margin-top:8px">
          Request deletion
        </button>
      </form>
    </div>

    <div class="card">
      <h2>What gets deleted</h2>
      <ul>
        <li>Your account (email, name, password hash)</li>
        <li>All visa records you've added</li>
        <li>Travel history and planned trips</li>
        <li>Document records and uploads</li>
        <li>Notification preferences and device tokens</li>
        <li>Family member profiles</li>
      </ul>

      <h2 style="color:#DC2626">What we may retain</h2>
      <ul>
        <li>Stripe payment records — retained by Stripe per legal/tax obligations (typically 7 years). We hold only your Stripe customer ID.</li>
        <li>Anonymised technical logs — automatically rotated within 90 days and contain no immigration data.</li>
      </ul>

      <p class="muted" style="margin-top:16px">See our full <a href="/api/pages/privacy">Privacy Policy</a> for details, or email <a href="mailto:{SUPPORT_EMAIL}?subject=Delete%20my%20account">{SUPPORT_EMAIL}</a>.</p>
    </div>

    <div class="footer">
      © {OPERATOR_NAME} · <a href="/api/pages/privacy">Privacy Policy</a> · <a href="mailto:{SUPPORT_EMAIL}">Contact</a>
    </div>
  </div>

  <script>
    const form = document.getElementById('delform');
    const btn = document.getElementById('submitBtn');
    const msg = document.getElementById('msg');
    form.addEventListener('submit', async (e) => {{
      e.preventDefault();
      msg.innerHTML = '';
      const email = document.getElementById('email').value.trim();
      const name = document.getElementById('name').value.trim();
      const reason = document.getElementById('reason').value.trim();
      const confirm = document.getElementById('confirm').checked;

      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {{
        msg.innerHTML = '<div class="warn">Please enter a valid email address.</div>';
        return;
      }}
      if (!confirm) {{
        msg.innerHTML = '<div class="warn">Please tick the box to confirm you understand this is permanent.</div>';
        return;
      }}

      btn.disabled = true;
      btn.textContent = 'Submitting…';
      try {{
        const res = await fetch('/api/support/deletion-request', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ email, name: name || undefined, reason: reason || undefined, confirm: true }}),
        }});
        if (!res.ok) {{
          const errBody = await res.json().catch(() => ({{}}));
          throw new Error(errBody.detail || 'Request failed');
        }}
        form.style.display = 'none';
        msg.innerHTML =
          '<div class="ok"><strong>Request received.</strong> We\\'ve logged your deletion request for <strong>' +
          email + '</strong>. Your account and all data will be permanently deleted within 30 days. ' +
          'You\\'ll get a confirmation email once it\\'s done.</div>';
      }} catch (err) {{
        msg.innerHTML = '<div class="warn">' + (err.message || 'Something went wrong.') +
          ' Please try again or email <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>.</div>';
        btn.disabled = false;
        btn.textContent = 'Request deletion';
      }}
    }});
  </script>
</body>
</html>
"""
