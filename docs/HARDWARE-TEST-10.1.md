# Hardwaretest 10.1 – procedure en automatisch rapport

RailWorld Europe 10.1 is in deze ontwikkelomgeving **niet op echte grafische hardware getest**. Hier is alleen softwarerendering beschikbaar (SwiftShader). Die metingen staan apart in `docs/HARDWARE-BENCH-10.1.md` en zijn **geen hardwaretest**.

## 1. Soort rendering wordt automatisch herkend

De ingebouwde prestatietest (Instellingen → Prestatietest) leest de naam van de adapter of renderer. `classifyGpu` in `src/core/benchmark.js` deelt die in:

| Klasse | Herkend aan | Telt als hardwaremeting |
|---|---|---|
| echte GPU | elke andere adapternaam (NVIDIA, AMD, Intel, Apple M…, Adreno, Mali …) | ja |
| virtuele GPU | VMware SVGA, VirtualBox, Parallels, virgl/virtio, QEMU, Hyper-V, Apple Paravirtual | nee |
| softwarerendering | SwiftShader, llvmpipe, lavapipe, WARP / Microsoft Basic Render Driver | nee |
| onbekend | lege of verborgen adapternaam | nee (handmatig noteren) |

- Bij software of een virtuele GPU toont het spel een rode waarschuwing boven de resultaten.
- Het JSON-rapport bevat `hwClass` per meting.

## 2. Procedure per apparaat (door een mens uit te voeren)

1. Installeer de 10.1-build voor het platform (EXE / AppImage / DEB / DMG of de webversie). Sluit andere zware programma's. Laptops op netstroom.
2. Noteer het apparaat (model, CPU, GPU, RAM, besturingssysteem, browser of desktopversie, schermresolutie en verversingsfrequentie).
3. Instellingen → **Prestatietest** → "Vergelijk WebGPU en WebGL2". Wacht tot het einde. De test duurt ongeveer 5 minuten.
4. Klik **Rapport downloaden (JSON)** en, als je wilt, **Frametijden (CSV)**.
5. Optioneel: herhaal de test met het scenario "Station Gent-Sint-Pieters (spits)".
6. Rij voor de tunnelcontrole Bologna–Firenze en Praha–České Budějovice in beide renderers door een tunnel. Controleer op zwart beeld, flikkeren en de helderheid bij het tunnelbegin. Neem een schermafbeelding.
7. Voor geheugen: laat een rit van minimaal 1 uur lopen met het diagnosevenster open (F3). Noteer heap en draw calls aan het begin en het einde.

## 3. Rapport maken

```
node tools/bench/report101.mjs rapport-pc1.json rapport-mac.json rapport-laptop.json --out docs/HARDWARE-BENCH-10.1.md
```

- Het rapport groepeert de metingen per klasse. Alleen de groep **echte GPU** zijn hardwaremetingen.
- Ontbrekende waarden blijven `–`. Er wordt niets geschat of aangevuld.

## 4. Huidige stand

| Apparaat | Klasse | Status |
|---|---|---|
| Ontwikkelcontainer (SwiftShader, 1280×720) | software | gemeten (alleen werking): `docs/tests-10.1/bench-swiftshader-london-lille.json` |
| Echte pc / Mac / laptop / telefoon | hardware | **niet getest**: geen toegang tot echte hardware vanuit deze omgeving |
