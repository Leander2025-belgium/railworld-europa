# RailWorld Europe - samenvoegen, controleren en uitpakken (Windows 10/11, PowerShell 5.1 of 7).
# Zet dit script (en railworld-installeren-windows.bat) in dezelfde map als de gedownloade bestanden:
#   RAILWORLD-EUROPE-<versie>-FULL.zip.part00, .part01, ... en RAILWORLD-EUROPE-<versie>-FULL.zip.sha256
# Het script voegt de delen byte voor byte samen, controleert de SHA-256, pakt uit, controleert elk bestand tegen
# MANIFEST-SHA256.txt en biedt aan het spel te starten. Bestaande mappen worden nooit overschreven.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function Fail($msg) { Write-Host ""; Write-Host "FOUT: $msg" -ForegroundColor Red; Write-Host ""; Read-Host 'Druk op Enter om te sluiten' | Out-Null; exit 1 }
function Sha($p) { (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash.ToLowerInvariant() }

$shaf = Get-ChildItem -File -Filter 'RAILWORLD-EUROPE-*-FULL.zip.sha256' | Sort-Object Name | Select-Object -Last 1
if (-not $shaf) { Fail "geen RAILWORLD-EUROPE-...-FULL.zip.sha256 gevonden in $PWD. Download dat bestand ook en zet het in deze map." }
$zip = $shaf.Name.Substring(0, $shaf.Name.Length - 7)
$ver = $zip -replace '^RAILWORLD-EUROPE-', '' -replace '-FULL\.zip$', ''
$dir = "RAILWORLD-EUROPE-$ver"
Write-Host "RailWorld Europe $ver - installatie" -ForegroundColor Cyan
Write-Host "Map: $PWD"
$want = ((Get-Content -LiteralPath $shaf.FullName -TotalCount 1) -split '\s+')[0].ToLowerInvariant()
if ($want.Length -ne 64) { Fail "$($shaf.Name) bevat geen geldige SHA-256." }

$haveZip = (Test-Path -LiteralPath $zip) -and ((Sha $zip) -eq $want)
if ($haveZip) { Write-Host "Volledig ZIP al aanwezig en correct: $zip" }
else {
  $parts = @(Get-ChildItem -File -Filter "$zip.part*" | Where-Object { $_.Name -match '\.part\d\d$' } | Sort-Object Name)
  if ($parts.Count -eq 0) { Fail "geen delen ($zip.part00, .part01, ...) en geen correct volledig ZIP gevonden." }
  for ($i = 0; $i -lt $parts.Count; $i++) { $exp = '{0}.part{1:D2}' -f $zip, $i; if ($parts[$i].Name -ne $exp) { Fail "deel $exp ontbreekt (gevonden: $($parts[$i].Name)). Download alle delen." } }
  # de release-workflow splitst in delen van precies 1900 MiB: is het laatste deel zo groot, dan ontbreekt er een volgend deel
  if ($parts[-1].Length -eq 1992294400) { Fail ("na {0} ontbreekt waarschijnlijk nog een deel ({1}.part{2:D2}). Download alle delen van de releasepagina." -f $parts[-1].Name, $zip, $parts.Count) }
  $need = ($parts | Measure-Object Length -Sum).Sum
  $free = (Get-PSDrive -Name ((Get-Item .).PSDrive.Name)).Free
  if ($free -lt ($need * 2.5)) { Fail ("te weinig vrije schijfruimte: {0:N1} GB vrij, ongeveer {1:N1} GB nodig (ZIP + uitgepakt spel)." -f ($free/1GB), ($need*2.5/1GB)) }
  if (Test-Path -LiteralPath $zip) { Rename-Item -LiteralPath $zip -NewName ("$zip.onvolledig-" + [DateTimeOffset]::Now.ToUnixTimeSeconds()) }
  Write-Host "Samenvoegen van $($parts.Count) delen..."
  $out = [System.IO.File]::Create((Join-Path $PWD "$zip.tmp"))
  try { foreach ($p in $parts) { $in = [System.IO.File]::OpenRead($p.FullName); try { $in.CopyTo($out, 4MB) } finally { $in.Dispose() } } } finally { $out.Dispose() }
  Rename-Item -LiteralPath "$zip.tmp" -NewName $zip
}

Write-Host "SHA-256 controleren (kan een minuut duren)..."
$got = Sha $zip
if ($got -ne $want) { Fail "SHA-256 klopt NIET.`n  verwacht: $want`n  gekregen: $got`nWaarschijnlijk is een deel onvolledig gedownload. Download de delen opnieuw en start dit script opnieuw." }
Write-Host "OK  SHA-256 klopt: $got" -ForegroundColor Green

if (Test-Path -LiteralPath $dir) {
  Write-Host "De map $dir bestaat al; ze wordt niet overschreven."
  if ((Read-Host 'Bestaande map gebruiken (j) of stoppen (n)? [j/n]') -notmatch '^[jJ]') { exit 0 }
} else {
  Write-Host "Uitpakken naar $PWD\$dir ..."
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  try { [System.IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $PWD $zip), $PWD.Path) } catch { Fail "uitpakken mislukt: $($_.Exception.Message)`nTip: pak uit in een kort pad, bijvoorbeeld C:\RailWorld." }
  if (-not (Test-Path -LiteralPath $dir)) { Fail "na het uitpakken ontbreekt de map $dir." }
}

