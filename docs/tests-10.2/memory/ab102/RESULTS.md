# Geheugen-A/B 10.1 tegen 10.2 – gemeten resultaten

Bron: `docs/tests-10.2/memory/ab102` (24 metingen, `tools/bench/memab102.sh` → `tests/e2e/mem102.cjs`).

**Let op:** container zonder GPU (Chromium + SwiftShader). Het GPU-proces houdt hier de *softwarematige* GPU-buffers in gewoon RAM; op echte hardware staan die in videogeheugen (of gedeeld geheugen op Apple Silicon/iPhone). RSS telt gedeeld geheugen per proces dubbel; PSS telt het één keer. Waarden in MB: mediaan (min–max) over de herhalingen.

## kf_high · webgl2

| | 10.1 (n=3) | 10.2 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Piek-RSS alle processen | 2442 (2437–2457) | 2310 (2303–2341) | −5 % |
| **Piek-PSS (zonder dubbeltelling)** | 2031 (2027–2046) | 1898 (1892–1930) | −7 % |
| RSS aan het eind | 2391 (2386–2409) | 2269 (2268–2282) | −5 % |
| GPU-proces bij de piek | 983 (983–988) | 847 (828–970) | −14 % |
| Rendererproces bij de piek | 1129 (1125–1140) | 1145 (1010–1163) | +1 % |
| JS-heap piek | 138 (135–145) | 136 (132–153) | −1 % |
| JS-heap aan het eind (na gc) | 309 (285–310) | 264 (249–265) | −15 % |

## kf_high · webgpu

| | 10.1 (n=3) | 10.2 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Piek-RSS alle processen | 3622 (3578–3732) | 3577 (3515–3768) | −1 % |
| **Piek-PSS (zonder dubbeltelling)** | 3178 (3102–3226) | 3117 (3047–3324) | −2 % |
| RSS aan het eind | 3199 (3096–3205) | 3100 (3066–3107) | −3 % |
| GPU-proces bij de piek | 1524 (1491–1565) | 1569 (1523–1569) | +3 % |
| Rendererproces bij de piek | 1777 (1684–1913) | 1679 (1664–1870) | −6 % |
| JS-heap piek | 345 (328–393) | 416 (327–464) | +21 % |
| JS-heap aan het eind (na gc) | 400 (390–404) | 320 (316–336) | −20 % |

## ost_mobile · webgl2

| | 10.1 (n=3) | 10.2 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Piek-RSS alle processen | 2110 (2064–2128) | 1970 (1945–1972) | −7 % |
| **Piek-PSS (zonder dubbeltelling)** | 1704 (1658–1721) | 1564 (1539–1565) | −8 % |
| RSS aan het eind | 1884 (1861–1885) | 1809 (1805–1810) | −4 % |
| GPU-proces bij de piek | 619 (605–626) | 579 (576–580) | −6 % |
| Rendererproces bij de piek | 1162 (1129–1172) | 1062 (1037–1067) | −9 % |
| JS-heap piek | 353 (350–359) | 198 (197–199) | −44 % |
| JS-heap aan het eind (na gc) | 225 (219–226) | 221 (219–223) | −2 % |

## ost_mobile · webgpu

| | 10.1 (n=3) | 10.2 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Piek-RSS alle processen | 2812 (2721–2813) | 2762 (2700–2788) | −2 % |
| **Piek-PSS (zonder dubbeltelling)** | 2354 (2282–2362) | 2281 (2246–2349) | −3 % |
| RSS aan het eind | 2388 (2321–2406) | 2188 (2176–2259) | −8 % |
| GPU-proces bij de piek | 1005 (1004–1018) | 914 (893–934) | −9 % |
| Rendererproces bij de piek | 1466 (1390–1481) | 1520 (1480–1526) | +4 % |
| JS-heap piek | 408 (383–478) | 404 (388–407) | −1 % |
| JS-heap aan het eind (na gc) | 221 (221–223) | 224 (220–224) | +1 % |

## Samenvatting tegen het doel (−25 % piekgeheugen)

| Scenario | Renderer | Maat | 10.1 | 10.2 | verschil | doel −25 % |
|---|---|---|---|---|---|---|
| kf_high | webgl2 | piek-RSS | 2442 | 2310 | −5 % | niet gehaald |
| kf_high | webgl2 | piek-PSS | 2031 | 1898 | −7 % | niet gehaald |
| kf_high | webgl2 | JS-heap eind | 309 | 264 | −15 % | niet gehaald |
| kf_high | webgpu | piek-RSS | 3622 | 3577 | −1 % | niet gehaald |
| kf_high | webgpu | piek-PSS | 3178 | 3117 | −2 % | niet gehaald |
| kf_high | webgpu | JS-heap eind | 400 | 320 | −20 % | niet gehaald |
| ost_mobile | webgl2 | piek-RSS | 2110 | 1970 | −7 % | niet gehaald |
| ost_mobile | webgl2 | piek-PSS | 1704 | 1564 | −8 % | niet gehaald |
| ost_mobile | webgl2 | JS-heap eind | 225 | 221 | −2 % | niet gehaald |
| ost_mobile | webgpu | piek-RSS | 2812 | 2762 | −2 % | niet gehaald |
| ost_mobile | webgpu | piek-PSS | 2354 | 2281 | −3 % | niet gehaald |
| ost_mobile | webgpu | JS-heap eind | 221 | 224 | +1 % | niet gehaald |
