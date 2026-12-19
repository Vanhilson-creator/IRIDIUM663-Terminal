#!/usr/bin/env bash
set -e

echo ""
echo "========================================================="
echo "  IRIDIUM663 QUANT LAB - MAC / LINUX INSTALLER & LAUNCHER"
echo "========================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed."
  echo "Install Node.js LTS from https://nodejs.org/ and run this script again."
  exit 1
fi

echo "[OK] Found Node.js $(node -v)"

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "[OK] Created .env from .env.example"
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing packages..."
  npm install
else
  echo "[1/3] Dependencies already installed."
fi

if [ ! -d "dist" ]; then
  echo "[2/3] Building production bundle..."
  npm run build
else
  echo "[2/3] Production bundle found."
fi

echo "[3/3] Starting IRIDIUM663 Quant Lab on http://localhost:3000 ..."
(sleep 3 && (command -v open >/dev/null && open http://localhost:3000 || command -v xdg-open >/dev/null && xdg-open http://localhost:3000 || true)) &
NODE_ENV=production npx tsx server.ts
