# SANGI3D — Geodo de Ametista
## Game & Experience Design Document (GDD)

### 1. Conceito e Missão
**SANGI3D — Geodo de Ametista: A arquitetura secreta dos minerais** é um gabinete mineralógico tridimensional interativo voltado à exploração científica, geométrica e óptica de geodos de ametista (inspirado nos espécimes catedrais da Bacia do Paraná — Ametista do Sul/RS e Artigas/UY).

O foco central é o rigor visual dos minerais, o contraste entre a crosta vulcânica fosca e os cristais vítreos radiais, e a operação real de instrumentos gemológicos sobre um espécime procedural 100% determinístico.

---

### 2. Direção Artística
- **Estúdio Mineralógico Grafite**: fundo escurecido em tons grafite (`#0e1014` com névoa exponencial integrada à bancada fosca), eliminando distrações e realçando o brilho das faces cristalinas.
- **Base Expositiva em Pedra Natural**: pedestal composto por 5 peças (plinto chanfrado em ardósia escura, filete de latão escovado, platô superior polido, plaqueta catalográfica gravada em latão e sombra de contato radial).
- **Paleta Mineralógica**: grafite basáltico, verde-musgo celadonita, cinza-azulado/creme/âmbar da ágata e calcedônia, branco leitoso do quartzo em paliçada, violeta-real e lavanda da ametista, e âmbar-mel da calcita acessória.
- **Tipografia de Museu Científico**: *Cormorant Garamond* (títulos), *Plus Jakarta Sans* (interface e textos) e *IBM Plex Mono* com algarismos tabulares (`tabular-nums`) para métricas, índices de refração e dimensões.

---

### 3. Arquitetura Procedural (7 Camadas Geológicas)
Todo o espécime é gerado em tempo real a partir de uma semente determinística (PRNG Mulberry32 + FBM 3D + ruído periódico 2D):

1. **Crosta Basáltica Irregular** (`basalt`): casca volumétrica externa com vesículas, poros vulcânicos e base plana serrada.
2. **Camada de Celadonita** (`celadonite`): película hidrotermal verde-acinzentada entre o basalto e a sílica.
3. **Bandas Concêntricas de Ágata** (`agate`): camada de sílica microcristalina com anéis concêntricos tanto na borda de abertura quanto em qualquer seção gerada pelo Plano de Corte.
4. **Calcedônia Translúcida** (`chalcedony`): zona botrioidal azulada-leite com traços de sílica opalina/hialita.
5. **Quartzo Leitoso** (`milky_quartz`): base branca cristalina onde ocorre a nucleação em paliçada.
6. **Cristais de Ametista** (`amethyst`): centenas de cristais 3D reais em `InstancedMesh` distribuídos radialmente pela cavidade com 4 arquétipos distintos de terminação cristalina (hexagonal clássico `r+z`, romboedro dominante, biselado alongado e drusa compacta) e LOD automático por distância.
7. **Minerais Acessórios** (`accessories`): aglomerados de romboedros de **Calcita** âmbar-mel e feixes aciculares de **Goethita**.

---

### 4. Os 5 Modos de Exploração
- **I. Espécime Completo**: inspeção orbital 360°, seleção de camadas com pinça, pontos de vista pré-definidos e acesso rápido aos instrumentos.
- **II. Corte Mineral Progressivo**: plano de corte WebGL (`THREE.Plane`) nos eixos Frontal Z, Sagital X, Horizontal Y e Oblíquo, com profundidade contínua, inversão e guia visual translúcida.
- **III. Lupa Gemológica**: ampliação óptica variável (`2×`, `4×`, `8×`, `12×`) com redução suave de FOV, retículo gemológico calibrado e atalhos de luz rasante/transiluminação para inspecionar estrias e inclusões.
- **IV. Tempo Geológico**: linha temporal contínua (`0% → 100%`) dividida em 5 estágios sem cortes abruptos:
  1. Formação da cavidade vulcânica (resfriamento basáltico).
  2. Deposição da camada de celadonita.
  3. Formação das bandas de sílica (ágata + calcedônia).
  4. Nucleação dos cristais (quartzo leitoso + núcleos).
  5. Crescimento das pontas de ametista (incorporação de centros de cor Fe e calcita tardia).
- **V. Laboratório de Iluminação**: 5 presets de estúdio (Estúdio Neutro, Galeria Quente, Laboratório 7000K, Contraste Gemológico, Câmara UV 365 nm), controle contínuo de temperatura de cor (`2700K–8500K`) e azimute da luz principal.

---

### 5. Instrumentos Interativos
1. **Lupa Gemológica** (`2×–12×`)
2. **Lanterna de Luz Rasante** (feixe oblíquo rastreando o ponteiro)
3. **Transiluminação** (retroiluminação com espalhamento interno ajustável)
4. **Lanterna UV Virtual 365 nm** (fluorescência seletiva em calcita e microveias de calcedônia hialita)
5. **Pinça de Seleção Mineral** (raycasting preciso + ficha mineralógica contextual)
6. **Plano de Corte** (clipping plane real com sombras recortadas)
7. **Comparador de Amostras** (dois espécimes procedurais de sementes distintas lado a lado)
8. **Controle de Temperatura de Cor** (conversão física Kelvin → RGB + regeneração do PMREM)
9. **Régua de Dimensões 3D** + barra de escala dinâmica projetada em tempo real

---

### 6. Interface e Áudio
- **Barra Imersiva**: barra superior compacta, dock inferior unificado adaptativo ao modo ativo, painéis laterais sob demanda (apenas um aberto por vez), tecla `Esc` fecha painéis, tecla `H` ativa o **Modo Fotográfico** (oculta toda a interface) com persistência em `localStorage`.
- **Áudio Procedural (Web Audio API)**: inicializado após o primeiro gesto do usuário, com compressor dinâmico, cliques discretos de instrumentos e ressonâncias táteis artísticas diferenciadas por família mineral (explicitamente identificadas como recurso artístico de interface).

---

### 7. Passes de Produção
- **P01**: Estrutura geológica concêntrica do geodo + base expositiva (`src/engine/geodeGeometry.ts`).
- **P02**: 4 arquétipos de cristais hexagonais/romboédricos 3D + calcita/goethita + distribuição radial + LOD (`src/engine/geodeGeometry.ts`).
- **P03**: Materiais ópticos PBR + shaders GLSL (`src/engine/materials.ts`, `src/engine/textures.ts`).
- **P04**: Crescimento geológico contínuo em 5 estágios e corte mineral progressivo (`src/engine/GeodeSceneController.ts`).
- **P05**: Instrumentos interativos, ficha contextual, áudio procedural e Barra Imersiva (`src/components/StudioHUD.tsx`, `src/engine/audio.ts`).
- **P06**: Pipeline de pós-processamento adaptativo (`Cinema` / `Equilibrada` / `Leve`), resolução dinâmica, sombras sob demanda e auditoria (`src/engine/postprocessing.ts`, `RELATORIO_VALIDACAO.md`).
