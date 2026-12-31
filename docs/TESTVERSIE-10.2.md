# Tijdelijke testversie 10.2 op je MacBook, iPhone en Wheaterflow-server (naast productie)

Met deze procedure test je 10.2 op echte hardware. Je bestaande installatie (ook die op je server) wordt daarbij **niet** vervangen en **niet** gewijzigd. De testversie draait op je MacBook (A/B) of, met deel C, in een aparte map op je server naast de productie, en alleen zolang jij ze laat draaien. Na 8 uur stopt ze vanzelf.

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

## C. Op je Wheaterflow-server, naast de productieversie

Hiermee draait 10.2 op je server, terwijl de productie-installatie (standaard Docker-dienst `web` op `127.0.0.1:8094`) gewoon blijft draaien. Je **voert alles zelf uit**. Ik voer niets uit op je server.

**Wat deze werkwijze wel en niet doet**

| | |
|---|---|
| Nieuwe map | `~/railworld-test-10.2` in je eigen thuismap. De productiemap wordt niet gelezen of beschreven. |
| Eigen poort | `8102`. Niet `8094` en geen andere poort van een bestaande dienst. |
| Netwerk | Alleen `127.0.0.1` (bereik via SSH-tunnel) of alleen je bestaande Tailscale-adres. Er is geen publieke poort. `--bind` weigert publieke IP-adressen. |
| Niet aangeraakt | Caddy, Cloudflare, Tailscale-instellingen, firewall, de compose-bestanden van productie, bestaande containers en databases: allemaal ongewijzigd. Ook OVFlow, CameraFlow, BookNest, Stayora en je AI-diensten blijven ongemoeid. |
| Gegevens | De testserver schrijft niets naar schijf. Importtaken, Control Center en serverstatus zijn dicht. Accounts, saves en betalingen van productie worden niet gebruikt. In de browser heeft de testversie een ander adres (andere poort), dus ook andere opslag: productie-saves blijven onaangeroerd. |
| Toegang | Bij elke start komt er een nieuwe, willekeurige sleutel van 128 bit. Die staat in geen enkel bestand. Zonder sleutel krijg je "401". Na 8 uur stopt de server vanzelf (`--hours`, maximaal 72). |

### C1. Uitpakken in een aparte map (één keer)

GitHub accepteert geen bestanden groter dan 2 GiB. Daarom staat het volledige ZIP in de conceptrelease in delen:
- `RAILWORLD-EUROPE-10.2.0-FULL.zip.part00`, `.part01`, enzovoort;
- `RAILWORLD-EUROPE-10.2.0-FULL.zip.sha256`, de controlesom van het samengevoegde ZIP.

Download die bestanden op je Mac en kopieer ze naar de server:

```
scp RAILWORLD-EUROPE-10.2.0-FULL.zip.part?? RAILWORLD-EUROPE-10.2.0-FULL.zip.sha256 <jij>@<server>:~/
```

Voeg ze op de server samen, controleer ze en pak ze uit in een **nieuwe** map:

```
cd ~ && cat RAILWORLD-EUROPE-10.2.0-FULL.zip.part?? > RAILWORLD-EUROPE-10.2.0-FULL.zip
sha256sum -c RAILWORLD-EUROPE-10.2.0-FULL.zip.sha256          # moet "OK" tonen
mkdir -p ~/railworld-test-10.2 && cd ~/railworld-test-10.2
unzip -q ~/RAILWORLD-EUROPE-10.2.0-FULL.zip
cd RAILWORLD-EUROPE-10.2.0 && sha256sum -c --quiet MANIFEST-SHA256.txt && node tools/version-sync.mjs --check   # geen uitvoer of fout = in orde
```

Staat Node.js (18 of nieuwer) niet op de server? Gebruik dan variant C2-Docker hieronder. Daarvoor installeer je niets op de host.

### C2. Is poort 8102 vrij? (alleen lezen)

```
ss -ltn | grep -E ':8102\b' || echo "8102 is vrij"
```

Is de poort bezet? Kies dan een andere vrije poort met `--port 8112` en gebruik die overal hieronder.

### C3a. Starten, alleen voor de Mac (SSH-tunnel, zonder certificaat)

Op de server, in een `tmux`- of `screen`-sessie, zodat de testversie blijft draaien als je ssh sluit:

```
cd ~/railworld-test-10.2/RAILWORLD-EUROPE-10.2.0
node tools/testbuild/serve-test.mjs --port 8102 --hours 8
```

**Of C2-Docker** (zonder Node op de host): een tijdelijke, losse container. Kenmerken:
- alleen-lezen;
- zonder rechten;
- verdwijnt bij stoppen (`--rm`).

Hij gebruikt geen bestaand compose-bestand, netwerk of volume.

