#!/bin/sh
# Draait in de container "backup": elke dag om BACKUP_HOUR (UTC) een pg_dump (custom-formaat, gecomprimeerd) naar /backups,
# oude dumps na BACKUP_KEEP_DAYS weg. Status voor het beheerpaneel in /logs/status/backup.json. Handmatig: zie scripts/backup.sh.
set -u
umask 077
mkdir -p /backups /logs/status
run() {
  ts=$(date -u +%Y%m%d-%H%M%S); f="/backups/railworld-$ts.dump"; t0=$(date +%s)
  if pg_dump -Fc -Z 6 -f "$f.part" && mv "$f.part" "$f"; then
    size=$(stat -c %s "$f"); ok=true; msg="ok"
    pg_restore -l "$f" >/dev/null 2>&1 || { ok=false; msg="dump onleesbaar"; }
  else ok=false; msg="pg_dump mislukt"; rm -f "$f.part"; size=0; fi
  find /backups -name 'railworld-*.dump' -mtime +"${BACKUP_KEEP_DAYS:-14}" -delete
  printf '{"ok":%s,"message":"%s","file":"%s","bytes":%s,"seconds":%s,"at":"%s"}\n' "$ok" "$msg" "$(basename "$f")" "$size" "$(( $(date +%s) - t0 ))" "$(date -u +%FT%TZ)" > /logs/status/backup.json
  echo "[backup] $msg $f ($size bytes)"
}
[ -n "${BACKUP_NOW:-}" ] && { run; exit 0; }
last=""
while true; do
  h=$(date -u +%H | sed "s/^0//"); d=$(date -u +%F)
  if [ "$h" -eq "${BACKUP_HOUR:-3}" ] 2>/dev/null && [ "$last" != "$d" ]; then run; last=$d; fi
  # eerste back-up kort na de eerste start, zodat er meteen een herstelpunt is
  [ -z "$(ls /backups/railworld-*.dump 2>/dev/null)" ] && { sleep 60; run; last=$d; }
  sleep 300
done
