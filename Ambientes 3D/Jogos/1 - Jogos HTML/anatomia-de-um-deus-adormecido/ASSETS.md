# Manifesto de assets

Todos procedurais e originais; nenhum GLB, imagem externa ou serviço pago. Contagens são parâmetros de geração, não medições de GPU.

| ID | Função | Técnica / orçamento (perfil Equilibrado) | Fallback |
|---|---|---|---|
| A01 | Superfície com costelas | PlaneGeometry 112² (≈25 mil tri) + fBm + 7 cristas gaussianas; cor por vértice e textura de detalhe procedural 256² | 72² no Econômico |
| A02 | Abertura respiratória | 12 pétalas articuladas + garganta (≈1 mil tri) | — |
| A03 | Cavidade do órgão | casca elipsoidal deformada, 9 arcos de seção variável, 5 membranas | menos segmentos |
| A04 | Rede vascular | 10 CatmullRom em tubos com LOD radial 6–12 | — |
| A05 | Células/partículas | 3 InstancedMesh (disco, esfera, icosaedro), 160–800 | menos instâncias |
| A06 | Rochas, musgo, líquen | 3 InstancedMesh 60–320 / 160–1000 / 120–600 | menos instâncias |
| CAP | Capilares | tubos ramificados por semente, filamentos, células, poeira (Points) | profundidade 1–3 |
| AUD | Áudio | Web Audio (ruído filtrado, osciladores) | sem som |
| DEP | Three.js r187 | `vendor/`, licença MIT em `vendor/LICENSE` | — |
