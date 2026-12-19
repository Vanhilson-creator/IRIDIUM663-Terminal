# IRIDIUM663 Quant Lab

Institutional Bloomberg-inspired quantitative analysis, charting, strategy backtesting, options, FX, prop-firm risk tracking, and execution terminal.

## Quick Start on Your PC (Windows)

1. Install **Node.js LTS (v20 or newer)** from [https://nodejs.org](https://nodejs.org).
2. Clone your GitHub repository (or extract the project folder) to your PC.
3. Double-click **`install-and-start-windows.bat`**.
   - It automatically checks Node.js, creates your local `.env` file, installs dependencies, builds the production app, starts the server on `http://localhost:3000`, and opens your browser.
4. For everyday launches afterward, simply double-click **`start-terminal-windows.bat`**.
5. **Install as a Desktop App:** Click the **INSTALL** button in the top-right header (or Chrome/Edge address-bar install icon) to run IRIDIUM663 in its own standalone window with a taskbar/desktop shortcut.

## Quick Start on macOS / Linux

```bash
chmod +x install-and-start-mac-linux.sh
./install-and-start-mac-linux.sh
```

## Password & Security Setup

- **First-Run Lock Screen:** The first time you open the terminal, you will be prompted to create a master password (minimum 12 characters).
- **Safe Server-Side Storage:** Passwords are hashed on the server using salted `scrypt` encryption and saved locally in `data/auth-lock.json` (automatically excluded from Git via `.gitignore`).
- **Environment Override (Recommended for Deployed Servers):** Set `TERMINAL_PASSWORD=your-strong-password` inside your `.env` file (never commit `.env` to GitHub). When set, it always overrides any saved local password.
- **Change Password / Lock Now:** Click the **LOCK** button in the top header anytime to lock the terminal immediately or change your master password.
- **Brute-Force Protection:** 5 consecutive wrong password attempts temporarily lock login for 5 minutes.
- **Full Step-by-Step Guide:** See **`HOW_TO_INSTALL.txt`** for complete Windows, macOS, Linux, GitHub update, and troubleshooting instructions.
- **Session Lock Behavior:** Once unlocked, your terminal stays unlocked mid-session (including refreshes, tab switching, and server restarts) and locks only when you click **LOCK**, your PC sleeps / screen turns off, or you close the tab. Session token hashes are stored server-side in `data/sessions.json` (`0600`, gitignored).

## Security Defaults

- The server listens on **127.0.0.1 only** (this PC). Set `HOST=0.0.0.0` only behind an HTTPS reverse proxy.
- **Live-money safety switch:** new orders on live broker accounts are rejected unless `ALLOW_LIVE_TRADING=true` is set in `.env`. Closing/flattening positions is always allowed.
- Server-side order limits: `MAX_ORDER_QTY` and `MAX_ORDERS_PER_MINUTE` (see `.env.example`). Send a `clientOrderId` with each order for safe retries.
- Sessions expire after 24 hours idle (14 days maximum). Master password minimum is 12 characters.
- Run the Firestore rules tests with `npm run test:rules` (needs Java for the Firebase emulator) and `npm run audit:prod` for dependency checks.

## Connecting Brokers (Optional)

Edit your local `.env` file (copied from `.env.example`) to configure optional server-side broker connections:
- `ALPACA_API_KEY`, `ALPACA_API_SECRET`, `ALPACA_ENV`
- `IBKR_GATEWAY_URL` (`https://localhost:5000`), `IBKR_ACCOUNT_ID`
- `EXNESS_SERVER`, `EXNESS_LOGIN`, `EXNESS_PASSWORD`, `EXNESS_BRIDGE_URL`
- `AVA_FUTURES_PLATFORM`, `AVA_FUTURES_LOGIN`, `AVA_FUTURES_PASSWORD`, `AVA_FUTURES_BRIDGE_URL`
- `OANDA_API_KEY`, `OANDA_ACCOUNT_ID`, `OANDA_ENV`

Never share or commit your `.env` file or `data/` folder to a public GitHub repository.
