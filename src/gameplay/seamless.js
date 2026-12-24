// 10.0 Seamless World Engine – pure hulpfuncties (testbaar zonder browser).
// Wanneer het volgende deel van een doorgaande dienst op de achtergrond voorbereid wordt: zodra de (vertraagde) aankomst aan
// het einde van dit deel binnen `lead` seconden speeltijd ligt. Zo staat er niet de hele rit een tweede wereld in het geheugen,
// en is er genoeg tijd om op te bouwen (in de praktijk enkele seconden tot een halve minuut).
export const SEAMLESS_LEAD = 420;
export function seamlessDue(lastArr, now, delay = 0, lead = SEAMLESS_LEAD) {
  if (lastArr == null || !Number.isFinite(lastArr) || !Number.isFinite(now)) return false;
  let rem = lastArr + Math.max(0, delay || 0) - now; if (rem < -43200) rem += 86400; // over middernacht
  return rem <= lead;
}
