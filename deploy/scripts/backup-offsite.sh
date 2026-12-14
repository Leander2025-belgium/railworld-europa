#!/usr/bin/env bash
# Versleutelde kopie (AES-256, PBKDF2) van de nieuwste dump + .env + ondertekeningssleutel naar aparte opslag.
# OFFSITE_TARGET in .env: een map (bv. een gekoppelde USB-schijf/NAS: /mnt/backup/railworld) of 'rclone:<remote>:<pad>'.
# Het wachtwoordbestand (OFFSITE_PASSPHRASE_FILE) bewaar je ook BUITEN de server – zonder dat is de kopie onbruikbaar.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; . "$HERE/lib.sh"; need_root
T=$(envval OFFSITE_TARGET); PF=$(envval OFFSITE_PASSPHRASE_FILE); [ -n "$T" ] || die "OFFSITE_TARGET niet ingesteld in .env"
[ -f "$PF" ] || { openssl rand -base64 33 > "$PF"; chmod 400 "$PF"; warn "nieuw wachtwoordbestand $PF aangemaakt – bewaar een kopie op een veilige plek buiten de server"; }
F=${1:-$(ls -1t "$RW_DIR"/backups/*.dump | head -1)}; [ -f "$F" ] || die "geen dump gevonden"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; ts=$(date -u +%Y%m%d-%H%M%S)
enc() { openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$1" -out "$2" -pass "file:$PF"; }
enc "$F" "$W/railworld-db-$ts.dump.enc"; tar -C "$RW_DIR" -cf "$W/cfg.tar" .env config/license_signing_key.pem; enc "$W/cfg.tar" "$W/railworld-config-$ts.tar.enc"; rm "$W/cfg.tar"
sha256sum "$W"/*.enc | sed "s#$W/##" > "$W/railworld-$ts.sha256"
if [[ "$T" == rclone:* ]]; then command -v rclone >/dev/null || die "rclone niet geïnstalleerd"; rclone copy "$W" "${T#rclone:}"; else mkdir -p "$T"; cp "$W"/* "$T"/; fi
printf '{"ok":true,"target":"%s","file":"railworld-db-%s.dump.enc","at":"%s"}\n' "${T%%:*}" "$ts" "$(date -u +%FT%TZ)" > "$RW_DIR/logs/status/offsite.json"
ok "versleutelde back-up naar $T"
