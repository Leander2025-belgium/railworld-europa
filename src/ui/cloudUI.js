import { setIconText } from './icons.js'; // 10.2 Mobile UI 3.0
// 9.4 Online-onderdelen in het hoofdmenu: account (ingelogd als …, licentie, uitloggen) en Cloud Save (status, nu synchroniseren,
// herstelpunt, versies terugzetten, conflict oplossen). Alleen actief op het online platform; lokaal (ZIP) verandert er niets.
import { _t, locale } from '../core/i18n.js';
import { platformApi, AccountService } from '../platform/account.js';
import { licenseStatus } from '../platform/license.js';
import { CloudSave } from '../save/cloud.js';
import { VERSION } from '../core/version.js';
import { settings } from '../core/settings.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (t) => { try { return new Date(t).toLocaleString(locale()); } catch { return String(t); } };
const RELOAD_FLAG = 'rw.cloud.reloaded';
const TXT = {
  nl: { title: '☁ Account &amp; Cloud Save', as: 'Ingelogd als', offl: '(offline – laatst gecontroleerde licentie)', lic: 'Licentie', until: 'geldig tot', offUntil: 'offline tot', slots: 'save-slot(s)', cOff: 'offline – wijzigingen worden later geüpload', cSynced: 'laatst gesynchroniseerd', ver: 'versie', cNever: 'nog niet gesynchroniseerd', cDirty: 'lokale wijzigingen nog niet geüpload', conf: '<b>' + 'Conflict:' + '</b> op een ander apparaat is intussen een nieuwere stand opgeslagen', keep: 'Deze stand houden', useS: 'Stand van de server laden', safe: 'Er gaat niets verloren: de andere stand blijft als versie bewaard (server) of als lokale reservekopie.', sync: 'Nu synchroniseren', point: 'Herstelpunt maken', manage: 'Account beheren', logout: 'Uitloggen', close: 'Sluiten', versions: 'Versies op de server', restore: 'Terugzetten', restoreQ: 'Deze versie terugzetten? De huidige stand blijft als versie bewaard.', loaded: 'Cloudstand geladen – game wordt opnieuw gestart', noNet: 'Geen verbinding – later opnieuw', choose: 'Conflict – kies welke stand je houdt', updated: 'Cloud Save bijgewerkt', pointDone: 'Herstelpunt gemaakt', pointName: 'Herstelpunt' },
  en: { title: '☁ Account &amp; Cloud Save', as: 'Signed in as', offl: '(offline – last verified licence)', lic: 'Licence', until: 'valid until', offUntil: 'offline until', slots: 'save slot(s)', cOff: 'offline – changes will be uploaded later', cSynced: 'last synced', ver: 'version', cNever: 'not synced yet', cDirty: 'local changes not uploaded yet', conf: '<b>' + 'Conflict:' + '</b> a newer state was saved on another device in the meantime', keep: 'Keep this state', useS: 'Load the server state', safe: 'Nothing is lost: the other state is kept as a version (server) or as a local backup.', sync: 'Sync now', point: 'Create restore point', manage: 'Manage account', logout: 'Sign out', close: 'Close', versions: 'Versions on the server', restore: 'Restore', restoreQ: 'Restore this version? The current state is kept as a version.', loaded: 'Cloud state loaded – restarting the game', noNet: 'No connection – will retry later', choose: 'Conflict – choose which state to keep', updated: 'Cloud Save updated', pointDone: 'Restore point created', pointName: 'Restore point' },
  fr: { title: '☁ Account &amp; Cloud Save', as: 'Connecté en tant que', offl: '(hors ligne – dernière licence vérifiée)', lic: 'Licence', until: 'valable jusqu’au', offUntil: 'hors ligne jusqu’au', slots: 'emplacement(s) de sauvegarde', cOff: 'hors ligne – les modifications seront envoyées plus tard', cSynced: 'dernière synchronisation', ver: 'version', cNever: 'pas encore synchronisé', cDirty: 'modifications locales pas encore envoyées', conf: '<b>' + 'Conflit :' + '</b> un état plus récent a été enregistré entre-temps sur un autre appareil', keep: 'Garder cet état', useS: 'Charger l’état du serveur', safe: 'Rien n’est perdu : l’autre état est conservé comme version (serveur) ou comme copie locale.', sync: 'Synchroniser', point: 'Créer un point de restauration', manage: 'Gérer le compte', logout: 'Se déconnecter', close: 'Fermer', versions: 'Versions sur le serveur', restore: 'Restaurer', restoreQ: 'Restaurer cette version ? L’état actuel est conservé comme version.', loaded: 'État cloud chargé – redémarrage du jeu', noNet: 'Pas de connexion – nouvel essai plus tard', choose: 'Conflit – choisissez l’état à garder', updated: 'Cloud Save mis à jour', pointDone: 'Point de restauration créé', pointName: 'Point de restauration' },
  de: { title: '☁ Account &amp; Cloud Save', as: 'Angemeldet als', offl: '(offline – zuletzt geprüfte Lizenz)', lic: 'Lizenz', until: 'gültig bis', offUntil: 'offline bis', slots: 'Speicherplätze', cOff: 'offline – Änderungen werden später hochgeladen', cSynced: 'zuletzt synchronisiert', ver: 'Version', cNever: 'noch nicht synchronisiert', cDirty: 'lokale Änderungen noch nicht hochgeladen', conf: '<b>' + 'Konflikt:' + '</b> auf einem anderen Gerät wurde inzwischen ein neuerer Stand gespeichert', keep: 'Diesen Stand behalten', useS: 'Stand vom Server laden', safe: 'Nichts geht verloren: der andere Stand bleibt als Version (Server) oder als lokale Sicherung erhalten.', sync: 'Jetzt synchronisieren', point: 'Wiederherstellungspunkt erstellen', manage: 'Konto verwalten', logout: 'Abmelden', close: 'Schließen', versions: 'Versionen auf dem Server', restore: 'Wiederherstellen', restoreQ: 'Diese Version wiederherstellen? Der aktuelle Stand bleibt als Version erhalten.', loaded: 'Cloud-Stand geladen – Spiel wird neu gestartet', noNet: 'Keine Verbindung – später erneut', choose: 'Konflikt – wähle, welchen Stand du behältst', updated: 'Cloud Save aktualisiert', pointDone: 'Wiederherstellungspunkt erstellt', pointName: 'Wiederherstellungspunkt' },
};
const L = () => TXT[settings.lang] || TXT.en;

