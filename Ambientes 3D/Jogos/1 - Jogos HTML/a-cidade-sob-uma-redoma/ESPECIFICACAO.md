# PROMPT 21 — A cidade sob uma redoma portátil

**Categoria:** Realidades alternativas  
**Formato:** Construção de mundos em miniatura, 10–20 min  
**Destino:** experiência web 3D autônoma para o catálogo Sangi3D.

## 1. Missão
Atue como diretor de arte, game designer, engenheiro Three.js e especialista em UX. Desenvolva uma experiência completa, jogável e visualmente convincente. Não entregue apenas um mockup, explicação, panorama estático ou câmera orbital com objetos clicáveis.

Carregue uma pequena redoma com uma cidade dentro. Cada intervenção muda o microclima e a rotina do bairro, sem representar a sociedade como uma planilha genérica.

## 2. Direção artística e construção visual
Vidro espesso com refração aproximada, base de madeira, casinhas em escala de maquete, ruas com sinalização discreta, jardins e pequenas luzes internas. Ao anoitecer, a redoma parece um diorama fotografado.

Construa um primeiro enquadramento que comunique imediatamente a fantasia do projeto. Use geometria real para silhuetas, espessuras, cavidades e partes móveis; reserve texturas para detalhes de pequena escala. Materiais PBR com roughness, normal e metalness próprios de cada superfície; cor em sRGB e mapas de dados em espaço linear apropriado. Dê atenção a escala humana, oclusão de contato, reflexos plausíveis, imperfeições não repetitivas e luz motivada por fontes da cena. Não cubra a falta de detalhe com bloom, neblina, saturação ou profundidade de campo exagerados. Se houver elementos impossíveis, preserve o realismo óptico dos materiais e explicite a regra ficcional.

## 3. Experiência, lógica e interação
Mova a cidade para luz ou sombra, regule ventilação fictícia, plante árvores, coloque pequenos reservatórios e acompanhe moradores caminhando e usando espaços. Escolha bairros compactos ou arborizados.

Ao iniciar, permita compreender o primeiro gesto por uma instrução curta no contexto. O estado inicial deve ter conteúdo suficiente para começar sem configuração. Implemente feedback imediato de ações, consequências persistentes na sessão e recuperação de erros com desfazer ou reinício contextual quando possível. Não imponha pontos, temporizador ou economia em uma atividade livre. Se houver objetivo, permita identificar início, progresso e conclusão; se não houver, dê ao usuário um modo de terminar ou salvar sua exploração.

## 4. Física e sistemas
Grade com temperatura, umidade e iluminação em valores abstratos; árvores sombreiam regiões, reservatórios alteram umidade local; agentes seguem grafo de caminhos e horários. Não declare previsões climáticas reais.

Separe estado da simulação, apresentação gráfica e comandos. Use unidades coerentes, limites explícitos, atualização temporal independente da taxa de renderização e passo fixo quando houver física dinâmica. Não atribua propriedades científicas não verificadas à simulação: identifique aproximações, metáforas e regras inventadas. Evite solver caro se uma solução analítica ou uma grade limitada cumprir a proposta. Trate valores extremos e reinícios sem gerar NaN ou estados impossíveis.

## 5. UI/UX, layout e controles
Termômetros estilizados, ferramentas de paisagismo, botão comparar dois estados e zoom externo/interno com limite. Interface de maquetaria, não painel financeiro.

Canvas principal ocupa a janela, com HUD DOM mínimo; painéis secundários recolhíveis e configurações fora do campo de ação. No desktop, mouse e teclado com alternativas por botão; no mobile, alvos de toque de pelo menos 44 px CSS quando viável, safe areas e controles que não conflitem com navegação. Diferencie seleção, manipulação e câmera. Inclua ajuda contextual, pausa, reinício confirmado quando apagar progresso, volume e modo de movimento reduzido. Use texto legível em português, estados de foco e navegação por teclado. Não desenhe botões sem função. Evite menus genéricos de painel administrativo.