Write-Host "Alle bestanden controleren tegen MANIFEST-SHA256.txt (enkele minuten)..."
$bad = 0; $n = 0
foreach ($line in [System.IO.File]::ReadLines((Join-Path (Resolve-Path -LiteralPath $dir) 'MANIFEST-SHA256.txt'))) {
  if ($line -notmatch '^([0-9a-fA-F]{64})\s+\*?(.+)$') { continue }
  $h = $Matches[1].ToLowerInvariant(); $rel = $Matches[2]; $f = Join-Path $dir ($rel -replace '/', [IO.Path]::DirectorySeparatorChar); $n++
  if (-not (Test-Path -LiteralPath $f)) { Write-Host "ONTBREEKT: $rel" -ForegroundColor Red; $bad++ }
  elseif ((Sha $f) -ne $h) { Write-Host "KLOPT NIET: $rel" -ForegroundColor Red; $bad++ }
  if ($n % 500 -eq 0) { Write-Host "  $n bestanden gecontroleerd..." }
}
if ($bad -gt 0) { Fail "$bad van $n bestanden kloppen niet. Verwijder de map $dir en start opnieuw." }
Write-Host "OK  alle $n bestanden kloppen." -ForegroundColor Green
if ($env:OS -eq 'Windows_NT') { try { Get-ChildItem -LiteralPath $dir -Recurse -File | Unblock-File } catch { Write-Host "LET OP: internetmarkering niet verwijderd ($($_.Exception.Message)); het spel werkt ook zonder." } }

if (Get-Command node -ErrorAction SilentlyContinue) { Write-Host ("OK  Node.js gevonden: " + (node -v)) -ForegroundColor Green }
else { Write-Host "LET OP: Node.js niet gevonden. Installeer Node.js LTS van https://nodejs.org (aanbevolen); zonder Node.js start het spel via Python 3, zonder Control Center." -ForegroundColor Yellow }
Write-Host ""
Write-Host "Installatie klaar: $PWD\$dir" -ForegroundColor Cyan
Write-Host "Later starten: dubbelklik $dir\start-windows.bat"
Write-Host "De delen en het ZIP mag je nu verwijderen; ze zijn niet meer nodig."
if ((Read-Host 'Nu starten? [j/n]') -match '^[jJ]') { Start-Process -FilePath (Join-Path (Resolve-Path -LiteralPath $dir) 'start-windows.bat') -WorkingDirectory (Resolve-Path -LiteralPath $dir) }
