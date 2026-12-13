# RailWorld Europe 9.1 — Live Europe

## Drie wereldmodi
| Modus | Tijd | Weer | Vertrekborden en omroepen | Netwerk |
|---|---|---|---|---|
| **Live World** | echte klok | echt weer (Open-Meteo via de hub, anders rechtstreeks) | echte vertrekken waar beschikbaar (zie dekking) | Live Hub |
| **Simulation World** | zelf gekozen | zelf gekozen (of "live") | gesimuleerde dienstregeling | alleen bij weer "live" |
| **Offline World** | zelf gekozen | zelf gekozen; "live" is uitgeschakeld | gesimuleerde dienstregeling | **geen enkel verzoek** |

Je kiest de modus in het ritscherm (🌍 Live World / 🎛 Simulatie / 📴 Offline). De keuze wordt onthouden.

**Belangrijk:** de treinen die in de 3D-wereld rijden, blijven in elke modus gesimuleerd. In Live World tonen de vertrekborden echte vertrekken (met een LIVE- of GEPLAND-label en de bron), en het bordvenster vermeldt dat de treinen in de 3D-wereld gesimuleerd zijn.

### Wat reageert op live gegevens (Live World)
- **Vertrekborden** (groot bord, perronschermen, bordvenster): echte tijd, trein, bestemming, spoor, vertraging, afschaffing, perronwijziging en bezetting (iRail). Een echt spoornummer wordt aan het spoor in het 3D-station gekoppeld als het nummer bestaat.
- **Omroepen** in het station waar je bent: echte vertragingen vanaf 5 min, afschaffingen en perronwijzigingen (Nederlands; Duits in Duitsland), hoogstens één omroep per 40 s.
- **Reizigersdrukte**: er bestaan geen open realtime-reizigersaantallen. De drukte wordt **afgeleid** uit het aantal echte vertrekken in het komende halfuur en de bezettingsgraad van iRail (laag/middel/hoog).
- **Weer**: echt weer op de positie van de trein, elke 10 spelminuten opnieuw.
- **Storingen in de gesimuleerde dienst**: komen vaker voor naarmate een groter deel van de echte treinen in dat land ≥ 5 min vertraging heeft.

### Dekking
| Land | Vertrekken | Posities op de live-kaart | Bron |
|---|---|---|---|
| België | realtime (vertraging, perron, afschaffing, bezetting) | **geschat** tussen haltes uit echte (vertraagde) tijden, voor treinen uit 6 knooppunten (max. 36 ritten, fair use) | iRail |
| Nederland | realtime (vertraging, perron, perronwijziging, afschaffing) | treinen: **geschat** uit realtime-tijden · bus/tram/metro/veer: **echte GPS-posities** | OVapi GTFS-RT |
| Duitsland | **gepland** (langeafstandsverkeer, geen realtime) | **gepland** volgens dienstregeling | gtfs.de (DELFI) |
| overige landen | gesimuleerd | – | – |

## Live-kaart
Europakaart → vink **Live-posities** aan. De symbolen maken het verschil duidelijk:
- ● groen: **echte gemeten positie** (GPS van het voertuig; in de open Nederlandse feed alleen bus, tram, metro en veer)
- ◐ geel/oranje: **geschat** tussen twee haltes uit realtime-tijden (oranje = ≥ 5 min vertraging). Lineair tussen de haltes, niet over het echte spoor.
- ○ blauw (open cirkel): **volgens geplande dienstregeling**, zonder realtime
- ■ rood: **gesimuleerde trein** uit je huidige rit

Klik op een symbool voor lijn, bestemming, vertraging, volgende halte en bron. De kaart ververst elke 30 s en na verschuiven of zoomen.

## RailWorld API Hub (`/api/v1`)
De hub zit in de bestaande wereldserver (`node server.mjs`), dus het spel en de hub draaien op dezelfde poort. Geen externe npm-pakketten.

| Endpoint | Inhoud |
|---|---|
| `GET /api/v1/health` | status, versie, cachetellers |
| `GET /api/v1/sources` | alle bronnen met licentie, commerciële status, sleutelstatus en laatste succes/fout |
| `GET /api/v1/weather?lat=&lon=` | actueel weer (speltype + meetwaarden) |
| `GET /api/v1/board?cc=BE&uic=` · `?cc=NL&lat=&lon=` · `?cc=DE&lat=&lon=` | vertrekbord |
| `GET /api/v1/vehicles?bbox=w,z,o,n[&cc=BE,NL,DE]` | voertuigposities met `kind` = `gps` / `estimated` / `scheduled` |
| `GET /api/v1/alerts?lat=&lon=` | actuele meldingen (NL) |
| `GET /api/v1/stats` | vertragingsstatistiek per land |

**Betrouwbaarheid:**
- cache per verzoek (weer 10 min, borden 60 s, feeds 55 s, statische gegevens 24 u);
- de laatst bekende gegevens blijven tot een maximumleeftijd bruikbaar als een bron faalt (`stale: true`);
- de statische gegevens worden ook op schijf bewaard (`RW_DATA_DIR`);
- herhaalpogingen met oplopende wachttijd en `Retry-After`;
- een minimale tussenpoos per host (iRail: 350 ms);
- ETag/If-None-Match voor feeds;
- time-outs;
- foutstatus per bron in `/sources`.

