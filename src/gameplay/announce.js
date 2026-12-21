// 9.4 F15: stationsomroepen en vertrekborden in de taal (talen) van het station in plaats van altijd Duits.
// België: Vlaanderen NL, Wallonië FR, Brussel tweetalig (FR + NL), Oostkantons DE. Zwitserland: DE/FR/IT per taalgebied.
// Andere landen: de landstaal. De taalgrens is benaderd met coördinaten en de tweetalige stationsnamen uit OSM.
const CC_LANG = { DE: 'de', AT: 'de', NL: 'nl', FR: 'fr', LU: 'fr', IT: 'it', DK: 'da', SE: 'sv', PL: 'pl', CZ: 'cs', HU: 'hu', ES: 'es', GB: 'en' };
const VOICE = { de: { DE: 'de-DE', AT: 'de-AT', CH: 'de-CH', BE: 'de-DE' }, nl: { BE: 'nl-BE', NL: 'nl-NL' }, fr: { BE: 'fr-BE', CH: 'fr-CH', FR: 'fr-FR', LU: 'fr-FR' }, it: { _: 'it-IT' }, da: { _: 'da-DK' }, sv: { _: 'sv-SE' }, pl: { _: 'pl-PL' }, cs: { _: 'cs-CZ' }, hu: { _: 'hu-HU' }, es: { _: 'es-ES' }, en: { _: 'en-GB' } };

function beLangs(st) {
  const n = String(st.name || ''), lat = +st.lat || 0, lon = +st.lon || 0;
  if (/ - /.test(n) || /^(Brussel|Bruxelles|Anderlecht|Etterbeek|Jette|Evere|Bockstael|Simonis|Haren)/i.test(n)) return ['fr', 'nl']; // Brussels Hoofdstedelijk Gewest (tweetalige OSM-namen)
  if (lon > 6.0 && lat > 50.3) return ['de']; // Duitstalige Gemeenschap (Eupen, Hergenrath, Kelmis ...)
  if (/^(Moeskroen|Mouscron|Komen|Comines)/i.test(n)) return ['fr']; // Waalse enclave ten noorden van de benaderde grens
  if (/^(Voeren|Fouron)/i.test(n)) return ['nl'];
  return lat >= 50.745 ? ['nl'] : ['fr'];
}
function chLang(st) {
  const lat = +st.lat || 0, lon = +st.lon || 0, n = String(st.name || '');
  if (/\/(Freiburg|Siders)/.test(n)) return ['fr', 'de']; // tweetalige plaatsen
  if (/^(Bellinzona|Biasca|Castione|Bodio|Lavorgo|Faido|Ambri|Airolo|Lugano|Locarno|Chiasso|Mendrisio|Campocologno|Campascio|Brusio|Miralago|Le Prese|Li Curt|Poschiavo|Cadera|Cavaglia|Alp Gr)/.test(n)) return ['it'];
  if (lon < 7.0 || (lat < 46.32 && lon < 7.55) || (lat < 46.8 && lon < 7.13)) return ['fr']; // Romandie en Franstalig Wallis
  return ['de'];
}
export function stationLangs(st) {
  if (!st) return ['de']; const cc = st.cc || 'DE';
  if (cc === 'BE') return beLangs(st);
  if (cc === 'CH') return chLang(st);
  return [CC_LANG[cc] || 'de'];
}
export function voiceFor(lang, cc) { const v = VOICE[lang] || VOICE.de; return v[cc] || v._ || Object.values(v)[0]; }

