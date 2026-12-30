# 10.2 Instant Loading – laadketen 10.1 tegen 10.2

**Gemeten in een container zonder GPU** (Chromium + SwiftShader, 4 CPU-kernen). De CPU-fasen zijn vergelijkbaar tussen de versies;
de eerste beeldopbouw (shadercompilatie) is hier vele malen trager dan op een echte GPU. Dit zijn **geen hardwaremetingen**.

- Ruwe metingen: `load102.jsonl` (36 metingen: 3 scenario's × 2 renderers × 2 versies × 3 herhalingen, elk koud én gecacht).
- Tabellen met mediaan en spreiding (min–max) per fase: `RESULTS.md` (`node tools/bench/load102report.mjs load102.jsonl --out RESULTS.md`).
- Script: `tests/e2e/load102.cjs` (hervatbaar: wat al in de JSONL staat, wordt overgeslagen).

## Resultaat van de volledige A/B (stand vóór "voorverwarmen na het eerste beeld")

- **Spel klaar** (alle CPU-opbouw, vóór het eerste beeld): **15–41 % sneller** in alle 12 combinaties.
- **Gedownload/gedecodeerd volume**: −12 % (Keulen–Frankfurt) tot −49 % (mobiel profiel).
- **Eerste speelbare beeld**: WebGL2 Oostende–Brussel −14 tot −24 %, mobiel −14 tot −17 %, Keulen–Frankfurt ±0 %.
  **WebGPU: 17–48 % trager dan 10.1.** Oorzaak gevonden: het voorverwarmen van alle shaders liep gelijktijdig met het eerste beeld.

## Na de fix (voorverwarmen na het eerste beeld; één meting per geval, `prewarm_experiment.jsonl`)

| Koude start, tijd tot speelbaar | 10.1 (mediaan van 3) | 10.2 vóór fix | 10.2 zonder voorverwarmen | **10.2 na fix** |
|---|---|---|---|---|
| WebGPU Oostende–Brussel High | 40,8 s | 51,8 s | 36,8 s | **36,4 s (−11 %)** |
| WebGPU Oostende–Brussel mobiel | 18,2 s | 24,9 s | 17,6 s | **17,3 s (−5 %)** |
| WebGL2 Oostende–Brussel High | 19,5 s | 16,7 s | – | **14,5 s (−25 %)** |
| WebGL2 Oostende–Brussel mobiel | 10,1 s | 8,7 s | – | **7,9 s (−22 %)** |

Camerawissels blijven vrij van hercompilatie (zie `docs/tests-10.2/camera/README.md`).

## Het doel van −50 % is niet gehaald

Onder SwiftShader is ±75–90 % van de tijd tot het eerste beeld shadercompilatie en softwarematig tekenen, die 10.2 niet kan
versnellen zonder het beeld te verarmen. De CPU-opbouw zelf is 15–41 % korter. Wat dat op een echte GPU betekent, moet op het toestel
gemeten worden (benchmark → laadtijd en laadtijdlijn per fase in het JSON-rapport). Er wordt hier geen hardwarecijfer geclaimd.
