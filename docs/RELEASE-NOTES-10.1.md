## RailWorld Europe 10.1 — Connected Realism

Stabiele release 10.1.0 (`main`, tag `v10.1.0`). Wat er nieuw is: `CHANGELOG.md`. Status per onderdeel: `STATUS-10.1.md`.
Testresultaten: `TESTREPORT-10.1.md`. Eigen Docker-server bijwerken van 10.0.2: `UPDATE-10.1.md`.

**Belangrijkste punten**
- Kanaaltunnel en High Speed 1 (London St Pancras – Calais-Fréthun – Lille-Europe) en doorgaande Eurostar-reizen naar
  Brussel, Paris en Amsterdam; 160 km/h in de tunnel.
- WebGPU: geen zwarte beelden meer bij een start in een tunnel; eerste beeld na het laadscherm volledig gerenderd.
- Train Experience 7.0, plafondverlichting op het onderste dek van de TGV Duplex.
- Live Data ook reproduceerbaar te testen (vaste testklok); vertrekbord 's nachts zonder treinen toont een melding.
- Opgelost in de eindcontrole: multiplayer (stilstaande medespeler onzichtbaar); macOS-app krijgt geen Linux-update meer
  aangeboden.
- Alle opstartfixes en de Nginx-aanpassing (`rw_play 1024`) uit 10.0.2 zijn behouden. De serverkant is ongewijzigd sinds
  10.0.2: geen databasemigratie.

**Getest:** 185/185 routes in WebGL2 en WebGPU, 795 unit- en integratietests, starttests van de installers op GitHub-runners
(Windows, Linux, macOS).

**Bekende beperkingen**
- Niet getest op echte GPU's, een echte Mac, iPhone of Safari. De grafische tests draaiden met softwarematige rendering
  (SwiftShader); dit zijn geen hardwarebenchmarks.
- De installers zijn **niet ondertekend** (Windows SmartScreen en macOS Gatekeeper waarschuwen). De macOS-app is gebouwd en
  gestart op een macOS-runner van GitHub, niet op een echte Mac. Automatisch bijwerken werkt op macOS nog niet.
- WebGPU-tunnelmatrix 28/30: bij Bologna–Firenze 20:30, regen, profiel Ultra is WebGPU iets donkerder dan de testgrens.
- Geheugendoel (≥ 15 % minder piek) niet gehaald: −10 % (WebGL2) en −4 % (WebGPU).
- Ontbrekende doorgaande reizen: Paris–Brussel–Amsterdam, Paris–Brussel–Köln, London–Marne-la-Vallée/Alpen.
- Pantograafposities van een aantal treinen niet opgelost.
- Overgangen tussen trajecten zijn alleen getest bij de snelheden die in die stations gelden (60 km/h).
- Multiplayer alleen lokaal getest, niet publiek geactiveerd. Winkel: echte bestellingen blijven uit.
- Een publieke GitHub-release is geen beveiligde betaalde download.

**Herstelversies:** 10.0.2 (branch `hotfix-10.0.2`, commit d8b451c) en 9.8 (commit 5c76659).
