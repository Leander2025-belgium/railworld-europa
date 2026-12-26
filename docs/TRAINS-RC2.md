# Train Experience 6.0 (10.0.0-rc.2)

## Wat er in RC2 gebeurd is

- **Geen modellen opnieuw gebouwd.** De opdracht was "bouw goede modellen niet opnieuw". De Blender-modellen uit 10.0 (TE5: M7, AM08,
  AM96, AM80, ICNG, VIRM, ICE 3/ICE T/ICE 4, TGV Duplex, M6, Vectron, HLE 18/Taurus-familie) zijn in RC1 beoordeeld en blijven zoals ze zijn.
- **Structurele GLB-validatie** van alle modellen: `tools/trainmodels/validate_rc2.mjs` (in CI via `tests/glb_rc2.test.mjs`).
  Controleert per bestand de glTF-header, JSON- en BIN-chunk, elke bufferView en accessor binnen de grenzen, indexwaarden < aantal
  vertices, primitieven met POSITION, geldige materiaalverwijzingen, en voor elk rijtuigmodel drie LOD-knopen met dalend aantal driehoeken.

## Resultaat (gemeten)

| | Aantal |
|---|---|
| GLB-bestanden | 363 (170 treintypes) |
| met fouten | **0** |
| rijtuigmodellen met 3 LOD's (LOD0/1/2) | **363 / 363** |

Dit is een structurele controle, geen visuele beoordeling. Visueel bekeken zijn de modellen in de RC1-screenshots en in de seamdrive-
beelden van RC2 (`docs/screenshots-rc2/`).
