# Security patch notes (IRIDIUM663 Quant Lab)

This folder contains **only the files that were reviewed/changed**. Copy them over your repo (same paths);
do not delete your `src/`, `server/marketData.ts`, `server/fxService.ts`, `server/newsFeed.ts`,
`server/manualPdf.ts`, `public/`, etc.

## Fixed

| # | Where | Problem | Fix |
|---|-------|---------|-----|
| 1 | `server/brokers.ts` | **Live-trade confirmation bypass**: any request with `"algoId":"MANUAL-CLOSE"` skipped the live-account check | Bypass is now an internal-only argument (`internalClose`) set by `closePosition`; the route also rejects that `algoId` |
| 2 | `server/brokers.ts` | Simulator guardrails could auto-flatten a *real* connected account | Guardrails only evaluate while the built-in simulator is active |
| 3 | `server/brokers.ts` | `flattenAllPositions` reported success on HTTP errors / swallowed failures; auto-flatten was an unhandled promise | Checks every response, throws a clear "flatten incomplete" error, auto-flatten rejection is caught and logged |
| 4 | `server/brokers.ts` | No kill-switch for real money | New orders on live accounts are rejected unless `ALLOW_LIVE_TRADING=true` (closing is always allowed) |
| 5 | `server/brokers.ts` | Bridge/gateway URL blocklist missed IPv6-mapped metadata IPs, allowed `ws://` that `fetch` can't use, allowed embedded credentials | Stronger host check; `ws/wss` normalised to `http/https`; credentials in URL rejected |
| 6 | `server/auth.ts` | Login rate limit race: parallel guesses all passed the check before any failure was counted | Attempt is counted *before* the scrypt check; cap on concurrent verifications; bounded tracker memory |
| 7 | `server/auth.ts` | Corrupt/missing `auth-lock.json` (or unwritable `data/`) could reopen first-run setup to anyone | Fail closed when the file exists but is invalid; setup fails loudly if the hash can't be saved; atomic writes |
| 8 | `server/auth.ts` | 30-day sliding sessions, 6-char minimum password, default scrypt cost | 24h idle / 14-day absolute max; 12-char minimum for *new* passwords; scrypt N=32768 (old hashes still work and upgrade on next login) |
| 9 | `server.ts` | Listened on `0.0.0.0` (whole LAN) | Binds `127.0.0.1` by default (`HOST` to override) |
| 10 | `server.ts` | Rate-limit key trusted spoofable `X-Forwarded-For` | Uses `req.ip`; proxy headers trusted only if `TRUST_PROXY` is set |
| 11 | `server.ts` | Several async routes had no error handling (can crash Express 4 / Node) | `asyncHandler` + final error middleware + process-level rejection logging |
| 12 | `server.ts` | Max order qty 1,000,000; no duplicate/retry protection; no order rate limit | `MAX_ORDER_QTY` (default 100,000), `MAX_ORDERS_PER_MINUTE` (30), optional `clientOrderId` idempotency, 1-second duplicate blocker for manual orders |
| 13 | `server.ts` | Bridge tick ingest accepted NaN/negative/crossed values | Sanitised optional fields; crossed or non-positive quotes dropped |
| 14 | `server.ts` | Unbounded SSE clients, no security headers, unknown `/api/*` returned HTML | SSE cap, `X-Frame-Options`, `Permissions-Policy`, `no-store` on API, CSP **report-only**, JSON 404 |
| 15 | `firestore.rules` | `ledger` described as append-only but owners could delete | `allow delete: if false` for ledger |
| 16 | `firestore.rules.test.ts` | Test file only listed cases, never ran them | Real emulator tests (12 attacks + positive controls + ledger/backtest immutability) |
| 17 | `package.json` | `npm install` **failed** (esbuild ^0.25 vs Vite 8 peer); `start` script couldn't run; `tsx` was a devDependency; no lockfile for npm | esbuild ^0.28, `start` = `cross-env NODE_ENV=production tsx server.ts`, tsx moved to dependencies, `package-lock.json` added, Node >=20.19 |
| 18 | `install-and-start-mac-linux.sh` / `.bat` | Mac script skipped rebuild when `dist/` existed (stale app after `git pull`); no Node version check | Always rebuild; Node 20+ check |
| 19 | misc | PWA service worker in dev (stale assets); docs outdated | Disabled in dev; README/HOW_TO/.env.example/.gitignore/blueprint/spec updated |

## Things that will behave differently (read before pushing)

1. **Add `ALLOW_LIVE_TRADING=true` to your existing `.env`** if you trade on a live account. Without it, new live orders are refused.
2. **Server binds to localhost.** Phones/other PCs on your network can no longer open it (intended).
3. **New passwords need 12+ characters.** Your existing password keeps working. Your lock-screen UI may still say "6".
4. **Sessions expire after 24h idle**, so you'll need to unlock after leaving it overnight.
5. **`algoId: "MANUAL-CLOSE"` sent to `POST /api/broker/orders` is rejected.** Use the close/flatten endpoints.
6. **Order quantity cap** is 100,000 by default; lower `MAX_ORDER_QTY` to your real maximum.
7. **Ledger entries can no longer be deleted** from the client.
8. **Delete `bun.lock`** (`git rm bun.lock`): your scripts use npm and now have a `package-lock.json`.

## Verified here

- Type-checked `server.ts`, `server/auth.ts`, `server/brokers.ts` (strict mode, stubs for files not supplied): no new errors.
- 21 behavioural tests on auth/brokers pass (parallel-guess cap, lockout, fail-closed on corrupt file, legacy-hash upgrade, session TTL, live-order bypass, URL validator).
- Live HTTP smoke test of the patched server: 401 without token, JSON 404, reserved `algoId` -> 400, qty cap -> 400, duplicate order -> 409, spoofed `X-Forwarded-For` no longer defeats the lockout.
- `npm install --package-lock-only` resolves cleanly.

## NOT verified / still open

- **Firestore rules tests were written but NOT run** (the emulator needs Java and a download that wasn't available here). Run `npm run test:rules` and fix any failures.
- `vite build` and the front end were not run (`src/` wasn't provided). Check the lock screen, order ticket and ledger screens still work.
- Live-account **risk guardrails based on real account equity** are not implemented (only the kill-switch, quantity cap and rate limit). Prop-firm drawdown rules should still be enforced on the firm's side.
- `/api/stream/quotes`, `/api/market/*`, `/api/news`, `/api/fx` remain unauthenticated (EventSource can't send headers). Fine on localhost; fix before exposing it.
- CSP is **report-only**; review browser-console reports, then enforce.
- `tsconfig.json` is still not `strict`.
- Run `npm audit`, Gitleaks and Semgrep before making the repo public.
