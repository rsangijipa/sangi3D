# 18 · Prédio das Janelas-Palco

Teatro de bonecos em miniatura para **discriminação de ações, objetos e relações
espaciais**. Seis palcos abertos numa fachada de madeira pintada; a criança/aplicador
responde *quem faz o quê* e *onde está cada coisa* tocando a janela (ou o gato de
brinquedo da base).

Parte da **Coleção Sangi3D** (`Ambientes 3D/Jogos/4 - Kit 17 Jogos`).

## Como executar

```bash
cd "Ambientes 3D/Jogos/4 - Kit 17 Jogos/18-predio-das-janelas-palco"
npm install
npm run dev        # desenvolvimento (http://127.0.0.1:5173)
npm run build      # tsc --noEmit + vite build -> dist/
npm run preview    # serve dist/ (usado pelo launcher e pelos testes)
npm test           # testes unitários do gerador (node:test)
npm run test:browser  # E2E Playwright + capturas em capturas/
```

> O primeiro carregamento de `npm install` exige rede. O build de produção é local
> (`dist/`) e o service worker (`sw.js`) permite uso offline **após** o primeiro
> carregamento — isso só vale como offline depois de testado no navegador.

## Requisitos
- Navegador com **WebGPU** (Chrome/Edge 113+, Firefox 141+). Sem WebGPU o jogo mostra
  uma tela explicativa e **não** inicia a cena; há uma opção explícita de continuar
  em WebGL2 (decisão do responsável, nunca automática).
- Teclado, mouse ou toque. Sem conta, sem analytics, sem microfone, sem câmera.

## Controles
| Ação | Toque / mouse | Teclado |
|---|---|---|
| Perguntar (modo guiado) | botão **Pergunta** | `Q` |
| Repetir a mesma tentativa | botão **Repetir** | — |
| Dica (não muda o alvo) | botão **Dica** | `H` |
| Abrir/fechar cortinas | botão **Abrir cortinas** | `C` |
| Pausar | botão **Pausar** | `P` / `Esc` |
| Reiniciar (estado inicial exato) | botão **Reiniciar** | `R` |
| Foto (apenas a imagem da cena) | botão **Foto** | `F` |
| Ajustes / sair | botões **Ajustes** / **Sair** | — |

Tocar numa janela: em modo **Livre** aproxima a cena; em **Guiado/Aplicador** é a
resposta. As opções em texto da faixa de pergunta são alternativa acessível.

## Estrutura
```
18-predio-das-janelas-palco/
├─ index.html                  # entrada
├─ CONTRATO.md                 # contrato de integração (API entre módulos)
├─ GDD.md                      # design, regras e estados
├─ PROGRESS.md                 # andamento por passe
├─ QA.md                       # matriz de testes (PASSOU/FALHOU/NÃO EXECUTADO)
├─ launcher.json               # manifesto para o Launcher
├─ manifest/assets.json        # inventário de assets (100% procedurais)
├─ src/
│  ├─ main.ts                  # ciclo de vida, modos, teclado, bridge, foto
│  ├─ audio.ts                 # Web Audio procedural (ação desligada no modo pergunta)
│  ├─ storage.ts               # preferências + registros (localStorage, try/catch)
│  ├─ style.css                # tokens e HUD
│  ├─ game/                    # types, content, rng, generator, state (sem three)
│  ├─ scene/                   # cena 3D (prédio, salas, bonecos, materiais, luz)
│  └─ ui/layout.ts             # HUD DOM (sem three)
├─ tests/                      # rules.test.mjs (unidade) e browser.mjs (E2E)
└─ capturas/                   # capturas reais de QA
```

## Dados e privacidade
Só são gravados em `localStorage` (com `try/catch`): preferências de uso e um registro
de tentativa contendo `id da tentativa`, `alvo`, `tipo de pergunta`, `ajuda usada`,
`resultado` e carimbo de tempo. **Sem dados pessoais, sem analytics, sem envio de
dados.** O painel de ajustes permite exportar CSV (sem identificador pessoal) e apagar
todos os registros.

## Integração no Launcher
`launcher.json` declara `id`, `title`, `entry: dist/index.html`, `thumbnail`,
`capabilities` e `status`. O catálogo é gerado por varredura:
```bash
node Launcher/scripts/generate-catalog.mjs
node Launcher/scripts/verify-catalog.mjs
node Launcher/scripts/smoke-test.mjs
```

## Reversão
A implementação é isolada na pasta `18-predio-das-janelas-palco` (sem commit/push
realizados). Para desfazer: remover a pasta e regerar o catálogo
(`node Launcher/scripts/generate-catalog.mjs`). O resto da Coleção não foi alterado.

## Licença de assets
100% procedural, gerado por código (Three.js + TSL). Nenhum GLB, FBX, OBJ, textura
fotográfica externa ou fonte remota. Detalhes em `manifest/assets.json`.
