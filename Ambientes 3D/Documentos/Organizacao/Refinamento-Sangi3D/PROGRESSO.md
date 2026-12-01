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

## Lote 2

Capturas de estado anterior: `capturas/lote2-antes.png` (Máquina, Ipê-Rosa, Lago, Enseada; 1280×720).

### 4. A Máquina de Sonhar Dimensões
**Diagnóstico**: composição clara e legível, anéis procedurais com cor e profundidade razoáveis. Console limpo. Painel de controles funcional. Limitações: objeto central pequeno no enquadramento, sem sombra de contato entre anéis, e mundos ainda são visualizações orbitais (conforme o próprio README).
**Mudança**: nenhuma. Não encontrei defeito objetivo que justificasse alteração de shader sem medição em GPU. Próximo passo: estudar enquadramento padrão e sombra de contato em lote próprio.

### 5. Ipê-Rosa 3D (`Cenas 3D/13-ipe-rosa`)
**Diagnóstico**: cena botânica madura — pétalas com variação, tronco texturizado, reflexo/luz coerentes; console limpo.
**Mudança**: a correção de NaN do lote anterior foi mantida. Nenhuma alteração visual adicional: a cena já está acima da média do conjunto, e mexer agora traria risco sem ganho comprovado.

### 6. Lago das Vitórias-Régias (`Cenas 3D/34-lago-das-vitorias-regias`)
**Diagnóstico**: cena com controles de ciclo, clima e iluminação, sem erros.
**Mudança**: favicon inline adicionado (removia 404 do navegador). Correções de NaN e Three.js local do lote anterior mantidas.
**Testes**: console limpo após a mudança.

### 7. Enseada Serena (`Cenas 3D/enseada-serena-praia-das-conchas`)
**Diagnóstico**: areia, conchas e cores bem resolvidas; controles de ferramentas completos.
**Mudança**: favicon inline no código-fonte e recompilação (removia 404). Correção do shader da areia molhada do lote anterior mantida.
**Testes**: build OK; console limpo.
**Pendente**: céu e horizonte ainda são simples; pode receber névoa atmosférica e variação de luz ao longo do dia.

## Avaliação do lote 2
- Mudanças reais: favicon em duas cenas (correção de console, não de qualidade visual) e nenhuma mudança visual de fundo.
- Honestamente, este lote não elevou substancialmente a qualidade visual. As experiências já estão em bom patamar. A melhoria visual relevante exige medição em GPU real e trabalho de iluminação/materiais, que ficaram para lotes seguintes.

## Lote 3 (em andamento)

### 8. Jardim Zen (`Cenas 3D/39-jardim-zen`) — jardim de areia
**Diagnóstico**: interface e rastelo funcionam; areia muito branca e uniforme; pedras e musgo com faceteamento visível (geometria de baixa resolução para material orgânico). Antes: `capturas/jardim-zen-antes-depois.png` (esquerda).
**Mudança**:
- Textura da areia: variação tonal de baixa frequência (±3,5%) para quebrar a uniformidade.
- Relevo do grão: `bumpScale` de 0,018 para 0,03.
- Favicon inline (sem 404).
**Testes**: console limpo após a mudança. Captura comparativa gerada. A "mordida" vista numa pedra é uma folha translúcida em queda, não defeito de geometria.
**Pendente**: pedras e musgo ainda faceteados — pede suavização de normais ou subdivisão, a fazer em lote próprio. Não medido em GPU real.

### 9. Prédio das Janelas-Palco (`Jogos/4 - Kit 17 Jogos/18-predio-das-janelas-palco`)
**Diagnóstico de build**: falhava por falta de dependências no nível do kit. `npm ci` na pasta do kit resolveu; build do projeto passou.
**Estado em runtime**: com WebGPU (headless), a cena inicia. Avisos a tratar: `THREE.TSL: No stack defined for assign operation` (atribuição fora de `Fn()`) e um 404.
**Mudança**: nenhuma ainda. Próximo passo: corrigir os avisos do TSL e o 404, depois revisar a cena.

### 10. Casa Flutuante no Lago (`Jogos/1 - Jogos HTML/casa-flutuante`)
**Diagnóstico**: cena já tem reflexo planar e Fresnel na água. Árvores eram cones de 7 lados, todos iguais.
**Mudança**: cones com 12 lados e troncos com 9; variação de escala e inclinação por árvore com jitter determinístico (não consome o gerador aleatório, então a disposição da floresta não muda). Favicon inline.
**Pendente**: verificar a comparação de copas em GPU real.

### 11. Jardim das Escolhas (`Jogos/1 - Jogos HTML/jardim-das-escolhas`) — cena vazia
**Causa**: o módulo `OrbitControls` do CDN importa `three` pelo nome, sem mapa de importação. O navegador não resolvia o módulo e a cena não era criada (tela sem canvas).
**Correção**: `importmap` mapeando `three` para `three@0.169.0` (mesma versão já usada pela cena). Favicon inline.
**Testes**: canvas 1280×720 criado, sem erros de página, cena renderizada (captura em `capturas/`).
**Pendente**: a cena depende do CDN jsDelivr. A pasta `vendor` local (0.160.1) não contém `examples/jsm`, então `OrbitControls` não pode ser servido localmente sem vendorizar os addons.
