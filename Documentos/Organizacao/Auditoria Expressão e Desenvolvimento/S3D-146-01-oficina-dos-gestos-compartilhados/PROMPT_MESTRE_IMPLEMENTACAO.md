# Prompt mestre — S3D-146, Oficina dos Gestos Compartilhados

Trabalhe no workspace Ambientes 3D, com **Jogos/3 - Expressao e Desenvolvimento/01-oficina-dos-gestos-compartilhados/** como referência inicial. O diretório de Expressão e Desenvolvimento contém um brief. O projeto canônico está em outra coleção. Confirme o que ele implementa antes de propor novos recursos e preserve a rota e o ID.

## Baseline

Brief local com cinco estações. Catálogo aponta o projeto executável em `Jogos/2 - Projetos/oficina-dos-gestos-compartilhados-projeto/`; lógica desse projeto fica fora desta auditoria.

Brief sem entrada própria nesta coleção. O executável catalogado está em Jogos/2 - Projetos/oficina-dos-gestos-compartilhados-projeto/.


Use Jogos/2 - Projetos/oficina-dos-gestos-compartilhados-projeto/ como fonte canônica. Compare README.md e package.json desse projeto com Jogos/3 - Expressao e Desenvolvimento/01-oficina-dos-gestos-compartilhados/brief_visual.txt antes de editar. Reproduza a ação principal e registre entrada, mudança de estado, saída visual e alternativa por teclado. Inspecione primeiro `brief_visual.txt` e `package.json` do projeto canônico.

## Implementação proposta

1. **Fluxo.** Escolher uma estação → executar um gesto → alternar turno opcional → rever a composição. Validar possibilidade no projeto canônico antes de ampliar. Use estados e ferramentas existentes para a primeira sequência. Mostre uma instrução por vez, ofereça saída e retorno ao modo livre ou à tela anterior.
2. **Ambiente e recursos.** Aproveitar ateliê e marcas de gesto. Usar luz e texturas específicas para separar argila, areia, tecido e pintura. Valide enquadramentos antes de adicionar geometria. Use recursos locais. Registre origem, licença, escala e impacto de assets novos.
3. **Controles e conforto.** Faça a ação principal funcionar com toque e teclado. Preserve foco e alternativa textual. Respeite preferência por movimento reduzido e mantenha som opcional. Evite persistência involuntária de texto pessoal. Em conteúdo reflexivo, preserve alternativas sem notas de valor.
4. **Aceitação.** Abrir a rota canônica, usar uma estação com teclado/toque e comprovar o mecanismo de turno existente antes de propor segunda entrada. Verifique estado, imagem e retorno após pausa ou desfazer conforme o fluxo.

## Entrega

Teste rota direta e launcher em 1366 × 768 e 390 × 844, com retrato e paisagem no roteiro completo. Em projeto com teste de navegador que grava capturas, direcione os resultados para saída temporária. Distinga canvas presente de quadro renderizado e acione o fluxo principal. Compare imagens da mesma câmera. Registre dispositivo, qualidade, backend, tempo de quadro p95 e recursos ausentes se houver mudança no render. Documente o que foi medido e o que ficou pendente.
