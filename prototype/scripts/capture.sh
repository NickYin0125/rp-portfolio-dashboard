#!/usr/bin/env bash
# Capture prototype screenshots with headless Chrome (isolated throwaway profile).
# Usage: [CAPTURE_LANG=zh-CN|zh-HK|en-GB] [CAPTURE_QUERY=?portfolio=50] scripts/capture.sh <out.png> <width> <height> <hash-route> [light|dark]
set -euo pipefail
OUT="$1"; W="$2"; H="$3"; ROUTE="${4:-#/}"; SCHEME="${5:-light}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
FLAGS=(--headless=new --disable-gpu --hide-scrollbars --no-first-run --no-default-browser-check
       --user-data-dir="$PROFILE" --accept-lang="${CAPTURE_LANG:-en-GB}" --force-device-scale-factor=2
       --window-size="${W},${H}" --virtual-time-budget=4000 --screenshot="$OUT")
if [ "$SCHEME" = "dark" ]; then FLAGS+=(--force-dark-mode --blink-settings=preferredColorScheme=0); fi
"$CHROME" "${FLAGS[@]}" "http://127.0.0.1:5199/${CAPTURE_QUERY:-}${ROUTE}" >/dev/null 2>&1
echo "$OUT"
