// 9.7.1: objecten die definitief uit de scène verdwijnen ook bij de renderer afmelden.
// three.js' WebGPU-renderer bewaart per (object, materiaal) een "render object" met sterke verwijzingen naar object, geometrie
// en materiaal, en ruimt dat pas op bij een 'dispose'-gebeurtenis van het object of het materiaal. Alleen de geometrie vrijgeven
// (zoals voor WebGL volstaat) liet daardoor elke verwijderde chunk in het geheugen staan (gemeten ~12 MB JS-heap per km).
// Voor WebGL is dit een no-op (daar luistert alleen InstancedMesh, die bij verwijderen toch weg mag).
export function releaseRender(root) {
  if (!root) return; root.traverse(o => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !(o.isInstancedMesh && o.userData?.asset)) o.dispatchEvent({ type: 'dispose' }); });
}
