# RailWorld Europe 9.2 – Railway Simulation Pro: simulatie, gegevens en schattingen

Dit document legt per onderdeel uit:

- wat er gesimuleerd wordt;
- welke waarden uit openbare bronnen komen;
- wat **geschat** is;
- wat **vereenvoudigd** is.

De code staat in `src/physics/consist.js`, `src/physics/trainPhysics.js`, `src/signalling/systems.js`, `src/signalling/protection.js`, `src/railway/network.js`, `src/gameplay/coldStart.js` en `src/traffic/events.js`.

## 1. Physics Engine 3.0

| Onderdeel | Model | Herkomst van de waarden |
|---|---|---|
| Trekkracht / vermogen | Tractiekromme per treintype: constante kracht tot de knikpunt­snelheid, daarboven P/v. Tractietijdconstante per type. | Vermogen en aanzetkracht per type in `data/trains.json` (fabrikant- en spoorweggegevens waar bekend; anders geschat, zie die file). |
| Weerstand | Davis: A + B·v + C·v², plus helling (m·g·i) en boogweerstand (Röckl). | Coëfficiënten per type: ordegroottes uit de vakliteratuur, **geschat** per type. |
| Massa | Leeggewicht plus reizigers (load × payload), verdeeld over de voertuigen (`buildConsist`). Goederenwagens: lading. Opgestelde wagens bij het rangeren: 24 t per wagen (**geschat**: leeg/licht beladen). | Leeggewichten uit `trains.json`. |
| Adhesie | Curtius-Kniffler μ(v) × toestandsfactor: droog 1, nat 0,75, sneeuw 0,62, bladeren 0,42, ijzel 0,35. | Ordegroottes uit de literatuur; de factoren zijn **geschat**. |
| Zandstrooiers | Voorraad 300 kg (loc) of 150 kg (treinstel), verbruik 4 kg/min. Automatisch bij slippen/glijden (ASR/WSP) of handmatig (toets 0). Effect: μ naar ≈ 60 % van het verlies terug, max. +5 %. | **Geschat**. |
| Remmen | Pneumatisch P/G/ep met remopbouwtijd (P ≈ 4 s, G ≈ 18 s). Elektrodynamische rem met vermogensgrens. Noodrem. Remweg = equivalente aanspreektijd + v²/2a + helling. | Opbouwtijden naar UIC 544-1 en EN 14531, **vereenvoudigd**. Remvertragingen per type in `trains.json`. |
| Koppelkrachten | Multi-massamodel: elk voertuig is een massa, verbonden door veer en demper met speling. Schroefkoppeling met buffers: speling 12 mm (reizigers) of 40 mm (goederen). Automatische koppeling: stijf. Semi-impliciet, 400 Hz substappen. Remgolf 250 m/s (P) of 140 m/s (G). Breuk boven 850 kN (schroef) of 1.500 kN (automatisch). | Stijfheden en breukkrachten: ordegroottes, **geschat**. Remgolfsnelheden uit de literatuur. |
| Energie | Afname en terugvoeding per voedingssysteem. Ontvankelijkheid van het net: AC 25 kV en 15 kV hoog, DC 3 kV en 1,5 kV beperkt. Hulpbedrijven. Diesel in liter. | Ontvankelijkheid en dieselverbruik **geschat**. |
| Cabinebeweging | Vering op de baan, plaatsvaste spoor­oneffenheden per baanklasse (HSL, hoofdlijn, emplacement), schokken bij wissels (afbuigend sterker), oploop en uitloop van de koppelingen. | **Geschat**. Amplitudes zijn instelbaar in de camera-instellingen (0 = uit). |
| Wielslip | Aanzet boven de adhesiegrens geeft slip. ASR en WSP regelen bij. | Vereenvoudigd. |

## 2. Signalling 3.0

Elk systeem heeft een niveau:

- **uitgebreid**: de belangrijkste functies werken zoals in het echte systeem;
- **vereenvoudigd**: alleen het principe.

Het niveau staat ook in de code (`SYSTEM_INFO`).

| Land | Systeem | Niveau | Wat werkt |
|---|---|---|---|
| DE/AT | PZB 90 | uitgebreid | 1000/500/2000 Hz, Wachsam, Frei, Befehl, bewaakte snelheden, restriktiv |
| DE | LZB | vereenvoudigd | remcurve naar doelen tot 9 km |
| BE | TBL1+ | vereenvoudigd | bevestigen bij beperkend voorsein, 40 km/h-bewaking vóór rood, stop bij rood |
| BE/NL/CH/EU | ETCS L2 (HSL) | uitgebreid | Movement Authority tot het volgende rode sein, P/W/SBI/EBI-curves (8/6/4/2 s), releasesnelheid 40 km/h, DMI (CSM/TSM/RSM), bedrijfs- en noodremming |
| NL | ATB-EG | vereenvoudigd | snelheidscodes, bel, remmen binnen 2 s |
| FR, BE-HSL | TVM 430 | uitgebreid | bloksnelheden 300/270/230/170/80/000, aankondiging, bewaking |
| FR | KVB | vereenvoudigd | remcurve naar doelen |
| CH | ZUB/Signum | vereenvoudigd | stop bij Halt |
| GB | AWS/TPWS | uitgebreid | bel en hoorn met bevestiging binnen 2,7 s; TPWS OSS en TSS |
| IT | SCMT | vereenvoudigd | remcurve na beperkende balise |
| SE | ATC-2 | vereenvoudigd | remcurve |
| PL | SHP | vereenvoudigd | waakzaamheid bij voorsein |
| CZ | LS | vereenvoudigd | codes; kan, net als het echte LS, een stop niet afdwingen |
| HU | EVM | vereenvoudigd | codes |
| ES | ASFA | vereenvoudigd | bevestigen, snelheidsbewaking |

