// 10.0 Seamless 2.0: GPU-bronnen van een oude scène vrijgeven wanneer de renderer gedeeld blijft.
// Alleen wat NIET ook in de nieuwe scène gebruikt wordt (gedeelde treinmodellen, texturen uit caches blijven staan).
export function sceneResources(scene) {
  const geo = new Set(), mat = new Set(), tex = new Set();
  const addMat = (m) => { if (!m || mat.has(m)) return; mat.add(m); for (const k in m) { const v = m[k]; if (v && v.isTexture) tex.add(v); }
    if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v && v.isTexture) tex.add(v); } if (m.userData?.depthMat) addMat(m.userData.depthMat); };
  scene.traverse((o) => { if (o.geometry) geo.add(o.geometry); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) addMat(m); addMat(o.customDepthMaterial); addMat(o.customDistanceMaterial); });
  if (scene.environment?.isTexture) tex.add(scene.environment); if (scene.background?.isTexture) tex.add(scene.background);
  return { geo, mat, tex };
}
// geeft het aantal vrijgegeven objecten terug (pure telling, voor tests/diagnose)
export function freeSceneDiff(oldScene, keepScene) {
  const A = sceneResources(oldScene), K = keepScene ? sceneResources(keepScene) : { geo: new Set(), mat: new Set(), tex: new Set() }; let n = 0;
  for (const k of ['geo', 'mat', 'tex']) for (const x of A[k]) if (!K[k].has(x)) { try { x.dispose(); n++; } catch (e) { /* al vrij */ } }
  return n;
}
