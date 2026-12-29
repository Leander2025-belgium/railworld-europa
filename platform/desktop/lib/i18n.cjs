// 10.0 RC2 Language Engine 3.0 – teksten van de desktop-schil (menu, dialogen, foutmeldingen) in NL/FR/DE/EN.
// Taal: RW_LANG, anders de systeemtaal (app.getLocale()), anders Nederlands. Zelfde talen als de game.
'use strict';
const D = {
  latest: ['RailWorld Europe {v} is de nieuwste versie.', 'RailWorld Europe {v} est la version la plus récente.', 'RailWorld Europe {v} ist die neueste Version.', 'RailWorld Europe {v} is the latest version.'],
  noLicense: ['Versie {v} is beschikbaar, maar je licentie omvat geen downloads.', 'La version {v} est disponible, mais votre licence n’inclut pas les téléchargements.', 'Version {v} ist verfügbar, aber deine Lizenz umfasst keine Downloads.', 'Version {v} is available, but your licence does not include downloads.'],
  updNow: ['Nu bijwerken', 'Mettre à jour', 'Jetzt aktualisieren', 'Update now'],
  later: ['Later', 'Plus tard', 'Später', 'Later'],
  updTitle: ['Update beschikbaar', 'Mise à jour disponible', 'Update verfügbar', 'Update available'],
  updMsg: ['RailWorld Europe {v} is beschikbaar ({mb} MB).', 'RailWorld Europe {v} est disponible ({mb} Mo).', 'RailWorld Europe {v} ist verfügbar ({mb} MB).', 'RailWorld Europe {v} is available ({mb} MB).'],
  unsigned: ['Let op: dit bestand is niet digitaal ondertekend. De SHA-256-controlesom wordt automatisch gecontroleerd.', 'Attention : ce fichier n’est pas signé numériquement. La somme de contrôle SHA-256 est vérifiée automatiquement.', 'Achtung: Diese Datei ist nicht digital signiert. Die SHA-256-Prüfsumme wird automatisch geprüft.', 'Note: this file is not digitally signed. The SHA-256 checksum is verified automatically.'],
  serverDown: ['Server niet bereikbaar.', 'Serveur injoignable.', 'Server nicht erreichbar.', 'Server not reachable.'],
  checksum: ['controlesom klopt niet; update geannuleerd', 'somme de contrôle incorrecte ; mise à jour annulée', 'Prüfsumme stimmt nicht; Update abgebrochen', 'checksum mismatch; update cancelled'],
  downloaded: ['Update gedownload', 'Mise à jour téléchargée', 'Update heruntergeladen', 'Update downloaded'],
  macUpdate: ['Automatisch bijwerken is op macOS nog niet beschikbaar. Download de nieuwe versie via het Download Center op de website.', 'La mise à jour automatique n’est pas encore disponible sur macOS. Téléchargez la nouvelle version depuis le Download Center du site web.', 'Automatische Updates sind unter macOS noch nicht verfügbar. Lade die neue Version im Download Center auf der Website herunter.', 'Automatic updates are not yet available on macOS. Download the new version from the Download Center on the website.'],
  installWith: ['Installeer met:', 'Installer avec :', 'Installieren mit:', 'Install with:'],
  updFailed: ['Update mislukt', 'Échec de la mise à jour', 'Update fehlgeschlagen', 'Update failed'],
  checkUpd: ['Controleren op updates', 'Rechercher des mises à jour', 'Nach Updates suchen', 'Check for updates'],
  website: ['Website en account', 'Site web et compte', 'Website und Konto', 'Website and account'],
  clearCache: ['Gedownloade inhoud verwijderen', 'Supprimer le contenu téléchargé', 'Heruntergeladene Inhalte löschen', 'Delete downloaded content'],
  clearAsk: ['Alle gedownloade routes en treinen verwijderen? Ze worden opnieuw gedownload als je ze speelt.', 'Supprimer toutes les lignes et tous les trains téléchargés ? Ils seront de nouveau téléchargés lorsque vous y jouerez.', 'Alle heruntergeladenen Strecken und Züge löschen? Sie werden beim Spielen erneut heruntergeladen.', 'Delete all downloaded routes and trains? They will be downloaded again when you play them.'],
  del: ['Verwijderen', 'Supprimer', 'Löschen', 'Delete'],
  cancel: ['Annuleren', 'Annuler', 'Abbrechen', 'Cancel'],
  fullscreen: ['Volledig scherm', 'Plein écran', 'Vollbild', 'Full screen'],
  reload: ['Herladen', 'Recharger', 'Neu laden', 'Reload'],
  quit: ['Afsluiten', 'Quitter', 'Beenden', 'Quit'],
  noServer: ['geen server ingesteld', 'aucun serveur configuré', 'kein Server eingestellt', 'no server configured'],
  offline: ['server niet bereikbaar', 'serveur injoignable', 'Server nicht erreichbar', 'server not reachable'],
  notLicensed: ['niet in je licentie', 'non inclus dans votre licence', 'nicht in deiner Lizenz', 'not in your licence'],
  login: ['log in om te spelen', 'connectez-vous pour jouer', 'zum Spielen anmelden', 'log in to play'],
  notDownloaded: ['deze inhoud is nog niet gedownload; maak verbinding met internet', 'ce contenu n’est pas encore téléchargé ; connectez-vous à Internet', 'dieser Inhalt ist noch nicht heruntergeladen; verbinde dich mit dem Internet', 'this content has not been downloaded yet; connect to the internet'],
  corrupt: ['gedownload bestand beschadigd', 'fichier téléchargé endommagé', 'heruntergeladene Datei beschädigt', 'downloaded file damaged'],
};
const LANGS = ['nl', 'fr', 'de', 'en'];
let cur = null;
function pick(loc) { const l = String(loc || '').slice(0, 2).toLowerCase(); return LANGS.includes(l) ? l : (l ? 'en' : 'nl'); }
function setLang(loc) { cur = pick(loc); return cur; }
function lang() { return cur || setLang(process.env.RW_LANG || process.env.LC_ALL || process.env.LANG || 'nl'); }
function T(key, vars = {}) { const row = D[key]; if (!row) return key; const s = row[LANGS.indexOf(lang())] || row[0]; return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)); }
module.exports = { T, setLang, lang, LANGS, D };
