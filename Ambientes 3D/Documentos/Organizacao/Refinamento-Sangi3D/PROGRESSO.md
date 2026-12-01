# Master Refinement Pipeline — progresso incremental

Fonte do método: pipeline mestre Sangi3D. Lotes de 3 a 5 experiências. Cada item registra estado antes, mudança, testes executados e pendências.

## Lote 1

### 1. A Metamorfose Infinita (`Jogos/1 - Jogos HTML/metamorfose-infinita`)
**Diagnóstico**
- Propósito: estúdio de matéria viva, quatro formas (botânica, íris, medusa, cristal) com transição contínua.
- Geometria: SDF no fragment shader, sem malhas externas. Materiais: pigmentação procedural.
- Problema principal: a transição usava `mix` linear entre dois SDFs. Nas fases intermediárias a superfície abria (casca partida, fragmentos) — contra o requisito de continuidade espacial.

**Mudança (incremental, 1 linha no `map`)**
- `d = mix(sa, sb, f)` seguido de `sm(d, min(sa,sb), bridge)` com `bridge = .14·sin(π·f)`. Nos estágios fixos (f=0) não há efeito; nas transições o contorno fecha.
- Evidência: `capturas/metamorfose-transicoes-antes-depois.png` (linha de cima: antes; de baixo: depois; t01, t12, t23, t30).

**Testes executados (Chromium headless, WebGL por software)**
- Console sem erros nas capturas dos 5 estágios e 4 transições.
- Salvar → nova combinação → restaurar pela coleção: OK. Persistência após recarregar: OK.
- Sem scroll horizontal e sem sobreposição de hint em 390×844, 844×390, 1366×768: OK.

**Não testado / pendente**
- GPU real; FPS e memória antes/depois (não medidos — não declarar ganho de desempenho).
- Qualidade visual das transições em GPU; a casca ainda fica mais "gelatinosa" em t12 (fusão íris–medusa).
- Refinamento de materiais (microtextura, translucidez) e áudio: não feito.

### 2. A Máquina de Sonhar Dimensões (`Jogos/1 - Jogos HTML/maquina-de-sonhar-dimensoes`)
**Diagnóstico**: mesma base, porém o `map` não usa a mesma mistura de SDFs; a correção de transição não se aplica diretamente. Estado: sem alterações neste lote. Próximo passo: analisar o módulo de mundos (`world`, `ring`) antes de propor mudanças.

### 3. Cenas 3D (pendente)
Correções de defeitos aplicadas no commit anterior (13-ipe-rosa, 34-lago, enseada-serena). Refinamento visual das 69 cenas ainda não iniciado; próximo lote.

## Próximos lotes (ordem sugerida)
- Lote 2: Máquina de Sonhar (análise do mundo + iluminação), 13-ipe-rosa e 34-lago (revisão visual antes/depois), enseada (areia molhada).
- Lote 3: Cenas de natureza com maior peso visual (ex.: 04-santuario-zen, 39-jardim-zen).