const T = {
  arriving: { de: 'In Kürze erreichen wir {st}. Ausstieg in Fahrtrichtung {side}.', nl: 'We naderen {st}. Uitstappen aan de {side}.', fr: 'Nous arrivons à {st}. Descente du côté {side}.', it: 'Stiamo arrivando a {st}. Discesa sul lato {side}.', en: 'We will shortly arrive at {st}. Exit on the {side}.', da: 'Vi ankommer snart til {st}. Udstigning i {side} side.', sv: 'Vi ankommer snart till {st}. Utgång på {side} sida.', pl: 'Za chwilę stacja {st}. Wyjście po {side} stronie.', cs: 'Příští stanice {st}. Výstup vpravo {side}.', hu: 'Hamarosan érkezünk: {st}. Leszállás a {side} oldalon.', es: 'Próxima llegada: {st}. Salida por el lado {side}.' },
  terminus: { de: 'Wir erreichen in Kürze {st}. Dieser Zug endet hier. Bitte alle aussteigen.', nl: 'We naderen {st}. Deze trein eindigt hier. Iedereen uitstappen, alstublieft.', fr: 'Nous arrivons à {st}, terminus de ce train. Tous les voyageurs sont invités à descendre.', it: 'Stiamo arrivando a {st}, capolinea di questo treno. Si prega di scendere.', en: 'We will shortly arrive at {st}. This train terminates here. All change, please.', da: 'Vi ankommer snart til {st}. Toget ender her. Alle bedes stige af.', sv: 'Vi ankommer snart till {st}. Tåget slutar här. Alla resenärer ombeds stiga av.', pl: 'Za chwilę stacja {st}. Pociąg kończy bieg. Prosimy o opuszczenie pociągu.', cs: 'Příští stanice {st}. Vlak zde končí. Prosíme všechny cestující, aby vystoupili.', hu: 'Hamarosan érkezünk: {st}. A vonat itt végállomáshoz ér. Kérjük, mindenki szálljon le.', es: 'Próxima llegada: {st}. Este tren finaliza aquí. Por favor, bajen todos.' },
  next: { de: 'Nächster Halt: {st}.', nl: 'Volgende halte: {st}.', fr: 'Prochain arrêt : {st}.', it: 'Prossima fermata: {st}.', en: 'Next stop: {st}.', da: 'Næste station: {st}.', sv: 'Nästa station: {st}.', pl: 'Następna stacja: {st}.', cs: 'Příští zastávka: {st}.', hu: 'Következő megálló: {st}.', es: 'Próxima parada: {st}.' },
  welcome: { de: 'Herzlich willkommen im {line} nach {dest}.', nl: 'Welkom aan boord van de {line} naar {dest}.', fr: 'Bienvenue à bord du {line} à destination de {dest}.', it: 'Benvenuti a bordo del {line} per {dest}.', en: 'Welcome aboard the {line} to {dest}.', da: 'Velkommen om bord på {line} mod {dest}.', sv: 'Välkommen ombord på {line} mot {dest}.', pl: 'Witamy w pociągu {line} do stacji {dest}.', cs: 'Vítejte ve vlaku {line} do stanice {dest}.', hu: 'Üdvözöljük a {dest} felé tartó {line} vonaton.', es: 'Bienvenidos al {line} con destino {dest}.' },
  delay: { de: 'Wir haben derzeit etwa {min} Minuten Verspätung. Wir bitten um Entschuldigung.', nl: 'Deze trein heeft momenteel ongeveer {min} minuten vertraging. Onze excuses.', fr: 'Ce train a actuellement environ {min} minutes de retard. Veuillez nous en excuser.', it: 'Il treno viaggia con circa {min} minuti di ritardo. Ci scusiamo per il disagio.', en: 'This train is currently running about {min} minutes late. We apologise.', da: 'Toget er i øjeblikket ca. {min} minutter forsinket. Vi beklager.', sv: 'Tåget är för närvarande cirka {min} minuter försenat. Vi ber om ursäkt.', pl: 'Pociąg jest obecnie opóźniony o około {min} minut. Przepraszamy.', cs: 'Vlak má v současné době zpoždění přibližně {min} minut. Omlouváme se.', hu: 'A vonat jelenleg körülbelül {min} percet késik. Elnézést kérünk.', es: 'Este tren circula con unos {min} minutos de retraso. Disculpen las molestias.' },
  platformChange: { de: 'Achtung an Gleis {from}: Der {train} nach {dest} fährt heute von Gleis {to}.', nl: 'Opgelet aan spoor {from}: de {train} naar {dest} vertrekt vandaag van spoor {to}.', fr: 'Attention voie {from} : le {train} à destination de {dest} partira aujourd’hui de la voie {to}.', it: 'Attenzione al binario {from}: il {train} per {dest} oggi parte dal binario {to}.', en: 'Attention at platform {from}: the {train} to {dest} will depart today from platform {to}.', da: 'Bemærk ved spor {from}: {train} mod {dest} afgår i dag fra spor {to}.', sv: 'Observera vid spår {from}: {train} mot {dest} avgår i dag från spår {to}.', pl: 'Uwaga przy torze {from}: pociąg {train} do stacji {dest} odjedzie dziś z toru {to}.', cs: 'Pozor u koleje {from}: vlak {train} do stanice {dest} dnes odjede z koleje {to}.', hu: 'Figyelem a(z) {from}. vágánynál: a(z) {dest} felé induló {train} ma a(z) {to}. vágányról indul.', es: 'Atención en la vía {from}: el {train} con destino {dest} saldrá hoy de la vía {to}.' },
};
T.bistro = { de: 'Unser Bordbistro hat für Sie geöffnet.', nl: 'Onze bistro aan boord is geopend.', fr: 'Notre bar à bord est ouvert.', it: 'Il nostro bar a bordo è aperto.', en: 'Our on-board café is now open.', da: 'Vores café om bord er åben.', sv: 'Vår bistro ombord är öppen.', pl: 'Bar pokładowy jest otwarty.', cs: 'Náš palubní bistro vůz je otevřen.', hu: 'Fedélzeti büfénk nyitva van.', es: 'Nuestra cafetería a bordo está abierta.' };
T.ctrlAsk = { de: 'Die Fahrkarten bitte!', nl: 'Uw vervoerbewijs, alstublieft!', fr: 'Vos titres de transport, s’il vous plaît !', it: 'Biglietti, prego!', en: 'Tickets, please!', da: 'Billetter, tak!', sv: 'Biljetter, tack!', pl: 'Bilety do kontroli, proszę!', cs: 'Jízdenky, prosím!', hu: 'Jegyeket, kérem!', es: '¡Billetes, por favor!' };
T.ctrlOk = { de: 'Danke, gute Fahrt!', nl: 'Dank u, goede reis!', fr: 'Merci, bon voyage !', it: 'Grazie, buon viaggio!', en: 'Thank you, have a good trip!', da: 'Tak, god rejse!', sv: 'Tack, trevlig resa!', pl: 'Dziękuję, szerokiej drogi!', cs: 'Děkuji, šťastnou cestu!', hu: 'Köszönöm, jó utat!', es: '¡Gracias, buen viaje!' };
// 9.6.2: stations- en treinomroepen (NL/FR/DE/EN; andere talen vallen terug op Engels)
T.stArriving = { nl: 'Spoor {track}: de {train} naar {dest} komt binnen. Blijf achter de witte lijn.', fr: 'Voie {track} : le {train} à destination de {dest} entre en gare. Éloignez-vous de la bordure du quai.', de: 'Gleis {track}: Einfahrt {train} nach {dest}. Bitte Vorsicht bei der Einfahrt.', en: 'Platform {track}: the {train} to {dest} is now arriving. Please stand back from the platform edge.' };
T.stDelay = { nl: 'De {train} naar {dest} van {time} heeft ongeveer {min} minuten vertraging.', fr: 'Le {train} à destination de {dest} de {time} aura un retard d’environ {min} minutes.', de: 'Der {train} nach {dest}, planmäßige Abfahrt {time}, hat voraussichtlich {min} Minuten Verspätung.', en: 'The {time} {train} to {dest} is delayed by about {min} minutes.' };
T.stCancelled = { nl: 'De {train} naar {dest} van {time} is afgeschaft. Onze excuses.', fr: 'Le {train} à destination de {dest} de {time} est supprimé. Veuillez nous en excuser.', de: 'Der {train} nach {dest}, Abfahrt {time}, fällt heute aus. Wir bitten um Entschuldigung.', en: 'The {time} {train} to {dest} has been cancelled. We apologise.' };
T.stDepart = { nl: 'Spoor {track}: de {train} naar {dest}, vertrek om {time}. Gelieve in te stappen.', fr: 'Voie {track} : le {train} à destination de {dest}, départ à {time}. Veuillez monter à bord.', de: 'Gleis {track}: {train} nach {dest}, Abfahrt {time}. Bitte einsteigen.', en: 'Platform {track}: the {train} to {dest}, departing at {time}. Please board the train.' };
// 9.8: doorrijdende trein (veiligheidsomroep; formulering naar het gebruik bij NMBS/SNCB, NS, DB, SNCF)
T.stPassing = { nl: 'Opgelet: een trein rijdt door zonder te stoppen. Blijf achter de witte lijn.', fr: 'Attention : un train va passer sans arrêt. Éloignez-vous de la bordure du quai.', de: 'Vorsicht: Ein Zug fährt durch. Bitte zurückbleiben.', en: 'Attention: a train is passing through without stopping. Please stand back from the platform edge.' };
T.stPassingTrack = { nl: 'Opgelet, spoor {track}: een trein rijdt door zonder te stoppen. Blijf achter de witte lijn.', fr: 'Attention voie {track} : un train va passer sans arrêt. Éloignez-vous de la bordure du quai.', de: 'Vorsicht an Gleis {track}: Ein Zug fährt durch. Bitte zurückbleiben.', en: 'Attention platform {track}: a train is passing through without stopping. Please stand back from the platform edge.' };
T.mindGap = { nl: 'Let bij het uitstappen op de ruimte tussen trein en perron.', fr: 'En descendant, attention à l’espace entre le train et le quai.', de: 'Bitte beachten Sie beim Aussteigen den Abstand zwischen Zug und Bahnsteigkante.', en: 'Please mind the gap between the train and the platform.' };
T.leaveNothing = { nl: 'Vergeet uw persoonlijke bezittingen niet.', fr: 'N’oubliez pas vos effets personnels.', de: 'Bitte vergessen Sie Ihr Gepäck nicht.', en: 'Please take all your belongings with you.' };
const SIDE = { right: { de: 'rechts', nl: 'rechterkant', fr: 'droit', it: 'destro', en: 'right', da: 'højre', sv: 'höger', pl: 'prawej', cs: 'vpravo', hu: 'jobb', es: 'derecho' }, left: { de: 'links', nl: 'linkerkant', fr: 'gauche', it: 'sinistro', en: 'left', da: 'venstre', sv: 'vänster', pl: 'lewej', cs: 'vlevo', hu: 'bal', es: 'izquierdo' } };
// Tsjechisch: 'Výstup vpravo {side}' zou dubbel zijn; aparte vorm
T.arriving.cs = 'Příští stanice {st}. Výstup {side}.';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
// Eén omroep in de talen van het station: [{ lang, voice, text }]
export function stationText(key, st, vars = {}) {
  const langs = stationLangs(st), cc = st?.cc || 'DE';
  return langs.map(l => { const v = { ...vars }; if (vars.side) v.side = SIDE[vars.side]?.[l] || vars.side; return { lang: l, voice: voiceFor(l, cc), text: fill((T[key] && (T[key][l] || T[key].en)) || key, v) }; });
}

