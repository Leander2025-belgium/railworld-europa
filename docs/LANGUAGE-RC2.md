# Language Engine 3.0 (10.0.0-rc.2) – controle van de vier talen

Talen: **Nederlands** (bron), **Français**, **Deutsch**, **English**. Wisselen in Instellingen, zonder herstart.

## Stand na de RC2-vertaalronde

Elke Nederlandse tekst in `src/` wordt nu gevonden door een echte JavaScript-parser (`tools/i18n/scan2.mjs`, acorn). Die ziet letterlijke
strings, stukken uit templates (ook losse woorden als `' als '` of `` `${n} bestanden` ``), taaltabellen en `_t()` op moduleniveau.
Elke gevonden tekst moet in één van de groepen hieronder vallen, anders faalt `npm test`:

| Groep | Aantal | Wat |
|---|---|---|
| **Vertaald via taaltabel** (`{ nl, fr, de, en }` in de code) | 129 | o.a. omroep, uitleg bij seinbeelden, examens |
| **Vertaald bij weergave** (`_t(x)` op het moment van tonen, met een beredeneerde regel in `tools/i18n/exceptions.json`) | 199 | **135 stationsbeschrijvingen** (wandel-HUD `#walkDesc`), 38 winkelartikelen, labels van geluiden en personeel |
| **Legitieme uitzondering** (regel met reden in `exceptions.json`) | 134 | zie hieronder |
| **Niet geclassificeerd** (echt onvertaald) | **0** | |
| `_t()` op moduleniveau (bevriest de taal) | **0** | |

Daarnaast zijn teksten in de gegevensbestanden vertaald. Ze gaan bij weergave door `_t` of `localizeFields`, dus ze volgen ook een taalwissel:

- **196 treinen**: naam, model en beschrijving (`data/trains.json`).
  - `localizeFields()` in `src/core/i18n.js` vervangt die velden door getters.
  - Zo tonen de treinkiezer, de RailPhone en `JSON.stringify` de huidige taal.
  - De Nederlandse bron blijft bewaard in `nameNl` enz.
- **Routenamen met Nederlandse exoniemen** (27): Brussel → Bruxelles/Brüssel/Brussels, Luik → Liège/Lüttich, Aken → Aix-la-Chapelle/Aachen,
  Keulen → Cologne/Köln, Antwerpen → Anvers/Antwerp, Gent → Gand/Ghent …
  - Officiële lokale namen (København, München, Liège-Guillemins) blijven ongewijzigd.
  - Dit geldt ook voor de doorgaande verbindingen in het stationsmenu (`connections.json`).
- **Career 4.0**: werkgevers, rollen, rangen, 20 examenvragen met 60 antwoorden. `career.json` was al viertalig.
- **Overige**: de bronvermelding van elke route (OSM/Overture/Terrarium-tekst), de pakketnamen in het Download Center en alle 54 winkelartikelen.

Aantallen:
- `data/i18n/text/{fr,de,en}.json` bevat 1720 / 1705 / 1718 vertaalde bronteksten. Daarvan worden er 1002 in de code gebruikt via `_t`; de rest zijn gegevensteksten zoals treinbeschrijvingen.
- 313 interfacesleutels in `data/i18n/{nl,fr,de,en}.json`, 0 ontbrekend.

### Legitieme uitzonderingen (blijven bewust zoals ze zijn)

| Soort | Voorbeelden | Waarom |
|---|---|---|
| In-world in de landstaal | hal-bewegwijzering (tweetalig in Brussel), "Uitgang/Sortie/Ausgang" per land, reclameaffiches, vertrekborden en tram in Oostende, cabine-opschriften (Tür, Zugbus · Diagnose), menukaart in het restauratierijtuig | een bord in een Vlaams station is Nederlands, in een Duitse cabine Duits |
| Officiële nationale termen | seinbeelden per land (Hp 0 (Halt), …), PZB/LZB/KVB-meldingen in de landstaal, "Zugart" | zo heten ze in het echt; de uitleg ernaast is wel vertaald |
| Eigennamen | fictieve winkel- en hotelnamen, weerbron, officiële stationsnamen, "Stadsgewestelijk Materieel", "n-Wagen" | |
| Niet getoond | interne namen van cabinevarianten, SYSTEM_INFO-documentatie, CSV-kolomnamen, zoeksleutels, NEEDS-labels | komen nergens in de interface voor |
| Ontwikkelaarstools | geometrie-QA-rapport, F3-debugoverlay | niet in de normale game |
| Shadercode | GLSL/WGSL | geen tekst |

