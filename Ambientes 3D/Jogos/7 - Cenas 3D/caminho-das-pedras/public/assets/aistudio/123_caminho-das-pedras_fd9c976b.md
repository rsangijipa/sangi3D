# PROMPT 123 — Caminho das pedras

## 1. Missão e especificação do produto

Atue como equipe integrada de **Sangi3D Game Development Studio**, **Three.js Realism Studio** e **Product Design**. Desenvolva **Caminho das pedras** como uma experiência 3D autônoma de categoria ambientes contemplativos. Experiência de contemplação e criação pessoal para adultos, duração livre e sem pressão; sem promessa terapêutica. O diferencial deve ser a interação entre os elementos, não apenas uma câmera orbital ou um cenário decorativo.

Proponha um MVP com a mecânica central completa e um modo livre. Não invente missões, pontuação, monetização, login, servidor ou coleta de dados sem necessidade. O modo guiado, quando pertinente, é opcional e repetível. O usuário pode pausar, reiniciar e sair sem penalidade.

## 2. Direção de arte, geometria e assets

- Identidade visual: seixos, areia, água e luz natural. Use essas referências de materiais e atmosfera para derivar paleta, contraste, tipografia e iconografia coerentes com o mundo.
- Construa a cena com geometria tridimensional real, escalas consistentes, pivôs corretos e composição em primeiro plano, plano médio e fundo. Não substitua o ambiente por uma imagem panorâmica.
- Faça blockout antes de detalhar. Crie kit modular a partir das zonas e elementos acima, diferenciando objetos funcionais, estruturais, ambientais e decorativos. Entregue manifesto com IDs, dimensões/unidades, material, origem/licença, colisores, LOD e estado de cada asset; prefira geometria procedural e GLB/glTF quando vantajoso.
- Use materiais PBR com roughness, normal e transparência apropriadas; inclua imperfeições localizadas, luz direcional ou de área aproximada, ambiente e sombras de contato. Evite bloom, neblina e reflexos exagerados. Detalhe prioritariamente as superfícies que o usuário manipula.

## 3. Layout espacial e câmera

**Mapa de cena (blockout):** margem, plataforma de equilíbrio, galeria. Organize as zonas na ordem indicada como percurso ou estações acessíveis, com um ponto de chegada legível, conexões desobstruídas, enquadramento da mecânica principal e retorno seguro ao início. Em cenas de bancada, substitua deslocamento de personagem por seleção de estação. Os pontos de interação precisam ter espaço livre ao redor e não podem ficar ocultos por elementos decorativos.

**Câmera:** Câmera lenta, pontos fixos de contemplação e navegação opcional; sem movimentos involuntários no modo confortável. Ofereça botão de recentralização, zoom limitado, ausência de clipping visível e saída de qualquer modo especial. Diferencie intenção de mover câmera e manipular objeto.

## 4. Mecânica principal, lógica e estados

**Ações do usuário:** pegar, girar e equilibrar pedras.

**Regra de simulação:** corpos rígidos convexos; atrito e centro de massa; assistente de encaixe opcional. Modele parâmetros configuráveis em vez de valores espalhados pelo código; apresente unidades quando definidas, ou rotule como valores ilustrativos. Não alegue precisão científica de um modelo aproximado.

**Loop:** Entrar, escolher um ponto de observação, alterar ambiente ou objeto opcionalmente, descansar e sair quando desejar.

**Estados:** `loading → ready → exploring/experimenting → paused → resumed → reset/exit`. Durante uma ação, use `idle → selected → manipulating → committed/cancelled`; quando aplicável, conserve estados locais do objeto (p.ex. encaixado, ativado, transformado). Permita cancelar uma ação antes de confirmar. Ações inválidas não alteram o estado confirmado e recebem feedback localizado com explicação. A atualização dos sistemas derivados ocorre após a mudança de estado, evitando duplicações.

**Feedback:** cada uma das ações descritas deve produzir uma mudança visível coerente com a regra, e não somente uma mensagem ou animação fixa. Use indicação de seleção, transição de material/posição e som original opcional; nunca dependa exclusivamente de cor, áudio ou vibração. Exponha as consequências das alterações de parâmetros e possibilite restauração de estado inicial.

## 5. UI/UX e layout responsivo

**Componentes próprios desta experiência:** rotação, precisão, assistência, desfazer. Todos os componentes devem operar sobre o estado real; não desenhe botões sem ação. Defina rótulos em português, tooltips opcionais, foco de teclado visível, estados normal/hover/foco/ativo/desabilitado/erro e confirmação apenas em operações destrutivas.

**Desktop:** Cena quase integral; painel de ambiente recolhível, pausa e configurações discretas, sem placar, cronômetro ou notificações intrusivas. Interface DOM semântica sobre a cena 3D, com superfícies de alto contraste e painéis que não cubram a área de manipulação. Hierarquia: título e contexto breves; ação primária evidente; parâmetros e detalhes somente quando necessários.

**Mobile:** No celular: controles ambientais em painel inferior fechado por padrão, atalhos para sentar/retornar e áudio; respeitar safe areas. Use viewport dinâmica, safe areas e alvos de toque de pelo menos 44 CSS px. Adapte para retrato e paisagem sem exigir rotação da tela. Trate pointer capture/cancel e bloqueie seleção no canvas quando a interação acontecer sobre o HUD.

**Fluxo de telas:** abertura com opção de entrar → carregamento com recuperação em caso de erro → primeiro gesto demonstrado no contexto (pulável) → experiência livre/guiada → pausa/configurações → retomar/reiniciar/sair. Inclua ajuda, feedback de erro e indicação de carregamento de assets; nenhuma etapa crítica depende de hover.

