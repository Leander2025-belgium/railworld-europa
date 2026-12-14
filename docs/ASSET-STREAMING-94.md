# RailWorld Europe 9.4 – Asset Streaming 2.0

## Twee modi
- **Lokaal / ZIP / desktop (standalone):** alle bestanden staan al in de installatie. Er wordt niets gedownload en niets
  gecontroleerd; wereldpakketten tonen "aanwezig".
- **Online (platform):** de game laadt alleen wat nodig is. De lijst van pakketten komt uit `/api/assets/manifest`, met per
  pakket of het in je licentie zit (`allowed`); de bestandenlijst van een pakket krijg je alleen als het toegestaan is.

## Vóór een rit (`PackManager.prefetch`)
`GET /api/assets/bundle/<route>?train=<map>` geeft de bestanden voor die route en die trein (routegegevens,
wereldcorridor, treinmodel), met prioriteit, grootte en SHA-256. De client:
1. slaat bestanden over die al in de cache staan met dezelfde hash (hervatten na onderbreking = gewoon opnieuw starten);
2. controleert de vrije opslag (`navigator.storage.estimate`) en een optionele limiet (`DEVICE_STORAGE_QUOTA_MB`);
3. downloadt per bestand met voortgang per ontvangen blok, controleert de SHA-256 en bewaart pas daarna;
4. breekt een verbinding af die 30 s geen data levert en probeert tot 3 keer opnieuw (1 s, 2 s wachttijd); een 4xx
   (bijv. 403 = niet in je licentie) wordt niet herhaald;
5. blokkeert de start nooit: na 120 s of bij een fout start de rit toch en worden ontbrekende bestanden gewoon live geladen.

## Wereldpakketten-scherm
Installeren, pauzeren/hervatten, verwijderen, **Repareren** (alle bestanden opnieuw hashen, beschadigde verwijderen en
opnieuw ophalen) en de benodigde ruimte. Vergrendelde pakketten (niet in je licentie) staan grijs met een slot.

## Versies en caches
Elk bestand wordt bewaard met zijn hash (`x-sha256`). Wijzigt de hash in het manifest (nieuwe versie), dan geldt het
bestand als verouderd en wordt het opnieuw opgehaald. Cache: `rw-packs-v1` (Cache Storage, per browserprofiel). Bij
uitloggen worden alle `rw-*`-caches gewist, zodat een volgende gebruiker op hetzelfde toestel niets van jouw
licentie-inhoud overhoudt.

## Beveiliging
Elk bestand wordt bij het downloaden opnieuw per licentie gecontroleerd (nginx `auth_request`). Beschermde bestanden
krijgen `Cache-Control: private` en komen dus nooit in een gedeelde cache (Cloudflare). Optioneel: private Cloudflare
R2-bucket voor grote desktopdownloads met kortlevende ondertekende URL's; de bucket is nooit publiek.

## Opgelost in 9.4
"Downloads blijven hangen": een stilgevallen verbinding had geen time-out, en pakketten met veel al gecachte bestanden
of één groot bestand toonden lang geen voortgang. Nu stilstand-bewaking, herhalen en voortgang per blok
(`fetchBytes` in `src/world/packs.js`, unit-tests `tests/packs94.test.mjs`).

## Getest
`play.cjs` (sandbox, online): prefetch Oostende–Brussel + AM96 = 6 bestanden / 9,76 MB met SHA-256; tweede keer 0 bytes;
Keulen–Frankfurt overgeslagen (403, niet in demo); 15 van 17 pakketten vergrendeld. Niet getest: trage of wegvallende
mobiele verbindingen in het echt (alleen gesimuleerd in de unit-tests), R2 met een echte bucket.