export async function installCloud(app) {
  const O = globalThis.__RW_ONLINE; if (!O || (O.mode !== 'online' && O.mode !== 'offline')) return null;
  const ui = app.ui, acc = new AccountService(), lic = licenseStatus();
  const cloud = new CloudSave({ api: (m, p, b, o) => platformApi(m, p, b, o), gameVersion: VERSION });
  const bar = document.querySelector('.sysBtns'); const btn = document.createElement('button'); btn.id = 'btnCloud'; bar?.prepend(btn);
  const label = () => { const i = cloud.info(); setIconText(btn, O.mode === 'offline' ? '☁ offline' : i.state === 'conflict' ? '☁ ⚠ conflict' : i.state === 'syncing' ? '☁ …' : i.dirty ? '☁ ●' : '☁ ✓'); btn.title = _t('Account en Cloud Save'); };
  cloud.on(label); label();
  const panel = async () => {
    const i = cloud.info(); let versions = [];
    if (O.mode === 'online') { try { versions = (await cloud.versions()).versions || []; } catch { } }
    const X = L();
    const conflict = i.state === 'conflict' ? `<div class="bad">${X.conf}${i.conflict?.server?.device ? ' (' + esc(i.conflict.server.device) + ')' : ''}${i.conflict?.server?.updatedAt ? ' · ' + esc(when(i.conflict.server.updatedAt)) : ''}.</div>
      <div class="row"><button id="cKeepLocal">${X.keep}</button><button id="cUseServer">${X.useS}</button></div><p class="small muted">${X.safe}</p>` : '';
    const m = ui.modal(`<h2>${X.title}</h2>
      <p>${X.as} <b>${esc(O.user?.username)}</b>${O.mode === 'offline' ? ' <span class="muted">' + X.offl + '</span>' : ''}</p>
      <p class="small">${X.lic}: <b>${esc(lic.name || lic.edition || '–')}</b>${lic.expiresAt ? ' · ' + X.until + ' ' + esc(when(lic.expiresAt)) : ''}${lic.offlineUntil ? ' · ' + X.offUntil + ' ' + esc(when(lic.offlineUntil)) : ''} · ${lic.saveSlots} ${X.slots}</p>
      <p class="small">${_t('Cloud:')} ${O.mode === 'offline' ? X.cOff : i.syncedAt ? X.cSynced + ' ' + esc(when(i.syncedAt)) + ' (' + X.ver + ' ' + esc(i.version) + ')' : X.cNever}${i.dirty ? ' · ' + X.cDirty : ''}${i.error ? ' · <span class="bad">' + esc(i.error) + '</span>' : ''}</p>
      ${conflict}
      <div class="row">${O.mode === 'online' ? `<button id="cSync">${X.sync}</button><button id="cPoint">${X.point}</button>` : ''}<button id="cManage">${X.manage}</button>${O.mode === 'online' ? `<button id="cLogout">${X.logout}</button>` : ''}<button id="cClose">${X.close}</button></div>
      ${versions.length ? `<h3>${X.versions}</h3><div class="small">${versions.slice(0, 15).map((v) => `<div class="row"><span>${esc(when(v.created_at))} · v${esc(v.version)} · ${esc(v.kind)}${v.label ? ' · ' + esc(v.label) : ''}</span><button data-restore="${esc(v.id)}">${X.restore}</button></div>`).join('')}</div>` : ''}`);
    const $ = (id) => m.querySelector('#' + id);
    const after = async (r) => { if (r?.downloaded) { ui.toast(X.loaded, 'info'); setTimeout(() => location.reload(), 600); return; } if (r?.error) ui.toast('Cloud: ' + r.error, 'bad'); else if (r?.offline) ui.toast(X.noNet, 'warn'); else if (r?.conflict) ui.toast(X.choose, 'warn'); else ui.toast(X.updated, 'good'); ui.closeModal(); };
    $('cClose').onclick = () => ui.closeModal(); $('cManage').onclick = () => window.open('/' + (TXT[settings.lang] ? settings.lang : 'en') + '/account/', '_blank', 'noopener');
    if ($('cSync')) $('cSync').onclick = async () => { const p = await cloud.pull(); if (p?.conflict || p?.downloaded || p?.error) return after(p); after(await cloud.push({ kind: 'manual' })); };
    if ($('cPoint')) $('cPoint').onclick = async () => { await cloud.push({ kind: 'manual' }); try { await cloud.restorePoint(X.pointName + ' ' + new Date().toLocaleString(locale())); ui.toast(X.pointDone, 'good'); } catch (e) { ui.toast(e.message, 'bad'); } ui.closeModal(); };
    if ($('cLogout')) $('cLogout').onclick = async () => { if (cloud.dirty) await cloud.push({ kind: 'exit' }); acc.signOut(); };
    if ($('cKeepLocal')) $('cKeepLocal').onclick = async () => after(await cloud.resolve('local'));
    if ($('cUseServer')) $('cUseServer').onclick = async () => after(await cloud.resolve('server'));
    m.querySelectorAll('[data-restore]').forEach((b) => b.onclick = async () => { if (!confirm(X.restoreQ)) return; await cloud.push({ kind: 'manual' }); try { after(await cloud.restore(Number(b.dataset.restore) || b.dataset.restore)); } catch (e) { ui.toast(e.message, 'bad'); } });
  };
  btn.onclick = panel;
  if (O.mode === 'online') {
    // bij het opstarten: nieuwere cloudstand binnenhalen (eenmalig herladen zodat alle modules de nieuwe stand lezen), conflict tonen
    const r = await cloud.pull();
    if (r?.downloaded && !sessionStorage.getItem(RELOAD_FLAG)) { sessionStorage.setItem(RELOAD_FLAG, '1'); app._reloading = true; location.reload(); return cloud; }
    sessionStorage.removeItem(RELOAD_FLAG);
    if (r?.conflict) panel(); else if (r?.none || cloud.dirty) cloud.push();
    cloud.autoSync();
  }
  app.cloud = cloud; return cloud;
}
