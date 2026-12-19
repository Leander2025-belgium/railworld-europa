# PROGRESS — RailWorld Europe 9.7 "The Living Railway Revolution" (branch `living-railway-97`)

Hervatbaar voortgangsrapport per onderdeel. Alles wat hier als **af** staat, is gemeten of in de echte game getest.
Wat alleen voorbereid is, staat expliciet als **niet af**. Er wordt niet automatisch naar `main` gemerged.

Er is geen publieke volledige ZIP gepubliceerd. Releases, de zichtbaarheid van de repository en de productieserver
zijn niet aangeraakt.

## P0 — Living Passengers 7.0

### Af en getest

**Persistent reizigersregister** (`src/passengers/ledger.js`, `tests/living97.test.mjs`)
- Elke reiziger heeft een identiteit die de hele rit behouden blijft:
  - herkomst, bestemming en eventueel een overstapstation;
  - klasse, leeftijdscategorie (kind/volwassene/senior), bagage (tas, rugzak, koffer, fiets, kinderwagen, rolstoel);
  - uiterlijk (vaste seed: dezelfde persoon op het perron en in de trein), wandelsnelheid, ticket.
- Reizigers verdwijnen niet meer bij het instappen. Ze krijgen een zitplaats in een wagen (eigen klasse eerst)
  of, als de 2e klasse vol is, een staanplaats.
- Uitstappen gebeurt alleen aan de eigen bestemming of het overstapstation.
- Overstappers wachten op het overstapstation en nemen een aansluitende trein die hun bestemming bedient.
  Na 2 uur zonder aansluiting geven ze op (geteld in de statistiek).
- Werkt headless voor alle AI-treinen op alle routes, ook buiten het zicht van de camera.
- Eigen RNG per trein: de verkeerssimulatie blijft deterministisch en ongewijzigd.

**Bezetting beïnvloedt de simulatie**
- Treinmassa = leeggewicht + werkelijke reizigers (schaal `payloadT` per zitplaats uit `data/trains.json`).
  Goederentreinen blijven ongewijzigd.
- Halteertijd = 8 s + (uitstappers + instappers) / aantal deuren aan de perronzijde, met de dienstregeling als minimum.
- Comfort (0..1) daalt met volle zitplaatsen en staande reizigers, sterk bij overvolle treinen.

**Zichtbaar in de game** (`src/passengers/crowd.js`, `src/passengers/trainPax.js`)
- Vertrekkende perronreizigers krijgen een echte bestemming op de resterende haltes van hun trein.
- Wie zichtbaar instapt, komt in het register en verschijnt in de wagen.
- De mensen die bij de deuren uitstappen, zijn de echte uitstappers uit het register.
- Zichtbare overstappers lopen naar het perron van hun aansluitende trein.
- In de wagens zitten de registerreizigers op hun eigen zitplaats, met hun eigen ticket.
  Dit geldt in alle spelmodi; in machinistmodus waren de wagens tot nu toe leeg.
- Vlak voor hun halte staan uitstappers op en wachten ze bij de deur.
- Conducteurscontrole: het ticket toont de echte herkomst en bestemming van de reiziger.

**Metingen**
- Unit tests: `tests/living97.test.mjs` (6 tests).
- 175 routes, 1 uur AI-verkeer om 8u:
  - SPAD's 0 → 0;
  - aankomsten 10 341 → 10 318 (−0,2 %, door realistisch langere halteertijden bij drukte);
  - geen fouten.
- Oostende–Brussel, 2 uur spits (headless): M7 IC 505 met 659 reizigers (598 zittend, 61 staand), comfort 0,80,
  halteertijd 45 s bij 178 uit- en 194 instappers.

### Nog niet af
- Browserpraktijktest `tests/e2e/living97.cjs` (M7 Oostende → Brugge): loopt; resultaat volgt.
- Animatie van opstaan en door het gangpad lopen: reizigers wisselen nu van pose (zitten → staan bij de deur),
  ze lopen nog niet zichtbaar door de wagen.
- Rolstoel, fiets en kinderwagen hebben nog geen eigen 3D-model (vervangen door een koffer of niets).
