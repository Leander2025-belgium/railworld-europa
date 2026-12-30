# Tijdelijke testversie 10.2 op je eigen MacBook en iPhone

Met deze procedure test je 10.2 op echte hardware. Je bestaande installatie (ook die op je server) wordt daarbij **niet** vervangen en **niet** gewijzigd. De testversie draait alleen op je MacBook, en alleen zolang jij het venster openlaat. Na 8 uur stopt ze vanzelf.

## Waarom dit je productie-installatie niet raakt

- De testversie draait op je Mac, op een **eigen poort** (standaard 8102). Je server, Docker-containers, Cloudflare, Tailscale en Caddy worden niet aangesproken.
- Browsers bewaren instellingen, opgeslagen ritten, carrière en offlinebestanden **per adres** (schema + host + poort). De testversie heeft een ander adres dan je productie-installatie. Ze leest en overschrijft daardoor geen gegevens van de productie-installatie, ook niet in Safari of in een app op het beginscherm.
- Bij elke start maakt de server een **nieuwe, willekeurige toegangssleutel**. Zonder die sleutel krijgt een bezoeker alleen "401". De sleutel staat in geen enkel bestand. Na het eerste bezoek zit hij in een cookie die scripts niet kunnen lezen, niet in de adresbalk.
- Control Center, importtaken en serverstatus zijn in de testversie **uitgeschakeld**. Alleen het spel en de alleen-lezen API (`/api/v1`) zijn bereikbaar.

## A. Alleen op de MacBook (5 minuten)

1. Pak `RAILWORLD-EUROPE-10.2.0-FULL.zip` uit in een **nieuwe** map, bijvoorbeeld `~/RailWorld-test-10.2`. Gebruik dus niet de map van je gewone installatie.
2. Open Terminal in die map. Node.js 18 of nieuwer is nodig (zie `INSTALL-macOS.md`).
3. Start de testversie:
   ```
   node tools/testbuild/serve-test.mjs
   ```
4. Open de getoonde link `http://localhost:8102/?k=…` in Safari of Chrome. Een adres op `localhost` geldt in browsers als beveiligd. Service worker en WebGPU werken hier dus zonder certificaat.
5. Hoofdmenu → **Benchmark** → **Snelle benchmark (±1 min)** of **Uitgebreide benchmark (±12 min)**. Download daarna het rapport (JSON).
6. Klaar? Druk in Terminal op Ctrl+C.

## B. Ook op de iPhone of iPad (via je eigen wifi)

Safari geeft service worker, installatie als app en WebGPU alleen aan **HTTPS**-pagina's. Daarom maak je één keer een lokaal certificaat op je Mac. Dat certificaat geldt alleen voor jouw toestellen en verlaat je Mac niet.

1. Installeer op de Mac `mkcert` (bijvoorbeeld `brew install mkcert`). Voer daarna één keer `mkcert -install` uit.
2. Zoek het wifi-adres van je Mac: Systeeminstellingen → Wi-Fi → Details, bijvoorbeeld `192.168.1.20`.
3. Maak in de testmap een certificaat voor dat adres:
   ```
   mkcert -cert-file test-cert.pem -key-file test-key.pem 192.168.1.20 localhost
   ```
4. Zet het basiscertificaat van mkcert op de iPhone:
   - Het bestand staat in de map die `mkcert -CAROOT` toont, en heet `rootCA.pem`.
   - Stuur het met AirDrop naar de iPhone.
   - Installeer het via Instellingen → Algemeen → VPN en apparaatbeheer.
   - Zet daarna Instellingen → Algemeen → Info → Certificaatvertrouwen aan voor dit certificaat.
5. Start de testversie voor het wifinetwerk:
   ```
   node tools/testbuild/serve-test.mjs --lan --cert test-cert.pem --key test-key.pem
   ```
6. Open op de iPhone de getoonde link `https://192.168.1.20:8102/?k=…`, in hetzelfde wifinetwerk. Wil je de app-ervaring testen? Kies dan Deel → **Zet op beginscherm**. Die webapp hoort bij het testadres en staat los van een eventuele productie-app.
7. Voer de benchmark uit zoals bij A. Je vindt de JSON-rapporten in Bestanden → Downloads.
8. Klaar? Druk op de Mac op Ctrl+C.

Wil je het certificaat later weer verwijderen?
- Op de iPhone: Instellingen → Algemeen → VPN en apparaatbeheer → profiel verwijderen.
- Op de Mac: `mkcert -uninstall`.

## Als app op het beginscherm (optioneel)

Vanaf 10.2 is de game installeerbaar als webapp (`manifest.webmanifest`, eigen icoon, volledig scherm, draaien toegestaan).
- iPhone/iPad (Safari): deelknop → *Zet op beginscherm*. De app start daarna zonder adresbalk; de bediening blijft binnen de
  veilige zones (notch, afgeronde hoeken, thuisbalk).
- Mac (Safari 17+): *Archief → Voeg toe aan Dock*; Chrome/Edge: installatie-icoon in de adresbalk.

Een op deze manier geïnstalleerde testversie hoort bij het adres van de testserver (eigen poort): ze deelt geen opslag, saves of
instellingen met je productie-installatie en verdwijnt niet als je de productie bijwerkt. Verwijder het icoon gewoon als je klaar bent.
Let op: een app-icoon kan alleen opstarten zolang de testserver draait en de sleutel (cookie) geldig is.

## Opties

| Optie | Betekenis |
|---|---|
| `--port 8102` | Andere poort, als 8102 al in gebruik is |
| `--hours 8` | Na hoeveel uur de testversie vanzelf stopt (maximaal 72) |
| `--lan` | Ook bereikbaar vanaf andere toestellen in je wifinetwerk. Werkt alleen samen met `--cert` en `--key`. Zonder certificaat weigert de server te starten. |

## Wat de testversie niet doet

- Ze installeert niets op je server en wijzigt geen netwerk- of proxyconfiguratie.
- Ze neemt geen gegevens over uit je productie-installatie. Speel je in de testversie, dan begin je met een lege carrière en standaardinstellingen.
- Ze is niet bedoeld om open te zetten op internet. Gebruik ze alleen in je eigen netwerk.
