// Register van alle databronnen met licentie, commerciële bruikbaarheid en sleutelbehoefte.
// "verified": wat in deze ontwikkelomgeving zelf is nagekeken (bv. licenses.txt in de feed) – de rest is
// gebaseerd op de publieke voorwaarden van de aanbieder en moet vóór de commerciële lancering (10.0) schriftelijk bevestigd worden.
export const SOURCES = {
  'open-meteo': {
    name: 'Open-Meteo', kind: 'weer', countries: ['*'], url: 'https://open-meteo.com',
    endpoint: 'https://api.open-meteo.com/v1/forecast',
    license: 'Gegevens CC BY 4.0; de gratis API is alleen voor niet-commercieel gebruik',
    commercial: 'betaald', commercialNote: 'Commercieel gebruik vereist een Open-Meteo API-abonnement (customer-api.open-meteo.com met sleutel). Zet RW_OPENMETEO_KEY; zonder sleutel gebruikt de hub de gratis API en is dit alleen geschikt voor ontwikkeling.',
    attribution: 'Weergegevens: Open-Meteo.com (CC BY 4.0)', key: { env: 'RW_OPENMETEO_KEY', required: false, requiredForCommercial: true },
    verified: 'API getest; licentievoorwaarden volgens open-meteo.com/en/terms (niet in de API-respons zelf vermeld)',
  },
  irail: {
    name: 'iRail (NMBS/SNCB)', kind: 'realtime-dienstregeling', countries: ['BE'], url: 'https://docs.irail.be',
    endpoint: 'https://api.irail.be',
    license: 'Gratis open API van de vzw iRail; brongegevens van NMBS. Fair use: max. 3 verzoeken/s, herkenbare User-Agent',
    commercial: 'onzeker', commercialNote: 'iRail vermeldt geen uitdrukkelijke licentie voor commercieel hergebruik van de NMBS-gegevens. Voor 10.0: toestemming vragen aan iRail, of het officiële NMBS GTFS/GTFS-RT (registratie bij NMBS, eigen licentieovereenkomst) gebruiken.',
    attribution: 'Belgische treingegevens: iRail (api.irail.be), bron NMBS/SNCB', key: { required: false },
    verified: 'API getest (liveboard, vertragingen, perrons, bezetting); licentie niet in de respons vermeld',
  },
  'ovapi-gtfs-rt': {
    name: 'OVapi GTFS-Realtime (NL)', kind: 'realtime', countries: ['NL'], url: 'https://gtfs.ovapi.nl',
    endpoint: 'https://gtfs.ovapi.nl/nl/{trainUpdates,tripUpdates,vehiclePositions,alerts}.pb',
    license: 'Geen licentie in de realtime-feed zelf; de brongegevens (NDOV Loket) zijn open data (CC0)',
    commercial: 'waarschijnlijk', commercialNote: 'Statische feed: CC0 (licenses.txt). Realtime: geen expliciete licentie in de feed – vóór 10.0 bevestigen bij OVapi/NDOV.',
    attribution: 'Nederlandse OV-gegevens: OVapi (gtfs.ovapi.nl), bron NDOV Loket', key: { required: false },
    verified: 'Feeds gedownload en gedecodeerd (treinupdates, voertuigposities, meldingen)',
  },
  'ovapi-gtfs': {
    name: 'OVapi GTFS statisch (NL)', kind: 'dienstregeling', countries: ['NL'], url: 'https://gtfs.ovapi.nl',
    endpoint: 'https://gtfs.ovapi.nl/nl/gtfs-nl.zip',
    license: 'CC0-1.0 (licenses.txt in de feed); shapes.txt ODbL-1.0; ticketing_* CC BY-NC-ND 4.0 (niet gebruikt)',
    commercial: 'ja', commercialNote: 'Alleen stops.txt en routes.txt worden gebruikt (CC0). De ticketing-tabellen (NC-ND) worden bewust niet gelezen.',
    attribution: 'OVapi GTFS (CC0)', key: { required: false }, verified: 'licenses.txt gelezen op 13-12-2026',
  },
  'gtfs-de': {
    name: 'gtfs.de Fernverkehr (DE)', kind: 'dienstregeling', countries: ['DE'], url: 'https://gtfs.de',
    endpoint: 'https://download.gtfs.de/germany/fv_free/latest.zip',
    license: 'CC BY 4.0 volgens gtfs.de; gegevens van DELFI e.V. (attributions.txt in de feed)',
    commercial: 'ja (met naamsvermelding)', commercialNote: 'De licentie staat niet in de feed zelf; de website gtfs.de was vanuit de ontwikkelomgeving niet leesbaar. Vóór 10.0 de licentietekst op gtfs.de nalezen. Geen realtime: alleen geplande tijden.',
    attribution: 'Duitse dienstregeling: gtfs.de, gegevens DELFI e.V. (CC BY 4.0)', key: { required: false },
    verified: 'Feed gedownload; attributions.txt: DELFI e.V., GTFS.de, OpenStreetMap',
  },
  // 9.2: eigen projecten van de eigenaar (geen publieke aanbieders). Licentie en voorwaarden bepaalt de eigenaar zelf.
  ovflow: {
    name: 'OVFlow (eigen project)', kind: 'realtime-dienstregeling / voertuigposities', countries: ['configureerbaar'], url: null,
    endpoint: 'RW_OVFLOW_URL of RW_OVFLOW_CONFIG (zie docs/OWN-APIS.md)',
    license: 'Eigen project van de eigenaar – voorwaarden door de eigenaar te bevestigen',
    commercial: 'door de eigenaar te bepalen', commercialNote: 'Eigen project; bij gebruik van externe brongegevens binnen OVFlow gelden ook de licenties van die bronnen.',
    attribution: 'Gegevens: OVFlow', key: { env: 'RW_OVFLOW_TOKEN', required: false },
    verified: 'Adapter met nep-API getest (tests/ownapis92.test.mjs). Echte endpoints: wacht op API-documentatie van de eigenaar.',
  },
  wheaterflow: {
    name: 'Wheaterflow (eigen project)', kind: 'weer', countries: ['configureerbaar'], url: null,
    endpoint: 'RW_WHEATERFLOW_URL of RW_WHEATERFLOW_CONFIG (zie docs/OWN-APIS.md)',
    license: 'Eigen project van de eigenaar – voorwaarden door de eigenaar te bevestigen',
    commercial: 'door de eigenaar te bepalen', commercialNote: 'Eigen project; bij gebruik van externe weerbronnen binnen Wheaterflow gelden ook de licenties van die bronnen.',
    attribution: 'Weer: Wheaterflow', key: { env: 'RW_WHEATERFLOW_TOKEN', required: false },
    verified: 'Adapter met nep-API getest (tests/ownapis92.test.mjs). Echte endpoints: wacht op API-documentatie van de eigenaar.',
  },
  // Los van Wheaterflow: het publieke WeatherFlow-Tempest-weerstation (optioneel, ongewijzigd sinds 9.1)
  weatherflow: {
    name: 'WeatherFlow Tempest (los van Wheaterflow)', kind: 'weer (eigen weerstation)', countries: ['*'], url: 'https://weatherflow.github.io/Tempest/api/',
    endpoint: 'https://swd.weatherflow.com/swd/rest/observations/station/{id}',
    license: 'Persoonlijk token voor het eigen station; voorwaarden van WeatherFlow',
    commercial: 'nee (persoonlijk)', commercialNote: 'Een persoonlijk token is bedoeld voor je eigen station; voor een commercieel product is een aparte overeenkomst met WeatherFlow nodig.',
    attribution: 'Weerstation: WeatherFlow Tempest', key: { env: 'RW_WEATHERFLOW_TOKEN', required: true, extra: 'RW_WEATHERFLOW_STATION' },
    verified: 'Niet getest: geen token en de host is in de ontwikkelomgeving niet toegelaten',
  },
};
// Bronnen die bekeken maar (nog) niet geïntegreerd zijn – voor het rapport en het statusscherm.
export const RESEARCHED = [
  { name: 'NMBS GTFS / GTFS-RT (officieel)', countries: ['BE'], status: 'niet geïntegreerd', why: 'Vereist registratie en aanvaarding van de NMBS-licentie; geen sleutel beschikbaar.' },
  { name: 'NS API (Reisinformatie)', countries: ['NL'], status: 'niet geïntegreerd', why: 'Vereist een API-sleutel (apiportal.ns.nl); NS-treinen zitten al in de OVapi-treinupdates.' },
  { name: 'DB API Marketplace (Timetables/RIS)', countries: ['DE'], status: 'niet geïntegreerd', why: 'Vereist client-id en sleutel; de host is in de ontwikkelomgeving niet toegelaten.' },
  { name: 'opentransportdata.swiss (GTFS-RT)', countries: ['CH'], status: 'niet geïntegreerd', why: 'Vereist een API-sleutel; host niet toegelaten.' },
  { name: 'Entur (NO)', countries: ['NO'], status: 'niet geïntegreerd', why: 'Geen speelbaar land; host niet toegelaten.' },
];
export function keyStatus() {
  return Object.fromEntries(Object.entries(SOURCES).map(([id, s]) => [id, { needsKey: !!s.key?.required, env: s.key?.env || null, present: s.key?.env ? !!process.env[s.key.env] : null, requiredForCommercial: !!s.key?.requiredForCommercial }]));
}
