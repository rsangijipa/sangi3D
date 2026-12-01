# PROGRESS — Jogo 18 `Prédio das Janelas-Palco`

Diretório: `Ambientes 3D/Jogos/4 - Kit 17 Jogos/18-predio-das-janelas-palco`

## Etapa atual — P0/P1 (auditoria, contratos e produção em curso)

### Auditoria (confirmada)
- O jogo 18 **não existia** no repositório. A imagem do mockup é a referência-alvo
  (HUD + composição), não uma implementação previa. `mockups/18-predio-das-janelas-palco.jpg`
  não existe em disco; o mockup de referência disponível é o da conversa.
- Linha de referência do kit: `17-ensaio-do-cotidiano` (Vite 7 + TypeScript + three 0.187.0,
  `shared/` no nível do kit, `launcher.json`, `manifest/assets.json`, `capturas/`, `tests/`).
- Módulos compartilhados do kit: `shared/webgpu-tsl.ts`, `shared/bridge.ts`, `shared/geometry.ts`.
- Catálogo do launcher é gerado por varredura (`Launcher/scripts/generate-catalog.mjs`).

### Decisões
- Renderer: `WebGPURenderer` (three 0.187.0) via `shared/webgpu-tsl.ts`; **sem fallback silencioso**:
  sem `navigator.gpu` a cena não inicia e a UI mostra a tela explicativa com opção
  explícita de WebGL2.
- Contrato de dados único (`src/game/types.ts` + `content.ts`): 6 palcos em 3 níveis × 2 colunas,
  atributos visuais sorteados por RNG **independente** do gabarito.
- Respostas calculadas por predicado sobre o banco de entidades (`src/game/generator.ts`),
  com unicidade garantida por rejeição/regeneração e contrabalanço por blocos de 6.
- Persistência: `localStorage` em try/catch, só preferências + registros de tentativa
  (id, alvo, tipo, ajuda, resultado, ts). Sem analytics, conta, câmera ou microfone.

### Arquivos criados até agora (diretor)
- `package.json`, `vite.config.mjs`, `tsconfig.json`, `index.html`, `launcher.json`,
  `manifest/assets.json`, `CONTRATO.md`, `GDD.md`
- `src/game/types.ts`, `src/game/content.ts`, `src/game/rng.ts`
- `src/main.ts` (ciclo de vida, modos, teclado, bridge, foto, preferências)
- `src/audio.ts` (Web Audio procedural; som de ação desligado no modo pergunta)
- `src/storage.ts` (preferências, registros, CSV sem identificador pessoal)

### Em produção (delegado)
- `src/scene/**` — cena 3D (agente Three.js)
- `src/game/generator.ts`, `src/game/state.ts`, `tests/rules.test.mjs` — simulação (agente Game Design)

### HUD — implementado pelo diretor
O subagente de UI/UX encerrou duas vezes sem gerar arquivos (sem entrega verificável).
Para não bloquear a integração, o diretor implementou `src/ui/layout.ts` e `src/style.css`
diretamente, seguindo o mesmo contrato: HUD sobre o canvas, tokens CSS, alvos ≥ 44 px,
`aria-live`, diálogos com `role="dialog"`, gaveta inferior em retrato, tela de "sem WebGPU"
com opção explícita de WebGL2 (`data-action="usar-webgl2"`), painel de Ajustes e CSV.
Type-check isolado: **PASSOU** (`npx tsc --noEmit ... src/ui/layout.ts`).

### Testes
- `npm install` executado na pasta do jogo: **PASSOU** (25 pacotes; three 0.187.0 instalado).
- `npm run build`, `npm test`, `npm run test:browser`: **NÃO EXECUTADOS** (dependem da
  conclusão dos blocos acima). Serão executados na integração.

### Bloqueios
- Nenhum bloqueio crítico neste momento. Comparação pareada com o mockup depende do
  arquivo de imagem; na ausência dele, a revisão usa o contrato escrito de direção de arte.
