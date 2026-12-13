# OVFlow en Wheaterflow – adapters voor de eigen projecten (9.2)

**OVFlow** en **Wheaterflow** zijn eigen projecten van de eigenaar van RailWorld Europe. Het zijn **geen** publieke API-aanbieders.

> **Correctie op 9.1.** De 9.1-documentatie meldde "OVFlow niet gevonden". Die documentatie behandelde ook het publieke WeatherFlow-Tempest-weerstation alsof dat "Wheaterflow" was. Beide uitspraken waren fout. Ze zijn verwijderd.
>
> De optionele Tempest-koppeling (`RW_WEATHERFLOW_*`) blijft bestaan. Ze staat volledig los van Wheaterflow.

## Status

| Project | Adapter | Getest | Echte endpoints |
|---|---|---|---|
| OVFlow | `server/hub/providers/ownProjects.mjs` (`ovflow`): vertrekborden (`board`) en voertuigposities (`vehicles`) | ja, met een nep-API (`tests/ownapis92.test.mjs`) | **ontbreken: API-documentatie van de eigenaar nodig** |
| Wheaterflow | idem (`wheaterflow`): actueel weer (`weather`) | ja, met een nep-API | **ontbreken: API-documentatie van de eigenaar nodig** |

Zonder configuratie staan beide adapters uit. `/api/v1/sources` toont dan "wacht op API-documentatie en endpoints van de eigenaar".

## Configureren

Er zijn twee manieren:

1. **Alleen een basis-URL**, met de standaardpaden. Deze paden zijn plaatshouders:
   ```
   RW_OVFLOW_URL=https://…/api          RW_OVFLOW_TOKEN=…        RW_OVFLOW_PRIORITY=fallback|primary
   RW_WHEATERFLOW_URL=https://…/api     RW_WHEATERFLOW_TOKEN=…   RW_WHEATERFLOW_PRIORITY=primary|fallback
   ```
2. **Een configuratiebestand** met eigen paden en veldkoppelingen:
   - `RW_OVFLOW_CONFIG=/pad/ovflow.json`
   - `RW_WHEATERFLOW_CONFIG=/pad/wheaterflow.json`

   Voorbeelden staan in `config/ovflow.example.json` en `config/wheaterflow.example.json`.

Per endpoint stel je in:

- `path`: met `{lat}`, `{lon}`, `{uic}`, `{cc}`, of `{w}`, `{s}`, `{e}`, `{n}`.
- `items`: het pad naar de lijst in de JSON-respons.
- `map`: het spelveld gekoppeld aan het bronveld, in puntnotatie zoals `data.0.temp`.
- `time`: het tijdformaat, `iso`, `unix` of `unixms`.

Authenticatie (`auth.type`):

- `bearer`: standaard, als `Authorization: Bearer`;
- `header`: met een eigen headernaam;
- `query`: als URL-parameter.

**De sleutel staat altijd in een omgevingsvariabele.** Een configuratiebestand met `token` of `apiKey` wordt geweigerd. `/api/v1/sources` toont alleen of er een sleutel aanwezig is, nooit de sleutel zelf.

## Gebruik in het spel

**OVFlow – vertrekborden.** Er zijn drie mogelijkheden:

- met `priority: primary` is OVFlow de eerste bron voor de ingestelde landen;
- met `fallback` wordt OVFlow alleen gebruikt voor landen zonder andere bron;
- `?source=ovflow` dwingt OVFlow per verzoek af.

Bij een fout valt de hub terug op iRail, OVapi of gtfs.de.

**OVFlow – voertuigposities.** Deze worden toegevoegd aan `/api/v1/vehicles`. Het positietype (`gps`, `estimated` of `scheduled`) wordt overgenomen zoals de bron het opgeeft. Een onbekend type wordt `unknown` en wordt **niet** als GPS getoond.

**Wheaterflow – weer.**

- Met `priority: primary` of `?source=wheaterflow` levert Wheaterflow het weer voor `/api/v1/weather`.
- Bij een fout neemt Open-Meteo het over.

## Wat ik van de eigenaar nodig heb

Voor elk project:

1. de basis-URL;
2. de endpoints voor vertrekken, voertuigposities en weer, met hun parameters;
3. een voorbeeldrespons (JSON) per endpoint;
4. de authenticatiemethode;
5. de rate limits;
6. de licentie en voorwaarden van de gegevens, belangrijk voor 10.0;
7. de herkomst van de onderliggende data.

Met die informatie hoeft alleen een configuratiebestand te worden ingevuld. De code verandert niet.
