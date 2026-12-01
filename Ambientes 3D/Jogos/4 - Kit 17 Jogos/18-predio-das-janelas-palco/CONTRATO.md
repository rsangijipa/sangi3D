# Contrato de integração — Jogo 18 `Prédio das Janelas-Palco`

Jogo: `Ambientes 3D/Jogos/4 - Kit 17 Jogos/18-predio-das-janelas-palco`
Pai: `Ambientes 3D/Jogos/4 - Kit 17 Jogos/` (mesma linha do 17-ensaio-do-cotidiano)
Renderer: Three.js **0.187.0** (fixado em `package.json`), `three/webgpu` + `three/tsl`.
Módulos compartilhados do kit (importar por caminho relativo, sem alterar os originais):
`../../../shared/webgpu-tsl.ts`, `../../../shared/bridge.ts`, `../../../shared/geometry.ts`
(a partir de `src/scene/` ou `src/` o caminho relativo é `../../../shared/...`).

## Arquivos já existentes (NÃO alterar)

- `src/game/types.ts` — contratos de dados (tipos).
- `src/game/content.ts` — os 6 palcos, rótulos, paletas, `sortearAtributos(seed)`.
- `src/game/rng.ts` — `criarRng`, `rngInt`, `rngPick`, `rngFloat`, `embaralhar`.
- `index.html`, `package.json`, `vite.config.mjs`, `tsconfig.json`, `launcher.json`, `manifest/assets.json`.

## Divisão de propriedade de arquivos (evite edições simultâneas no mesmo arquivo)

| Agente | Arquivos que pode criar/alterar |
|---|---|
| Cena 3D | `src/scene/**` |
| Simulação/regras | `src/game/generator.ts`, `src/game/state.ts`, `tests/rules.test.mjs` |
| UI/UX | `src/style.css`, `src/ui/layout.ts` |
| Diretor (integração) | `src/main.ts`, `src/audio.ts`, `src/storage.ts`, `index.html`, docs |

## API pública obrigatória

### `src/game/generator.ts`

```ts
export function gerarPergunta(rng: () => number, atributos: MapaAtributos): Pergunta
export function gerarSequencia(seed: number, quantidade: number, atributos: MapaAtributos): Pergunta[]
export function opcoesPara(alvo: AlvoId, textoBase?: string): Opcao[]
```

Regras:
- Exatamente **uma** opção correta por pergunta (rejeite e regenere se 0 ou >1).
- Alvo por blocos **contrabalançados**: a cada bloco de 6 perguntas, cada uma das
  6 posições (palcos) é alvo exatamente uma vez, em ordem embaralhada por RNG.
- A pergunta nunca depende de cor, luz, tamanho ou lado: o gabarito vem do
  predicado sobre o estado (`acao`, `objeto`, `relacao`, `nivel`, `coluna`).
- Perguntas de preposição usam `PalcoDef.relacao` e só são usadas quando
  `visivelDaCameraPadrao === true`.
- `atributos` só é usado para preencher `Pergunta.atributos` (auditoria) —
  nunca para escolher a resposta.

### `src/game/state.ts`

```ts
export function estadoInicial(semente: number): EstadoSessao
export function registrarTentativa(estado: EstadoSessao, registro: RegistroTentativa): EstadoSessao  // imutável
export function serializarRegistro(r: RegistroTentativa): string  // CSV sem identificador pessoal
export function csvTentativas(registros: RegistroTentativa[]): string
export function totalTentativas(estado: EstadoSessao): number
```

Sem dados pessoais: apenas `id de tentativa`, `alvo`, `tipo`, `ajuda`, `resultado`, `ts`.

### `src/scene/index.ts`

```ts
export interface SceneHandle {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly alvos: Map<AlvoId, THREE.Object3D>;
  aplicarAtributos(mapa: MapaAtributos): void;
  setCortinas(abertas: boolean): void;          // todas as cortinas
  setCortina(palcoId: PalcoId, aberta: boolean): void;
  estaFocando(): boolean;
  focar(alvo: AlvoId | null, animado?: boolean): void;   // null = vista padrão restaurável
  destacar(alvo: AlvoId | null): void;
  atualizar(dt: number): void;                  // animações dos bonecos (ciclo em segundos)
  redimensionar(w: number, h: number): void;
  /**
   * Raycast a partir de coordenadas de tela (px CSS).
   * Retorna o alvo sob o ponteiro ou null.
   */
  alvoEm(x: number, y: number): AlvoId | null;
  dispose(): void;
}
export async function createScene(container: HTMLElement, opts: { atributos: MapaAtributos }): Promise<SceneHandle>
```

Regras da cena (contrato visual do mockup `18-predio-das-janelas-palco`):
- Prédio de **3 níveis visíveis, 2 janelas por nível** (nível 0 = base da imagem).
- Fachada de madeira pintada (petróleo, terracota, oliva, mostarda) com desgaste
  discreto nas arestas; peitoris espessos; cortinas de tecido com pregas reais.
- Seis palcos reais (regar, cozinhar, ler, tambor, dormir, escovar cachorro) com
  bonecos articulados sem feições, poses-chave legíveis, móveis e utensílios em escala.
