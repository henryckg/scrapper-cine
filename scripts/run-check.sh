#!/bin/sh

set -eu

PROJECT_DIR="/Users/henryckg/Desktop/coding/scrapper-cine"
PNPM_BIN="/opt/homebrew/bin/pnpm"

cd "$PROJECT_DIR"
exec "$PNPM_BIN" start
