# Verbeterlijst voor RailWorld Europe 10.1

Deze lijst bevat alles wat in 10.0.0-rc.2 bewust **niet** gebouwd of niet afgewerkt is. RC2 voegt geen grote nieuwe
functionaliteit meer toe. Niets op deze lijst is begonnen, tenzij het er uitdrukkelijk bij staat. Volgorde = voorgestelde
prioriteit. De eigenaar beslist.

## A. Testen op echte hardware (hoogste prioriteit)
1. Prestaties en geheugen op echte GPU's meten: Windows (NVIDIA/AMD/Intel), Linux, macOS Apple Silicon, iOS/Safari en Android.
   Alle metingen tot nu toe zijn softwarematige rendering (SwiftShader) of virtuele runner-GPU's.
2. macOS-DMG ondertekenen en notariseren. Daarvoor is een Apple-ontwikkelaarscertificaat van de eigenaar nodig.
   Windows-installatieprogramma ondertekenen (code-signing-certificaat).
3. De vieruurstest herhalen op een desktop met een echte GPU.

## B. Graphics
1. Cascaded shadow maps ook in WebGL2. Nu alleen in WebGPU; de bestaande WebGL2-materialen gebruiken `onBeforeCompile`, dus de
   kans op shaderbreuk moet eerst onderzocht worden.
2. CSM goedkoper maken: kleine objecten niet in de verre cascade. Nu +77 tot +163 tekenaanroepen in Ultra, afhankelijk van de scène.
3. Volumetrische wolken en hoogtemist. Onderzocht, niet gebouwd.
4. Schermruimtereflecties op natte perrons en glas.
5. De rijdraad op afstand als dunne mesh met afnemende dekking, in plaats van uitschakelen na 600 m (RC2-oplossing).

6. **WebGPU-tunnelstart:** bij een start in een tunnel (Bologna Centrale AV, Praha hl.n.) toont WebGPU soms een bijna zwart beeld
   (helderheid ~7 in plaats van ~24). Het wisselt per run; belichting, mist en toonafbeelding waren in beide gevallen gelijk. Oorzaak
   niet gevonden (zie `docs/TESTS-RC2.md` §0). Ondergrondse stations krijgen ook nog geen eigen perronverlichting.

## C. Stations
1. **Brussel-Centraal** als echt ondergronds station onder het Horta-gebouw: overkapte perrons zonder de sporen te verbergen in
   luchtbeelden. Er zijn betrouwbare maten nodig van de perronhal en het gebouw.
2. **Lille Europe** onder de betonnen overkapping, met de torens erboven. Er zijn betrouwbare maten nodig.
3. **Den Haag Centraal, Strasbourg, London St Pancras**: liggen op geen enkele route, en dus kan er niet gebouwd worden zonder nieuwe echte
   routes (bijvoorbeeld Den Haag–Rotterdam of Strasbourg–Offenburg).
4. Frankfurt Hbf: echte stationshal met vijf overkappingen. Nu een betreedbaar kopgebouw met hal en een geschatte overkapping.
   De binnengevel van de 8.0-hal is nog vereenvoudigd.
5. Utrecht Centraal: dak en toren met echte maten.
6. Stationsgebouwen met een eenvoudig zadeldak (29 stations: 27 uit `landmarks90`, Luxembourg, Aachen): dakkapellen, schoorstenen en een
   materiaal per station. De oriëntatiefout is in RC2 opgelost.
7. Living Stations: personeel, loketten met wachtrijen, meer stationsgeluid.

## D. Treinen en cabines
1. Interieurs, deuranimaties, verlichting en stoelnummers voor de modellen die in RC2+ nieuw zijn (HLE 13, HLE 19, FLIRT,
   goederenwagens). Nu alleen het exterieur.
2. AM96: de livreigrens per vlak blijft zichtbaar. Echte UV-textuur.
3. Stuurcabines voor de nieuwe locomotieven.
4. Treinspecifieke geluidsopnames met een licentie die commercieel gebruik toelaat (geen share-alike).

## E. Netwerk en internationale verbindingen
1. **Paris–London**: HS1 en de Kanaaltunnel staan niet in de data. Een nieuw OSM-extract is nodig.
2. Frankfurt–Basel en Zürich–Milano als doorgaande reizen. Nu gaat het om losse routes met kopmaken of een knik.
3. Hamburg–Berlin–München en Zürich–Basel–Duitsland als doorgaande reizen.
4. Figueres–Barcelona en Oderbrug (geen echte verbinding in het extract).
5. Seinen op L50A.
6. Routegrenzen buiten grote stations, zodat ook overgangen op hoge snelheid echt getest worden. Nu 54–58 km/h op de grens.

## F. Taal
1. De 334 uitzonderingen opnieuw beoordelen, vooral stationsbeschrijvingen die nu bij weergave vertaald worden.
2. Native sprekers laten nalezen (FR/DE/EN). Nu zijn de vertalingen niet nagelezen door moedertaalsprekers.

## G. Platform en online
1. Multiplayer: belastingstest met echte spelers en echte netwerken, en pas daarna een capaciteitsclaim. Nu gaat het om lokaal, één proces, 10×8
   gesimuleerde spelers.
2. Publieke multiplayer en de productieserver alleen na toestemming van de eigenaar.
3. Echte betalingen alleen na toestemming van de eigenaar en na een licentiecontrole van alle assets, API's en databronnen.

## H. Prestaties en geheugen
1. Heapgroei over vier uur verder verlagen. Zie het geheugenrapport `docs/MEMORY-RC2.md` voor de gemeten groei.
2. GPU-geheugen in bytes meten in de desktopapp. Browsers geven alleen aantallen.