```
docker run --rm -it --name rw-test-102 --network host --read-only --cap-drop ALL --security-opt no-new-privileges \
  --user "$(id -u):$(id -g)" -v ~/railworld-test-10.2/RAILWORLD-EUROPE-10.2.0:/app:ro -w /app node:22-alpine \
  node tools/testbuild/serve-test.mjs --port 8102 --hours 8
```

Een paar toelichtingen:
- `--network host` is hier nodig omdat de server alleen aan `127.0.0.1` van de host bindt. Er wordt dus niets naar buiten opengezet.
- Gebruik geen `-p`-poortkoppeling en geen Docker-socket.
- `docker run` maakt alleen deze ene container. Bestaande containers worden niet herstart.

Open daarna **op je Mac** een tunnel en laat dat venster open:

```
ssh -N -L 8102:127.0.0.1:8102 <jij>@<server>
```

Open de link die de server toonde in Safari of Chrome op de Mac: `http://localhost:8102/?k=…`. Voor de browser is dit `localhost`, dus een beveiligde context. Service worker en WebGPU werken. Voer dan de benchmark uit zoals bij A.

### C3b. Ook voor de iPhone, via je bestaande Tailscale (HTTPS)

Je wijzigt niets aan Tailscale. De testserver luistert alleen op het Tailscale-adres van de server. Daardoor bereiken alleen toestellen in je eigen tailnet hem.

1. Zoek het Tailscale-adres op. Dit is een opdracht die alleen leest:
   ```
   tailscale ip -4
   ```
   Je krijgt iets als `100.101.102.103`.
2. Maak **op je Mac** met mkcert een certificaat voor dat adres. Volg stap B1 en B4 voor `mkcert -install` en het basiscertificaat op de iPhone.
   ```
   mkcert -cert-file test-cert.pem -key-file test-key.pem 100.101.102.103
   ```
3. Kopieer het certificaat naar de testmap:
   ```
   scp test-cert.pem test-key.pem <jij>@<server>:~/railworld-test-10.2/
   ```
   De sleutel `test-key.pem` hoort alleen bij deze test. Zet hem nooit in een repository, en verwijder hem na de test.
4. Start op de server. Gebruik de Docker-variant als er geen Node op de host staat: voeg dan `-v ~/railworld-test-10.2:/cert:ro` toe en gebruik `/cert/…` als paden.
   ```
   cd ~/railworld-test-10.2/RAILWORLD-EUROPE-10.2.0
   node tools/testbuild/serve-test.mjs --bind 100.101.102.103 --port 8102 --cert ../test-cert.pem --key ../test-key.pem --hours 8
   ```
5. Op de iPhone, met Tailscale aan: open `https://100.101.102.103:8102/?k=…`. Kies daarna in de game Benchmark → *Uitgebreide benchmark*. Wil je de app-ervaring testen, kies dan *Zet op beginscherm*.
   - Deze webapp hoort bij het testadres.
   - Ze staat los van je productie-app en -saves.

### C4. Stoppen en opruimen

1. Stop de server: Ctrl+C in de tmux-sessie, of `docker stop rw-test-102`. Hij stopt ook vanzelf na `--hours`.
2. Opruimen: `rm -rf ~/railworld-test-10.2 ~/RAILWORLD-EUROPE-10.2.0-FULL.zip*`. Dit raakt alleen de testmap, het ZIP-bestand en de delen.
3. Verwijder het testcertificaat op de iPhone: Instellingen → Algemeen → VPN en apparaatbeheer.

Je productie-installatie is in geen enkele stap gewijzigd. Controleren kan met `docker compose ps` in de productiemap: dezelfde containers, dezelfde uptime.

### C5. Resultaten terugsturen

De benchmark slaat een JSON-rapport op:
- op de iPhone in Bestanden → Downloads;
- op de Mac in de map Downloads.

Stuur die bestanden door, of zet ze in `docs/tests-10.2/hardware/`. Dan neem ik ze op in het rapport, als **echte hardwaremetingen**, gescheiden van de SwiftShader-metingen uit de container.

## Opties

| Optie | Betekenis |
|---|---|
| `--port 8102` | Andere poort, als 8102 al in gebruik is |
| `--hours 8` | Na hoeveel uur de testversie vanzelf stopt (maximaal 72) |
| `--lan` | Ook bereikbaar vanaf andere toestellen in je wifinetwerk. Werkt alleen samen met `--cert` en `--key`. Zonder certificaat weigert de server te starten. |
| `--bind <ip>` | Alleen op dit ene adres luisteren, bijvoorbeeld het Tailscale-adres van je server. Publieke IP-adressen worden geweigerd. Behalve voor `127.0.0.1` zijn `--cert` en `--key` verplicht. |

## Wat de testversie niet doet

- Ze installeert niets op je server en wijzigt geen netwerk- of proxyconfiguratie.
- Ze neemt geen gegevens over uit je productie-installatie. Speel je in de testversie, dan begin je met een lege carrière en standaardinstellingen.
- Ze is niet bedoeld om open te zetten op internet. Gebruik ze alleen in je eigen netwerk.
