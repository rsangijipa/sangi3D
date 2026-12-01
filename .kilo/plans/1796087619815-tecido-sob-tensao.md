# Plano — "O Tecido sob Tensão" (Sangi3D, Materiais e Superfícies)

## Decisões-chave

- **Entrega**: arquivo único `Novos/O Tecido Sob Tensão.html` (padrão dos irmãos do catálogo: `01-ixora.html`, `A Arquitetura das Lamelas.html`, etc.). Geometria, simulação e UI em módulos `<script type="module">` internos, separados por seções comentadas para manutenção. Ativos gerados proceduralmente (texturas em canvas) — zero assets externos.
- **Three.js**: importmap CDN fixado em `three@0.180.0` (mesma geração dos irmãos); OrbitControls do `three/addons`. Offline: página degrada com aviso visível ("conexão necessária para carregar a biblioteca"); nenhum asset de cena depende de rede.
- **Servir localmente**: abrir o arquivo direto pode falhar por módulos ES via CDN — instruir `python -m http.server` na raiz e acessar via caminho do catálogo. Documentar no relatório.
- **Física**: sem motor externo. Malha de molas amortecidas própria (partículas em grade W×H, molas estruturais + cisalhamento leve, Verlet integrado com subpassos, clamp de delta ≤ 1/30 s, subpassos ≤ 2). Bordas fixadas no bastidor (pins), exceto alças de puxar. Reset restaurPositions com seed determinística para microvariação.
- **Estados explícitos**: `REPOUSO → MANIPULAÇÃO (alça agarrada/ajuste de tensão) → RESPOSTA (propagação das molas) → RECUPERAÇÃO (decaimento amortecido até repouso)`. Máquina de estados visível no HUD (modo Tensão) e usada para pausar/retomar simulação.
- **Deformação da trama**: a malha de simulação (W≈64×H≈48 pontos) desloca tanto a geometria macro quanto os UVs — a trama/urdime renderizado segue os segmentos; tamanho relativo dos fios preservado (espessura constante em espaço de mundo, densidade de trama derivada da posição). Sem explosão: clamp de comprimento de mola (max stretch 1.4×) e damping crítico na recuperação.

## Estrutura da cena (direção de arte)

- **Composição hero**: bastidor de madeira claro em cima de bancada de madeira escura; amostra de linho cru (~60×45 cm escalada) esticada no bastidor; vista inicial a ~35° acima, luz rasante quente vindo da esquerda (janela implícita), carretel/agulha/tela ao fundo em profundidade (plano médio desfocado por DOF leve se cabe no orçamento; senão apenas profundidade por composição e névoa sutil).
- **Microestrutura**: geometria de fios reais somente em uma região "lente macro" (canto inferior direito, área ~15×15 cm) — trama/urdime como tubos instanciados ondulados; restante da amostra usa material PBR com mapas gerados em canvas (albedo com microvariação de cor por fio, roughness anisotrópica via anisotropy + normal map de tecelagem, bump de urdime). Anisotropia visual: anisotropy do MeshPhysicalMaterial alinhado ao urdime.
- **Iluminação**: 1 DirectionalLight quente (key rasante, sombras 2048px seletivas), fill frio fraco, ambiente via env map simples (RoomEnvironment) com intensidade baixa; tone mapping ACES, exposição calibrada ~1.0; sombra de contato do bastidor na bancada (shadow plane). Nada de bloom.

## UI/UX

- Paleta: creme (#f2e9d8), carvão (#2b2723), azul índigo (#2f4a7c) para acentos. Canvas dominante; HUD canto superior direito, painel inferior recolhível em telas < 720px.
- Modos: **Bastidor** (ajuste de tensão por alça/sliders + teclado ↑/↓), **Trama** (zoom na região macro, hover mostra fios), **Tensão** (mapa de calor de tensão sobreposto + estados).
- Interação: arrastar alças (raycast em pontos de puxar) OU seleção por clique/toque seguida de setas (alternativa sem arraste). Alças ≥ 44 px, foco visível, rótulos ARIA.
- Transversais: pausa (P), reset (R), modo contemplativo (câmera auto-orbit lenta, simulação em repouso), reduzir movimento (desativa dolly suave e oscilações), áudio opcional (clique/range de tensão, WebAudio, off por padrão). Perfil de qualidade: Econômico/Equilibrado/Alto/Cinematográfico + Automático com histerese por frame time e DPR ≤ 2. WebGL context lost: overlay informativo + tentativa de recriação.

## Passes (ordem de execução)

1. **Visual 1 — composição**: volumes bloqueados (bastidor, tecido plano, bancada, 2–3 adereços de fundo), vista hero composta. Critério: cena reconhecível sem efeitos.
2. **Visual 2 — geometria e materiais**: fios macro instanciados, mapas PBR em canvas, anisotropia, fibras de borda. Critério: close da lente macro mostra trama crível; nada plástico.
3. **Visual 3 — iluminação**: key rasante quente, sombras de contato, ACES, 2 capturas (hero + macro). Comparação visual com referência interna (foto editorial de costura); se revisão visual com modelo não for possível, registrar "revisão visual não realizada".
4. **Funcional 4 — interação**: molas, alças, modos, estados, pausa/reset, teclado+toque, HUD responsivo.
5. **Técnico 5 — entrega**: perfis de qualidade, DPR, memória (dispose no unload), mobile, testes de console/resize/reset, relatório QA com evidências reais e lista de testes não realizados.

## Critérios de aceite (verificáveis)

- Deformação desloca a trama coerentemente; bordas permanecem presas; após soltar, recupera repouso em ~2–4 s sem oscilar ou explodir (posição máx < limite por 1000 passos).
- Ampliar a trama (zoom/estiramento) não altera a espessura relativa dos fios em espaço de mundo.
- Zero erros de console em inicialização, resize, reset e perfil Econômico.
- Sem declaração de FPS/acessibilidade em hardware não testado.

## Riscos

- Performance da malha de molas em mobile → mitigado por perfil Econômico (grade 48×36, sombras desligadas).
- CDN necessário → aceito e documentado; página funciona offline exceto pela biblioteca.
- Verificar contrato do catálogo (`index.html`) antes de qualquer integração/registro — sem deploy sem autorização.

## Fora de escopo

- Física de drapeado fora do bastidor, colisão com objetos, simulação real de fibras em nível de fio em toda a amostra.
