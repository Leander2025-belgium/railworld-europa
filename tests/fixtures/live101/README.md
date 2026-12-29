# Testgegevens Live Data 10.1 (`tests/e2e/live101fixed.cjs`)

- `day.json` – **opname van echte antwoorden** van de RailWorld API Hub (`/api/v1/health`, `/weather`, `/board`, `/vehicles`),
  gemaakt met `node tests/e2e/live101fixed.cjs <map> record http://127.0.0.1:8099` op het tijdstip in `recordedAt` (UTC).
  De hub haalde de gegevens bij Open-Meteo (weer), iRail (Belgische vertrekken, bron NMBS/SNCB), OVapi (Nederlandse
  voertuigposities, bron NDOV Loket) en gtfs.de (Duitse dienstregeling, gegevens DELFI e.V., CC BY 4.0).
  Om zo weinig mogelijk gegevens van derden op te slaan, bevat de opname per soort/vervoermiddel/bron hoogstens 20 voertuigen.
  Licentiestatus van de bronnen: zie `LICENSES.md` (iRail: commercieel gebruik onzeker; OVapi-realtime: licentie nog te
  bevestigen). Deze opname is alleen testmateriaal en wordt niet in het spel gebruikt.
- De **nachtdienstregeling** wordt niet opgeslagen maar in de test afgeleid van `day.json`: dezelfde antwoorden met lege
  vertreklijsten en voertuiglijsten (synthetisch: "er rijdt niets"), klok vast op 03:30 Brussel. Er worden geen ritten verzonnen.
- De test vergelijkt **gedrag**, geen live-actualiteit: bij een nieuwe opname veranderen de getallen, de criteria niet.
