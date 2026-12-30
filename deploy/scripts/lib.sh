#!/usr/bin/env bash
# Gedeelde functies voor install/update/rollback/backup. Raakt NOOIT andere Docker-projecten, containers, netwerken of
# volumes aan: alle docker-commando's gaan via "docker compose -p railworld" in RW_DIR.
set -euo pipefail
umask 022
RW_DIR="${RW_DIR:-/srv/railworld}"
PROJECT=railworld
c_ok=$'\e[32m'; c_warn=$'\e[33m'; c_err=$'\e[31m'; c_off=$'\e[0m'
[ -t 1 ] || { c_ok=; c_warn=; c_err=; c_off=; }
log()  { printf '%s\n' "[railworld] $*"; }
ok()   { printf '%s\n' "  ${c_ok}OK${c_off}    $*"; }
warn() { printf '%s\n' "  ${c_warn}LET OP${c_off} $*"; WARNINGS=$((${WARNINGS:-0}+1)); }
fail() { printf '%s\n' "  ${c_err}FOUT${c_off}  $*"; ERRORS=$((${ERRORS:-0}+1)); }
die()  { printf '%s\n' "${c_err}[railworld] $*${c_off}" >&2; exit 1; }
need_root() { [ "$(id -u)" -eq 0 ] || die "start dit script met sudo"; }
dc() { docker compose -p "$PROJECT" --project-directory "$RW_DIR" -f "$RW_DIR/docker-compose.yml" --env-file "$RW_DIR/.env" "$@"; }
# API-image bouwen voor de actieve release. Achter een bedrijfsproxy: RW_BUILD_PROXY=http://proxy:poort en
# eventueel RW_BUILD_CA=/pad/naar/ca.pem (alleen tijdens het bouwen gebruikt, komt niet in de image).
build_api() {
  local id; id=$(envval RELEASE_ID); [ -n "$id" ] || die "RELEASE_ID ontbreekt in .env"
  local a=(); [ -n "${RW_BUILD_PROXY:-}" ] && a+=(--network host --build-arg "HTTPS_PROXY=$RW_BUILD_PROXY" --build-arg "HTTP_PROXY=$RW_BUILD_PROXY")
  [ -n "${RW_BUILD_CA:-}" ] && a+=(--secret "id=ca,src=$RW_BUILD_CA")
  DOCKER_BUILDKIT=1 docker build "${a[@]}" -t "railworld-api:$id" "$RW_DIR/backend"
}
envval() { local k=$1 f=${2:-$RW_DIR/.env}; [ -f "$f" ] || return 0; { grep -E "^${k}=" "$f" || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }  # 9.7: ontbrekende sleutel = leeg, geen stille stop door pipefail
port_in_use() { ss -ltnH "( sport = :$1 )" 2>/dev/null | grep -q . ; }

# wacht tot een URL 200 geeft (max. $2 s)
wait_http() { local url=$1 max=${2:-120} i=0; until curl -fsS -m 3 "$url" >/dev/null 2>&1; do i=$((i+3)); [ $i -ge "$max" ] && return 1; sleep 3; done; }
wait_healthy() {
  local api="http://127.0.0.1:$(envval API_PORT || true)" web="http://127.0.0.1:$(envval WEB_PORT || true)"
  [ "$api" = "http://127.0.0.1:" ] && api=http://127.0.0.1:8095; [ "$web" = "http://127.0.0.1:" ] && web=http://127.0.0.1:8094
  wait_http "$api/api/health" "${1:-180}" && wait_http "$web/healthz" 60 && wait_http "$web/api/health" 30
}

# Voorbereidende controle. Verandert niets. Zet ERRORS/WARNINGS.
preflight() {
  local src=${1:-}; ERRORS=0; WARNINGS=0
  log "Voorbereidende controle (verandert niets)"
  . /etc/os-release 2>/dev/null || true
  [ "${ID:-}" = ubuntu ] && ok "besturingssysteem: ${PRETTY_NAME}" || warn "besturingssysteem: ${PRETTY_NAME:-onbekend} (getest voor Ubuntu)"
  local cores; cores=$(nproc); [ "$cores" -ge 2 ] && ok "CPU: $cores kernen ($(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2 | xargs))" || warn "CPU: $cores kern(en) – minimaal 2 aanbevolen"
  local memt mema; memt=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo); mema=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
  ok "RAM: totaal ${memt} MiB, beschikbaar ${mema} MiB"
  [ "$mema" -ge 1200 ] || warn "minder dan 1,2 GiB vrij RAM; RailWorld gebruikt standaard tot ~1,3 GiB (limieten in .env verlaagbaar)"
  local parent; parent=$(dirname "$RW_DIR")
  local freeg; freeg=$(df -BG --output=avail "$( [ -d "$RW_DIR" ] && echo "$RW_DIR" || echo "$parent")" | tail -1 | tr -dc 0-9)
  local needg=6; [ -n "$src" ] && needg=$(( $(du -s -BG "$src/data" "$src/assets" 2>/dev/null | awk '{s+=$1} END{print s+0}') * 2 + 3 ))
  [ "$freeg" -ge "$needg" ] && ok "schijf: ${freeg} GiB vrij op $(df --output=target "$( [ -d "$RW_DIR" ] && echo "$RW_DIR" || echo "$parent")" | tail -1) (nodig ~${needg} GiB incl. 1 vorige versie)" || fail "schijf: ${freeg} GiB vrij, nodig ~${needg} GiB"
  if command -v docker >/dev/null; then ok "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '?')"; else fail "Docker niet gevonden (https://docs.docker.com/engine/install/ubuntu/)"; fi
  if docker compose version >/dev/null 2>&1; then ok "Docker Compose $(docker compose version --short)"; else fail "Docker Compose v2 (docker compose) ontbreekt"; fi
  for t in curl openssl rsync ss; do command -v $t >/dev/null && ok "hulpprogramma: $t" || fail "hulpprogramma ontbreekt: $t (apt install curl openssl rsync iproute2)"; done
  local wp ap; wp=$(envval WEB_PORT); ap=$(envval API_PORT); wp=${wp:-${WEB_PORT:-8094}}; ap=${ap:-${API_PORT:-8095}}
  for p in "$wp" "$ap"; do
    if port_in_use "$p"; then
      if docker ps --filter "label=com.docker.compose.project=$PROJECT" --format '{{.Ports}}' 2>/dev/null | grep -q ":$p->"; then ok "poort $p: in gebruik door RailWorld zelf"
      else fail "poort $p is bezet door een andere dienst: $(ss -ltnpH "( sport = :$p )" | awk '{print $NF}' | head -1) – kies een andere poort in .env (WEB_PORT/API_PORT)"; fi
    else ok "poort $p vrij"; fi
  done
  if command -v docker >/dev/null; then
    local others; others=$(docker ps --format '{{.Names}} ({{.Label "com.docker.compose.project"}})' 2>/dev/null | grep -v "($PROJECT)" || true)
    if [ -n "$others" ]; then ok "bestaande containers (worden NIET aangeraakt):"; printf '%s\n' "$others" | sed 's/ ()$//; s/^/            /'; else ok "geen andere containers actief"; fi
    docker network ls --format '{{.Name}}' | grep -qx "${PROJECT}_internal" && ok "netwerk ${PROJECT}_internal bestaat al (eerdere installatie)" || true
  fi
  if systemctl is-active --quiet cloudflared 2>/dev/null; then ok "Cloudflare Tunnel (systemd-dienst cloudflared) actief – configuratie wordt niet gewijzigd"
  elif docker ps --format '{{.Image}}' 2>/dev/null | grep -q cloudflared; then ok "Cloudflare Tunnel draait als container – configuratie wordt niet gewijzigd"
  else warn "geen actieve cloudflared gevonden; publieke toegang via Cloudflare later toevoegen (docs/DEPLOYMENT-94.md)"; fi
  [ -d "$RW_DIR" ] && ok "installatiemap $RW_DIR bestaat (update/herinstallatie: .env en database blijven behouden)" || ok "installatiemap $RW_DIR wordt aangemaakt"
  log "resultaat: ${ERRORS} fout(en), ${WARNINGS} waarschuwing(en)"
}

