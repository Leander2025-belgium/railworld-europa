// 9.0: echt aantal perronsporen (bovengronds niveau dat de route gebruikt) voor grote stations.
// Bron: publiek gedocumenteerde aantallen (stationsplannen van de beheerders, Wikipedia). Alleen stations waarvan het aantal
// met redelijke zekerheid bekend is; S-Bahn-/RER-/metroniveaus onder de grond tellen niet mee. Stations die hier
// niet staan, houden het standaardsjabloon van hun categorie (infra.js LAYOUTS).
// De volgorde en nummering van de sporen zelf is niet maatvast (sporen per richting oplopend vanaf de doorgaande hoofdsporen).
export const STATION_TRACKS = {
  // Duitsland
  'munchen-hauptbahnhof': 32, 'munchen-hbf': 32, 'frankfurt-main-hbf': 24, 'frankfurt-main-hauptbahnhof': 24, 'leipzig-hauptbahnhof': 20, 'hamburg-hauptbahnhof': 12, 'hamburg-hbf': 12,
  'koln-hauptbahnhof': 10, 'koln-hbf': 10, 'hannover-hauptbahnhof': 12, 'hannover-hbf': 12, 'stuttgart-hauptbahnhof': 16, 'nurnberg-hauptbahnhof': 22, 'dresden-hbf': 18,
  'dortmund-hbf': 16, 'duisburg-hauptbahnhof': 12, 'essen-hauptbahnhof': 12, 'dusseldorf-hauptbahnhof': 20, 'bremen-hauptbahnhof': 10, 'mannheim-hauptbahnhof': 10, 'mannheim-hbf': 10,
  // Benelux
  'amsterdam-centraal': 14, 'utrecht-centraal': 16, 'rotterdam-centraal': 12, 'schiphol-airport': 6, 'brussel-zuid': 22, 'brussel-noord': 12, 'brussel-centraal': 6, 'gent-sint-pieters': 12,
  // Frankrijk / Iberië / VK
  'paris-nord': 30, 'gare-de-lyon': 28, 'paris-gare-de-l-est': 28, 'gare-montparnasse': 28, 'lille-flandres': 16, 'lille-europe': 6, 'lyon-part-dieu': 12, 'marseille-saint-charles': 16,
  'madrid-puerta-de-atocha-almudena-grandes': 24, 'london-euston': 18, 'glasgow-central': 14, 'crewe': 12,
  // Alpen / Italië
  'zurich-hauptbahnhof': 16, 'basel-sbb': 16, 'bern': 12, 'wien-hauptbahnhof': 12, 'milano-centrale': 24, 'roma-termini': 30, 'napoli-centrale': 24, 'torino-porta-nuova': 20,
  'firenze-santa-maria-novella': 18, 'bologna-centrale': 16, 'verona-porta-nuova': 12,
  // Noord- en Centraal-Europa
  'k-benhavn-h': 12, 'k-benhavns-hovedbanegard': 12, 'stockholm-central': 18, 'praha-hlavni-nadrazi': 16, 'budapest-nyugati': 16, 'wroc-aw-g-owny': 12,
};
// sporen per richting (afgerond naar boven; minstens 1)
export const tracksPerSide = (id) => { const n = STATION_TRACKS[id]; return n ? Math.max(1, Math.ceil(n / 2)) : 0; };
