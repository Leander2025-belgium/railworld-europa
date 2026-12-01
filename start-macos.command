#!/bin/sh
# Dubbelklik om te starten (macOS). Vereist Node.js 18+ of Python 3.
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then (sleep 1; open http://localhost:8080/) & node server.mjs 8080
else (sleep 1; open http://localhost:8080/) & python3 -m http.server 8080 --bind 127.0.0.1; fi
