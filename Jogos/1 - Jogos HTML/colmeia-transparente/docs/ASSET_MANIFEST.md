# Manifesto de Assets & Relatório de Melhorias

## Assets Locais (100% Offline)

- `vendor/three-0.160.0/build/three.module.js` — Núcleo Three.js r160.0.
- `vendor/three-0.160.0/examples/jsm/` — OrbitControls, EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass, RoomEnvironment.
- `original/colmeia-transparente.original.html` — Cópia preservada da implementação original.
- Texturas PBR (madeira, solo, grama, pedra, asas nervuradas, omatídios) geradas proceduralmente em `CanvasTexture` sem dependência de CDN externa.

## Principais Melhorias sobre o Original

1. **Estrutura modular ES6**: Separação limpa entre simulação pura (testável em Node.js) e renderização Three.js.
2. **Anatomia e Castas**: Substituição de esferas simples por anatomia de *Apis mellifera* (olhos facetados, 3 ocelos, antenas, probóscide animada, 2 pares de asas nervuradas com iridescência, 6 pernas com corbículas) e 9 funções/castas.
3. **Favos e Produção de Mel**: 48 células individuais por quadro com 11 estados, visualização frente/verso, modo Raio-X, Mapa Térmico, Ocupação e balanço de massa explícito sem descartes silenciosos.
4. **Ecossistema Completo**: 12 espécies botânicas, 18 canteiros, fonte de água, estação laboratorial com microscópio virtual e organismos secundários (borboletas, libélulas, joaninhas, formigas, besouros, aranha, pássaro).
