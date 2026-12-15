# TokPop Studio — TikTok Follow Pop-up Generator + License System

## What it does
- Recreates the TikTok follow pop-up from the user's reference video (`/app/qc/reference.mp4`, 1400x1200, 30fps, 151 frames, green screen #00FF00).
- Users (no accounts) must activate a license key; once a non-unlimited license reaches 0 credits the device is locked back to the activation screen (`/api/license/me` returns active=false, exhausted=true) until a new key is added `XXXX-XXXX-XXXX-XXXX` before the editor unlocks. The key binds to the device via an httpOnly cookie `tp_device` (400 days).
- Editor: username (max 60), PFP upload (cover-fit, zoom, crop pan, size, offset — always circular), pop-up width extra, height, overall scale, X/Y position, anchor, reset. No Button tab (always "+ Follow" -> "Following"), no background choice (always green screen).
- NO live preview anywhere (anti screen-recording). The pop-up is rendered only on the server; the browser bundle contains no renderer. Clicking "Download MP4" opens a dialog: confirm -> server renders -> the finished MP4 plays in the dialog and auto-downloads; editor fieldset is disabled while the dialog is open. Closing re-checks /license/me; an exhausted license is sent back to the activation gate.
- Downloads: MP4 only (H.264 veryfast CRF 14, 1400x1200, 30fps, 151 frames, green screen, silent AAC track). No PNG, no MOV. Each download costs 1 credit (unlimited: none).

## Rendering pipeline (server-only)
- Logo: Bootstrap-icons TikTok glyph (best fit to the reference black layer), height 135, aspect 0.99, cyan copy (-8,-7), red copy (+6,+8). PFP intro pops in from the right (+95px) while growing; exit is the mirror (f -> 169-f).
- `backend/lib/popup_render.py` (skia-python, same engine as Chrome canvas) — all geometry/timing measured from reference frames; 8 sub-frame motion-blur samples; Arimo TTFs in `backend/assets/fonts`. Frames stream as raw RGB straight into ffmpeg (no temp PNGs). `POST /api/exports` (multipart: `settings` JSON = ExportSettings, optional `pfp` image ≤8MB, re-encoded by Pillow) renders, then atomically spends 1 credit.
- Username auto-sizing: pill width = 445 + measured text width (+ width extra). Left anchor keeps logo/PFP fixed and grows right; if the frame would be exceeded it shifts left, and only if wider than the frame it scales down (shows a notice).

## Credit rules (server-side, `backend/routers/license.py`)
- `/api/exports`: requires device cookie; 402 if no credits (unless unlimited); encodes first; then atomic `find_one_and_update(credits >= 1, $inc -1)`. Failed encodes never deduct. One export at a time per user (429 otherwise).
- Unlimited is derived: admin grant OR a redeemed, non-revoked, non-expired unlimited key.

## License rules
- Keys: 16 chars from 32-symbol alphabet (80 bits, `secrets`), stored as HMAC-SHA256(LICENSE_PEPPER) `key_hash` (unique index) + `key_last4`. Plain keys only shown once at generation.
- Activation `/api/license/activate`: atomic claim `status unused -> redeemed`. Errors (detail.code/message): invalid 404, revoked 410, expired 410, used 409 ("This license key has already been used."), own 409, access_revoked 403, rate 429 (10 failed attempts / 15 min / IP).
- Device limit (default 1): a redeemed key with limit > 1 can attach extra devices (no new credits).
- Multiple keys stack on one device account.
- Revoking a redeemed numeric key removes up to its credits (never below 0). Revoking unlimited removes unlimited.

## Data model (Mongo, tz-aware)
- `licenses` {id, key_hash, key_last4, license_type "1".."10"|"unlimited", credits, status unused|redeemed|revoked, created_at, created_by, expires_at, device_limit, activated_devices, redeemed_by, redeemed_at, revoked_at}
- `user_pop_up_credits` {user_id, credits, exports_used, admin_unlimited, access_revoked, created_at}
- `user_licenses` {user_id, license_id, license_type, credits, redeemed_at}
- `license_redemption_history` {id, user_id, license_id, event, detail, created_at}
- `device_sessions` {id, token_hash, user_id, license_id, user_agent, created_at, last_seen}
- `admin_roles` {user_id, email, role: admin}
- `activation_attempts` (TTL 1h) {ip, created_at}

## Admin
- `/admin` — Emergent-managed Clerk email + password. Admin = verified Clerk email in `ADMIN_EMAIL` (backend/.env, comma-separated), checked server-side on every `/api/admin/*` request; recorded in `admin_roles`.
- Admin emails: brockzkora@gmail.com, empzpopup@gmail.com (they sign up once at /admin with "First time? Create your admin password").
- Endpoints: `/admin/me`, `/admin/stats`, `/admin/licenses/generate` (1–100), `/admin/licenses` (q = full key / last 4 / id; license_type; status unused|redeemed|revoked|expired), `/admin/licenses/{id}/revoke|extend`, PATCH `/admin/licenses/{id}` (expires_at, clear_expiry, device_limit), `/admin/users` (q = user id or full key), `/admin/users/{id}`, `/admin/users/{id}/credits|unlimited|access`.

## QC (visual regression vs reference)
- QC: `python /app/qc/server_render.py <outDir> [username]` renders server frames; `python /app/qc/compare.py /app/qc/ref_frames <outDir>` diffs against the reference (AVG meanDiff ≈ 8.98).
- `backend/make_test_keys.py <type> [count] [--expired]` mints keys from the shell (testing only).
