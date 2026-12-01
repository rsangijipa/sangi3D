# Instalação no launcher

Fonte: germinação-em-corte-—-phaseolus-vulgaris.zip. ZIP original preservado em Downloads. Instalada em Cenas 3D, item 55.

Abra pelo launcher → Cenas 3D. A versão compilada está em dist/index.html; o index.html da raiz é a entrada do projeto-fonte.

Three.js utilizado: 0.187.0. O Báculo mantém uma cópia local da versão 0.174.0 em vendor, com licença e addons. Os demais usam a versão 0.187.0 disponível no workspace.

Build: execute `node build-launcher.mjs` nesta pasta. O adaptador compartilhado está em Cenas 3D/Sistema/scripts/build-imported-scene.mjs e reutiliza a ferramenta de build instalada no workspace. As dependências resolvem pela pasta node_modules local, quando presente, ou pela instalação existente em quintal-ao-sol. A execução de dist não depende dessa pasta.

package.original.json preserva os metadados originais. O script de build foi adaptado para o launcher e as URLs de assets são relativas. Fontes de rede foram substituídas pelas alternativas de sistema já declaradas no CSS. O código das cenas não recebeu redesenho visual ou alterações científicas.

Capturas desktop, mobile e launcher estão em capturas/. A capa foi gerada a partir do canvas. Teste de instalação em Chromium/SwiftShader: renderização inicial, viewport 1440×960 e 390×844; testes detalhados e desempenho de hardware não fazem parte desta instalação.
