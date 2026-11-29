# Documentação da Física de Poda e Aramação (`src/sim/physics.js`, `src/sim/wiring.js`)

## 1. Física de Poda em Passo Fixo (`PruningPhysicsSystem`)
- **Passo temporal fixo:** `FIXED_DT = 1 / 60` s com acumulador e interpolação linear entre `prevPos`/`prevRot` e `pos`/`rot`, tornando a trajetória independente da taxa de quadros.
- **Desprendimento de Subárvore:** ao podar um ramo, todos os segmentos descendentes e arames associados são clonados em um container físico com centro de massa aproximado ponderado pelo volume das caixas envolventes.
- **Dinâmica e Colisão:** gravidade (`-9.81 m/s²`), arrasto do ar (`0.992`), velocidade angular, colisão multiponto com a borda/substrato do vaso (`y = 1.37`) e com a bancada (`y = 1.055`), restituição e atrito até o estado de repouso (`resting`).
- **Pool de Objetos:** até 24 conjuntos de resíduos ativos com reciclagem automática de grupos e descarte de geometrias clonadas.

## 2. Física da Aramação (`wiring.js`)
Separação explícita entre:
- `naturalBend`: curvatura natural do ramo.
- `elasticBend`: deformação temporária aplicada pelo arame (com preview contínuo em tempo real durante o arraste 3D).
- `consolidatedBend`: deformação permanente consolidada ao longo das estações.
- **Calibres de Arame:** `Fino`, `Médio` e `Grosso` com resistência de retenção distinta.
- **Retorno Elástico:** ao remover o arame antes da consolidação total (`unwireBranch`), 42% da deformação elástica remanescente retorna.
- **Tensão e Risco Ilustrativo:** cálculo heurístico baseado na rigidez da espécie, raio do galho e calibre do arame (valores ilustrativos, não limites reais de plantas vivas).
