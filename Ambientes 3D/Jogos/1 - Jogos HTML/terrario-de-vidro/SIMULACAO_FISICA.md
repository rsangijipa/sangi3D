# Documentação da Simulação Física e Hídrica

> **Aviso:** Os modelos abaixo são aproximações educacionais e interativas para visualização em tempo real. **Não constituem modelos científicos validados.**

## 1. Física Granular Localizada (`src/physics/granular.js`)

- **Malha Heightfield:** cada um dos 6 materiais (`pedriscos`, `areia`, `carvao`, `substrato`, `materia_organica`, `musgo`) utiliza uma grade radial-angular `(NR + 1) × (NT + 1)` (`11 × 37`).
- **Deposição localizada:** cada partícula instanciada armazena o `layerId` e `opId` da operação que a gerou, impedindo que grãos de uma operação anterior caiam na camada de outra operação posterior.
- **Ângulo de repouso:** ao atingir a superfície, o grão eleva apenas a vizinhança `(ir, it)` e executa um passo de relaxamento gravitacional limitado pelo `reposeAngle` específico do material.
- **Ferramentas:** Pá (escavação localizada), Espátula/Pincel (suavização local), Rastelo (sulcos senoidais), Socador (compactação proporcional ao fator do material).

## 2. Balanço Hídrico Simplificado (`src/physics/water.js`)

Integrado de forma independente da taxa de quadros (`dtHours`):
- **Reservatórios separados:** `substrateMl`, `drainageMl`, `vaporMl`, `condensationMl`, `leafMl`.
- **Fluxos:** gotejamento foliar → substrato, evaporação e transpiração → vapor, percolação por saturação → drenagem, condensação no vidro frio → coalescência e escoamento de retorno ao solo, além de troca atmosférica quando a tampa está aberta.
