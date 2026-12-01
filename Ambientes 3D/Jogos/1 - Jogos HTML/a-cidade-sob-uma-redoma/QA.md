# Registro de QA

Ambiente: Linux, Node.js v22.16.0; Chromium headless com Playwright disponível.

- PASS: sintaxe dos três módulos JS (`node --check`).
- PASS: seis testes automatizados de simulação (`npm test`): árvore reduz luz/calor, reservatório eleva umidade, bloqueio altera caminho BFS, snapshots independentes e validação, índices finitos e limitados em extremos, rejeição de ferramenta em terrenos inválidos.
- BLOQUEADO: `curl` à CDN não resolveu o host; Three.js não estava disponível no cache/local.
- BLOQUEADO: tentativa de abrir o servidor local em Chromium via Playwright retornou `net::ERR_BLOCKED_BY_ADMINISTRATOR`.
- NÃO VERIFICADO: renderização, composição visual, FPS, draw calls reais, áudio, responsividade em navegador, toque em aparelhos reais, perfis gráficos, restauração de contexto, fluxo completo de UI, comportamento offline. Não há screenshots validados.
- NÃO IMPLEMENTADO: refração fisicamente precisa, agenda individual dos moradores, adaptação automática de qualidade, áudio de passos, integração com launcher real. A implementação utiliza aproximações descritas no README.

Antes de publicar, instalar a dependência em ambiente com acesso npm e executar manualmente o ciclo completo: abrir, plantar em área livre, medir, bloquear rua, comparar A/B, desfazer, salvar/restaurar, mudar perfil, dia/noite/chuva, testar portrait/landscape e coletar FPS em dispositivo real.
