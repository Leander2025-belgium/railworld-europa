# Language Engine 3.0 (10.0.0-rc.2) – controle van de vier talen

Talen: **Nederlands** (bron), **Français**, **Deutsch**, **English**. Wisselen in Instellingen, zonder herstart.

## Automatische controle (`tools/i18n/check.mjs`, ook in `npm test` via `tests/i18n_rc2.test.mjs`)

| | NL | FR | DE | EN |
|---|---|---|---|---|
| Interfacesleutels (`t('…')`, 313 gebruikt) | bron | 0 ontbrekend | 0 ontbrekend | 0 ontbrekend |
| Vertaalde teksten (`_t('…')`/`trMap`, 714 gebruikt) | bron | 0 ontbrekend | 0 ontbrekend | 0 ontbrekend |

Getallen, datums en bedragen gebruiken `Intl` met de gekozen taal (bv. de ondertitel van het hoofdmenu: "179 echte routes" /
"179 lignes réelles" / "179 echte Strecken" / "179 real routes", met 1 000 / 1.000 / 1,000 als scheiding).

## Browsertest (`tests/e2e/lang_rc2.cjs`)

Per taal: hoofdmenu, instellingen en een rit (HUD) zonder herstart wisselen, notatie van getallen, geen JS-fouten.
Schermafbeeldingen: `docs/screenshots-rc2/lang_*.png`. Resultaat op de eindcode: zie `docs/TESTS-RC2.md` §4.

## Wat nog niet vertaald is (eerlijk)

De controle zoekt ook naar **hardgecodeerde Nederlandse teksten** in `src/`. Bij de start van RC2 waren dat er 395, nu **371**.
In deze validatieronde zijn 24 teksten omgezet: contractnamen en saldo's in de RailPhone, het bedrijfsoverzicht, uitdagingstitels,
de ondertitel van het menu, meldingen van de treinbeveiliging (rood sein gepasseerd, ATB-Vv, End of Authority, gele bevestiging),
foutmeldingen van de Studio, de status van de Live Hub, benchmarkteksten en wisselmeldingen.

De resterende 371 vallen in drie groepen:

| Groep | Aantal (ongeveer) | Voorbeelden | Beoordeling |
|---|---|---|---|
| **Bewust in de taal van het land/de operator** | ± 75 | omroepberichten (`announce.js`, al meertalig per land), treindisplays, vertrekborden, hal-bewegwijzering, tram/bus Oostende, fictieve winkel- en gerechtnamen | hoort zo: in een Duitse ICE spreekt de omroep Duits, in Brussel tweetalig |
| **Geen tekst** (codefragmenten die de scanner als tekst ziet) | ± 40 | shadercode, sjabloonfragmenten, regex | geen probleem |
| **Echt nog Nederlands voor alle talen** | ± 255 | **131 stationsbeschrijvingen** (`landmarks90.js`, getoond in stationsinformatie), 12 beschrijvingen van treinbeveiligingssystemen, 10 geluidsbeschrijvingen, delen van Cloud Save, bedrijfsbeheer, routesamenstelling en diagnose | **open**: een speler met FR/DE/EN ziet deze teksten in het Nederlands |

**Conclusie: Language Engine 3.0 is gedeeltelijk (🟡).** De volledige interface (menu's, instellingen, HUD, RailPhone, meldingen
tijdens het rijden) is in vier talen beschikbaar en de test bewaakt dat er niets bijkomt (`MAX_CANDIDATES = 371`). De lange
beschrijvende teksten (vooral de stationsbeschrijvingen) zijn nog niet vertaald.

Installatieprogramma's: de Windows-installer (NSIS) heeft een taalkeuze NL/FR/DE/EN; de ZIP-installatiescripts melden in de
systeemtaal. DMG (macOS) en AppImage (Linux) hebben geen installatiedialoog.
