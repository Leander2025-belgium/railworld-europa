# RailWorld Europe - samenvoegen, controleren en uitpakken (Windows 10/11, PowerShell 5.1 of 7). Meldingen in NL/FR/DE/EN.
# Opgeslagen als UTF-8 met BOM, zodat Windows PowerShell 5.1 de accenten correct leest.
# Zet dit script (en railworld-installeren-windows.bat) in dezelfde map als de gedownloade bestanden:
#   RAILWORLD-EUROPE-<versie>-FULL.zip.part00, .part01, ... en RAILWORLD-EUROPE-<versie>-FULL.zip.sha256
# Het script voegt de delen byte voor byte samen, controleert de SHA-256, pakt uit, controleert elk bestand tegen
# MANIFEST-SHA256.txt en biedt aan het spel te starten. Bestaande mappen worden nooit overschreven.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
# RC2: meldingen in NL/FR/DE/EN. Taal: $env:RW_LANG (nl|fr|de|en), anders de taal van Windows, standaard Nederlands.
$L = if ($env:RW_LANG) { $env:RW_LANG } else { try { (Get-Culture).TwoLetterISOLanguageName } catch { 'nl' } }
if ($L -notin @('nl', 'fr', 'de', 'en')) { $L = 'nl' }
function T($nl, $fr, $de, $en) { switch ($L) { 'fr' { $fr } 'de' { $de } 'en' { $en } default { $nl } } }
$YES = T '^[jJ]' '^[oO]' '^[jJ]' '^[yY]'
function Fail($msg) { Write-Host ""; Write-Host ((T 'FOUT' 'ERREUR' 'FEHLER' 'ERROR') + ": $msg") -ForegroundColor Red; Write-Host ""; Read-Host (T 'Druk op Enter om te sluiten' 'Appuyez sur Entrée pour fermer' 'Zum Schließen Enter drücken' 'Press Enter to close') | Out-Null; exit 1 }
function Sha($p) { (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLowerInvariant() }

$shaf = Get-ChildItem -File -Filter 'RAILWORLD-EUROPE-*-FULL.zip.sha256' | Sort-Object Name | Select-Object -Last 1
if (-not $shaf) { Fail ((T 'geen RAILWORLD-EUROPE-...-FULL.zip.sha256 gevonden in {0}. Download dat bestand ook en zet het in deze map.' 'aucun RAILWORLD-EUROPE-...-FULL.zip.sha256 trouvé dans {0}. Téléchargez aussi ce fichier et placez-le dans ce dossier.' 'keine RAILWORLD-EUROPE-...-FULL.zip.sha256 in {0} gefunden. Lade auch diese Datei herunter und lege sie in diesen Ordner.' 'no RAILWORLD-EUROPE-...-FULL.zip.sha256 found in {0}. Download that file too and put it in this folder.') -f $PWD) }
$zip = $shaf.Name.Substring(0, $shaf.Name.Length - 7)
$ver = $zip -replace '^RAILWORLD-EUROPE-', '' -replace '-FULL\.zip$', ''
$dir = "RAILWORLD-EUROPE-$ver"
Write-Host ("RailWorld Europe $ver - " + (T 'installatie' 'installation' 'Installation' 'installation')) -ForegroundColor Cyan
Write-Host ((T 'Map' 'Dossier' 'Ordner' 'Folder') + ": $PWD")
$want = ((Get-Content -LiteralPath $shaf.FullName -TotalCount 1) -split '\s+')[0].ToLowerInvariant()
if ($want.Length -ne 64) { Fail ("$($shaf.Name): " + (T 'geen geldige SHA-256.' 'SHA-256 non valide.' 'keine gültige SHA-256.' 'no valid SHA-256.')) }

$haveZip = (Test-Path -LiteralPath $zip) -and ((Sha $zip) -eq $want)
if ($haveZip) { Write-Host ((T 'Volledig ZIP al aanwezig en correct' 'ZIP complet déjà présent et correct' 'Vollständiges ZIP bereits vorhanden und korrekt' 'Full ZIP already present and correct') + ": $zip") }
else {
  $parts = @(Get-ChildItem -File -Filter "$zip.part*" | Where-Object { $_.Name -match '\.part\d\d$' } | Sort-Object Name)
  if ($parts.Count -eq 0) { Fail ((T 'geen delen ({0}.part00, .part01, ...) en geen correct volledig ZIP gevonden.' 'aucune partie ({0}.part00, .part01, ...) ni ZIP complet correct trouvé.' 'keine Teile ({0}.part00, .part01, ...) und kein korrektes vollständiges ZIP gefunden.' 'no parts ({0}.part00, .part01, ...) and no correct full ZIP found.') -f $zip) }
  for ($i = 0; $i -lt $parts.Count; $i++) { $exp = '{0}.part{1:D2}' -f $zip, $i; if ($parts[$i].Name -ne $exp) { Fail ((T 'deel {0} ontbreekt (gevonden: {1}). Download alle delen.' 'la partie {0} manque (trouvé : {1}). Téléchargez toutes les parties.' 'Teil {0} fehlt (gefunden: {1}). Lade alle Teile herunter.' 'part {0} is missing (found: {1}). Download all parts.') -f $exp, $parts[$i].Name) } }
  # de release-workflow splitst in delen van precies 1900 MiB: is het laatste deel zo groot, dan ontbreekt er een volgend deel
  if ($parts[-1].Length -eq 1992294400) { Fail ((T 'na {0} ontbreekt waarschijnlijk nog een deel ({1}.part{2:D2}). Download alle delen van de releasepagina.' 'après {0}, une partie manque probablement ({1}.part{2:D2}). Téléchargez toutes les parties depuis la page de publication.' 'nach {0} fehlt wahrscheinlich noch ein Teil ({1}.part{2:D2}). Lade alle Teile von der Release-Seite herunter.' 'a part is probably missing after {0} ({1}.part{2:D2}). Download all parts from the release page.') -f $parts[-1].Name, $zip, $parts.Count) }
  $need = ($parts | Measure-Object Length -Sum).Sum
  $free = (Get-PSDrive -Name ((Get-Item .).PSDrive.Name)).Free
  if ($free -lt ($need * 2.5)) { Fail ((T 'te weinig vrije schijfruimte: {0:N1} GB vrij, ongeveer {1:N1} GB nodig (ZIP + uitgepakt spel).' 'espace disque insuffisant : {0:N1} Go libres, environ {1:N1} Go nécessaires (ZIP + jeu extrait).' 'zu wenig freier Speicherplatz: {0:N1} GB frei, etwa {1:N1} GB nötig (ZIP + entpacktes Spiel).' 'not enough free disk space: {0:N1} GB free, about {1:N1} GB needed (ZIP + extracted game).') -f ($free/1GB), ($need*2.5/1GB)) }
  if (Test-Path -LiteralPath $zip) { Rename-Item -LiteralPath $zip -NewName ("$zip.onvolledig-" + [DateTimeOffset]::Now.ToUnixTimeSeconds()) }
  Write-Host ((T 'Samenvoegen van {0} delen...' 'Assemblage de {0} parties...' '{0} Teile werden zusammengefügt...' 'Joining {0} parts...') -f $parts.Count)
  $out = [System.IO.File]::Create((Join-Path $PWD "$zip.tmp"))
  try { foreach ($p in $parts) { $in = [System.IO.File]::OpenRead($p.FullName); try { $in.CopyTo($out, 4MB) } finally { $in.Dispose() } } } finally { $out.Dispose() }
  Rename-Item -LiteralPath "$zip.tmp" -NewName $zip
}

Write-Host (T 'SHA-256 controleren (kan een minuut duren)...' 'Vérification SHA-256 (peut prendre une minute)...' 'SHA-256 wird geprüft (kann eine Minute dauern)...' 'Checking SHA-256 (may take a minute)...')
$got = Sha $zip
if ($got -ne $want) { Fail ((T "SHA-256 klopt NIET.`n  verwacht: {0}`n  gekregen: {1}`nWaarschijnlijk is een deel onvolledig gedownload. Download de delen opnieuw en start dit script opnieuw." "SHA-256 INCORRECT.`n  attendu : {0}`n  obtenu : {1}`nUne partie a probablement été téléchargée de façon incomplète. Retéléchargez les parties et relancez ce script." "SHA-256 stimmt NICHT.`n  erwartet: {0}`n  erhalten: {1}`nWahrscheinlich wurde ein Teil unvollständig heruntergeladen. Lade die Teile erneut herunter und starte dieses Skript neu." "SHA-256 does NOT match.`n  expected: {0}`n  got: {1}`nA part was probably downloaded incompletely. Download the parts again and run this script again.") -f $want, $got) }
Write-Host ("OK  " + (T 'SHA-256 klopt' 'SHA-256 correct' 'SHA-256 stimmt' 'SHA-256 matches') + ": $got") -ForegroundColor Green

if (Test-Path -LiteralPath $dir) {
  Write-Host ((T 'De map {0} bestaat al; ze wordt niet overschreven.' 'Le dossier {0} existe déjà ; il ne sera pas écrasé.' 'Der Ordner {0} existiert bereits; er wird nicht überschrieben.' 'The folder {0} already exists; it will not be overwritten.') -f $dir)
  if ((Read-Host (T 'Bestaande map gebruiken (j) of stoppen (n)? [j/n]' 'Utiliser le dossier existant (o) ou arrêter (n) ? [o/n]' 'Vorhandenen Ordner verwenden (j) oder abbrechen (n)? [j/n]' 'Use the existing folder (y) or stop (n)? [y/n]')) -notmatch $YES) { exit 0 }
} else {
  Write-Host ((T 'Uitpakken naar' 'Extraction vers' 'Entpacken nach' 'Extracting to') + " $PWD\$dir ...")
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  try { [System.IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $PWD $zip), $PWD.Path) } catch { Fail ((T "uitpakken mislukt: {0}`nTip: pak uit in een kort pad, bijvoorbeeld C:\RailWorld." "échec de l'extraction : {0}`nAstuce : extrayez dans un chemin court, par exemple C:\RailWorld." "Entpacken fehlgeschlagen: {0}`nTipp: in einen kurzen Pfad entpacken, z. B. C:\RailWorld." "extraction failed: {0}`nTip: extract to a short path, for example C:\RailWorld.") -f $_.Exception.Message) }
  if (-not (Test-Path -LiteralPath $dir)) { Fail ((T 'na het uitpakken ontbreekt de map {0}.' 'après l''extraction, le dossier {0} manque.' 'nach dem Entpacken fehlt der Ordner {0}.' 'after extraction the folder {0} is missing.') -f $dir) }
}

