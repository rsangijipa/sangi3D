# Integração — implementação threejs-skills

Lote executado com três subagentes e integração pelo agente principal, após autorização para implementação e delegação. Skills: threejs-director → lighting → tsl-materials; water também na Poça de Maré. Princípios adaptados às versões existentes sem migrar o acervo inteiro. As alterações anteriores foram preservadas; sem commit ou publicação.

## Cenas implementadas

| Grupo | Cenas | Mudanças |
| --- | --- | --- |
| Botânica | 35 Universo Dentro de uma Flor; 36 Jardim de Orquídeas | Perfis de pétalas/materiais por espécie, proporção de luzes, enquadramento e painéis retrato, pinça e cancelamento |
| Paisagens | 38 Deserto que Floresce; 39 Jardim Zen | Interface do Deserto independente de Tailwind CDN; solo/areia e materiais dielétricos; luz diurna/noturna; painéis e alvos de toque |
| Contemplação | 33 Árvore Fractal; 40 Banco na Praça | CSS e ícones locais na Árvore, madeira/casca/folhas com acabamento contido; golden hour; cancelamento e perda de foco |
| Integração | Poça de Maré e o Relógio da Lua | Three 0.187.0 local licenciado; céu PMREM corrigido; câmera revela a bacia; normais de água TSL; menus sem sobreposição no retrato |

## Evidências por grupo

- [Botânica: testes, capturas e limites](threejs-skills-botanica/RELATORIO.md).
- [Paisagens: testes, capturas e limites](threejs-skills-paisagens/README.md).
- [Contemplação: testes, capturas e limites](threejs-skills-contemplacao/RELATORIO.md).
- [Poça de Maré: testes, capturas e limites](threejs-skills-mare/README.md).

## Revisão de integração

- Sete cenas, sete scripts inline: sintaxe verificada com vm.Script/SourceTextModule. Módulos externos alterados do Banco e ícones locais também passaram em node --check.
- git diff --check nos sete diretórios: sem erros de whitespace (avisos de normalização LF/CRLF apenas).
- Catálogo regenerado: 170 entradas, 165 prontas; zero erros ou avisos de validação.
- Smoke test HTTP: 165/165 rotas e ambas APIs responderam.
- QA dos grupos: desktop e retrato emulados; sem pageerror/overflow reportados. Controles e gestos específicos exercitados, incluindo pinça por CDP em 35/36.
- Poça: rede externa bloqueada, sem pedidos externos/erros JS; título e botões superiores separados; qualidade e fase lunar alteradas. Todos os 23 testes determinísticos da simulação passaram.

## Limites

Os testes gráficos serviram arquivos reais por interceptação Playwright, devido falhas de loopback durante QA. O smoke HTTP passou separadamente. Não foi comprovada a experiência gráfica integrada no launcher em aparelho físico. Chrome headless/SwiftShader e mobile emulado não demonstram FPS de produção ou Safari. A Poça compilou seus nós TSL no backend WebGL2 de compatibilidade preexistente, não em WebGPU real; isso consta em after.json.

As comparações visuais de cenas animadas têm variação de tempo/estágio e alguns after incluem estados acionados nos testes. Não equivalem a métricas de realismo. Este lote cobre sete cenas adicionais; a revisão integral das 68 permanece aberta e o inventário geral não foi marcado como concluído.

Na validação final, o scanner também encontrou Vida dentro de uma bromélia (58-vida-dentro-de-uma-bromelia), adicionada ao workspace durante esta execução por trabalho externo ao lote. A entrada existente foi preservada; explica o aumento de 169/164 para 170/165. Essa cena não recebe aceite visual neste relatório.
