# O Organismo que Contém um Universo

> Prompt de implementação independente para agente de programação (Kilo, Codex ou equivalente). Use como especificação integral de uma experiência HTML/Three.js do Sangi3D. Os conceitos são propostas criativas, ainda não implementadas nem testadas.

## 1. Missão e conceito
Crie uma expedição surrealista em um organismo colossal cujo interior abriga paisagens e sociedades microscópicas. O visitante é um explorador de escala variável. A anatomia deve servir como estrutura de navegação: pele, membranas, circulação, tecido celular e núcleo. Não represente um corpo humano real nem alegue precisão médica; trata-se de uma biologia fictícia coerente.

## 2. Direção de arte e assets
Inicie numa planície coberta de névoa, ao lado de um organismo adormecido que se estende até o horizonte. A pele tem placas úmidas, poros irregulares, fissuras finas e tecidos translúcidos. Internamente, rios cor de âmbar pulsam entre paredes nacaradas; filamentos azul-esverdeados percorrem membranas e pequenas estruturas lembram cidades orgânicas. Use luz dispersa pelo tecido, umidade, caustics discretas, sombras de contato e escalas de referência como a sonda do jogador. Evite gore, neon excessivo e aparência de tubo plástico.
Assets: casca procedural em placas, vasos ramificados, válvulas pulsantes, tecidos com rugosidade variável, células instanciadas, colônias, partículas de nutrientes, sonda e marcadores anatômicos.

## 3. Mundo, navegação e progressão
Implemente cinco regiões conectadas: superfície, poro de entrada, rio circulatório, floresta celular e núcleo. Cada uma possui escala própria e transições contínuas disfarçadas por membranas ou túneis. Permita retornar sem perder descobertas. Modo expedição: localizar três nós de comunicação, mapear o fluxo e restaurar conexões. Modo livre: selecionar regiões descobertas, ajustar pulso e observar o ecossistema.

## 4. Sistemas e mecânica central
- Viagem multiescala: use zonas com coordenadas locais e fator de escala, não um único mundo com razões astronômicas. Transfira posição normalizada e orientação entre zonas; mantenha a câmera e a interface consistentes.
- Circulação: grafo dirigido de vasos com capacidade, pressão fictícia e válvulas; calcule vazões aproximadas e transporte partículas ao longo de curvas. Obstruções alteram o suprimento das colônias e sua atividade luminosa.
- Comunicação: sinais viajam pelas fibras; ajustar um nó muda o ritmo local e a distribuição de recursos. Colônias respondem por estados discretos (dormente, ativa, sobrecarregada), sem simulação biológica enganosa.
- Navegação: sonda com aceleração amortecida, colisões simples e correntes que desviam seu movimento. Permita ancoragem para inspeção macro.

## 5. Renderização e áudio
Use tubos com raios variáveis e superfícies orgânicas por curvas, ruído de baixa frequência e instanciamento. Imite subsurface scattering por espessura e iluminação posterior; shaders de pulsação devem atualizar apenas uniforms. Em regiões densas, substitua células distantes por impostores. Áudio: batimentos graves, fluxo filtrado e estalos sutis, modulados pela atividade do setor.

## 6. UI/UX e layout
Interface de instrumento de exploração biológica: visor central limpo, escala no canto superior esquerdo, mapa anatômico recolhível à direita e ações contextuais embaixo. Exiba fluxos e nomes apenas ao ativar o scanner. Mobile com joystick e arrastar para olhar; pinça no modo inspeção. Inclua caderno de descobertas, atalho de retorno e modo contemplativo.

## 7. Critérios específicos de aceitação
O usuário consegue percorrer as cinco regiões, voltar, mudar uma válvula e constatar alteração de fluxo e de atividade de uma colônia. A transição de escala não causa clipping ou salto visível injustificado. A cena não mantém todas as regiões pesadas na memória. O atlas distingue claramente anatomia inventada de biologia real.

## 8. Engenharia, qualidade e entrega (obrigatório)

- Desenvolva a experiência de verdade, não apenas um GDD, mockup, vídeo, panorama 360° ou descrição. Entregue `index.html` completo, CSS e JavaScript organizados por sistemas; prefira uma distribuição HTML única quando tecnicamente viável. Se precisar de dependências locais, forneça todos os arquivos e instruções de execução. Não declare offline se houver CDN ou requisições externas.
- Utilize Three.js com versão fixada e addons compatíveis, WebGL2 como base. Consulte a documentação da versão escolhida. Use materiais PBR, iluminação em espaço linear e mapeamento tonal consistente; quando necessário, shaders próprios com fallback econômico. Não use bloom, névoa ou granulação para esconder geometria pobre. Não substitua elementos navegáveis por imagens planas.
- Separe configuração, cena, entrada, simulação, câmera, áudio, interface, persistência e qualidade. Um único loop de atualização, delta limitado, passo fixo onde houver física, sementes determinísticas quando úteis. Sincronize colisores com mudanças de forma ou regras; não confunda deslocamento visual no shader com física real. Use seleção por raycasting ou equivalente.
- Desktop: teclado/mouse e atalhos documentados. Mobile: toque, gestos e controles contextuais sem depender de hover; respeite safe areas, orientação e tamanho do contêiner. Ofereça pausa, reinício, redução de movimento, controle de volume e saída de modos imersivos. Não imponha cronômetro ou pontuação ao modo livre.
- Qualidade automática com perfis Econômico, Equilibrado, Alto e Cinematográfico; ajuste por frame time com histerese. Meta de projeto: 30 FPS estáveis no perfil econômico em aparelhos compatíveis e 60 FPS em desktop capaz; medir, não prometer. Comece com DPR 0,75–1,0 no econômico e limite superior de 1,5–2 conforme medição. Use LOD, instanciamento, culling, pooling, atlas de texturas, sombras seletivas e orçamento de render targets. Evite alocações por quadro. Pause quando a aba perder visibilidade. Descarte geometrias, materiais, texturas, buffers e áudio ao fechar.
- Salve configurações e progresso localmente, com versão de schema, validação, reset e tratamento de falhas. Não colete dados pessoais. Integre ao Sangi3D apenas por contratos reais encontrados no repositório; mantenha execução independente, redimensionamento em iframe, pausa e limpeza. Não invente SDK ou altere o launcher sem necessidade.
- Execute em etapas: P0 protótipo da mecânica e inicialização; P1 interações e estados completos; P2 direção de arte, assets, som e UI; P3 desempenho, acessibilidade e QA. Priorize a funcionalidade central antes dos efeitos caros. Não deixe botões fictícios, TODOs como funcionalidades ou telas de demonstração disfarçadas de produto final.
- Teste inicialização, carregamento, console, redimensionamento, mouse/toque, pausa, reinício, persistência, perda de contexto WebGL quando possível, e repetidas entradas/saídas da cena. Registre ambiente, resultados e testes não realizados. Entregue código completo, README com execução e controles, manifesto de assets/licenças, limitações técnicas e relatório sucinto de QA. Se algo falhar, documente a causa e mantenha o núcleo funcional.
