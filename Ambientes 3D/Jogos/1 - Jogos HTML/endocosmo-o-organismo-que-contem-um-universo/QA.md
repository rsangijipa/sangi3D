# QA — 01/12/2026

## Testes executados
- Node.js 22: `node --check` no módulo extraído do HTML: aprovado.
- Node.js: função de vazão extraída do código; cinco verificações de estados, aumento de fluxo, conservação nos ramos e efeito de sincronização: aprovadas.
- Chromium headless via Playwright: abertura `file://` bloqueada por política administrativa do ambiente.
- Chromium headless via `set_content`, com CDN deliberadamente abortada: conferência da tela de erro e ocultação do carregamento em 1280×800 e 390×844.
- Consulta à documentação de WebGLRenderer r170: https://raw.githubusercontent.com/mrdoob/three.js/r170/docs/api/en/renderers/WebGLRenderer.html

## Bloqueadores e não testado
O npm não resolveu o domínio registry.npmjs.org; downloads da biblioteca falharam. O motor não foi carregado para renderização real. Não foram comprovados shaders, aparência final, navegação, toque, persistência no navegador, perda de contexto real, memória, FPS nem estabilidade de transições. A tela de erro foi testada isoladamente; isso não valida o jogo. O CLI game-dev não estava disponível. Sem integração ao repositório Sangi3D ou geração GLB externa.

## Aceitação pendente
Em navegador conectado: abrir e confirmar revisão 170; atravessar as cinco zonas e retornar; sincronizar três nós; verificar estados da colônia com válvula e pulso; testar scanner, mapa, caderno, pausa, reinício, zoom e toque; recarregar para conferir progresso; medir frame time e memória em desktop e celular; repetir travessias e inspecionar console. Testar perda de contexto WebGL e recuperação via recarregamento. A qualidade visual exige inspeção humana.
