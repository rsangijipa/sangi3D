# Catedral das Superfícies Contínuas · Sangi3D 026

Experiência arquitetônica experimental, em português. Abra `index.html` no navegador moderno (Chrome, Edge, Firefox). Não requer npm, CDN, backend ou plugins. Alternativamente, sirva a pasta por HTTP local: `python -m http.server 8000` e abra `http://localhost:8000`. Não foi alterado o launcher Sangi3D.

## Uso
- Visita: WASD/setas, arrasto de mouse/toque para olhar e botões direcionais para movimento.
- Maquete: arraste para orbitar; roda ou pinça para aproximar. Alterar frequência e limiar, depois selecionar Regenerar forma. Três variantes prontas.
- Corte e luz respondem imediatamente. O corte é visual; as colisões originais ficam preservadas.
- Visita guiada: siga a rota dourada da planta e aproxime-se dos três marcos. A prancheta pode ser recolhida; Início retorna à entrada. Contemplar recolhe a prancheta e o texto de orientação.
- Exportar estudo gera JSON; preferências geométricas são salvas em localStorage quando permitido.
- Som é opcional e começa desligado; pausa interrompe o movimento. Qualidade permite mudar a resolução da malha (aplique Regenerar forma).

## Implementação e limites
O CDN não estava acessível no ambiente de desenvolvimento. Portanto o projeto usa WebGL nativo com shader de pedra e iluminação aproximada, não Three.js. Se não houver WebGL, usa uma projeção 3D por CPU em Canvas 2D, com sombreamento simplificado e ordenação por profundidade aproximada. Não há PBR completo nem sombras fisicamente corretas. CPU pode apresentar artefatos de sobreposição e menor desempenho. Os cortes não têm tampas geométricas. O modelo é conceitual, não edificável sem engenharia estrutural.

A integração com launcher deve apontar para `index.html` em iframe ou navegação; o contrato SDK real não foi fornecido. Há limpeza de recursos em pagehide; a navegação direta permanece independente. Consulte MODEL.md, QA.md e assets/manifest.json. As capturas PNG são da execução no Chromium usando o fallback CPU, não renders de referência.
