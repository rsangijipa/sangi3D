# Qualidade adaptativa (Android) e versão máxima para Windows

## Intenção
As mesmas cenas devem rodar sem travar no celular e, no PC, ter o máximo de detalhe, num instalador para Windows.
Não é objetivo: mudar a composição das cenas, a jogabilidade ou publicar na Play Store.
Falha, mesmo funcionando tecnicamente: celular travando, PC perdendo qualidade, ou uma cena que hoje funciona quebrar.

## Caminhos considerados
1. Só ajuste central: rápido, mas pouco ganho visual no PC e não mexe em horizonte, partículas e texturas.
2. **Ajuste central mais um lote de cenas reeditadas (escolhido).**
3. Reeditar as 85 cenas: muito longo e com alto risco de quebra.

## Parte 1: detector central (`Ambientes 3D/Sistema/shared/s3d-ajustes.js`)
- Quatro níveis: `leve`, `medio`, `alto`, `ultra`, expostos em `window.S3D.nivel`.
- Escolha inicial pela GPU (nome via WebGL), toque, memória e núcleos. O modelo do processador não é legível pela página.
- No celular o teto é `medio`. No PC com placa dedicada começa em `ultra`; com vídeo integrado, em `medio`.
- Medição de quadros: abaixo de 28 fps por alguns segundos, desce um nível e guarda por cena. Sobe só se o usuário pedir.
- A escolha manual no menu do player vale mais que a automática.
- Resolução, sombras e anisotropia mudam na hora. Horizonte, partículas e texturas são lidos pela cena ao carregar.
- Cenas sem o `s3d-ajustes.js` passam a carregá-lo.

## Parte 2: lote 1 (13 cenas, escolhidas por medição e análise)
Medidas a 800x600 no vídeo Intel integrado, uma amostra por cena. Servem para escolher, não para prometer desempenho.

| Cena | Principal custo | Cuidado |
|---|---|---|
| 05 Bico-de-papagaio | pós-processamento, sombra 2048, folhas uma a uma | |
| 02 Folhagem | `transmission` no orvalho, 260 mil triângulos ao fundo | |
| 45 Cartografia da casca | malha de até 990 mil triângulos, sombra por quadro | código minificado |
| 22 Cânion | reflexo redesenha a cena, seixos, cáusticas | |
| 04 Santuário zen | 7 luzes pontuais | |
| 06 Copa e nuvens | céu procedural em tela cheia | |
| 47 Orquídea macro | desfoque de profundidade, texturas geradas | código minificado |
| 48 Mundo no orvalho | CubeCamera, desfoque, grama | código minificado |
| 55 Germinação | pós-processamento, pelos na CPU | editar `src` e recompilar |
| Laboratório da chama | sombras refeitas em vários passes | conferir como o `index.html` é gerado |
| Estufa das borboletas | `transmission` na água, sombra por quadro | |
| Cidade sob a redoma | centenas de objetos soltos | |
| Chuva na janela | shader do vidro | |

Em cada cena: `leve`/`medio` reduzem o que a tabela aponta, sem mudar a composição; `ultra` aumenta horizonte, partículas, texturas, sombras e geometria.
Onde a cena já tem controle de qualidade, ele passa a obedecer `S3D.nivel`.
Outras 72 cenas recebem só a parte 1. Cenas favoritas do usuário entram no lote seguinte.

## Parte 3: instalador Windows
- Electron e electron-builder (instalador NSIS), usando o mesmo conteúdo offline do APK.
- Força a placa de alto desempenho (RTX 3050 neste PC).
- Sem certificado de assinatura: o Windows SmartScreen vai avisar na instalação.
- Downloads necessários: `electron` e `electron-builder` pelo npm, com os binários do GitHub (cerca de 200 MB).

## Execução
- Antes de editar, cópia das pastas originais em `..\sangi3D-backup-2026-12-23` (o projeto não usa git).
- A parte 1 vem primeiro. Depois, um subagente por cena em paralelo, cada um só nos arquivos da sua cena.
- Cada cena é aberta em `leve` e `ultra`, sem erros no console e com captura de tela. As medições rodam uma por vez.
- Depois: novo APK e instalador. O teste no celular é do usuário.
