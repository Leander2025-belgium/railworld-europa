# Seamless World 3.0 (10.0.0-rc.2)

## Wat getest is

### 1. Echte trein over een routegrens (`tests/e2e/seamdrive_rc2.cjs`)

Machinistmodus, echte trein van de reis, autopiloot (houdt zich aan seinen en lijnsnelheid), tijdversnelling ×6,
achtervolgcamera. Start ± 9 km vóór de vroegere routegrens; tussenstops tot 3 km na de grens worden overgeslagen, zodat de trein
op lijnsnelheid over de grens rijdt. Elke seconde: positie, snelheid, route-id, of het nog dezelfde game en hetzelfde treinobject is,
lijnsnelheid, of de wereld rond de trein geladen is, laadaanroepen, noodrem, JS-heap.

Controles: grens gepasseerd · snelheid op de grens ≥ 80 % van de lijnsnelheid op die plaats · zelfde route en trein (geen nieuwe
trein, geen nieuwe game) · geen positiesprong · geen laadscherm (0 laadaanroepen na de start) · wereld geladen · geen noodrem ·
geen JS-fouten. WebGL2, SwiftShader.

| Reis | Grens | Trein | v op de grens | lijnsnelheid daar | vmax aanloop | Resultaat |
|---|---|---|---|---|---|---|
| Oostende – Brussel – Köln – Frankfurt | Brussel-Zuid | ICE (406) | 58 km/h | 60 km/h | 159 km/h | **geslaagd** (8/8) |
| Amsterdam – Rotterdam – Antwerpen – Brussel | Rotterdam C | NS ICNG | 54 km/h | 60 km/h | 134 km/h | **geslaagd** |
| Amsterdam – Arnhem – Oberhausen – Köln | Arnhem C | ICE (406) | 54 km/h | 60 km/h | 136 km/h | **geslaagd** |
| München – Salzburg – Wien | Salzburg Hbf | ÖBB Railjet | 57 km/h | 60 km/h | 159 km/h | **geslaagd** |
| Berlin – Dresden – Praha | Dresden Hbf | EC | 57 km/h | 60 km/h | 135 km/h | **geslaagd** |
| Frankfurt – Nürnberg – München | Nürnberg Hbf | ICE 3 | 57 km/h | 60 km/h | 176 km/h | **geslaagd** |
| Paris – Lyon – Montpellier | Lyon Part-Dieu | TGV Duplex | — | — | — | **niet geslaagd** in de eerste ronde (zie onder) |

**Waarom niet 160–300 km/h óp de grens.** Alle routegrenzen liggen in grote stations. De Speed Engine begrenst de snelheid daar
(60 km/h binnen 520 m van een groot station), net als in werkelijkheid. Een echte trein die zich aan de lijnsnelheid houdt, kan dus
niet met 160–300 km/h over deze grenzen. Die grenzen zijn **niet** verhoogd om de test te laten slagen. Wat wel getest is:

- de overgang zelf met een echte trein op de toegestane snelheid (tabel hierboven), en
- het streamen van de wereld bij hoge snelheid: `seamcross100` (vrije camera met 300 km/h speltijd over de grens Brussel-Zuid) en de
  duurtest `soak4h_rc2` (TGV Duplex op de LGV Sud-Est: gemeten **284 km/h**, wereld geladen, geen fouten).

**Paris – Montpellier.** Op de LGV ligt het dichtstbijzijnde station vóór Lyon 63 km van de grens (in plaats van ± 9 km). In het
tijdsbudget van 15 minuten (SwiftShader: speltijd loopt ± 0,5× echte tijd) kwam de trein niet tot vertrek en grens. Het budget is nu
instelbaar (`SEAM_MAX_S`); de herhaling met 50 minuten staat in `docs/tests-rc2/`. Er is niets aan de reis of de snelheden veranderd.

### 2. Vrije camera met 300 km/h over de grens (`tests/e2e/seamcross100.cjs`)

RC1 en RC2 op dezelfde manier gemeten (zie `docs/MEMORY-RC2.md` voor het geheugen): beide renderers geslaagd, geen sprong, geen
laadscherm, één canvas, wereld rond de camera in elk frame geladen.

### 3. Treintoestand behouden

Bij elke overgang blijft het **zelfde JavaScript-treinobject** actief (`sameRouteAndTrain`): snelheid, rem- en tractiestand,
treinbeveiliging, deuren en reizigers worden niet opnieuw opgebouwd. Er wordt geen nieuwe game gestart en er verschijnen geen
dubbele objecten (één canvas, aantal chunks begrensd).

## Testroutes uit de opdracht

| Gevraagd | Status |
|---|---|
| Oostende – Brussel – Köln – Frankfurt | getest, geslaagd |
| Köln – Frankfurt – München | Frankfurt – Nürnberg – München getest en geslaagd; Köln – Frankfurt is één route (geen grens) |
| Amsterdam – Brussel – Paris | Amsterdam – Brussel getest en geslaagd; Brussel – Paris heeft geen doorgaande reis (kopmaken in Lille-Europe, zie NETWORK-RC2.md) |
| Hamburg – Berlin – München | geen samengestelde reis in de data (Hamburg–Berlin en Berlin–Leipzig bestaan, de aansluiting naar München niet als doorgaande reis); niet getest |
| Paris – Strasbourg | **niet mogelijk**: geen route Paris – Strasbourg |
| Zürich – Basel – DE | Basel – Zürich en Karlsruhe – Basel bestaan als routes, geen doorgaande reis (Basel SBB ↔ Basel Bad Bf is een aparte verbindingsroute); niet getest |

Alles met SwiftShader (softwarerendering), geen hardwaremeting.
