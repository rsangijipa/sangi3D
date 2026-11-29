# Bancada do Florista 3.0 — Botanical Design Studio

Simulador tridimensional interativo de composição floral, física de hastes, ferramentas funcionais, materiais flexíveis e estúdio fotográfico, construído sobre Three.js r187 local (100% offline) com preservação da identidade visual **Flor de Ipê** e do preset **Ateliê Botânico**.

## Versão Original Preservada
- A implementação original em WebGL2 nativo foi preservada integralmente em `_versoes/bancada-do-florista-v1.html`.

## Como Executar
1. Via Launcher Sangi3D:
   ```bash
   node launcher/server.mjs --open
   ```
2. Acesse `http://127.0.0.1:5170/Jogos/1%20-%20Jogos%20HTML/bancada-do-florista/bancada-do-florista-3.0.html`.
3. Para o preset neutro: `?marca=neutro`. Para modo incorporado: `?embed=1`.

## Arquitetura de Módulos
- `src/data/catalog.js`: 43 espécies botânicas, 14 papéis/tecidos, 11 fitas/cordões, 12 recipientes, 11 modos de composição, 8 presets de iluminação, 8 modos de experiência e 11 desafios.
- `src/materials/MaterialLibrary.js`: texturas procedurais em `CanvasTexture` (madeira, gesso, galvanizado, pétalas com nervuras, papéis, tapete de corte) e materiais PBR com cache.
- `src/world/FloristWorld.js`: cenário completo do ateliê (bancada central com gavetas animadas, pia com torneira, estante com baldes interativos, armário, câmara fria, secagem botânica, mesa de fotografia, janelas com cortinas de linho e jardim externo).
- `src/botany/BotanicalFactory.js`: anatomia 3D procedural com pétalas curvadas, sépalas, estames, anteras, folhas com nervuras, espinhos e 3 estágios estruturais de abertura (`bud`, `semi`, `bloom`).
- `src/entities/FlowerEntity.js` & `src/physics/StemPhysics.js`: entidades individuais independentes e simulação XPBD/Verlet com rigidez por espécie e colisões com bancada e vasos.
- `src/tools/ToolSystem.js`: tesoura mecânica articulada com corte localizado e queda física do segmento removido, além de 12 ferramentas funcionais.
- `src/materials/PaperSimulation.js` & `src/materials/RibbonSimulation.js`: simulação de dobraduras/vincos, tensão de amarração, 4 estilos de laço e cartão 3D com texto renderizado.
- `src/world/ContainerSystem.js` & `src/world/WaterSystem.js`: recipientes 3D com espessura real, água dinâmica com ondulações e modo opcional de conservação floral.
- `src/studio/PhotographyStudio.js` & `src/commerce/CommerceSystem.js`: estúdio fotográfico com proporções (`1:1`, `4:5`, `9:16`, `16:9`), fundo transparente, galeria em IndexedDB e configurador comercial opcional.

## Testes
```bash
node test/florista-sim.test.mjs
node test/florista-browser.test.mjs
```
