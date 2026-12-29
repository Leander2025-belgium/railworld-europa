# Herstelprocedure – terug naar 10.0.2, 10.0.0-rc.2 of 9.8

10.1 vervangt niets. 10.0.2 (nu in productie), 10.0.1, RC2 en 9.8 blijven ongewijzigd bestaan en kun je altijd opnieuw installeren. 10.1 is een conceptrelease op
branch `connected-realism-101`. Er is niet naar `main` gemerged en de productieserver is niet bijgewerkt.

## Herstelversies

| Versie | Waar | Commit |
|---|---|---|
| 9.8 (laatste stabiele) | branch `main` | `5c76659` |
| 9.8 – volledig ZIP | conceptrelease `v9.8-full-20261222-2019` | `0c7ec84` |
| 10.0.0-rc.1 – volledig ZIP | conceptrelease `v10.0.0-rc.1-full-20261226-0355` | `579e2b4` |
| 10.0.0-rc.2 – volledig ZIP + desktopbuilds | conceptrelease `v10.0.0-rc.2-full-20261227-1449` | `f6d57fa` |
| 10.0.1 – volledig ZIP + desktopbuilds | conceptrelease `v10.0.1-full-20261228-1603`, branch `hotfix-10.0.1` | `678dc56` |
| **10.0.2 – volledig ZIP + desktopbuilds (in productie)** | conceptrelease `v10.0.2-full-20261228-1807`, branch `hotfix-10.0.2` | `d8b451c` |
| 10.1.0 | branch `connected-realism-101` + nieuwe conceptrelease | zie de release |

Conceptreleases zie je alleen met schrijfrechten (GitHub → Releases). Een concept heeft nog geen git-tag; de commit staat bij de
release ("target").

## 1. Spel uit het ZIP (browser)

Elke versie heeft een eigen map (`RAILWORLD-EUROPE-<versie>`). Zo ga je terug naar een oudere versie:
1. Stop 10.1 met Ctrl-C in het terminalvenster.
2. Start de oudere map met haar eigen startscript (`start-macos.command`, `start-windows.bat` of `start-linux.sh`).
3. Gebruik bij voorkeur een andere poort (bv. `./start-macos.command 8090`) of wis de sitegegevens van `localhost`. Zo haalt de
   browser geen bestanden van de andere versie uit de cache.

Opgeslagen spellen staan in de browser per adres en poort. Ze blijven bestaan bij een versiewissel.

**Saves van 10.1 in een oudere versie.** De routes die pas in 10.1 bestaan, ontbreken in RC2 en 9.8:
- London St Pancras – Lille-Europe;
- Lorraine TGV – Strasbourg;
- Strasbourg – Karlsruhe;
- Figueres – Barcelona;
- Den Haag Centraal – Gouda.

Een save op zo'n route staat in de oudere versie wel in de lijst, maar je kunt die rit daar niet voortzetten. Hoe de oudere versie
reageert op zo'n save, is niet getest. Laad zo'n save daarom alleen in 10.1. Saves op andere routes blijven bruikbaar.

## 2. Desktopapp (Windows / Linux / macOS)

Gebruikersgegevens (instellingen, saves, licentie, gedownloade inhoud) staan buiten de app-map:
- Windows: `%APPDATA%\railworld-europe`
- macOS: `~/Library/Application Support/railworld-europe`
- Linux: `~/.config/railworld-europe`

Bij update, herinstallatie en verwijderen blijven ze behouden. Dat is getest met de RC2-builds op de Build Factory-runners; voor
10.1 zie het testverslag.

Terug naar een oudere desktopversie: installeer de oudere installer (EXE, AppImage, DEB of DMG) opnieuw. Wil je zeker zijn, maak dan
vooraf een kopie van de map met gebruikersgegevens.

## 3. Server (Docker, `deploy/`)

```
/srv/railworld/scripts/rollback.sh <releasemap>      # bv. de vorige map uit /srv/railworld/releases/
```

- `update.sh` bewaart de vorige release en maakt eerst een databaseback-up.
- `rollback.sh` zet de vorige release terug zonder de gegevens te wijzigen.

**Sandboxtest 10.1.** In een lokale Docker-sandbox met testgegevens (niet de productieserver) liep de volledige cyclus
RC2 → 10.1 → rollback naar RC2 → 10.1 → herinstallatie. Elke stap gaf rc=0. Voor en na elke stap waren deze gegevens identiek:
- alle 17 tabellen;
- de ondertekeningssleutel;
- `.env` en de configuratie;
- de migraties;
- de uitgaande mailmap.

Logboeken: `docs/tests-10.1/sandbox/`. **De productieserver is niet bijgewerkt** en wordt alleen met toestemming van de eigenaar
aangepast.

## 4. Broncode

```
git fetch origin
git checkout main                    # 9.8
git checkout f6d57fa                 # 10.0.0-rc.2
git checkout d8b451c                 # 10.0.2 (productie)
git checkout connected-realism-101   # 10.1.0
```

## Webserver (Wheaterflow): terug naar 10.0.2
Zie `docs/UPDATE-10.1.md` §4: `sudo /srv/railworld/scripts/rollback.sh --list` en daarna
`sudo /srv/railworld/scripts/rollback.sh <release-id van 10.0.2>`. 10.1 heeft geen databasemigratie en wijzigt nginx en Docker
Compose niet; de rollback is in de sandbox getest (`docs/tests-10.1/sandbox-upgrade-1002-101/`).