**Seinbeelden en seinen.**

- Seinbeelden zijn landspecifiek: NMBS, NS, H/V, Ks, BAL/KVB-borden, Brits met dubbel geel, OSShD en Italiaans.
- Seinen reageren op bezetting (spoorstroomkring), rijwegen (interlocking), wisselstanden en treinbewegingen.
- **Vereenvoudigd:** seinlogica en timings zijn benaderingen. Er is geen echte rijwegtabel per emplacement. De BAL-blokken zijn het algemene blokmodel van het spel.

## 3. Network Engine 3.0

**Berijdbaar.** Alleen zijsporen uit OSM/Overture met een **echte aansluiting** op het hoofdspoor (vlag `sw` in de routedata) en minstens 60 m lang. Op Oostende–Brussel zijn dat 7 van de 79 sporen.

- De 22.795 decoratieve sporen zonder vastgestelde aansluiting blijven decor.
- **Er worden geen verbindingen verzonnen.**

**Wissels.**

- Omlooptijd 3 s.
- Vergrendeling door bezetting (±25 m) en door een naderende trein (≤ 2 km).
- Openrijden van een verkeerd liggende wissel geeft een noodremming.

**Conflicten.**

- AI-treinen stoppen 60 m vóór een afbuigend liggende wissel, of vóór een voertuig dat het profiel van het hoofdspoor raakt (< 3,6 m van de hartlijn).
- Een trein die volledig in een zijspoor staat, bezet het hoofdspoor niet.

**Rangeren.**

- Max. 40 km/h in een zijspoor.
- Uitrijden achter een dwergsein: vrij als de wissel afbuigend ligt en er geen trein binnen 3 km nadert.
- Stootjuk aan het einde van het spoor.
- Opgestelde wagens op lange zijsporen.
- Koppelen bij ≤ 0,5 m/s en ≤ 1,5 m afstand. De wagens blijven staan waar ze stonden.
- Ontkoppelen alleen in een zijspoor.
- **Kopmaken:** cabinewissel bij stilstand met de rijrichtingschakelaar op 0. Daarna rijdt de trein terug als rangeerbeweging.

**Vereenvoudigd.**

- Het routemodel is één dubbelspoor met stationssporen. Een trein blijft op zijn kant van de lijn; er zijn geen overloopwissels naar het andere hoofdspoor.
- Omleidingen via andere lijnen bestaan daarom niet.

## 4. Cabine en koude start

**Moeilijkheidsgraden.**

| Niveau | Starttoestand |
|---|---|
| Beginner | Trein klaar. Autopiloot toegestaan, geen dodeman, geen beveiligingsgeluiden. |
| Normaal | Trein klaar. |
| Realistisch | Standby: stuurstroom aan, pantograaf neer, hoofdreservoir 7 bar, remproef verplicht. |
| Expert | Volledig koud. Hoofdreservoir 2 bar. Alles handmatig, ook de compressor. |

**Opstartvolgorde:**

1. batterij (1);
2. stuurpost (2), met 6 s zelftest;
3. hulpcompressor (3) als er < 4,5 bar stuurlucht is;
4. pantograaf (P);
5. hoofdschakelaar (O);
6. compressor (5) tot 10 bar (inslag bij 8,5 bar);
7. hoofdleiding wordt automatisch gevuld tot 5 bar;
8. remproef (4): ≥ 1,5 bar daling, dan lossen;
9. rijrichting (V).

Een lege hoofdleiding remt (fail-safe).

**Vulsnelheden (geschat):** compressor 0,045 bar/s, dus 0 → 10 bar in ± 3,7 min.

## 5. Dynamische gebeurtenissen

De gebeurtenissen zijn optioneel (Instellingen → frequentie en moeilijkheid licht/normaal/zwaar):

- defecte AI-trein;
- deurstoring in de eigen trein;
- defecte tractie-eenheid (minder vermogen);
- perronwijziging doordat een spoor gesloten wordt;
- seinstoring;
- tijdelijke snelheidsbeperking;
- slechte adhesie op een stuk spoor;
- bovenleidingstoring (spanningsloze sectie);
- werken;
- perronwijziging;
- vertraging;
- afschaffing;
- ontruiming van de trein bij de volgende halte, zonder slachtoffers.

Niet aanwezig: omleidingen, omdat er geen alternatieve sporen in het model zijn.