## 6. Áudio, animação e assets
Passos diminutos, vento abafado e chuva na redoma, com áudio opcional. Assets: edifícios modulares, vidro e ruas detalhadas.

Crie um manifesto local de assets e documente autoria/licença; utilize GLB/glTF para modelos externos compatíveis e geometria procedural para estruturas parametrizáveis. Pivôs, escalas e colisores devem corresponder às partes interativas. Sons originais ou licenciados, com volume independente e ativação por gesto. Animações usam curvas suaves e feedback relacionado ao estado real, não loops aleatórios que contradizem a interação.

## 7. Engenharia e orçamento técnico
Use HTML/CSS e JavaScript ou TypeScript com Three.js, preferencialmente vanilla e Vite se o repositório já utilizar build. Antes de alterar um projeto existente, inspecione seu package.json, entrypoint e contratos do launcher; preserve o framework e a versão compatível de Three.js e addons. Se for projeto novo, entregue index.html, módulos de cena, simulação, input, UI, assets e instruções de execução. Não acrescente backend, dependências pagas ou autenticação sem necessidade.

- Um único loop de renderização; pause ou reduza atividade quando a aba estiver oculta. Libere geometria, materiais, texturas, render targets, listeners e áudio na saída.
- Perfis baixo/médio/alto; ajuste DPR, resolução de sombras, partículas, LOD e pós-processamento. Use instancing para repetições e cache de materiais. Alvos iniciais: 30 FPS em mobile e 60 FPS em desktop, a verificar em dispositivos reais, não prometer.
- Carregamento com progresso e erro recuperável; não dependa de URLs frágeis para assets essenciais. Salve apenas estado serializável versionado se houver criação ou progresso persistente. Não armazene dados sensíveis.
- Se houver launcher Sangi3D, integre metadados e ações de entrada/saída conforme os contratos existentes, sem modificar outros jogos.

## 8. Implementação por passes — economia de tokens
1. **P0 — Núcleo funcional:** cena inicial, controles e ciclo principal com geometria provisória utilizável. Execute teste rápido do estado e do reinício.
2. **P1 — Visual:** substitua provisórios pela geometria e materiais especificados; configure composição, iluminação, sombras, câmera e escala. Priorize o enquadramento principal e os objetos mais próximos do usuário.
3. **P2 — Sistemas:** implemente as mecânicas e a física específicas, incluindo interações combinadas e limites. Evite expandir o escopo antes de validar o ciclo completo.
4. **P3 — Acabamento:** interface, áudio, feedback, acessibilidade e mobile; remova elementos genéricos ou sem função. Ajuste qualidade adaptativa.
5. **P4 — QA:** capture cenas representativas, teste interações e perfis gráficos, corrija falhas. Em cada passe, registre arquivos alterados e resultados; releia apenas módulos necessários, sem reescrever o projeto inteiro.

## 9. Critérios de aceitação específicos
Uma árvore altera a sombra e o indicador local; bloquear um caminho recalcula rotas; comparação restaura dois estados distintos; vidro não obscurece toda a cidade no perfil baixo.

Além disso: iniciar sem erro de console impeditivo; manter HUD legível em retrato e paisagem; testar mouse, teclado e touch quando disponível; reiniciar repetidamente sem acumular loops; preservar o comportamento em pelo menos dois perfis gráficos. Testar carregamento, resize, pausa e saída. Medir FPS, frame time e draw calls em cenários representativos; registrar ambiente e resultados reais. Se não puder testar alguma plataforma, declare explicitamente.

## 10. Entrega
Entregue o código executável, assets necessários, README com comando para iniciar/build, controles e limites de simulação. Inclua registro curto de testes e pendências verificáveis. Não apresente screenshots como prova de funcionamento, nem placeholders ou TODOs como funcionalidades prontas. Priorize qualidade visual e jogabilidade do escopo proposto antes de adicionar sistemas extras.
