#!/usr/bin/env bash
# RailWorld Europe 9.4 – installatie op Ubuntu (bv. de Wheaterflow-server) in een volledig geïsoleerde map.
#   sudo ./deploy/scripts/install.sh --preflight     alleen controleren, verandert niets
#   sudo ./deploy/scripts/install.sh                 installeren (vraagt bevestiging)
# Opties: --dir /srv/railworld  --web-port 8094  --api-port 8095  --public-url https://...  --yes  --no-cron
# Raakt geen bestaande diensten, containers, netwerken of de Cloudflare-configuratie aan.
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
. "$SRC/deploy/scripts/lib.sh"
PRE=0; YES=0; CRON=1; WEB=""; API=""; PUB=""
while [ $# -gt 0 ]; do case $1 in
  --preflight) PRE=1;; --yes|-y) YES=1;; --no-cron) CRON=0;; --dir) RW_DIR=$2; shift;; --web-port) WEB=$2; shift;; --api-port) API=$2; shift;; --public-url) PUB=$2; shift;;
  -h|--help) sed -n 2,8p "$0"; exit 0;; *) die "onbekende optie $1";; esac; shift; done
export WEB_PORT=${WEB:-$(envval WEB_PORT)}; WEB_PORT=${WEB_PORT:-8094}; export API_PORT=${API:-$(envval API_PORT)}; API_PORT=${API_PORT:-8095}
need_root
preflight "$SRC"
[ "$PRE" = 1 ] && { [ "$ERRORS" -eq 0 ] && log "klaar voor installatie: sudo $0" || log "los eerst de fouten hierboven op"; exit $(( ERRORS > 0 )); }
[ "$ERRORS" -eq 0 ] || die "installatie gestopt: los eerst de fouten op (draai --preflight)"
if [ "$YES" != 1 ]; then read -r -p "RailWorld installeren in $RW_DIR (web :$WEB_PORT, api :$API_PORT)? [j/N] " a; [[ "$a" =~ ^[jJyY] ]] || die "afgebroken"; fi

log "mappen aanmaken in $RW_DIR"
mkdir -p "$RW_DIR"/{releases,config,database,backups,logs/status,scripts,assets/downloads}
chmod 750 "$RW_DIR"; chmod 700 "$RW_DIR/config" "$RW_DIR/backups"
# .env alleen aanmaken als die nog niet bestaat (een herinstallatie overschrijft nooit bestaande instellingen of geheimen)
if [ ! -f "$RW_DIR/.env" ]; then
  install -m 600 "$SRC/deploy/.env.example" "$RW_DIR/.env"
  set_env() { sed -i "s#^$1=.*#$1=$2#" "$RW_DIR/.env"; }
  set_env POSTGRES_PASSWORD "$(openssl rand -hex 24)"; set_env APP_SECRET "$(openssl rand -hex 32)"; set_env FIRST_ADMIN_TOKEN "$(openssl rand -hex 16)"
  set_env WEB_PORT "$WEB_PORT"; set_env API_PORT "$API_PORT"; [ -n "$PUB" ] && set_env PUBLIC_URL "$PUB"
  ok ".env aangemaakt met nieuwe willekeurige geheimen (rechten 600)"
else ok ".env bestaat al – blijft ongewijzigd"; fi
if [ ! -f "$RW_DIR/config/license_signing_key.pem" ]; then
  openssl genpkey -algorithm ed25519 -out "$RW_DIR/config/license_signing_key.pem"; ok "Ed25519-ondertekeningssleutel voor offline licenties aangemaakt (blijft op de server)"; fi
chown 1000:1000 "$RW_DIR/config/license_signing_key.pem"; chmod 400 "$RW_DIR/config/license_signing_key.pem"
[ -f "$RW_DIR/assets/downloads/downloads.json" ] || echo '[]' > "$RW_DIR/assets/downloads/downloads.json"

ID="$(date -u +%Y%m%d-%H%M%S)"
stage_release "$SRC" "$ID"; activate_release "$ID"; ok "release $ID geactiveerd"
log "containers bouwen en starten (project '$PROJECT')…"
dc build api; dc up -d
if wait_healthy 240; then ok "alle diensten gezond"; else dc ps; dc logs --tail 80 api; die "diensten werden niet gezond – zie logboek hierboven (niets van andere projecten is gewijzigd)"; fi
if [ "$CRON" = 1 ]; then
  printf '%s\n' "# RailWorld Europe – statusbewaking (alleen eigen containers)" "*/5 * * * * root RW_DIR=$RW_DIR $RW_DIR/scripts/monitor.sh >/dev/null 2>&1" > /etc/cron.d/railworld; chmod 644 /etc/cron.d/railworld
  ok "cron-taak /etc/cron.d/railworld (status elke 5 min) – eigen bestand, andere cron-taken onaangeroerd"; fi
"$RW_DIR/scripts/monitor.sh" || true
TOKEN=$(envval FIRST_ADMIN_TOKEN)
cat <<MSG

==========================================================================================
 RailWorld Europe 9.4 draait.
   lokaal:   http://127.0.0.1:$WEB_PORT/          (API: http://127.0.0.1:$API_PORT/api/health)
   map:      $RW_DIR      instellingen: $RW_DIR/.env

 1) Eerste beheerder aanmaken (eenmalig): open  http://127.0.0.1:$WEB_PORT/account/#setup
    installatiecode: $TOKEN
    Daarna: inloggen, tweestapsverificatie inschakelen (verplicht voor beheer), FIRST_ADMIN_TOKEN in .env leegmaken
    en 'sudo $RW_DIR/scripts/update.sh --restart'.
 2) SMTP invullen in .env (SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM) → 'sudo $RW_DIR/scripts/update.sh --restart'
 3) Publiek maken via je bestaande Cloudflare Tunnel (configuratie wordt door dit script NIET gewijzigd):
    Cloudflare Zero Trust → Networks → Tunnels → jouw tunnel → Public Hostname → Add:
      subdomein/domein naar keuze  →  Service: HTTP  →  URL: localhost:$WEB_PORT
    Zet daarna PUBLIC_URL=https://<jouw-domein> in .env en herstart (zie docs/DEPLOYMENT-94.md).
==========================================================================================
MSG
