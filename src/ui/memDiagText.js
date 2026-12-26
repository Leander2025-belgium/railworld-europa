// RC2 Memory Engine 2.0: geheugendiagnose als leesbare tekst (Instellingen → Geheugen). Labels via het centrale vertaalsysteem.
import { t } from '../core/i18n.js';
export function memDiagText(D) {
  const n = (x, u = '') => (x == null ? '—' : x + u), L = [];
  L.push(`${t('memd.profile')}: ${D.profile} GB${D.auto ? ' (' + t('memd.auto') + ')' : ''} · ${t('memd.pressure')}: ${D.pressure}/2 · ${t('memd.budget')}: ${D.heapBudgetMB} MB`);
  L.push(`${t('memd.heap')}: ${n(D.jsHeap.usedMB, ' MB')} / ${n(D.jsHeap.totalMB, ' MB')} (${t('memd.limit')} ${n(D.jsHeap.limitMB, ' MB')})${D.jsHeap.usedMB == null ? ' – ' + t('memd.noHeap') : ''}`);
  L.push(`${t('memd.gpu')}: ${n(D.gpu.geometries)} ${t('memd.geos')} · ${n(D.gpu.textures)} ${t('memd.texs')} (${t('memd.gpuNote')})`);
  L.push(D.process ? `${t('memd.proc')}: ${D.process.totalMB} MB (${Object.entries(D.process.byType).map(([k, v]) => k + ' ' + v + ' MB').join(', ')})` : `${t('memd.proc')}: — (${t('memd.procNone')})`);
  L.push(`${t('memd.world')}: ${n(D.world.chunks)} ${t('memd.chunks')}`);
  if (D.cities) L.push(`${t('memd.cities')}: ${t('memd.awake')} ${D.cities.awake.join(', ') || '—'} · ${t('memd.sleeping')} ${D.cities.sleeping.join(', ') || '—'} · ${t('memd.cells')} ${D.cities.cells} · ${t('memd.sleepAt')} ${D.cities.sleepAtM ? (D.cities.sleepAtM / 1000).toFixed(1) + ' km' : t('memd.never')}`);
  L.push(`${t('memd.adapt')}: ${D.adaptLevel}/3${D.guard ? ` · ${t('memd.checks')} ${D.guard.checks}, ${t('memd.overs')} ${D.guard.pressure}${D.guard.actions.length ? ' (' + D.guard.actions.join(', ') + ')' : ''}` : ''}`);
  return L.join('\n');
}
