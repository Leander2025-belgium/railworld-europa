# Hardwaretest 10.2: benchmarkpakket voor echte toestellen (MacBook, iPhone, pc)

RailWorld Europe 10.2 is in de ontwikkelomgeving **niet op echte grafische hardware getest**. Die omgeving heeft alleen SwiftShader, dus softwarerendering op de processor. De cijfers in `docs/tests-10.2/` vergelijken 10.1 en 10.2 op dezelfde machine. Ze zeggen **niets** over de snelheid op een echt toestel.

Of 10.2 op jouw MacBook of iPhone echt sneller is, blijkt alleen uit deze procedure. Voer ze uit met **beide** versies op **hetzelfde** toestel.

## 1. Wat de standaardbenchmark meet

Je start de test via **Hoofdmenu → Benchmark** (ook op smartphone en tablet, F8 is niet nodig), via Instellingen → **⏱ Standaardbenchmark 10.2**, of via het Performance Control Center (F8) → **Standaardbenchmark**. In het hoofdmenu kies je:

- **Snelle benchmark (±1 min)**: huidig profiel, huidige renderer, 45 s camerarit en 12 camerawissels. Handig om snel te zien hoe een instelling uitpakt.
- **Uitgebreide benchmark (±12 min)**: de standaardbenchmark 10.2 hieronder. Gebruik deze voor vergelijkingen tussen versies en toestellen.

Elk rapport bevat per meting ook de **laadtijd** (en de laadfasen), de **renderresolutie** tegenover de schermpixels (CSS-pixels × pixeldichtheid) en de **grafische instellingen** waarmee gemeten werd. Je kunt het als JSON downloaden.

Wil je 10.2 testen zonder je bestaande installatie te vervangen? Volg dan `docs/TESTVERSIE-10.2.md`. Daarin staat hoe je een tijdelijke, met een sleutel beveiligde testversie draait op je MacBook, en via je eigen wifi ook op je iPhone.

De standaardbenchmark bestaat uit:

- **Vaste camerarit** over Keulen–Frankfurt. Route, camerastanden, snelheid, tijdstip en weer zijn dezelfde als bij de prestatietest van 10.1. Daardoor kun je beide versies vergelijken.
- **Profielen** `m4battery`, `m4balanced` en `m4quality`. Die bestaan in 10.1 en in 10.2.
- **Beide renderers** (WebGPU en WebGL2) als het toestel WebGPU heeft. Anders alleen WebGL2.
- **Per meting**: gemiddelde FPS, 1%-low, frametijd p50/p95/p99, CPU-tijd per beeld, draw calls, driehoeken en JS-heap. Dit zijn alleen waarden die de browser betrouwbaar kan meten. GPU-tijd, temperatuur en stroomverbruik kan een webpagina niet uitlezen. Die worden niet geschat.
- **30 camerawissels per meting (alleen 10.2)**. Per wissel wordt het traagste beeld in de 15 beelden erna geregistreerd. Zo zie je of een wissel een hapering geeft.

Tijdens de test staan dynamische resolutie, adaptieve kwaliteit, FPS-limiet en energiebesparing uit. Na de test komen je eigen instellingen terug.

## 2. Procedure (door de eigenaar uit te voeren)

Per toestel:

1. Sluit andere zware programma's. Laat een laptop aan de netstroom hangen. Laat een telefoon afkoelen en zet de energiebesparingsmodus uit. Laat de helderheid op een vaste stand.
2. Noteer het toestel: model, chip, RAM, besturingssysteem, browser met versie of desktopapp, schermresolutie en verversingsfrequentie.
3. **10.1.0**: start de 10.1-versie. Kies Instellingen → Prestatietest → **"⚖ WebGPU vs WebGL2 vergelijken"**. Download daarna het JSON-rapport.
4. **10.2.0**: start de 10.2-versie. Kies Instellingen → **"⏱ Standaardbenchmark 10.2"** (ongeveer 12 minuten). Download daarna het JSON-rapport.
5. Herhaal stap 3 en 4 nog één keer, in de volgorde 10.2 en dan 10.1. Zo vallen opwarming en thermische afknijping niet steeds op dezelfde versie.
6. Optioneel: gebruik het scenario "Station Gent-Sint-Pieters (spits)" in beide versies.
7. Optioneel, alleen 10.2: rij 10 minuten en druk dan op F8 → **Exporteren (JSON)**. Je krijgt dan frametijden, haperingen na acties, laadtijden per fase, geheugen en netwerk.

Op een iPhone of iPad worden de JSON-bestanden in Bestanden → Downloads bewaard. Gebruik Safari, of de webapp die aan het beginscherm is toegevoegd.

## 3. Vergelijkingsrapport maken

```
node tools/bench/compare102.mjs 10.1=mac-101-a.json 10.1=mac-101-b.json 10.2=mac-102-a.json 10.2=mac-102-b.json --out docs/HARDWARE-COMPARE-10.2.md
```

- Metingen worden alleen vergeleken als GPU, renderer, profiel, scenario en schermgrootte gelijk zijn. Een rij zonder tegenhanger toont `–`.
- Herhalingen worden gemiddeld. De kolom `n` toont hoeveel metingen per versie meetellen.
- Software- en virtuele GPU's krijgen een eigen tabel met de vermelding "geen hardwaretest". Een terugval naar een andere renderer telt niet mee.
- Het rapport voor één versie blijft beschikbaar: `node tools/bench/report101.mjs …` (zie `docs/HARDWARE-TEST-10.1.md`).

## 4. Huidige stand

| Toestel | Klasse | Status |
|---|---|---|
| Ontwikkelcontainer (SwiftShader) | software | Alleen gemeten om de werking te controleren. Dit is geen hardwaretest. |
| MacBook van de eigenaar | hardware | **Niet getest.** Wacht op de procedure hierboven. |
| iPhone van de eigenaar | hardware | **Niet getest.** Wacht op de procedure hierboven. |