- Gato de brinquedo na **base, à esquerda**, sob um pequeno alpendre com dois apoios visíveis.
- Base de madeira sobre estúdio neutro bege, **sombra longa e suave** de uma fonte principal.
- Câmera quase ortográfica (fov baixo, 18–26°), zoom limitado, **vista padrão restaurável**
  com a silhueta inteira dentro do quadro (margem ~6–8% em 16:9 e 390×844).
- Interiores: gradiente de luz (fundos mais escuros nos cantos, poça de luz no piso),
  oclusão de contato, e **spill quente** nos peitoris/caixilhos/face interna das cortinas.
- Pisos internos com grão de madeira (tábuas), diferente do piso externo.
- Poucas luzes reais: 1 principal com sombra + preenchimento; interiores por emissivo
  com falloff (sem 6 luzes dinâmicas caras).

### `src/ui/layout.ts`

```ts
export interface Ajustes {
  volume: number;        // 0..1
  ambiente: number;      // 0..1
  efeitos: number;       // 0..1
  mudo: boolean;
  movimentoReduzido: boolean;
  brilho: number;        // 0.6..1.6
  particulas: number;    // 0..1
  qualidade: 'auto' | 'baixa' | 'media' | 'alta';
  nivel: number;         // 2..8 opções no modo aplicador
  delayDica: number;     // segundos
  repeticoes: number;    // máximo de repetições automáticas
  tipoAjuda: 'visual' | 'verbal' | 'modelo' | 'nenhum';
}
export interface UIHandlers {
  onPergunta(): void; onRepetir(): void; onDica(): void; onAbrirCortinas(): void;
  onPausar(): void; onReiniciar(): void; onFoto(): void; onAjustes(): void; onSair(): void;
  onSelecionarAlvo(alvo: AlvoId): void;   // clique/toque em janela ou no gato
  onOpcao(indice: number): void;           // alternativa textual (acessibilidade)
  onModo(modo: Modo): void;
  onFechar(): void;
}
export class UIManager {
  constructor(root: HTMLElement, handlers: UIHandlers);
  setPergunta(p: Pergunta | null): void;
  setDica(texto: string | null): void;
  setModo(modo: Modo): void;
  setResultado(ok: boolean, texto: string): void;
  setContadores(tentativas: number, acertos: number): void;
  setCurtainsOpen(abertas: boolean): void;
  setFoco(alvo: AlvoId | null): void;
  setTela(tela: 'carregando' | 'pronto' | 'sem-webgpu' | 'pausa' | 'ajustes' | 'sair'): void;
  setAjustes(v: Ajustes): void;
  getAjustes(): Ajustes;
  exportarCsv(): void;   // baixa o CSV sem identificador
  apagarRegistros(): void;
  toast(texto: string): void;
}
```

- HUD em HTML/CSS sobre o canvas, tokens CSS de cor/espaçamento/raios/elevação.
- Alvos ≥ 44×44 px, safe areas, `100dvh` com alternativa, gaveta inferior em retrato,
  sem rolagem horizontal, foco visível, estados ativo/hover/foco/desabilitado.
- ≥ 75% da vista desktop livre de HUD permanente; o HUD **não** pode iniciar gestos na câmera.

### `src/main.ts` (diretor — integração)

Ordem de inicialização obrigatória:
1. `UIManager` montado; tela `carregando`.
2. Verificação WebGPU: `navigator.gpu` + `renderer.backend.isWebGPUBackend` após
   `await renderer.init()`. **Sem WebGPU não iniciar a cena**: mostrar tela
   `sem-webgpu` (ilustração SVG/canvas 2D, motivo, "Tentar novamente", "Voltar") e
   **opção explícita** "Continuar em WebGL2" (fallback nunca silencioso).
3. `await renderer.compileAsync(scene, camera)` antes do primeiro quadro.
4. `renderer.onDeviceLost` → pausa + aviso + botão de reconstrução.
5. Um único `setAnimationLoop`; passo fixo 1/60 s com acumulador limitado a 5 passos;
   `dt` limitado ao voltar da aba; render pausado e áudio suspenso com a aba oculta.
6. `attachBridgeLifecycle` do `shared/bridge.ts` (PAUSE/RESUME/RESET/MUTE/QUALITY/DISPOSE).
7. Modo Livre (observar/abrir cortinas) e Guiado (Pergunta/Repetir/Dica) e Aplicador
   (campo de 2 a 8 opções, receptiva/expressiva, atraso de dica, tipo de ajuda).
8. Áudio de ação **desligado por padrão** no modo pergunta.
9. `localStorage` protegido por try/catch apenas para preferências; botão Apagar.
10. "Foto" salva **somente a imagem da cena** (canvas → PNG).

## Verificação obrigatória (qualquer agente que escreva código)

```bash
cd "Ambientes 3D/Jogos/4 - Kit 17 Jogos/18-predio-das-janelas-palco"
npm install                # se falhar por rede, reportar e não inventar
npm run build              # tsc --noEmit + vite build  (deve passar sem erros)
npm test                   # node --test tests/rules.test.mjs
```

Não inventar logs, capturas ou métricas. Se um teste não puder rodar, declarar
**NÃO EXECUTADO** com o motivo.
