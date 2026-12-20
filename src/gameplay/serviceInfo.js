// 9.7.1 Destination Intelligence — één bron voor alle ritgegevens van de spelertrein.
// HUD, cabine, treindisplays, stationsborden, omroepen, RailPhone, planner en multiplayer lezen dezelfde velden, zodat
// nergens een andere bestemming verschijnt. Er wordt onderscheid gemaakt tussen:
//   finalDest   – eindbestemming van de dienst (zoals op het treindisplay), ook als die buiten de speelbare wereld ligt
//   sectionEnd  – einde van het huidige speelbare deel (waar de overgang of het einde van de rit plaatsvindt)
//   playableEnd – laatste station dat in het spel bereikt wordt (over alle delen van de doorgaande dienst)
//   nextStop    – volgende halte
//   transition  – overgang naar het volgende deel (doorrijden of kopmaken), of null
//   changed     – tijdelijk gewijzigde bestemming (verstoring): plannedDest ≠ finalDest
import { normName } from './through.js';

export function serviceInfo(game) {
  const sim = game?.playerTrain, run = game?.playerRun || sim?.run; if (!run) return null;
  const T = game.through, P = T?.plan, legs = P?.legs || [], i = T?.legIdx ?? 0, next = legs[i + 1] || null;
  const last = run.stops[run.stops.length - 1], finalDest = run.dest || last?.name || '', planned = run.destPlanned || finalDest;
  const onRoute = !!last && normName(finalDest) === normName(last.name);
  // zonder plan: de bestemming ligt op deze route, of buiten de speelbare wereld (eerlijk melden)
  const reachable = P ? !!P.reachable : onRoute || normName(planned) === normName(last?.name);
  const nx = sim?.nextStop || null;
  return {
    trainNo: run.id, line: run.line || null, product: run.product || null, origin: run.origin || run.stops[0]?.name || '',
    finalDest, plannedDest: planned, changed: planned !== finalDest,
    sectionEnd: last?.name || '', playableEnd: P ? (P.playableEnd || last?.name || '') : last?.name || '', reachable,
    reason: P ? P.reason || null : reachable ? null : 'outside',
    nextStop: nx ? { name: nx.name, station: nx.station, arr: nx.arr ?? null, dep: nx.dep ?? null, track: nx.track ?? null } : null,
    leg: legs.length ? { i: i + 1, n: legs.length } : null,
    transition: next ? { at: last?.name || '', kind: next.reverseAtStart ? 'reverse' : 'continue', nextEnd: next.endName || '', nextId: next.id } : null,
  };
}

// korte tekstregel voor HUD/RailPhone ('speelbaar tot X · kopmaken in Y')
export function serviceLine(si, t) {
  if (!si) return ''; const parts = [];
  if (si.transition) parts.push(`${t('thr.transition')} ${si.transition.at}${si.transition.kind === 'reverse' ? ' (' + t('thr.reverse') + ')' : ''}`);
  if (si.playableEnd && normName(si.playableEnd) !== normName(si.finalDest)) parts.push(`${t('thr.section')} ${si.playableEnd}`);
  if (!si.reachable) parts.push(t('svc.notPlayable'));
  if (si.changed) parts.push(`${t('svc.changed')} (${si.plannedDest} → ${si.finalDest})`);
  if (si.leg && si.leg.n > 1) parts.push(t('thr.leg', { i: si.leg.i, n: si.leg.n }));
  return parts.join(' · ');
}
