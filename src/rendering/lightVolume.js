// 10.0 Volumetrische lichtkegels ("lichtstralen in mist") voor straat- en perronverlichting.
// Echte strooiing in een deelnemend medium wordt benaderd met een open kegel onder de lamp: de dichtheid langs de kijkstraal
// door een kegel is het grootst waar je loodrecht door het volume kijkt en nul langs de rand (|n·v|), en neemt af naar de grond.
// De zichtbaarheid volgt het weer: 's nachts bij helder weer nauwelijks, in mist/regen/sneeuw duidelijk (zoals in werkelijkheid:
// zonder deeltjes in de lucht strooit er geen licht naar de kijker). Eén InstancedMesh per chunk → één draw call.
// WebGL2: shaderinjectie (onBeforeCompile); WebGPU: zelfde formule als TSL (nodeMats, userData.lightVol).
import * as THREE from 'three';

// K: strooiing per vlak (voor- en achterkant tellen op); afgestemd op beelden: in dichte mist een zachte waas, geen massieve kegel
export const LV = { i: { value: 0 }, EDGE: 2.4, H: 1.3, K: 0.16 };
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// helderheid van de kegels: nacht × deeltjes in de lucht (mist, regen, sneeuw); begrensd (pure functie, getest)
export function lightVolumeIntensity(night, fog = 0, rain = 0, snow = 0) {
  const n = clamp01((night - 0.15) / 0.5); if (n <= 0) return 0;
  return Math.min(0.9, n * (0.05 + 0.8 * clamp01(fog) + 0.35 * clamp01(rain) + 0.3 * clamp01(snow)));
}
export function setLightVolumes(i) { LV.i.value = i; if (MAT) MAT.visible = i > 0.004; }

let GEO = null, MAT = null;
// kegel onder de armatuur (lamp op 6,0 m, 1,15 m uit de mast); uv.y = 1 bij de lamp, 0 op de grond
export function lightVolumeGeometry() {
  if (GEO) return GEO; GEO = new THREE.CylinderGeometry(0.28, 3.1, 5.9, 20, 1, true); GEO.translate(1.15, 2.95, 0); return GEO;
}
export function lightVolumeMaterial() {
  if (MAT) return MAT;
  MAT = new THREE.MeshBasicMaterial({ color: 0xffd6a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 1 });
  MAT.userData.lightVol = true; MAT.visible = LV.i.value > 0.004;
  MAT.onBeforeCompile = (sh) => {
    sh.uniforms.uLV = LV.i;
    sh.vertexShader = 'varying vec3 vLvN; varying vec3 vLvP; varying float vLvH;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vLvP = mvPosition.xyz; vLvH = uv.y;
      #ifdef USE_INSTANCING
        vLvN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
      #else
        vLvN = normalize(normalMatrix * normal);
      #endif`);
    sh.fragmentShader = 'uniform float uLV; varying vec3 vLvN; varying vec3 vLvP; varying float vLvH;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      { float e = pow(abs(dot(normalize(vLvN), normalize(-vLvP))), ${LV.EDGE.toFixed(2)}); float h = pow(0.2 + 0.8 * clamp(vLvH, 0.0, 1.0), ${LV.H.toFixed(2)}) * smoothstep(0.0, 0.06, 1.0 - vLvH);
        diffuseColor.a *= ${LV.K.toFixed(3)} * uLV * e * h; }`);
  };
  MAT.customProgramCacheKey = () => 'lightVol10';
  return MAT;
}
