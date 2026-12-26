#!/bin/sh
# RailWorld Europe – samenvoegen, controleren en uitpakken (macOS en Linux). Meldingen in NL/FR/DE/EN (RW_LANG of LANG).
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
# RC2: meldingen in NL/FR/DE/EN. Taal: RW_LANG=nl|fr|de|en, anders uit LANG/LC_ALL (bv. fr_BE.UTF-8), standaard Nederlands.
RWL=${RW_LANG:-${LC_ALL:-${LANG:-nl}}}; case "$RWL" in fr*) RWL=fr;; de*) RWL=de;; en*|C|C.*|POSIX) RWL=en;; *) RWL=nl;; esac
T() { case "$RWL" in fr) printf '%s' "$2";; de) printf '%s' "$3";; en) printf '%s' "$4";; *) printf '%s' "$1";; esac; }
YES=$(T j o j y)
fail() { say ""; say "$(T FOUT ERREUR FEHLER ERROR): $*"; say ""; [ -t 0 ] && { printf '%s' "$(T 'Druk op Enter om te sluiten...' 'Appuyez sur Entrée pour fermer...' 'Zum Schließen Enter drücken...' 'Press Enter to close...')"; read -r _; }; exit 1; }
OS=$(uname -s)

# --- 1. bestanden zoeken ---
SHAF=$(ls RAILWORLD-EUROPE-*-FULL.zip.sha256 2>/dev/null | sort | tail -1)
[ -n "$SHAF" ] || fail "$(T "geen RAILWORLD-EUROPE-…-FULL.zip.sha256 gevonden in $(pwd). Download dat bestand ook en zet het in deze map." "aucun RAILWORLD-EUROPE-…-FULL.zip.sha256 trouvé dans $(pwd). Téléchargez aussi ce fichier et placez-le dans ce dossier." "keine RAILWORLD-EUROPE-…-FULL.zip.sha256 in $(pwd) gefunden. Lade auch diese Datei herunter und lege sie in diesen Ordner." "no RAILWORLD-EUROPE-…-FULL.zip.sha256 found in $(pwd). Download that file too and put it in this folder.")"
ZIP=${SHAF%.sha256}; V=${ZIP#RAILWORLD-EUROPE-}; V=${V%-FULL.zip}; DIR="RAILWORLD-EUROPE-$V"
say "RailWorld Europe $V – $(T installatie installation Installation installation)"
say "$(T Map Dossier Ordner Folder): $(pwd)"
WANT=$(awk '{print tolower($1); exit}' "$SHAF")
[ ${#WANT} -eq 64 ] || fail "$SHAF: $(T "geen geldige SHA-256." "SHA-256 non valide." "keine gültige SHA-256." "no valid SHA-256.")"

sha() { if command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | awk '{print tolower($1)}'; elif command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print tolower($1)}'; else openssl dgst -sha256 -r "$1" | awk '{print tolower($1)}'; fi; }

# --- 2. samenvoegen (alleen als het volledige ZIP er nog niet correct staat) ---
if [ -f "$ZIP" ] && [ "$(sha "$ZIP")" = "$WANT" ]; then
  say "$(T "Volledig ZIP al aanwezig en correct" "ZIP complet déjà présent et correct" "Vollständiges ZIP bereits vorhanden und korrekt" "Full ZIP already present and correct"): $ZIP"
else
  PARTS=$(ls "$ZIP".part[0-9][0-9] 2>/dev/null | sort)
  [ -n "$PARTS" ] || fail "$(T "geen delen ($ZIP.part00, .part01, …) en geen correct volledig ZIP gevonden." "aucune partie ($ZIP.part00, .part01, …) ni ZIP complet correct trouvé." "keine Teile ($ZIP.part00, .part01, …) und kein korrektes vollständiges ZIP gefunden." "no parts ($ZIP.part00, .part01, …) and no correct full ZIP found.")"
  N=$(printf '%s\n' "$PARTS" | wc -l | tr -d ' ')
  # delen moeten aaneensluitend genummerd zijn (part00, part01, ...)
  i=0; for p in $PARTS; do exp=$(printf '%s.part%02d' "$ZIP" $i); [ "$p" = "$exp" ] || fail "$(T "deel $exp ontbreekt (gevonden: $p). Download alle delen." "la partie $exp manque (trouvé : $p). Téléchargez toutes les parties." "Teil $exp fehlt (gefunden: $p). Lade alle Teile herunter." "part $exp is missing (found: $p). Download all parts.")"; i=$((i+1)); done
  # de release-workflow splitst in delen van precies 1900 MiB: is het laatste deel zo groot, dan ontbreekt er een volgend deel
  LAST=$(printf '%s\n' "$PARTS" | tail -1); LSZ=$(wc -c < "$LAST" | tr -d ' ')
  [ "$LSZ" = 1992294400 ] && { NX=$(printf '%s.part%02d' "$ZIP" "$N"); fail "$(T "na $LAST ontbreekt waarschijnlijk nog een deel ($NX). Download alle delen van de releasepagina." "après $LAST, une partie manque probablement ($NX). Téléchargez toutes les parties depuis la page de publication." "nach $LAST fehlt wahrscheinlich noch ein Teil ($NX). Lade alle Teile von der Release-Seite herunter." "a part is probably missing after $LAST ($NX). Download all parts from the release page.")"; }
  say "$(T "Samenvoegen van $N delen…" "Assemblage de $N parties…" "$N Teile werden zusammengefügt…" "Joining $N parts…")"
  [ -f "$ZIP" ] && mv "$ZIP" "$ZIP.onvolledig-$(date +%s)"
  # shellcheck disable=SC2086
  cat $PARTS > "$ZIP.tmp" || fail "$(T "samenvoegen mislukt (schijf vol?)." "échec de l’assemblage (disque plein ?)." "Zusammenfügen fehlgeschlagen (Datenträger voll?)." "joining failed (disk full?).")"
  mv "$ZIP.tmp" "$ZIP"
fi

# --- 3. SHA-256 controleren ---
say "$(T "SHA-256 controleren (kan een minuut duren)…" "Vérification SHA-256 (peut prendre une minute)…" "SHA-256 wird geprüft (kann eine Minute dauern)…" "Checking SHA-256 (may take a minute)…")"
GOT=$(sha "$ZIP")
if [ "$GOT" != "$WANT" ]; then
  fail "$(T "SHA-256 klopt NIET." "SHA-256 INCORRECT." "SHA-256 stimmt NICHT." "SHA-256 does NOT match.")
  $(T verwacht attendu erwartet expected): $WANT
  $(T gekregen obtenu erhalten got): $GOT
$(T "Waarschijnlijk is een deel onvolledig gedownload. Download de delen opnieuw en start dit script opnieuw." "Une partie a probablement été téléchargée de façon incomplète. Retéléchargez les parties et relancez ce script." "Wahrscheinlich wurde ein Teil unvollständig heruntergeladen. Lade die Teile erneut herunter und starte dieses Skript neu." "A part was probably downloaded incompletely. Download the parts again and run this script again.")"
fi
say "OK  $(T "SHA-256 klopt" "SHA-256 correct" "SHA-256 stimmt" "SHA-256 matches"): $GOT"

# --- 4. uitpakken ---
if [ -d "$DIR" ]; then
  say "$(T "De map $DIR bestaat al; ze wordt niet overschreven." "Le dossier $DIR existe déjà ; il ne sera pas écrasé." "Der Ordner $DIR existiert bereits; er wird nicht überschrieben." "The folder $DIR already exists; it will not be overwritten.")"
  printf '%s' "$(T "Bestaande map gebruiken (j) of stoppen (n)? [j/n] " "Utiliser le dossier existant (o) ou arrêter (n) ? [o/n] " "Vorhandenen Ordner verwenden (j) oder abbrechen (n)? [j/n] " "Use the existing folder (y) or stop (n)? [y/n] ")"; read -r a; [ "$a" = "$YES" ] || [ "$a" = "$(printf '%s' "$YES" | tr a-z A-Z)" ] || exit 0
else
  say "$(T "Uitpakken naar" "Extraction vers" "Entpacken nach" "Extracting to") $(pwd)/$DIR …"
  if [ "$OS" = Darwin ]; then ditto -x -k "$ZIP" . || fail "$(T "uitpakken mislukt." "échec de l’extraction." "Entpacken fehlgeschlagen." "extraction failed.")"
  elif command -v unzip >/dev/null 2>&1; then unzip -q "$ZIP" || fail "$(T "uitpakken mislukt." "échec de l’extraction." "Entpacken fehlgeschlagen." "extraction failed.")"
  elif command -v python3 >/dev/null 2>&1; then python3 -m zipfile -e "$ZIP" . || fail "$(T "uitpakken mislukt." "échec de l’extraction." "Entpacken fehlgeschlagen." "extraction failed.")"
  else fail "$(T "geen unzip of python3 gevonden. Installeer unzip (bv. sudo apt install unzip)." "ni unzip ni python3 trouvé. Installez unzip (p. ex. sudo apt install unzip)." "weder unzip noch python3 gefunden. Installiere unzip (z. B. sudo apt install unzip)." "no unzip or python3 found. Install unzip (e.g. sudo apt install unzip).")"; fi
  [ -d "$DIR" ] || fail "$(T "na het uitpakken ontbreekt de map $DIR." "après l’extraction, le dossier $DIR manque." "nach dem Entpacken fehlt der Ordner $DIR." "after extraction the folder $DIR is missing.")"
fi

# --- 5. elk bestand controleren ---
say "$(T "Alle bestanden controleren tegen MANIFEST-SHA256.txt…" "Vérification de tous les fichiers avec MANIFEST-SHA256.txt…" "Alle Dateien werden mit MANIFEST-SHA256.txt geprüft…" "Checking all files against MANIFEST-SHA256.txt…")"
( cd "$DIR" && if command -v shasum >/dev/null 2>&1; then shasum -a 256 -c --quiet MANIFEST-SHA256.txt; else sha256sum -c --quiet MANIFEST-SHA256.txt; fi ) || fail "$(T "één of meer uitgepakte bestanden kloppen niet (zie hierboven). Verwijder de map $DIR en start opnieuw." "un ou plusieurs fichiers extraits sont incorrects (voir ci-dessus). Supprimez le dossier $DIR et recommencez." "eine oder mehrere entpackte Dateien stimmen nicht (siehe oben). Lösche den Ordner $DIR und starte neu." "one or more extracted files do not match (see above). Delete the folder $DIR and start again.")"
say "OK  $(T "alle bestanden kloppen." "tous les fichiers sont corrects." "alle Dateien stimmen." "all files match.")"

chmod +x "$DIR/start-macos.command" "$DIR/start-linux.sh" 2>/dev/null
if [ "$OS" = Darwin ]; then xattr -dr com.apple.quarantine "$DIR" 2>/dev/null && say "OK  $(T "quarantainemarkering van macOS verwijderd (alleen voor deze map)." "marque de quarantaine macOS supprimée (uniquement pour ce dossier)." "macOS-Quarantänemarkierung entfernt (nur für diesen Ordner)." "macOS quarantine flag removed (this folder only).")"; fi

# --- 6. vereisten + starten ---
if command -v node >/dev/null 2>&1; then say "OK  Node.js $(T gevonden trouvé gefunden found): $(node -v)"
else say "$(T "LET OP: Node.js niet gevonden. Het spel start dan via Python 3, zonder Control Center. Aanbevolen: installeer Node.js LTS van https://nodejs.org" "ATTENTION : Node.js introuvable. Le jeu démarre alors via Python 3, sans Control Center. Recommandé : installez Node.js LTS depuis https://nodejs.org" "ACHTUNG: Node.js nicht gefunden. Das Spiel startet dann über Python 3, ohne Control Center. Empfohlen: Node.js LTS von https://nodejs.org installieren" "NOTE: Node.js not found. The game will then start via Python 3, without Control Center. Recommended: install Node.js LTS from https://nodejs.org")"; fi
say ""
say "$(T "Installatie klaar" "Installation terminée" "Installation fertig" "Installation complete"): $(pwd)/$DIR"
if [ "$OS" = Darwin ]; then START="$DIR/start-macos.command"; else START="$DIR/start-linux.sh"; fi
say "$(T "Later starten" "Démarrer plus tard" "Später starten" "Start later"): $START ($(T "macOS: dubbelklikken" "macOS : double-cliquer" "macOS: doppelklicken" "macOS: double-click"))."
say "$(T "De delen en het ZIP mag je nu verwijderen; ze zijn niet meer nodig." "Vous pouvez maintenant supprimer les parties et le ZIP ; ils ne sont plus nécessaires." "Die Teile und das ZIP kannst du jetzt löschen; sie werden nicht mehr benötigt." "You can now delete the parts and the ZIP; they are no longer needed.")"
if [ -t 0 ]; then printf '%s' "$(T 'Nu starten? [j/n] ' 'Démarrer maintenant ? [o/n] ' 'Jetzt starten? [j/n] ' 'Start now? [y/n] ')"; read -r a; if [ "$a" = "$YES" ] || [ "$a" = "$(printf '%s' "$YES" | tr a-z A-Z)" ]; then exec "./$START"; fi; fi