Write-Host (T 'Alle bestanden controleren tegen MANIFEST-SHA256.txt (enkele minuten)...' 'Vérification de tous les fichiers avec MANIFEST-SHA256.txt (quelques minutes)...' 'Alle Dateien werden mit MANIFEST-SHA256.txt geprüft (einige Minuten)...' 'Checking all files against MANIFEST-SHA256.txt (a few minutes)...')
$bad = 0; $n = 0
foreach ($line in [System.IO.File]::ReadLines((Join-Path (Resolve-Path -LiteralPath $dir) 'MANIFEST-SHA256.txt'))) {
  if ($line -notmatch '^([0-9a-fA-F]{64})\s+\*?(.+)$') { continue }
  $h = $Matches[1].ToLowerInvariant(); $rel = $Matches[2]; $f = Join-Path $dir ($rel -replace '/', [IO.Path]::DirectorySeparatorChar); $n++
  if (-not (Test-Path -LiteralPath $f)) { Write-Host ((T 'ONTBREEKT' 'MANQUANT' 'FEHLT' 'MISSING') + ": $rel") -ForegroundColor Red; $bad++ }
  elseif ((Sha $f) -ne $h) { Write-Host ((T 'KLOPT NIET' 'INCORRECT' 'STIMMT NICHT' 'MISMATCH') + ": $rel") -ForegroundColor Red; $bad++ }
  if ($n % 500 -eq 0) { Write-Host ("  " + ((T '{0} bestanden gecontroleerd...' '{0} fichiers vérifiés...' '{0} Dateien geprüft...' '{0} files checked...') -f $n)) }
}
if ($bad -gt 0) { Fail ((T '{0} van {1} bestanden kloppen niet. Verwijder de map {2} en start opnieuw.' '{0} fichiers sur {1} sont incorrects. Supprimez le dossier {2} et recommencez.' '{0} von {1} Dateien stimmen nicht. Lösche den Ordner {2} und starte neu.' '{0} of {1} files do not match. Delete the folder {2} and start again.') -f $bad, $n, $dir) }
Write-Host ("OK  " + ((T 'alle {0} bestanden kloppen.' 'les {0} fichiers sont corrects.' 'alle {0} Dateien stimmen.' 'all {0} files match.') -f $n)) -ForegroundColor Green
if ($env:OS -eq 'Windows_NT') { try { Get-ChildItem -LiteralPath $dir -Recurse -File | Unblock-File } catch { Write-Host ((T 'LET OP: internetmarkering niet verwijderd ({0}); het spel werkt ook zonder.' 'ATTENTION : marque Internet non supprimée ({0}) ; le jeu fonctionne aussi sans.' 'ACHTUNG: Internet-Markierung nicht entfernt ({0}); das Spiel funktioniert auch ohne.' 'NOTE: internet flag not removed ({0}); the game also works without it.') -f $_.Exception.Message) } }

