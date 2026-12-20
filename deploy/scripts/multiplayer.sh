#!/usr/bin/env bash
# RailWorld 9.7 multiplayer-alpha beheren. Standaard staat multiplayer UIT. Raakt alleen RailWorld-containers aan.
#   sudo /srv/railworld/scripts/multiplayer.sh status
#   sudo /srv/railworld/scripts/multiplayer.sh start        # bouwt + start de server, alleen bereikbaar op 127.0.0.1:${MP_PORT:-8096}
#   sudo /srv/railworld/scripts/multiplayer.sh public on    # pas daarna: /mp via de website (wss://<domein>/mp) – vereist MP_ALLOWED_ORIGINS
#   sudo /srv/railworld/scripts/multiplayer.sh public off   # /mp weer dicht (server blijft lokaal draaien)
#   sudo /srv/railworld/scripts/multiplayer.sh stop         # server stoppen (en /mp dicht)
#   sudo /srv/railworld/scripts/multiplayer.sh restart      # opnieuw bouwen voor de actieve release (update.sh doet dit als MP_ENABLED=1)
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"
while [ $# -gt 0 ] && [ "${1:-}" = --dir ]; do RW_DIR=$2; shift 2; done
CMD=${1:-status}; ARG=${2:-}
setenv() { local k=$1 v=$2 f="$RW_DIR/.env"; if grep -q "^$k=" "$f"; then sed -i "s|^$k=.*|$k=$v|" "$f"; else echo "$k=$v" >> "$f"; fi; }
mpport() { local p; p=$(envval MP_PORT); echo "${p:-8096}"; }
mpc() { dc --profile multiplayer "$@"; }
reload_web() { dc exec -T web nginx -t >/dev/null 2>&1 && dc exec -T web nginx -s reload >/dev/null 2>&1; }
webport() { local p; p=$(envval WEB_PORT); echo "${p:-8094}"; }
# nginx herlaadt asynchroon: wacht tot /mp echt in de gevraagde toestand is (uit = antwoord "multiplayer_off")
wait_mp_state() { local want=$1 i=0 b; while [ $i -lt 20 ]; do b=$(curl -s -m 2 "http://127.0.0.1:$(webport)/mp" || true)
  if [ "$want" = off ]; then [[ "$b" == *multiplayer_off* ]] && return 0; else [[ "$b" != *multiplayer_off* ]] && return 0; fi; sleep 0.5; i=$((i+1)); done; return 1; }
build_mp() {
  local id; id=$(envval RELEASE_ID); [ -f "$RW_DIR/multiplayer/Dockerfile" ] || die "de actieve release bevat geen multiplayer (eerst bijwerken naar 9.7)"
  local a=(); [ -n "${RW_BUILD_PROXY:-}" ] && a+=(--network host --build-arg "HTTPS_PROXY=$RW_BUILD_PROXY" --build-arg "HTTP_PROXY=$RW_BUILD_PROXY")
  [ -n "${RW_BUILD_CA:-}" ] && a+=(--secret "id=ca,src=$RW_BUILD_CA")
  DOCKER_BUILDKIT=1 docker build "${a[@]}" -t "railworld-multiplayer:$id" "$RW_DIR/multiplayer"
}
public_state() { grep -q proxy_pass "$RW_DIR/config/mp/mp.conf" 2>/dev/null && echo aan || echo uit; }
set_public() { local src="$RW_DIR/releases/current/deploy/nginx/mp-$1.conf" dst="$RW_DIR/config/mp/mp.conf"; [ -f "$src" ] || die "$src ontbreekt"
  cp -p "$dst" "$RW_DIR/config/mp-previous.conf" 2>/dev/null || true; install -m 644 "$src" "$dst"
  if reload_web && wait_mp_state "$1"; then ok "nginx herladen: /mp publiek = $(public_state)"
    [ "$1" = off ] && echo "            nieuwe verbindingen via /mp zijn geweigerd; lopende sessies stoppen pas met: $0 stop"
  else [ -f "$RW_DIR/config/mp-previous.conf" ] && cp -p "$RW_DIR/config/mp-previous.conf" "$dst"; reload_web || true; die "nginx-configuratie geweigerd; vorige toestand hersteld"; fi; }
case "$CMD" in
  status)
    echo "container:  $(docker ps -a --filter label=com.docker.compose.project=$PROJECT --filter label=com.docker.compose.service=multiplayer --format '{{.Status}}' | head -1)"
    echo "MP_ENABLED: $(envval MP_ENABLED)   publiek (/mp): $(public_state)   MP_ALLOWED_ORIGINS: $(envval MP_ALLOWED_ORIGINS)"
    echo "health:     $(curl -fsS -m 3 "http://127.0.0.1:$(mpport)/health" 2>/dev/null || echo 'niet bereikbaar')";;
  start|restart)
    need_root
    if port_in_use "$(mpport)" && ! docker ps --filter "label=com.docker.compose.project=$PROJECT" --format '{{.Ports}}' | grep -q "127.0.0.1:$(mpport)->"; then
      die "poort $(mpport) is bezet door een andere dienst – kies een andere MP_PORT in $RW_DIR/.env"; fi
    build_mp; setenv MP_ENABLED 1; setenv MP_STATUS_URL http://multiplayer:8096/health
    mpc up -d --force-recreate multiplayer && wait_http "http://127.0.0.1:$(mpport)/health" 60 || die "multiplayer niet gezond – $0 status"
    dc up -d api >/dev/null 2>&1 && wait_healthy 120 || warn "API niet opnieuw gezond – sudo $RW_DIR/scripts/status.sh"
    ok "multiplayer draait op 127.0.0.1:$(mpport) (publiek: $(public_state))";;
  stop)
    need_root; [ "$(public_state)" = aan ] && set_public off
    mpc stop multiplayer >/dev/null 2>&1 || true; mpc rm -f multiplayer >/dev/null 2>&1 || true
    setenv MP_ENABLED 0; setenv MP_STATUS_URL ""; dc up -d api >/dev/null 2>&1 && wait_healthy 120 || true
    ok "multiplayer gestopt";;
  public)
    need_root
    case "$ARG" in
      on) o=$(envval MP_ALLOWED_ORIGINS); [[ "$o" =~ ^https:// ]] || die "zet eerst MP_ALLOWED_ORIGINS=https://<jouw-domein> in $RW_DIR/.env en voer 'restart' uit"
          [ "$(envval MP_ENABLED)" = 1 ] || die "start de server eerst: $0 start"; set_public on;;
      off) set_public off;;
      *) die "gebruik: $0 public on|off";;
    esac;;
  *) die "gebruik: $0 status|start|stop|restart|public on|off";;
esac
