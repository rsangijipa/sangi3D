# O Voo que Quase Para

Experiência web 3D interativa em escala macro sobre um beija-flor em uma varanda tropical dourada, explorando coordenação entre postura, batimento alar em oito (`∞`), seleção de rotas por splines com desvio de obstáculos e gasto energético relativo.

## Comandos de execução e verificação

```bash
npm install
npm run dev        # Servidor de desenvolvimento na porta 3000
npm run build      # Compilação de produção (Vite)
npm run lint       # Verificação TypeScript (tsc --noEmit)
npx tsx src/simulation/flightSim.test.ts   # Testes determinísticos da simulação
```

## Mecânica central e progressão

1. **Primeira Rota**: corredor aberto com três flores tubulares fictícias (*Rubiflora tubulosa*, *Aurelia campanula* e *Cianea nectarina*). Arraste qualquer vaso na varanda e observe a ave recalcular imediatamente a trajetória, pairar, alimentar-se e retornar ao poleiro para recuperar energia.
2. **Obstáculos e Desvios**: adiciona um sino de bambu suspenso e um vaso de samambaia na linha de voo, forçando desvios curvos em spline que aumentam a distância e o gasto energético relativo.
3. **Exploração Livre**: modo aberto sem objetivos fixos para experimentar combinações de posições, ativar ou remover obstáculos, alternar presets de luz e comparar duas rotas lado a lado.

## Controles (mouse, toque e teclado)

- **Arrastar vaso (mouse ou toque)**: move o alimentador sobre a varanda; a órbita da câmera é pausada automaticamente durante o gesto.
- **Arrastar em área livre / pinça**: orbita e aproxima a câmera macro.
- **Toque ou clique na ave / pontos de foco**: trava o enquadramento macro sobre asas, bico, cauda ou postura.
- **Teclado (100% operável sem mouse)**:
  - `A`, `B`, `C`: seleciona o alimentador correspondente
  - `Setas`: move o alimentador selecionado
  - `Espaço`: pausa / retoma a simulação
  - `T`: alterna velocidade `1×` / `0,25×` (câmera lenta sem alterar energia nem trajetórias)
  - `R`: mostra / oculta trajetórias 3D em spline
  - `F`: alterna ponto de foco macro sobre a ave
  - `1`–`4`: enquadramentos (`Macro`, `Varanda`, `Flores`, `Poleiro`)
  - `Z`: desfaz a última movimentação de alimentador
  - `H`: recolhe / mostra as barras da interface
  - `Esc`: fecha painéis abertos

## Assets, áudio e limites da simulação

- **100% procedural e sem dependências externas**: geometrias orgânicas (beija-flor articulado com iridescência angular, flores tubulares, varanda de madeira, poleiro com musgo, obstáculos e folhagem instanciada), texturas PBR periódicas (albedo, normal map por diferenças centrais e rugosidade) e trilha sonora via Web Audio API são gerados integralmente em código.
- **Limites educativos**: o modelo de voo, batimento e unidades de energia (`u.e.`) é **ilustrativo**, concebido para visualização de postura e comparação relativa de rotas — não constitui simulador aerodinâmico nem orientação para alimentação de fauna silvestre real.
- **Capa 16:9**: disponível diretamente no painel **Ajustes → Capturar capa 16:9 da cena real**, gerando um PNG 1280×720 diretamente do canvas 3D sem texto sobreposto.
