#!/bin/sh
# Start RailWorld Europe lokaal (Linux). Vereist Node.js 18+ (aanbevolen) of Python 3 (zonder Control Center).
cd "$(dirname "$0")"
PORT="${1:-8080}"
if command -v node >/dev/null 2>&1; then (sleep 1; xdg-open "http://localhost:$PORT/" >/dev/null 2>&1) & exec node server.mjs "$PORT"
else echo "Node.js niet gevonden – Python-fallback (geen Control Center)"; (sleep 1; xdg-open "http://localhost:$PORT/" >/dev/null 2>&1) & exec python3 -m http.server "$PORT" --bind 127.0.0.1; fi