Met `RW_LIVE=off` doet de hub geen uitgaande verzoeken meer.

## Docker op de HP EliteDesk
1. Installeer Docker Engine en het compose-plug-in, of Docker Desktop.
2. In de spelmap (de map met de `Dockerfile`) voer je deze opdrachten uit:
   ```
   cp .env.example .env      # en eventueel aanpassen
   docker compose up -d --build
   ```
3. Open http://localhost:8080/ op de EliteDesk.
4. Andere apparaten in je thuisnetwerk:
   - zet `RW_BIND=0.0.0.0` in `.env`;
   - open http://<ip-van-de-elitedesk>:8080/.
5. Logboek: `docker compose logs -f`. Gezondheid: `docker ps` toont `(healthy)`. Live-test: `docker compose exec railworld node tools/live/hubcheck.mjs`.

Een losse hub (zonder spelbestanden, ±240 MB image) bouw je met `docker build --target hub -t railworld-hub .`. In het spel stel je dan `liveHub` in op het adres van die hub (Instellingen-opslag `tsd2.settings`).

Achter een proxy zet je `HTTPS_PROXY` en `NODE_USE_ENV_PROXY=1`.

## Sleutels
| Variabele | Nodig voor | Status in deze versie |
|---|---|---|
| `RW_OPENMETEO_KEY` | **commercieel** gebruik van het weer (betaald Open-Meteo-abonnement) | ontbreekt – gratis API wordt gebruikt (alleen niet-commercieel) |
| `RW_WEATHERFLOW_TOKEN` + `RW_WEATHERFLOW_STATION` | publiek WeatherFlow Tempest-weerstation (los van Wheaterflow) | ontbreekt – niet getest |
| `RW_OVFLOW_URL`/`RW_OVFLOW_CONFIG` + `RW_OVFLOW_TOKEN` | OVFlow (eigen project) | wacht op API-documentatie – adapter getest met nep-API |
| `RW_WHEATERFLOW_URL`/`RW_WHEATERFLOW_CONFIG` + `RW_WHEATERFLOW_TOKEN` | Wheaterflow (eigen project) | wacht op API-documentatie – adapter getest met nep-API |
| NMBS GTFS-RT, NS API, DB API Marketplace, opentransportdata.swiss | officiële realtime-bronnen | niet geïntegreerd (sleutel/registratie nodig) |

## Commerciële gebruiksrechten (voorbereiding 10.0)
Zie `/api/v1/sources` of `node tools/live/hubcheck.mjs`. Samengevat:

| Bron | Licentie | Commercieel | Actie vóór 10.0 |
|---|---|---|---|
| Open-Meteo | data CC BY 4.0; gratis API alleen niet-commercieel | **betaald** | abonnement nemen, `RW_OPENMETEO_KEY` zetten |
| iRail | geen uitdrukkelijke licentie voor de NMBS-gegevens | **onzeker** | schriftelijke toestemming vragen, of officiële NMBS-open data (licentieovereenkomst) |
| OVapi GTFS-RT | geen licentie in de feed; NDOV-brondata open (CC0) | waarschijnlijk | bevestiging vragen aan OVapi/NDOV |
| OVapi GTFS statisch | CC0 (licenses.txt), shapes ODbL, ticketing NC-ND (niet gebruikt) | ja | – |
| gtfs.de | CC BY 4.0 volgens gtfs.de (niet in de feed vermeld) | ja, met naamsvermelding | licentietekst op gtfs.de nalezen |
| WeatherFlow | persoonlijk token | nee | overeenkomst nodig |

**Correctie (9.2):** OVFlow en Wheaterflow zijn eigen projecten van de eigenaar, geen publieke aanbieders. De 9.1-uitspraak "OVFlow niet gevonden" was fout, net als het gelijkstellen van Wheaterflow aan WeatherFlow Tempest. Er zijn nu configureerbare adapters (`RW_OVFLOW_*`, `RW_WHEATERFLOW_*`); zie `docs/OWN-APIS.md`. De echte endpoints ontbreken nog: daarvoor is de API-documentatie van de eigenaar nodig.

## Getest
- **Echte bronnen:** `node tools/live/hubcheck.mjs` slaagde op 13-12-2026 voor alle 9 controles. Resultaten:
  - weer Brussel;
  - borden Brussel-Zuid (42 vertrekken), Utrecht Centraal (107) en Köln Hbf (gepland, 20);
  - 2.026 GPS-voertuigen en 348 geschatte treinen in NL;
  - 273 geplande posities in DE en 23 geschatte posities in BE;
  - 50 meldingen;
  - statistiek.
- **Docker:** image `--target hub` gebouwd, container gestart, `(healthy)`, weer en bord via de container opgehaald.
- **Eenheidstests:** `tests/hub91.test.mjs` (protobuf/GTFS-RT, ZIP, CSV, tijdzones, interpolatie, cache, herhaalpogingen, hub-endpoints, bronnenregister).
- **E2E:** `tests/e2e/live91.cjs` voor WebGL2 en WebGPU apart (Live, Offline, Simulatie, zonder hub, live-kaart).
