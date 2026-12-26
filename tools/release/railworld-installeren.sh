#!/bin/sh
# RailWorld Europe – samenvoegen, controleren en uitpakken (macOS en Linux).
# Zet dit script in dezelfde map als de gedownloade bestanden:
#   RAILWORLD-EUROPE-<versie>-FULL.zip.part00, .part01, ... en RAILWORLD-EUROPE-<versie>-FULL.zip.sha256
# (of het volledige RAILWORLD-EUROPE-<versie>-FULL.zip met zijn .sha256). Het script:
#   1. voegt de delen samen tot één ZIP (byte voor byte, er wordt niets veranderd);
#   2. controleert de SHA-256 van het ZIP tegen het .sha256-bestand en stopt bij een verschil;
#   3. pakt uit naast het ZIP en controleert elk bestand tegen MANIFEST-SHA256.txt;
#   4. (macOS) haalt de quarantainemarkering van internetdownloads van de uitgepakte map;
#   5. biedt aan het spel te starten.
# Niets wordt verwijderd zonder te vragen; bestaande mappen worden nooit overschreven.
set -u
cd "$(dirname "$0")" || exit 1
say() { printf '%s\n' "$*"; }
fail() { say ""; say "FOUT: $*"; say ""; [ -t 0 ] && { printf 'Druk op Enter om te sluiten...'; read -r _; }; exit 1; }
OS=$(uname -s)

# --- 1. bestanden zoeken ---
SHAF=$(ls RAILWORLD-EUROPE-*-FULL.zip.sha256 2>/dev/null | sort | tail -1)
[ -n "$SHAF" ] || fail "geen RAILWORLD-EUROPE-…-FULL.zip.sha256 gevonden in $(pwd). Download dat bestand ook en zet het in deze map."
ZIP=${SHAF%.sha256}; V=${ZIP#RAILWORLD-EUROPE-}; V=${V%-FULL.zip}; DIR="RAILWORLD-EUROPE-$V"
say "RailWorld Europe $V – installatie"
say "Map: $(pwd)"
WANT=$(awk '{print tolower($1); exit}' "$SHAF")
[ ${#WANT} -eq 64 ] || fail "$SHAF bevat geen geldige SHA-256."

sha() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print tolower($1)}'; elif command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print tolower($1)}'; else openssl dgst -sha256 -r "$1" | awk '{print tolower($1)}'; fi; }

# --- 2. samenvoegen (alleen als het volledige ZIP er nog niet correct staat) ---
if [ -f "$ZIP" ] && [ "$(sha "$ZIP")" = "$WANT" ]; then
  say "Volledig ZIP al aanwezig en correct: $ZIP"
else
  PARTS=$(ls "$ZIP".part[0-9][0-9] 2>/dev/null | sort)
  [ -n "$PARTS" ] || fail "geen delen ($ZIP.part00, .part01, …) en geen correct volledig ZIP gevonden."
  N=$(printf '%s\n' "$PARTS" | wc -l | tr -d ' ')
  # delen moeten aaneensluitend genummerd zijn (part00, part01, ...)
  i=0; for p in $PARTS; do exp=$(printf '%s.part%02d' "$ZIP" $i); [ "$p" = "$exp" ] || fail "deel $exp ontbreekt (gevonden: $p). Download alle delen."; i=$((i+1)); done
  # de release-workflow splitst in delen van precies 1900 MiB: is het laatste deel zo groot, dan ontbreekt er een volgend deel
  LAST=$(printf '%s\n' "$PARTS" | tail -1); LSZ=$(wc -c < "$LAST" | tr -d ' ')
  [ "$LSZ" = 1992294400 ] && fail "na $LAST ontbreekt waarschijnlijk nog een deel ($(printf '%s.part%02d' "$ZIP" "$N")). Download alle delen van de releasepagina."
  say "Samenvoegen van $N delen…"
  [ -f "$ZIP" ] && mv "$ZIP" "$ZIP.onvolledig-$(date +%s)"
  # shellcheck disable=SC2086
  cat $PARTS > "$ZIP.tmp" || fail "samenvoegen mislukt (schijf vol?)."
  mv "$ZIP.tmp" "$ZIP"
fi

# --- 3. SHA-256 controleren ---
say "SHA-256 controleren (kan een minuut duren)…"
GOT=$(sha "$ZIP")
if [ "$GOT" != "$WANT" ]; then
  fail "SHA-256 klopt NIET.
  verwacht: $WANT
  gekregen: $GOT
Waarschijnlijk is een deel onvolledig gedownload. Download de delen opnieuw en start dit script opnieuw."
fi
say "OK  SHA-256 klopt: $GOT"

# --- 4. uitpakken ---
if [ -d "$DIR" ]; then
  say "De map $DIR bestaat al; ze wordt niet overschreven."
  printf 'Bestaande map gebruiken (j) of stoppen (n)? [j/n] '; read -r a; [ "$a" = j ] || [ "$a" = J ] || exit 0
else
  say "Uitpakken naar $(pwd)/$DIR …"
  if [ "$OS" = Darwin ]; then ditto -x -k "$ZIP" . || fail "uitpakken mislukt."
  elif command -v unzip >/dev/null 2>&1; then unzip -q "$ZIP" || fail "uitpakken mislukt."
  elif command -v python3 >/dev/null 2>&1; then python3 -m zipfile -e "$ZIP" . || fail "uitpakken mislukt."
  else fail "geen unzip of python3 gevonden. Installeer unzip (bv. sudo apt install unzip)."; fi
  [ -d "$DIR" ] || fail "na het uitpakken ontbreekt de map $DIR."
fi

# --- 5. elk bestand controleren ---
say "Alle bestanden controleren tegen MANIFEST-SHA256.txt…"
( cd "$DIR" && if command -v shasum >/dev/null 2>&1; then shasum -a 256 -c --quiet MANIFEST-SHA256.txt; else sha256sum -c --quiet MANIFEST-SHA256.txt; fi ) || fail "één of meer uitgepakte bestanden kloppen niet (zie hierboven). Verwijder de map $DIR en start opnieuw."
say "OK  alle bestanden kloppen."

chmod +x "$DIR/start-macos.command" "$DIR/start-linux.sh" 2>/dev/null
if [ "$OS" = Darwin ]; then xattr -dr com.apple.quarantine "$DIR" 2>/dev/null && say "OK  quarantainemarkering van macOS verwijderd (alleen voor deze map)."; fi

# --- 6. vereisten + starten ---
if command -v node >/dev/null 2>&1; then say "OK  Node.js gevonden: $(node -v)"
else say "LET OP: Node.js niet gevonden. Het spel start dan via Python 3, zonder Control Center. Aanbevolen: installeer Node.js LTS van https://nodejs.org"; fi
say ""
say "Installatie klaar: $(pwd)/$DIR"
if [ "$OS" = Darwin ]; then START="$DIR/start-macos.command"; else START="$DIR/start-linux.sh"; fi
say "Later starten: $START (macOS: dubbelklikken)."
say "De delen en het ZIP mag je nu verwijderen; ze zijn niet meer nodig."
if [ -t 0 ]; then printf 'Nu starten? [j/n] '; read -r a; if [ "$a" = j ] || [ "$a" = J ]; then exec "./$START"; fi; fi
