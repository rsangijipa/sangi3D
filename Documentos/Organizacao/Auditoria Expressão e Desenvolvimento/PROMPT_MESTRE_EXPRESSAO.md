# Prompt mestre — Sangi3D, Expressão e Desenvolvimento

Implemente as melhorias desta coleção no workspace Ambientes 3D. Há 15 projetos com código-fonte em `Jogos/3 - Expressao e Desenvolvimento/`, Three.js 0.183.2, TypeScript e Vite. Consulte os relatórios e prompts por jogo em `Documentos/Organizacao/Auditoria Expressão e Desenvolvimento/`. As fases são propostas. Preserve o modo livre, as ações já disponíveis, URLs, IDs e formatos de dados. As duas pastas de brief 01 e 03 correspondem a projetos existentes em `Jogos/2 - Projetos/`. Proteja a identidade das entradas canônicas.

## Valide e estabilize a base

1. Rode `npm test` na pasta de cada jogo. O baseline local foi 74 aprovações. Nos jogos 07 a 18, a execução dos arquivos de teste a partir da raiz não resolve `src/game/rules.ts`. Ajuste a resolução relativa a `import.meta.url` ou adicione uma rotina de coleção com diretório explícito. O mesmo conjunto deve rodar por jogo e a partir da raiz.
2. Sirva o workspace com `node Sistema/launcher/server.mjs --no-prebuild`. Verifique `dist/index.html` e o cartão correspondente. A abertura observada em 1366 × 768 e 390 × 844 exibiu canvas nos 15 projetos. Em `02-trilha-do-mestre-mandou/index.html`, defina fonte local licenciada ou fallback e valide títulos, controle do sino e Ponto Seguro com rede externa bloqueada.
3. Preserve o leiaute próprio dos jogos. Compare `src/main.ts`, `src/ui/interface.ts` e `src/core/stage.ts` antes de reaplicar soluções. A comparação de hashes mostra coincidência da interface e do ponto de entrada em 07 e 10–18. A Sopraria e o Pavilhão divergiram. Use regressões por projeto para preservar empacotamento e render.

## Entregue três percursos mais legíveis

| Piloto | Escopo e comportamento | Aceitação |
| --- | --- | --- |
| Máquina das Consequências | Em `12-maquina-das-consequencias`, revise `src/scene/experience.ts` e `src/game/rules.ts`. Registre previsão A, libere a esfera, mantenha a chegada observável, restaure a esfera, mude o desvio e compare B. Diferencie os dois receptores por marca e texto, mantendo ambos no enquadramento quando pertinente. | Resultados A e B independentes e repetíveis. O painel preserva a previsão até o resultado. Pausa congela a simulação e retomar conclui a tentativa. A alternativa de baixa qualidade preserva o marcador e o estado. |
| Agência de Investigação dos Pensamentos | Em `10-agencia-de-investigacao-dos-pensamentos`, priorize `src/game/content.ts`, `src/ui/interface.ts` e `src/scene/experience.ts`. Parta do caso fictício. Permita classificar e vincular evidências por toque e teclado. Dê prioridade à legibilidade do quadro no retrato e ao rótulo Conectar. | Classificação e vínculo funcionam via lista, sem arraste obrigatório. Desfazer restaura o estado. O painel pode ser lido, navegado e fechado sem rolagem horizontal forçada ou texto pessoal obrigatório. |
| Pavilhão dos Tecidos Flutuantes | Em `09-pavilhao-dos-tecidos-flutuantes`, preserve o upgrade já presente. Valide `src/scene/experience.ts`, `src/core/stage.ts` e `src/ui/interface.ts`. Faça o tecido ativo permanecer legível enquanto o painel de vento está aberto. Compare repouso, alteração de vento, apoio e abertura. | Vento e abertura respondem às ações esperadas. A lógica existente conserva a borda do tecido. A seleção permanece visível e repetível em retrato. Os perfis de qualidade passam pela mesma cena e são registrados. |

## Propague e verifique

- Integre uma melhoria comum apenas após validar duas experiências. Faça ajustes de roteiro e arte individualmente. Use os critérios de cada ficha e as ferramentas existentes. Preservar silêncio inicial, saída voluntária, alternativa por teclado e preferência de movimento reduzido.
- Para cada asset novo, registre finalidade, licença, origem, escala e custo. Defina iluminação e enquadramento antes de acrescentar efeitos. Use rótulos de forma e texto para distinguir objetivos, e mantenha estados visíveis sem depender de áudio.
- Abra cada piloto no launcher e na rota direta. Teste toque, teclado, pausa, retomada, desfazer quando aplicável, rotação da tela e um caminho de recuperação. Use 360 × 640, 390 × 844, 844 × 390 e 1366 × 768. Em modo offline, teste rede externa bloqueada e cache já aquecido separadamente. Direcione capturas de teste a saída própria.
- Para render, compare a mesma câmera e ação em cada perfil. Meça 30 s após aquecer por 5 s, registrando hardware, navegador, DPR, p95, draw calls e triângulos. Metas iniciais p95 até 33,3 ms no leve em celular e até 20 ms no desktop-alvo. Teste hardware real antes de alegar performance ou ergonomia.
- Entregue código, evidências, manifesto de assets e comandos reproduzíveis. Documente funcionalidades verificadas e pendentes por jogo. A primeira entrega abrange a base e os pilotos. Expanda em lotes de jogos compatíveis conforme os critérios verificados.