**Acessibilidade:** navegação de menus por teclado, equivalentes para ações essenciais por toque e mouse, texto legível e contraste; ajuste de volume e mute, movimento reduzido, redução de partículas/flashes, alternativas a arrastes precisos. Para interfaces gráficas, ofereça controles e descrição textual dos parâmetros. Não afirme conformidade integral sem testes.

## 6. Arquitetura e especificações técnicas

Use Three.js com módulos JavaScript/TypeScript, HTML/CSS e versão fixada em conjunto com os addons. Consulte a documentação da versão escolhida durante a implementação. Preserve contratos existentes do launcher, se houver; na ausência de contrato, documente uma entrada standalone e um método de descarte. Não modifique outros jogos.

- Sistemas específicos: Iluminação e áudio ambiental graduais; animações econômicas e desligáveis; dados pessoais apenas locais e opcionais quando pertinentes.
- Separe configuração, cena/assets, câmera/input, interação, simulação, áudio, UI, persistência e qualidade. Use um único loop de renderização; desacople a frequência da lógica e da física do FPS (timestep fixo e substeps limitados quando necessário). Use raycasting com camadas e colliders simples; motor de física somente se a mecânica justificar.
- Defina um estado serializável com `schemaVersion`, `experienceId: "sangi-123"`, `seed`, parâmetros, entidades editadas e configurações; armazene localmente apenas quando útil, não a cada frame. Não persista textos pessoais sem opção explícita. Importe/exporte JSON validado quando houver criação significativa. Implemente reset, cancelamento e limpeza de recursos/listeners; pause quando oculto.
- Qualidade adaptativa: perfis Econômico, Equilibrado, Alto e Cinematográfico, com redução de pixel ratio, sombras, partículas, resolução de simulação e LOD conforme tempo de frame observado. Use histerese. Metas iniciais não garantidas: 30 FPS em mobile de referência e 60 FPS em desktop de referência; medir em aparelhos/navegadores identificados, registrar p95 de frame time, draw calls, memória disponível e duração da sessão. Não sacrificar a mecânica ao reduzir gráficos.
- Áudio espacial ou contextual original, ativado por gesto do usuário; canais ambiente/efeitos, volume e mute independentes, sem depender de música protegida. Adicione VFX somente como consequência legível da simulação.

## 7. Plano de produção por passes independentes

| Passe | Trabalho específico | Entregável e condição de avanço |
|---|---|---|
| P1 — Visual Foundation | Blockout de margem, plataforma de equilíbrio, galeria; escala, câmera e percurso. | Cena navegável, mapa espacial e capturas de enquadramento. |
| P2 — Asset Development | Kit de geometria e materiais baseado em seixos, areia, água e luz natural. | Manifesto, objetos com pivôs/colisores identificados, materiais consistentes. |
| P3 — Cinematic Realism | Luz, sombras, atmosfera, reflexos e composição focados na identidade visual. | Cena refinada em dois enquadramentos, perfil econômico preservado. |
| P4 — Living Environment | Animações e efeitos necessários para tornar legível a regra: corpos rígidos convexos; atrito e centro de massa; assistente de encaixe opcional. | Demonstração visual de estados e movimento; qualquer simulação ainda não funcional explicitamente marcada como preview. |
| P5 — Interaction Layer | Implementar pegar, girar e equilibrar pedras; conectar rotação, precisão, assistência, desfazer ao estado. | Ações reais por mouse e toque; cancelar, desfazer quando aplicável e reiniciar. |
| P6 — Game Logic | Implementar regra, loop completo, modo livre, orientação opcional e persistência pertinente. | Cenário completo reproduzível, estados e transições testáveis. |
| P7 — Optimization & QA | Ajuste adaptativo, acessibilidade, testes de regressão e empacotamento. | Build executável, evidências, limitações e instruções de execução. |

Ao receber ordem para executar só um passe, preserve o anterior, entregue apenas o escopo autorizado e registre contratos para o próximo. Priorize P1–P4 para a primeira entrega visual. Não avance silenciosamente para funcionalidades fora do passe solicitado. Dependências entre os passes devem ficar explícitas.

## 8. Critérios de aceitação e QA

1. **Teste específico obrigatório:** pilha fisicamente instável cai; assistência pode ser desativada.
2. Repetir a mecânica principal duas vezes, cancelar uma ação intermediária, tentar uma ação inválida e reiniciar; verificar ausência de duplicações, bloqueios ou perda inesperada de estado.
3. Validar cada componente de UI acima, estados de carregamento/erro, pausa e retomada, teclado, mouse e toque. Verificar que o HUD não intercepta gestos na área errada e não cobre o objeto principal.
4. Testar viewports 360×800, 390×844, 844×390, 768×1024 e 1366×768; registrar navegador, perfil e capturas. Emulação não substitui teste físico de aparelho. Testar perda de contexto gráfico se disponível e três ciclos de abertura/saída sem vazamentos observáveis.
5. Verificar erros de console, imports/assets, estabilidade dos estados, colisões pertinentes, desempenho por perfil e descarte de recursos. Capturas não comprovam física nem FPS. Registrar resultado observado, falha ou não verificado; não inventar testes.

## 9. Entrega esperada do agente de desenvolvimento

Entregue projeto executável conforme o passe autorizado, código modular, manifesto de assets, configuração da mecânica, descrição de layout/UI e instruções para iniciar. Inclua lista de arquivos alterados, testes executados com evidência, bloqueadores, decisões de implementação e backlog de próximos passes. Se não houver projeto-base, proponha uma estrutura independente; não alegue integração real com o Sangi3D sem acesso e teste do contrato. Não entregue somente explicações se a ordem do agente for implementar.
