# Herstelprocedure – terug naar 10.0.0-rc.1 of 9.8

RC2 vervangt niets: RC1 en 9.8 blijven ongewijzigd bestaan en kunnen altijd opnieuw geïnstalleerd worden.

## Herstelversies

| Versie | Waar | Commit |
|---|---|---|
| 9.8 (laatste stabiele) | branch `main` | `5c76659` |
| 9.8 – volledig ZIP | conceptrelease `v9.8-full-20261222-2019` | `0c7ec84` |
| 9.7.1 – volledig ZIP | conceptrelease `v9.7.1-full-20261222-2017` | `c3cdf43` |
| 10.0.0-rc.1 – volledig ZIP | conceptrelease `v10.0.0-rc.1-full-20261226-0355` (blijft concept) | `579e2b4` |
| 10.0.0-rc.2 | branch `next-generation-100` + nieuwe conceptrelease | zie de release |

Conceptreleases zijn alleen zichtbaar voor accounts met schrijfrechten (GitHub → Releases). Een concept heeft nog geen git-tag;
de commit staat bij de release ("target").

## 1. Spel uit het ZIP (browser)

Elke versie staat in een eigen map (`RAILWORLD-EUROPE-<versie>`). Terug naar een oudere versie:
1. Stop RC2 (Ctrl-C in het terminalvenster).
2. Start de oudere map met haar eigen startscript (`start-macos.command`, `start-windows.bat`, `start-linux.sh`).
3. Gebruik bij voorkeur een andere poort (bv. `./start-macos.command 8090`) of wis de sitegegevens van `localhost`, zodat de
   browser geen bestanden van de andere versie uit de cache haalt.

Opgeslagen spellen staan in de browser per adres en poort; ze worden niet verwijderd bij een versiewissel.

## 2. Desktopapp (Windows / Linux / macOS)

Gebruikersgegevens (instellingen, saves, licentie, gedownloade inhoud) staan buiten de app-map:
Windows `%APPDATA%\railworld-europe`, macOS `~/Library/Application Support/railworld-europe`, Linux `~/.config/railworld-europe`
(zoals de app ze zelf meldt in de starttest op de runners, Build Factory-run 51972089700).
Ze blijven behouden bij update, herinstallatie en verwijderen (getest op de Build Factory-runners voor Windows, Linux en macOS).

Terug naar een oudere desktopversie: de oudere installer (EXE / AppImage / DEB / DMG) opnieuw installeren. Wie zeker wil zijn,
maakt vooraf een kopie van de map met gebruikersgegevens.

## 3. Server (Docker, `deploy/`)

Op de server zijn update en rollback scripts (zie `docs/DEPLOYMENT-94.md`):

```
/srv/railworld/scripts/rollback.sh <releasemap>      # bv. de vorige map uit /srv/railworld/releases/
```

`update.sh` bewaart de vorige release en maakt eerst een databaseback-up; `rollback.sh` zet de vorige release terug zonder de
gegevens te wijzigen. In de lokale sandbox is de volledige cyclus rc.1 → rc.2 → rc.1 → rc.2 → herinstallatie getest met
ongewijzigde gegevens (`docs/TESTS-RC2.md` §7). **De productieserver is niet bijgewerkt** en wordt alleen met toestemming van de
eigenaar aangepast.

## 4. Broncode

```
git fetch origin
git checkout main                    # 9.8
git checkout 579e2b4                 # 10.0.0-rc.1
git checkout next-generation-100     # 10.0.0-rc.2
```
