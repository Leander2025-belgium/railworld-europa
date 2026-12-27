# Hardware-benchmarkrapport 10.1.0

Gegenereerd met `tools/bench/report101.mjs` uit ingebouwde prestatietests (JSON). Alleen de groep **echte GPU** bevat hardwaremetingen; virtuele GPU's en softwarerendering (SwiftShader, llvmpipe, WARP) worden apart getoond en zijn geen hardwaretest.

> **Er zijn (nog) geen metingen op echte hardware in dit rapport.** Zie docs/HARDWARE-TEST-10.1.md voor de testprocedure.

## softwarerendering (geen hardwaretest)

| GPU | renderer | profiel | scenario | scherm | gem. FPS | 1%-low | p95 ms | CPU p50 ms | draw calls | heap MB | heapgroei MB | frames |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) | webgl2 | m4balanced | route | 1280×720@1x | 0.6 | 0.2 | 4253 | 615.9 | 3252 | 215 | 0 | 122 |
| ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver) | webgl2 | m4battery | route | 1280×720@1x | 0.9 | 0.3 | 2775.9 | 408.1 | 2587 | 215 | 0 | 122 |

