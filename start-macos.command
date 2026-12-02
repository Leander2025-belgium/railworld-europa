#!/bin/sh
# Start RailWorld Europe lokaal (macOS) – dubbelklikken in Finder. Vereist Node.js 18+ of Python 3.
cd "$(dirname "$0")"
PORT="${1:-8080}"
if command -v node >/dev/null 2>&1; then (sleep 1; open "http://localhost:$PORT/") & exec node server.mjs "$PORT"
else echo "Node.js niet gevonden – Python-fallback (geen Control Center)"; (sleep 1; open "http://localhost:$PORT/") & exec python3 -m http.server "$PORT" --bind 127.0.0.1; fi
