# Bekende beperkingen (eerlijk overzicht)

Deze update is groot, maar niet alles uit de wensenlijst is (volledig) gerealiseerd.

## Niet gerealiseerd
* **WebGPU**: niet geïmplementeerd. De game gebruikt WebGL2. Een WebGPU-pad zou de shaders en post-processing dubbel vergen.
* **OpenStreetMap/OpenRailwayMap/hoogtedata**: niet geïmporteerd, want die bronnen waren vanuit de bouwomgeving niet bereikbaar. Het tracé loopt door echte station- en plaatscoördinaten; de bochten tussendoor zijn gladde benaderingen.
* **Andere routes** (Berlijn, Frankfurt, …): niet gebouwd. De architectuur ondersteunt ze wel via `data/routes/`; het menu toont ze daarom bewust niet.
* **Tunnels**: zitten niet op dit traject (ook in werkelijkheid niet). Er is ook geen tunnelgeneratie.
* **Echte geluidsopnames en GLTF-modellen**: alles is synthetisch of procedureel. Er zijn geen licentievrije bestanden toegevoegd.
* **ETCS**: alleen als eigenschap in de treindata (getoond in de collectie). Er is geen ETCS-cabinedisplay of ETCS-supervisie; deze lijn rijdt met PZB/LZB.
* **H/V-seinen, rangeerseinen (Sh) en echt rangeren**: niet gesimuleerd. Er zijn alleen Ks-seinen; AI-goederentreinen gebruiken de opstelsporen van Maschen.
* **Omleiden via het tegenspoor (Gleiswechselbetrieb)**: niet mogelijk. Omleiden kan alleen via inhaal- en zijsporen.
* **Multiplayer**: alleen voorbereid. `src/net/protocol.js` bevat snapshots, diffs en een loopback-transport; er zijn bewust geen multiplayerknoppen.
* **Occlusion culling, texturecompressie (KTX2) en LOD-modellen per trein**: niet aanwezig. Wel aanwezig: chunk-streaming, frustum culling per chunk, instancing, gecachte geometrie per rijtuigtype, een Web Worker, floating origin, opruimen van chunks en een limiet op het aantal getekende AI-treinen.

## Vereenvoudigd
* **Fysica**: per trein als één massa (geen koppelkrachten tussen voertuigen). PZB 90 is benaderd voor zugart O; LZB-curves zijn vereenvoudigd.
* **Stations** zijn herkenbaar maar geen nauwkeurige bouwkundige kopieën. Hannover Hbf ligt in werkelijkheid verhoogd; hier gelijkvloers met een onderdoorgang.
* **Dienstregeling** is fictief maar realistisch opgebouwd. De S3 (Hamburg) rijdt hier mee op het hoofdspoor; in werkelijkheid heeft die eigen sporen.
* **Interieur-NPC's** zitten stil. AI-reizigers in stations lopen over vaste routes zonder volledige padvinding.
* **Cabine**: één generiek bureau per familie (ICE/EMU/loc/stoom), geen exacte replica per type. Knoplabels in de cabine-tooltip zijn alleen Nederlands.
* **Weer**: plassen zijn gesimuleerd als glanzendere ondergrond (geen decals).

## Getest, maar beperkt
* **Prestaties**: alleen gemeten met software-rendering (SwiftShader) in een headless browser. Die cijfers zeggen weinig over echte GPU's (zie `TESTS.md`). 60 FPS op desktop en 30 FPS op mobiel kon ik niet verifiëren.
* **Mobiele bediening**: alleen getest op schermformaat (Playwright-viewport), niet op een echt toestel.
* **Geluid en spraak**: kon ik niet beluisteren in de testomgeving.
- Uelzen: het terreingras kan door de bestrating van het stationsvoorplein heen steken.
