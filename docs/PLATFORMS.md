# Platformen – voorbereiding in 9.0

RailWorld Europe 9.0 is een lokale webapp (eigen webserver `server.mjs`, startscripts voor macOS/Windows/Linux). Vanaf 10.0 komen
er een online webversie, een mobiele webversie, een Windows-EXE en een Linux-AppImage, met accounts en licenties.
In 9.0 is alleen de **architectuur** voorbereid; er is nog niets gepubliceerd, en het licentiesysteem is **niet actief**.

## Wat er nu in de code staat

| Onderdeel | Bestand | Stand in 9.0 |
|---|---|---|
| Platformherkenning (web / pwa / electron, OS, mobiel, herkomst, mogelijkheden) | `src/platform/platform.js` | actief; zichtbaar in Diagnose |
| Opslag-abstractie (desktop-schil → localStorage → geheugen) | `src/platform/platform.js` (`platformStorage`) | klaar; bestaande code gebruikt nog direct localStorage |
| Persistente opslag aanvragen (grote offline wereldpakketten) | `requestPersistentStorage()` | klaar, nog nergens aangeroepen |
| Accounts | `src/platform/account.js` | alleen lokaal gastprofiel (willekeurige id), geen netwerk, geen inloggen |
| Licenties | `src/platform/license.js` | **uitgeschakeld**: `LICENSING_ENABLED = false`, `can()` altijd `true` |
| Desktop-schil (Electron) | `platform/desktop/` | werkt lokaal (getest onder Linux met `tests/e2e/desktop90.cjs`); nog geen EXE/AppImage gebouwd |

## Desktop-schil

- De game blijft één codebasis. De schil serveert de spelmap via een eigen protocol `rw://` dat als *secure* geregistreerd is,
  zodat WebGPU, de service worker en `fetch` werken zoals op `http://localhost` – zonder lokale webserver en zonder open poort.
- `preload.cjs` zet `window.__RW_HOST = { kind: 'electron', os, version, appVersion }`; verder geen extra rechten
  (contextIsolation en sandbox staan aan).
- Waarom Electron en niet een systeem-webview: Electron levert op Windows én Linux dezelfde Chromium met WebGPU; WebKitGTK
  (Linux-webview) heeft geen WebGPU, waardoor de Linux-versie anders zou renderen dan de Windows-versie.
- Bouwen (later): `cd platform/desktop && npm i -D electron electron-builder && npm run dist:win` of `npm run dist:linux`.
  De spelbestanden gaan als `resources/game` mee (zie `build.extraResources` in `platform/desktop/package.json`).

## Online en mobiele webversie

- De game is al een statische webapp: elke statische host met HTTPS werkt (WebGPU vereist een beveiligde context).
- Grote gegevens (wereldpakketten, texturen) horen later op een CDN; de pakketlaag (`src/world/packs.js`) en de service worker
  ondersteunen al downloads met hashcontrole en offline kopieën.
- Mobiel: aanraakbediening, responsieve rij-HUD en lage grafische profielen bestaan al; `PLATFORM.mobile` maakt gerichte
  standaardinstellingen mogelijk.

## Licenties en accounts (10.0, nog niet gebouwd)

- Ontwerp: een getekend recht-token (Ed25519) per account/apparaat, offline te controleren met een ingebouwde publieke sleutel,
  met een ruime offline-termijn; dezelfde tokens voor desktop en web. Betaalde functies vragen het via `can(feature)`.
- Niets daarvan wordt in 9.0 gecontroleerd of afgedwongen.

## Assets en commercieel gebruik

Omdat 10.0 commercieel wordt, worden alleen assets opgenomen die commercieel gebruikt en herverdeeld mogen worden (CC0, publiek
domein, CC-BY 4.0 met naamsvermelding, MIT/Apache). Geen -NC (niet-commercieel) of -ND (geen bewerkingen). Zie `LICENSES.md`.
