# Poça de Maré e o Relógio da Lua — Sangi3D 07

Experiência educativa 3D (Three.js **0.187.0**, WebGPU + TSL): uma poça de maré encaixada entre rochas com estrela-do-mar, anêmonas, cracas, algas e um caranguejo discreto; no canto, um relógio astronômico de latão (instrumento didático) mostra Sol–Terra–Lua e a maré do momento. Mova a fase da Lua e a hora (relógio de 48 h) e observe a linha da maré, a poça retida e quem fica exposto.

## Executar
1. Servir a pasta por HTTP (Three.js 0.187.0 e OrbitControls estão no vendor local, com licença e hashes):
   `node Launcher/server.mjs` (raiz do repositório) e abrir a rota da cena pelo launcher, ou qualquer servidor estático nesta pasta.
2. Requisitos: navegador com WebGPU (Chrome/Edge ≥ 113; *flag* pode ser necessária). Sem WebGPU, o app mostra tela explicativa — WebGL2 só roda mediante escolha explícita.
3. A página não solicita recursos externos. Testada com rede externa bloqueada por interceptação Playwright em desktop e retrato; abrir o arquivo diretamente continua sem suporte, pois módulos precisam de HTTP. WebGPU físico não foi validado; o Chrome de testes usou a compatibilidade WebGL2 já existente.

## Arquivos
- `index.html` — app completo em um arquivo (seções: config, estado, simulação, geometria, materiais, luz, input, áudio, UI, ciclo de vida).
- `tests/sim.test.mjs` — testes unitários determinísticos da simulação (`node tests/sim.test.mjs`).
- `GDD.md`, `QA.md`, `PROGRESS.md`, `metadata.json`, `evidencias/` (capturas).

## Controles
- **Lua** — fase (nova…cheia) e ajuste fino; **Hora** — gráfico 48 h com scrub, reproduzir/pausar/velocidade.
- **Lente** — zoom contínuo geral↔close; **Corte** — corte lateral do terreno; **Linha da maré** — régua (cm) e marca d'água.
- **Pausar / Reiniciar / Foto**; **Ajustes** — perfis, volumes, movimento reduzido, apagar dados; **Sair**.
- Câmera: arrastar para orbitar, roda para aproximar. Gestos iniciados nos menus não movem a câmera. Tudo essencial funciona por toque e teclado.

## Honestidade
Modelo de maré por soma de dois termos semidiurnos (◐ ilustrativo; maré real depende do local, com atraso — **não usar para navegação ou passeio costeiro**). Números exibidos vêm da simulação. Sem analytics, sem coleta de dados; preferências em `localStorage` com botão Apagar.
