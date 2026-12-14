# Beveiligingsonderzoek downloads en betaalde inhoud (9.5)

Datum: 14 december 2026. Onderzocht: de GitHub-repository `Leander2025-belgium/railworld-europa`, de releases, de workflows en de
downloadketen van de server. Alles hieronder is gecontroleerd met de GitHub-API en `git` op de genoemde datum.

## Bevindingen

| # | Bevinding | Ernst |
|---|---|---|
| 1 | De repository is **publiek** (`visibility: public`, ±1,9 GB). Ze bevat de volledige game: code, alle 175 routes, dienstregelingen, wereldgegevens en alle treinmodellen. | **hoog** voor verkoop |
| 2 | Er staan **drie publieke releases** met het volledige spel als ZIP: `v9.0-full-20261211-0912` (1,39 GB, 7 downloads), `v9.0-full-20261213-1142` (1,78 GB, 5 downloads) en `v9.2-full-20261213-1933` (1,78 GB, 3 downloads). Iedereen kan ze zonder account downloaden. | **hoog** voor verkoop |
| 3 | De workflow "Release: full ZIP" publiceert bij elke run een nieuwe publieke release met het volledige spel. | **hoog** zolang hij gebruikt wordt |
| 4 | Workflow-artefacten (ook die van de nieuwe Build Factory) zijn bij een publieke repository door elke ingelogde GitHub-gebruiker te downloaden. | middel |
| 5 | Geen geheimen in de repository of de geschiedenis: geen private sleutels, `.env`-bestanden of wachtwoorden gevonden (`git grep "PRIVATE KEY"` en bestandsnamen in de hele geschiedenis). De ondertekeningssleutel voor licenties staat alleen op de server (`/srv/railworld/config/license_signing_key.pem`). | in orde |
| 6 | De server zelf controleert elke beschermde download en elk beschermd gamebestand (licentie, e-mail bevestigd, account actief, release niet ingetrokken) en geeft alleen tijdelijke, ondertekende links. | in orde |

**Conclusie:** zolang punt 1 en 2 bestaan, is alle betaalde inhoud gratis verkrijgbaar via GitHub, ongeacht hoe goed de server
de downloads beschermt. Een publieke GitHub-release is nooit een beveiligde betaalde download.

## Wat 9.5 al verandert (zonder jouw toestemming nodig)

- De nieuwe **Build Factory** maakt de installers als workflow-artefact (7 dagen) en **niet** als publieke release.
- De installers bevatten **geen betaalde inhoud**: landenpakketten en treinen haalt de desktopapp na het inloggen per bestand van
  jouw server (licentiecontrole op de server) en bewaart ze lokaal met SHA-256-controle.
- Installers worden verspreid via het **Download Center** op jouw server: alleen met account, bevestigd e-mailadres en een licentie
  met `downloads:desktop`; links zijn persoonlijk en 15 minuten geldig; intrekken werkt meteen.

## Voorgestelde migratie (jouw beslissing – ik heb niets aan de repository-instellingen of releases veranderd)

1. **Repository privé maken**: GitHub → Settings → General → Danger Zone → Change visibility → Private.
   Gevolgen: bestaande forks blijven bestaan; GitHub Actions krijgt een maandelijks gratis budget (Windows-minuten tellen dubbel);
   de "Release: full ZIP"-links werken dan alleen nog voor wie toegang heeft.
2. **Publieke releases verwijderen** die het volledige spel bevatten (v9.0 ×2, v9.2): Releases → release openen → Delete.
   Wie ze al downloadde, houdt ze; dat valt niet terug te draaien.
3. **"Release: full ZIP" niet meer gebruiken voor verkoopversies.** Voor jezelf (ontwikkelen) blijft de ZIP nuttig in een privé-repository,
   of gebruik de Build Factory-optie "Ontwikkelings-ZIP" (artefact).
4. Alternatief als de repository publiek moet blijven (bv. open-source engine): splits in een publieke repository met alleen de
   engine/code en een **privé-repository** voor routes, dienstregelingen en treinmodellen. Dat is een grotere verbouwing; ik kan die
   uitwerken als je dat wilt.

## Wat niet kan

Geen enkel systeem maakt kopiëren of piraterij volledig onmogelijk. Wie een licentie heeft en de inhoud heeft gedownload, kan
bestanden van zijn eigen schijf kopiëren. De maatregelen (servercontrole, tijdelijke links, apparaatgebonden offline licentie,
intrekken) maken misbruik moeilijker en zichtbaar in de statistiek, niet onmogelijk.
