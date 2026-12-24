# RailWorld Europe 10.0 — Seamless World Engine

## Wat het doet
Bij een doorgaande dienst die over meerdere routes loopt (Continuous Journey, bv. ICE Köln → Frankfurt → München)
wordt het volgende deel **tijdens de rit op de achtergrond** opgebouwd, op een verborgen tweede canvas met een eigen
renderer en wereld. Zodra het volgende deel klaar is en de overgang plaatsvindt (bij de halte aan het einde van het deel),
wordt de actuele toestand overgedragen en het canvas gewisseld, **zonder laadscherm en zonder terug naar het menu**.

Overgedragen: trein en treinnummer, bestemming, fysica-/energietoestand, kilometerteller, reizigers (incl. bestemmingen),
rapport, vertraging (ook als die na het voorbereiden nog veranderde), speeltijd (loopt niet terug: het verkeer van het
nieuwe deel wordt meegestapt), weer (type, natheid, sneeuwdek, rijp, bladfilm), instellingen en beveiligingssystemen
(opnieuw geïnstalleerd voor de nieuwe route, zoals bij de gewone overgang).

- Moment van voorbereiden: zodra de (vertraagde) aankomst aan het einde van het deel binnen 420 s speeltijd ligt
  (`src/gameplay/seamless.js`), zodat er niet de hele rit een tweede wereld in het geheugen staat.
- Nooit meer dan één achtergrondwereld. Mislukt het voorbereiden, dan valt de overgang terug op de bestaande route met
  laadscherm (9.7.1 Continuous Journey 2.0). Is het voorbereiden nog bezig bij de overgang, dan wordt kort gewacht
  (melding, geen laadscherm).
- Uitschakelen: `settings.seamless = false`.
- Alleen in de machinistenmodus (andere modi gebruiken de bestaande overgang).

## Gemeten (SwiftShader, headless — geen hardwaremeting)
`tests/e2e/seamless100.cjs`, ICE Köln–Frankfurt–München, profiel laag, WebGL2:
- voorbereiden op de achtergrond: ca. 32–40 s, terwijl de rit doorliep en bleef renderen;
- de wissel zelf: 25–72 ms; 0 aanroepen van het laadscherm, laadscherm nooit zichtbaar, één canvas na de wissel;
- toestand gelijk (km, energie, reizigers, rapport, vertraging, speeltijd, weer).

## Beperkingen (eerlijk)
- Dit is een **naadloze wissel tussen routes**, geen doorlopende wereld: de wereld van het volgende deel begint op het
  vertrekstation van dat deel. De wissel gebeurt bij de halte waar het deel eindigt (zoals bij de bestaande overgang),
  niet al rijdend op volle snelheid over een routegrens.
- Tijdens het voorbereiden draaien twee renderers tegelijk: op zwakke toestellen kan dat even frames kosten en meer
  geheugen vragen. Op echte hardware (MacBook Air, HP ProBook) is dit nog niet gemeten.
- Routes zonder doorgaande dienst (los kiezen in het menu) gebruiken nog steeds een laadscherm.
