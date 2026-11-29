# Arquitetura — Maison Amélie 3D

## Visão Geral
O simulador foi estruturado em 24+ módulos ES independentes sob `src/`, mantendo separação clara entre estado/simulação, representação 3D, áudio, partículas, persistência e interface. Um script de build (`scripts/build.mjs`) empacota todos os módulos e o motor offline Three.js r168 (comprimido em gzip/base64) em um único `index.html` autônomo (`<!DOCTYPE html>`), além de gerar `dev.html` para desenvolvimento modular.

## Módulos
- `src/core/Config.js`: Constantes, formatos de bolo, massas, recheios, coberturas, acabamentos, 12 bicos, perfis de qualidade e 5 modos de iluminação.
- `src/core/Utils.js`: Utilitários determinísticos (`rng`), interpolação, mistura de cores e download de blobs.
- `src/core/Engine.js`: Carregamento híbrido do Three.js r168 (CDN com timeout e fallback automático para `offlineEngine` via `DecompressionStream`) e criação do `WebGLRenderer` com ACESFilmic.
- `src/core/QualityManager.js`: 4 perfis (`Cinema`, `Alto`, `Equilibrado`, `Leve`) + `Auto` com histerese de FPS e ajuste dinâmico de DPR e sombras.
- `src/core/Diagnostics.js`: Testes unitários integrados de serialização, limites, migração v1→v2 e integridade de estado.
- `src/scene/Materials.js`: Materiais procedurais (mármore com veios, madeira, porcelana, aço, latão, vidro, massa com porosidade, creme com sheen/clearcoat, chocolate e frutas).
- `src/scene/Lighting.js`: PMREM `RoomEnvironment`, sombras suaves PCF, luz de forno, spot de estúdio e 5 modos de iluminação.
- `src/scene/World.js`: Cenário completo da confeitaria francesa (ilha de mármore, armários, prateleiras, forno interativo, batedeira planetária, vitrine refrigerada, balança digital com LCD, cestas de frutas, estúdio fotográfico e pedestal).
- `src/food/Ingredients.js`: Catálogo de ingredientes com massa, temperatura e estado físico + cálculo de resumo da tigela.
- `src/food/FoodGeometry.js`: Geometria procedural de 8 formatos de bolo e 10 frutas com variação orgânica.
- `src/food/Decorations.js`: Fábrica de malhas e materiais para bicos, frutas, macarons, bombons, suspiros, pérolas, confeitos, placas, raspas, folhas douradas, flores, hortelã, velas e laços.
- `src/sim/FoodPhysics.js`: Passo fixo (`1/60s`), centro de massa, inclinação, estabilidade estrutural, compressão de recheio e corpos em queda.
- `src/sim/ThermalSimulation.js`: Modelo térmico do forno (temperatura, crescimento, douramento de Maillard, evaporação de umidade e aceleração temporal).
- `src/sim/MixingSimulation.js`: Simulação da batedeira planetária e fouet manual (incorporação, homogeneidade, aeração, estágios de pico e respingos).
- `src/sim/CreamSimulation.js`: Campo de altura deformável nas laterais e topo do bolo para espatulamento progressivo.
- `src/sim/CuttingSystem.js`: Nivelamento de domo, divisão de camadas e corte em fatia com exposição interna.
- `src/sim/PipingSystem.js`: Extrusão contínua procedural ao longo de curvas `CatmullRomCurve3` com 12 perfis de bicos e afunilamento nas extremidades.
- `src/fx/ParticleSystem.js`: Pool em `InstancedMesh` para farinha, migalhas, leite, chocolate, vapor do forno e poeira iluminada.
- `src/audio/AudioSystem.js`: Paisagem sonora procedural via Web Audio API com canais independentes (SFX, Ambiente, Música).
- `src/input/CameraController.js`: `OrbitControls` + 8 presets de câmera (`Bancada`, `Macro`, `Superior`, `Forno`, `Batedeira`, `Preparo`, `Estúdio`, `Livre`).
- `src/input/InteractionController.js`: Raycasting unificado para bicos contínuos/pontuais e espatulamento em tempo real.
- `src/game/RecipeSystem.js`, `OrderSystem.js`, `ProgressionSystem.js`: Receitas, geração/avaliação de encomendas, 7 modos de jogo e 5 níveis de progressão.
- `src/storage/SaveSystem.js`: Migração v1→v2, auto-salvamento em `localStorage` e galeria multi-projetos com miniaturas em `IndexedDB`.
- `src/ui/UI.js`, `Accessibility.js`, `Fallback2D.js`: Interface responsiva desktop/mobile, atalhos de teclado e prévia SVG 2D de contingência.