if (Get-Command node -ErrorAction SilentlyContinue) { Write-Host ("OK  Node.js " + (T 'gevonden' 'trouvé' 'gefunden' 'found') + ": " + (node -v)) -ForegroundColor Green }
else { Write-Host (T 'LET OP: Node.js niet gevonden. Installeer Node.js LTS van https://nodejs.org (aanbevolen); zonder Node.js start het spel via Python 3, zonder Control Center.' 'ATTENTION : Node.js introuvable. Installez Node.js LTS depuis https://nodejs.org (recommandé) ; sans Node.js, le jeu démarre via Python 3, sans Control Center.' 'ACHTUNG: Node.js nicht gefunden. Installiere Node.js LTS von https://nodejs.org (empfohlen); ohne Node.js startet das Spiel über Python 3, ohne Control Center.' 'NOTE: Node.js not found. Install Node.js LTS from https://nodejs.org (recommended); without Node.js the game starts via Python 3, without Control Center.') -ForegroundColor Yellow }
Write-Host ""
Write-Host ((T 'Installatie klaar' 'Installation terminée' 'Installation fertig' 'Installation complete') + ": $PWD\$dir") -ForegroundColor Cyan
Write-Host ((T 'Later starten: dubbelklik {0}\start-windows.bat' 'Démarrer plus tard : double-cliquez sur {0}\start-windows.bat' 'Später starten: Doppelklick auf {0}\start-windows.bat' 'Start later: double-click {0}\start-windows.bat') -f $dir)
Write-Host (T 'De delen en het ZIP mag je nu verwijderen; ze zijn niet meer nodig.' 'Vous pouvez maintenant supprimer les parties et le ZIP ; ils ne sont plus nécessaires.' 'Die Teile und das ZIP kannst du jetzt löschen; sie werden nicht mehr benötigt.' 'You can now delete the parts and the ZIP; they are no longer needed.')
if ((Read-Host (T 'Nu starten? [j/n]' 'Démarrer maintenant ? [o/n]' 'Jetzt starten? [j/n]' 'Start now? [y/n]')) -match $YES) { Start-Process -FilePath (Join-Path (Resolve-Path -LiteralPath $dir) 'start-windows.bat') -WorkingDirectory (Resolve-Path -LiteralPath $dir) }
