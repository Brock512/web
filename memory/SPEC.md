# TokPop Studio — TikTok Follow Pop-up Generator + License System

## What it does
- Recreates the TikTok follow pop-up from the user's reference video (`/app/qc/reference.mp4`, 1400x1200, 30fps, 151 frames, green screen #00FF00).
- Users (no accounts) must activate a license key; once a non-unlimited license reaches 0 credits the device is locked back to the activation screen (`/api/license/me` returns active=false, exhausted=true) until a new key is added `XXXX-XXXX-XXXX-XXXX` before the editor unlocks. The key binds to the device via an httpOnly cookie `tp_device` (400 days).
- Editor: username, PFP upload (cover-fit, zoom, crop pan, size, offset — always circular), pop-up width extra, height, overall scale, X/Y position, anchor (grow right with logo fixed / grow both sides), Follow / Following texts, "+" toggle (button always animates Follow -> Following like the reference), background (green / black / transparent), reset to reference settings.
- Live canvas preview with play/pause, replay, frame scrubber, mobile "zoom to pop-up".
- Downloads: PNG still (free, current frame, 1400x1200, alpha when transparent). MP4 (H.264 CRF 12, 1400x1200, 30fps, 151 frames, silent AAC 48k stereo track like the reference) or transparent MOV (ProRes 4444 alpha). Each video download costs 1 credit.

## Rendering pipeline (single renderer = preview == export)
- Logo: Bootstrap-icons TikTok glyph (best fit to the reference black layer), height 135, aspect 0.99, cyan copy (-8,-7), red copy (+6,+8). PFP intro pops in from the right (+95px) while growing; exit is the mirror (f -> 169-f).
- `frontend/src/lib/popup/renderer.ts` — all geometry/timing measured from reference frames (keyframe tables are 1-based reference frame numbers). Motion blur via 5–8 sub-frame samples. Font: Arimo (Helvetica metric clone) served from `/fonts/*.woff2`, calibrated at load so "@arreezona" = 163px and "Following" ink ≈ 125px like the reference.
- Username auto-sizing: pill width = 445 + measured text width (+ width extra). Left anchor keeps logo/PFP fixed and grows right; if the frame would be exceeded it shifts left, and only if wider than the frame it scales down (shows a notice).
- `frontend/src/lib/popup/exporter.ts` renders all 151 frames (cropped to the pop-up bounds, transparent PNGs) and POSTs them to `/api/exports`; the server composites over the background and encodes with ffmpeg (`imageio-ffmpeg` binary).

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
- `/app/qc/run.sh <outDir> <username> [frames] [settingsJSON]` renders frames with the real app; `python /app/qc/compare.py /app/qc/ref_frames <outDir> [frames] [--sheet out.png]` diffs against reference frames at the same animation stage. See `/app/qc/REPORT.md`.
- `backend/make_test_keys.py <type> [count] [--expired]` mints keys from the shell (testing only).
