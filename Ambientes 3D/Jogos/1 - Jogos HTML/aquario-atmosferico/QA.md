# Relatório de QA — versão inicial

## Realizado
- Inspeção do briefing original e do código gerado.
- Extração do módulo JavaScript e `node --check` (Node 22.16.0): sintaxe aprovada.
- Tentativa de abrir por file:// com Playwright/Chromium: bloqueada pela política do navegador do ambiente (`ERR_BLOCKED_BY_ADMINISTRATOR`).
- Acesso à CDN por curl: falhou na resolução DNS. Em teste controlado via conteúdo HTML injetado no Chromium, a requisição à CDN foi abortada para testar o fallback de carregamento. O fallback foi exibido e o botão de nova tentativa ficou visível; a largura do documento não excedeu a viewport nos tamanhos testados (390×844, 844×390, 1366×768). Isso não valida o layout da cena carregada.

## Não verificado
- Inicialização real do Three.js, renderização, aparência visual, FPS, draw calls, estabilidade dos tentáculos, simulação, raycasting, captura, áudio, perda/restauração de contexto, persistência após interação, perfis adaptativos e entrada/saída repetida.
- Testes em aparelhos físicos, Firefox/WebKit e integração ao launcher.

## Roteiro de homologação
1. Servir o projeto em HTTP com CDN disponível. Verificar console e `atlasDiagnostics()` (24 agentes).
2. Selecionar cada família e alternar seguir/soltar. Confirmar diferenças anatômicas e de comportamento; mover câmera e usar toque/pinça.
3. No modo ecossistema, alterar parâmetros aos extremos; comparar posições/energia em intervalos de 30 s. Liberar nutrientes perto de filtradores e verificar resposta. Conferir limites de partículas.
4. Pausar, registrar observação, recarregar, conferir caderno. Testar captura PNG, volume, modo contemplativo e reset.
5. Medir perfis com DevTools, em desktop e celular físico, durante pelo menos cinco minutos. Testar as mudanças automáticas e restaurar contexto WebGL. Registrar FPS, memória, viewport e falhas. Metas 30/60 FPS são objetivos, não resultados.

Status: implementação inicial não homologada; não declarar pronta para produção antes da execução dos testes pendentes.
