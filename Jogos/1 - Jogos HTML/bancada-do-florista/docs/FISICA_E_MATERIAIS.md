# Documentação Técnica: Física, Materiais e Manifesto de Assets

## 1. Física das Hastes (`StemPhysics.js`)
Cada `FlowerEntity` possui uma cadeia de partículas Verlet/XPBD (`N` nós entre a base `0` e o topo `N-1`):
- **Gravidade e Massa Floral**: o nó terminal recebe peso proporcional a `def.headMass` e inversamente proporcional à rigidez `def.stiffness` (ex.: `lavanda` 0.38 oscila e curva suavemente; `girassol` 0.90 mantém-se ereto).
- **Restrições de Distância e Amarração**: 3 iterações XPBD por passo preservam o comprimento da haste e aplicam restrição radial no ponto de amarração (`tiePoint`), cujo raio é comprimido pela tensão da fita (`RibbonSimulation.getTieRadius()`).
- **Colisões**: nenhum nó ultrapassa o plano da bancada (`y >= WORKBENCH_Y + 0.015`) nem as paredes/fundo cilíndricos do recipiente ativo (`ContainerSystem.getCollider()`).

## 2. Materiais Flexíveis e Limitações Documentadas
- **Papéis e Tecidos (`PaperSimulation.js`)**: malha paramétrica deformável com memória de vincos (`def.crease`), rigidez (`def.stiffness`), rugosidade e transparência/transmissão.
- **Fitas e Laços (`RibbonSimulation.js`)**: em vez de simulação topológica arbitrária de nós de corda, são suportados 4 estilos paramétricos documentados: `classic_bow` (laço clássico), `double_bow` (laço duplo), `simple_knot` (nó simples) e `spiral_wrap` (amarração em espiral).
- **Conservação Floral (`WaterSystem.js`)**: simulação educativa simplificada (absorção por corte, penalidade por folhas submersas, frescor da água e temperatura), desativada por padrão no modo criativo livre.

## 3. Manifesto de Assets e Licenças
| Asset / Dependência | Origem | Licença | Uso |
| :--- | :--- | :--- | :--- |
| `three.module.js`, `OrbitControls.js` | `../../shared/vendor/` (Three.js r187 local) | MIT | Renderização WebGL2/PBR e controles de câmera |
| `sangi-bridge.js` | `../../shared/sangi-bridge.js` | Projeto Sangi3D | Ciclo de vida e telemetria do launcher |
| Texturas, geometrias botânicas, áudio e shaders | 100% procedurais em tempo de execução | Código do projeto | Materiais, flores, ateliê, sons Web Audio |