# kopieer een release uit de broncode (repository of uitgepakte ZIP) naar releases/<id>; hardlinks naar de vorige release
# voor ongewijzigde bestanden (een update kost dus alleen ruimte voor wat echt veranderd is)
stage_release() {
  local src=$1 id=$2 dst="$RW_DIR/releases/$2" prev=""
  [ -L "$RW_DIR/releases/current" ] && prev=$(readlink -f "$RW_DIR/releases/current")
  [ -f "$src/index.html" ] && [ -d "$src/platform-server" ] && [ -d "$src/data/routes" ] || die "$src is geen volledige RailWorld-broncode (index.html, data/, platform-server/ ontbreken)"
  mkdir -p "$dst"/{backend,game,website,deploy}
  local ld=(); [ -n "$prev" ] && ld=(--link-dest="$prev/game")
  log "game kopiëren naar $dst/game (kan enkele minuten duren)…"
  rsync -a --delete "${ld[@]}" --include='/index.html' --include='/sw.js' --include='/manifest.webmanifest' --include='/icons/***' --include='/src/***' --include='/vendor/***' --include='/data/***' --include='/assets/***' --exclude='*' "$src/" "$dst/game/"
  rsync -a --delete --exclude node_modules --exclude var --exclude test "$src/platform-server" "$dst/backend/"
  mkdir -p "$dst/backend/server"; rsync -a --delete "$src/server/hub" "$dst/backend/server/"
  # de hub deelt één module met de game (WMO-weercodes); zelfde relatieve plek als in de broncode
  mkdir -p "$dst/backend/src/live"; cp "$src/src/live/wmo.js" "$dst/backend/src/live/wmo.js"
  cp "$src/deploy/api.Dockerfile" "$dst/backend/Dockerfile"
  # 9.7 multiplayer-alpha (wordt alleen gebouwd/gestart via scripts/multiplayer.sh)
  if [ -d "$src/multiplayer-server" ]; then mkdir -p "$dst/multiplayer/data"
    rsync -a --delete --exclude node_modules --exclude test --exclude tools "$src/multiplayer-server" "$dst/multiplayer/"
    cp "$src/data/trains.json" "$dst/multiplayer/data/trains.json"; cp "$src/deploy/multiplayer.Dockerfile" "$dst/multiplayer/Dockerfile"; fi
  rsync -a --delete "$src/website/" "$dst/website/"
  rsync -a --delete "$src/deploy/" "$dst/deploy/"
  (cd "$src" && git rev-parse --short HEAD 2>/dev/null || echo zip) > "$dst/SOURCE"; date -u +%FT%TZ >> "$dst/SOURCE"
  find "$dst/game" "$dst/website" -type d -exec chmod 755 {} + ; find "$dst/game" "$dst/website" -type f -exec chmod 644 {} +
}
# activeer release: symlinks + compose/nginx-config uit die release
activate_release() {
  local id=$1 r="$RW_DIR/releases/$1"; [ -d "$r" ] || die "release $id bestaat niet"
  ln -sfn "$r" "$RW_DIR/releases/current.new" && mv -T "$RW_DIR/releases/current.new" "$RW_DIR/releases/current"
  for d in backend game website; do ln -sfn "releases/current/$d" "$RW_DIR/$d"; done
  [ -d "$r/multiplayer" ] && ln -sfn "releases/current/multiplayer" "$RW_DIR/multiplayer"
  # 9.7: /mp-route van nginx. Bestaande keuze (publiek aan/uit) blijft behouden; nieuw = uit.
  if [ -f "$r/deploy/nginx/mp-off.conf" ] && [ ! -f "$RW_DIR/config/mp/mp.conf" ]; then mkdir -p "$RW_DIR/config/mp"; chmod 755 "$RW_DIR/config/mp"; install -m 644 "$r/deploy/nginx/mp-off.conf" "$RW_DIR/config/mp/mp.conf"; fi
  install -m 644 "$r/deploy/docker-compose.yml" "$RW_DIR/docker-compose.yml"
  install -m 644 "$r/deploy/nginx/railworld.conf" "$RW_DIR/config/nginx.conf"
  install -m 755 "$r/deploy/scripts/backup-loop.sh" "$RW_DIR/scripts/backup-loop.sh"
  for s in lib.sh update.sh rollback.sh backup.sh restore.sh backup-offsite.sh monitor.sh status.sh multiplayer.sh route-data-update.sh; do [ -f "$r/deploy/scripts/$s" ] && install -m 755 "$r/deploy/scripts/$s" "$RW_DIR/scripts/$s"; done
  sed -i "s/^RELEASE_ID=.*/RELEASE_ID=$id/" "$RW_DIR/.env"; grep -q '^RELEASE_ID=' "$RW_DIR/.env" || echo "RELEASE_ID=$id" >> "$RW_DIR/.env"
}
# 9.5: downloadmap /srv/railworld/downloads (was assets/downloads). Bestanden worden verplaatst, nooit overschreven of verwijderd.
# Eigenaar 1000 (gebruiker "node" in de API-container) zodat het Control Center installers kan uploaden; nginx leest alleen.
ensure_downloads_dir() {
  local new="$RW_DIR/downloads" old="$RW_DIR/assets/downloads"; mkdir -p "$new/.uploads"
  if [ -d "$old" ] && [ ! -L "$old" ]; then
    local f n=0; for f in "$old"/* "$old"/.[!.]*; do [ -e "$f" ] || continue; [ -e "$new/$(basename "$f")" ] && { warn "downloads: $(basename "$f") bestaat al in $new – oud bestand blijft in $old"; continue; }; mv -n "$f" "$new/" && n=$((n+1)); done
    [ "$n" -gt 0 ] && ok "downloads: $n bestand(en) verplaatst van $old naar $new"
    # lege oude map vervangen door een verwijzing, zodat een rollback naar 9.4.x dezelfde bestanden blijft zien
    rmdir "$old" 2>/dev/null && ln -s ../downloads "$old" && ok "downloads: $old verwijst nu naar $new"
  fi
  [ -f "$new/downloads.json" ] || echo '[]' > "$new/downloads.json"
  chown -R 1000:1000 "$new"; chmod 755 "$new"; chmod 700 "$new/.uploads"; find "$new" -maxdepth 1 -type f -exec chmod 644 {} +
}
db_dump() { local out=$1; mkdir -p "$(dirname "$out")"; ( umask 077; dc exec -T db pg_dump -U railworld -d railworld -Fc -Z 6 > "$out.part" ) && mv "$out.part" "$out"; }
