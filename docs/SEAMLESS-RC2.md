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
| Paris – Lyon – Montpellier | Lyon Part-Dieu | TGV Duplex | 55 km/h | 60 km/h | **294 km/h** | **geslaagd** (na testfix, zie onder) |

**Waarom niet 160–300 km/h óp de grens.** Alle routegrenzen liggen in grote stations. De Speed Engine begrenst de snelheid daar
(60 km/h binnen 520 m van een groot station), net als in werkelijkheid. Een echte trein die zich aan de lijnsnelheid houdt, kan dus
niet met 160–300 km/h over deze grenzen. Die grenzen zijn **niet** verhoogd om de test te laten slagen. Wat wel getest is:

- de overgang zelf met een echte trein op de toegestane snelheid (tabel hierboven), en
- het streamen van de wereld bij hoge snelheid: `seamcross100` (vrije camera met 300 km/h speltijd over de grens Brussel-Zuid) en de
  duurtest `soak4h_rc2` (TGV Duplex op de LGV Sud-Est: gemeten **284 km/h**, wereld geladen, geen fouten).

**Paris – Montpellier.** De eerste twee rondes faalden: de trein vertrok nooit (0 km/h gedurende 15 en 50 minuten). Oorzaak lag
**in de test**, niet in de game: de test haalt de haltes tussen start en grens uit de rit met `s > start + 50 m`. In Mâcon-Loché TGV
ligt de stoppositie van de trein 142 m voorbij het stationspunt, waardoor ook de **huidige vertrekhalte** verwijderd werd; de rit had
daarna geen haltes meer en eindigde meteen (`state: ended → gone`). Fix: de huidige halte wordt nooit verwijderd. De slaagcriteria zijn
niet veranderd. Daarna: start 63 km voor de grens, **294 km/h** op de LGV, 55 km/h op de grens, geen sprong, geen laadscherm, geen
fouten (budget `SEAM_MAX_S=3000`, gebruikt: ± 10 minuten). Screenshot: `docs/screenshots-rc2/seamdrive_paris-montpellier_webgl2.png`.

**Resultaat WebGL2: 7 van 7 reizen geslaagd.**

### 1b. Dezelfde 7 reizen in WebGPU (`seamdrive_rc2.cjs … webgpu`, `?gpuOffscreen`)

Zelfde test en zelfde criteria als hierboven, renderer WebGPU (SwiftShader-adapter). De beelden zijn gemaakt met `renderer.capture()`
(uitlezen van het offscreen render target) en tonen de **3D-wereld zelf** (sporen, bovenleiding, gebouwen, trein); een gewone
paginascreenshot zou in deze modus alleen de HUD tonen en bewijst dan niets (zie `docs/GRAPHICS-RC2.md`). Ik heb elk van de 7 beelden
bekeken: overal is de scène zichtbaar onder de HUD.

| Reis | Grens | Trein | v op de grens | lijnsnelheid daar | vmax aanloop | heap max | Resultaat | Beeld |
|---|---|---|---|---|---|---|---|---|
| Oostende – Brussel – Köln – Frankfurt | Brussel-Zuid | ice406 | 58 km/h | 60 km/h | 159 km/h | 1932 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_oostende-frankfurt_webgpu.png) |
| Amsterdam – Rotterdam – Antwerpen – Brussel | Rotterdam Centraal | ns_icng | 54 km/h | 60 km/h | 134 km/h | 928 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_amsterdam-brussel_webgpu.png) |
| Amsterdam – Arnhem – Oberhausen – Köln | Arnhem Centraal | ice406 | 54 km/h | 60 km/h | 136 km/h | 752 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_amsterdam-koeln_webgpu.png) |
| München – Salzburg – Wien | Salzburg Hauptbahnhof | obb_railjet | 57 km/h | 60 km/h | 159 km/h | 702 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_muenchen-wien_webgpu.png) |
| Berlin – Dresden – Praha | Dresden Hbf | ec | 57 km/h | 60 km/h | 135 km/h | 635 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_berlin-praha_webgpu.png) |
| Paris – Lyon – Montpellier | Lyon Part-Dieu | tgv_duplex | 55 km/h | 60 km/h | 294 km/h | 777 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_paris-montpellier_webgpu.png) |
| Frankfurt – Nürnberg – München | Nürnberg Hauptbahnhof | ice3 | 57 km/h | 60 km/h | 176 km/h | 843 MB | **geslaagd** | [beeld](screenshots-rc2/seamdrive_frankfurt-muenchen_webgpu.png) |

**Resultaat WebGPU: 7 van 7 reizen geslaagd.** Ruwe data: `docs/tests-rc2/seamdrive_rc2_webgpu.json`. Wat dit niet bewijst: de
presentatie op een echt canvas met een echte GPU, en snelheid (SwiftShader).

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
