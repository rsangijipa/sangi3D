# QA — estado da entrega

Ambiente: Node.js v22.16.0, Linux. `node --check` nos três módulos de aplicação: aprovado. `npm test`: 3 testes, 3 aprovados.

- Seis turnos (36 pedidos): conservação de massa, peso correto, bloqueio de excesso, finalização e recolhimento.
- Restrições de capacidade, desfazer, retirar da balança e modo livre.
- Chuva, pausa, bloqueio de entrega incompleta, 20 reinicializações de estado.

Bloqueador: npm retornou EAI_AGAIN ao resolver registry.npmjs.org; CDN também não pôde ser recuperada no ambiente. Não foi possível executar a cena Three.js, verificar shaders, composição, raycasting, áudio, FPS, draw calls, uso de RAM, responsividade real ou GPU mobile. Testes de estado não substituem testes gráficos. Executar `npm install`, `npm run dev` e `npm run build` em ambiente com acesso à rede; testar todas as ações em Chromium/Firefox/WebKit e celular físico, em perfis baixo/médio/alto. Não há screenshots apresentados como prova de funcionamento.
