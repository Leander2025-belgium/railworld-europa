#!/bin/sh
# Start de game lokaal (Linux). Vereist Node.js 18+ of Python 3.
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then (sleep 1; xdg-open http://localhost:8080/ >/dev/null 2>&1) & node server.mjs 8080
else (sleep 1; xdg-open http://localhost:8080/ >/dev/null 2>&1) & python3 -m http.server 8080 --bind 127.0.0.1; fi
