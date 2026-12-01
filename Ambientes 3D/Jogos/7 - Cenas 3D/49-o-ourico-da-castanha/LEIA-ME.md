# O Ouriço da Castanha

No launcher principal, abra **Cenas 3D** e busque **castanha**. A experiência também aparece na galeria própria de Cenas 3D, em **Macro botânico**, como item 49.

Abra **index.html** com duplo clique em um navegador com WebGL. Esse é o único arquivo necessário para executar a experiência: motor, controles, estilos e código estão incorporados. Não exige servidor, CDN, instalação, fonte externa ou conexão. Os links de pesquisa, opcionais, abrem sites externos.

## Exploração

- Vistas: Mata (geral), Ouriço, Detalhe, Macro, Corte e Explodida.
- Corte: mova o controle para mudar o plano. Explodida: mova o controle para retirar e devolver sementes.
- Estados: Recém-caído, Seco e Aberto para estudo. Aberturas amplas são didáticas.
- Mouse: arraste para orbitar, use a roda para aproximar e o botão direito para deslocar.
- Toque: um dedo orbita; dois dedos aproximam e deslocam.
- Teclado: Tab acessa os controles. Com a cena focada, setas orbitam, +/− aproximam, Shift + setas desloca e Home reinicia.
- Estruturas: toque em uma malha ou use a lista; marque “Isolar” para examiná-la.
- Contemplar esconde a interface. Escape ou “Voltar aos controles” restaura os controles.
- Pausar interrompe transições da câmera e das sementes. Câmera lenta reduz a velocidade dessas transições. Não há animação automática de queda ou dispersão.

O painel começa recolhido em telas de até 800 px. O movimento reduzido do sistema é respeitado; também há controle manual. Não há som.

## Código e build

- `src/main.js`: montagem da cena, iluminação, interação, qualidade e ciclo de vida.
- `src/nature.js`: gerador pseudoaleatório, geometrias e mapas procedurais.
- `src/focus.js`: desfoque com profundidade renderizada, sem imagem de fundo.
- `src/template.html`: interface, estilos e textos científicos.
- `vendor/`: Three.js **0.160.1**, OrbitControls **r160** e licença MIT.
- `src/build.mjs`: empacota os módulos em uma IIFE e incorpora tudo ao HTML.

Build neste workspace: `node src/build.mjs` a partir desta pasta. O script usa esbuild 0.28.2 instalado no próprio projeto ou, como alternativa, a cópia existente no workspace. Para reconstruir fora dele, instale as dependências declaradas no src/package.json e execute `npm --prefix src run build`. Essa instalação pode exigir internet; a execução do HTML pronto não exige.

A semente fixa é **274109**. Não existem assets visuais externos. A densidade visível pode variar conforme a qualidade, mas a cena base mantém a mesma distribuição.

Qualidade Alta: pixel ratio até 2, sombras e desfoque; Média: pixel ratio até 1,4 e densidade menor; Baixa: pixel ratio 1, sem sombras dinâmicas nem desfoque. Microgeometria aparece apenas em Detalhe/Macro. Automática usa média móvel do intervalo entre quadros: reduz após duas janelas lentas e aumenta após quatro janelas rápidas, evitando oscilar a cada quadro.

## Pesquisa e verificação

Consulte [REFERENCIAS.md](REFERENCIAS.md), [RELATORIO.md](RELATORIO.md) e `evidencias/qa.json`. As capturas Geral, Detalhe, Macro, Corte e Explodida estão em `evidencias/`.

`node qa.mjs` executa os testes usando Playwright e o resolvedor já disponível neste workspace. O teste abre diretamente `file://` em um contexto offline. Não mede desempenho de uma GPU física.

O modelo não serve para identificar espécies nem para decidir sobre consumo ou manejo.