// vertrekbord: kopteksten per taal (Brussel: FR/NL)
const BOARD = {
  de: { dep: 'Abfahrt', time: 'Zeit', train: 'Zug', dest: 'Ziel', track: 'Gleis', via: 'über', cancelled: 'Fällt aus', change: 'Gleiswechsel' },
  nl: { dep: 'Vertrek', time: 'Uur', train: 'Trein', dest: 'Bestemming', track: 'Spoor', via: 'via', cancelled: 'Afgeschaft', change: 'Spoorwijziging' },
  fr: { dep: 'Départ', time: 'Heure', train: 'Train', dest: 'Destination', track: 'Voie', via: 'via', cancelled: 'Supprimé', change: 'Changement de voie' },
  it: { dep: 'Partenze', time: 'Ora', train: 'Treno', dest: 'Destinazione', track: 'Binario', via: 'via', cancelled: 'Soppresso', change: 'Cambio binario' },
  en: { dep: 'Departures', time: 'Time', train: 'Train', dest: 'Destination', track: 'Platform', via: 'via', cancelled: 'Cancelled', change: 'Platform change' },
  da: { dep: 'Afgang', time: 'Tid', train: 'Tog', dest: 'Til', track: 'Spor', via: 'via', cancelled: 'Aflyst', change: 'Sporændring' },
  sv: { dep: 'Avgående', time: 'Tid', train: 'Tåg', dest: 'Till', track: 'Spår', via: 'via', cancelled: 'Inställt', change: 'Spårändring' },
  pl: { dep: 'Odjazdy', time: 'Godz.', train: 'Pociąg', dest: 'Do stacji', track: 'Peron/tor', via: 'przez', cancelled: 'Odwołany', change: 'Zmiana toru' },
  cs: { dep: 'Odjezdy', time: 'Čas', train: 'Vlak', dest: 'Cílová stanice', track: 'Kolej', via: 'přes', cancelled: 'Odřeknut', change: 'Změna koleje' },
  hu: { dep: 'Induló vonatok', time: 'Idő', train: 'Vonat', dest: 'Célállomás', track: 'Vágány', via: 'érintve', cancelled: 'Törölve', change: 'Vágányváltozás' },
  es: { dep: 'Salidas', time: 'Hora', train: 'Tren', dest: 'Destino', track: 'Vía', via: 'por', cancelled: 'Suprimido', change: 'Cambio de vía' },
};
export function boardLabels(st) { const L = stationLangs(st); const a = BOARD[L[0]] || BOARD.de, b = L[1] ? BOARD[L[1]] : null; return { ...a, title: b ? `${a.dep} / ${b.dep}` : a.dep + (L[0] === 'en' ? '' : ' / Departures'), lang: L[0] }; }
export function noteText(st, kind) { const a = BOARD[stationLangs(st)[0]] || BOARD.de; return kind === 'cancelled' ? a.cancelled : kind === 'change' ? a.change : ''; }
// samengevoegde tekst voor ondertitels/knoppen
export const joinText = (parts) => parts.map(p => p.text).join(' — ');