De scanner ziet ook gegevens die niet getoond worden:
- `label` en `note` van de dienstregelingen (`data/timetables/*.json`). Alleen het tramscherm in Oostende toont het lijnnummer, en dat is in-world.
- Herkomst en bestemming van ritten (stationsnamen) en namen van vervoerders.

## Automatische controle (`npm test`, `tests/i18n_rc2.test.mjs`)

De oude bovengrens `MAX_CANDIDATES` is verwijderd: die voorkwam alleen dat het aantal onvertaalde teksten **steeg**. In de plaats komen strikte tests:

1. **Parser-controle**: 0 niet-geclassificeerde Nederlandse teksten, 0 bevroren `_t()`, geen parsefouten, meer dan 150 bestanden gescand.
2. Elke uitzondering heeft een patroon en een reden; elke tekst die bij weergave vertaald wordt, heeft FR/DE/EN.
3. **Zelftest**: de parser vindt een ingeplante hardgecodeerde tekst, ook korte stukken in een template.
4. Alle treinbeschrijvingen hebben een FR/DE/EN-vertaling die verschilt van het Nederlands, en `localizeFields` wisselt mee met de taal.
5. Career 4.0 en `career.json` zijn volledig.
6. Routenamen met exoniemen zijn vertaald (o.a. `Brüssel – Leuven – Lüttich – Aachen – Köln`), net als alle 135 stationsbeschrijvingen.
7. `index.html`: statische teksten hebben `data-i18n`-sleutels die in alle talen bestaan.
8. Alle winkelartikelen zijn vertaald.
9. De bestaande tests blijven: elke sleutel en elke `_t`-tekst heeft een vertaling, `{plaatshouders}` blijven gelijk, lokale notatie.

## Browsertest (`tests/e2e/lang_rc2.cjs`, WebGL2, SwiftShader)

Per taal controleert de test:
- hoofdmenu, instellingen en een rit (HUD, toetsenbalk) wisselen zonder herstart;
- bedragen in lokale notatie (€ 1.234,50 / 1 234,50 € / 1.234,50 € / €1,234.50);
- geen JS-fouten.

Nieuw: na de wissel naar EN heet de BR 185 "Freight train BR 185" (ook in `JSON.stringify`) en de route "Brussels – Leuven – Liège – Aachen – Cologne".

Resultaat op de huidige code: **10/10 OK, 0 JS-fouten.**

## Eerlijke beperkingen

- **Moedertaalsprekers hebben de vertalingen niet nagelezen.**
  - Claude heeft ze gemaakt en per zin gecontroleerd op vaktermen (bv. KVB, Zugbeeinflussung, "voiture" voor rijtuig).
  - Een menselijke nalezing in FR/DE/EN blijft aan te raden, vooral voor de lange stations- en treinbeschrijvingen.
- Gesproken omroepberichten volgen, net als in het echt, het land van het station of de trein, niet de taal van de speler. De ondertitels volgen wel de taal van de speler.
- Installatieprogramma's:
  - de Windows-installer (NSIS) heeft een taalkeuze NL/FR/DE/EN;
  - de ZIP-installatiescripts melden in de systeemtaal;
  - DMG (macOS) en AppImage (Linux) hebben geen installatiedialoog.
- Deens (`Dansk` in de taalkeuze) is een bestaande, onvolledige vijfde taal en valt buiten deze opdracht. Ontbrekende teksten vallen daar terug op het Nederlands.

**Conclusie: Language Engine 3.0 is voor NL/FR/DE/EN afgewerkt wat de spelerzichtbare teksten in code en gegevens betreft (✅).
Het enige open punt is de menselijke nalezing.**
