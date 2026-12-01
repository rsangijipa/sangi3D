# SANGI3D — Geodo de Ametista
## Relatório de Validação e Aceite Técnico

### 1. Escopo da Verificação
Este relatório audita a implementação do gabinete mineralógico **SANGI3D — Geodo de Ametista** frente aos requisitos técnicos (Seção 10), critérios de aceite (Seção 11), cadeia de renderização e ergonomia da interface.

---

### 2. Matriz de Aceite (Seção 11)

| Critério de Aceite | Status | Evidência de Implementação |
|---|---|---|
| **Cristais com geometria tridimensional real** | APROVADO | `buildCrystalArchetype` em `src/engine/geodeGeometry.ts` gera prismas hexagonais não-indexados reais com faces assimétricas `r` e `z`, terminações romboédricas/biseladas em 4 arquétipos distintos (alta e baixa resolução para LOD), distribuídos radialmente em `InstancedMesh` sem primitivas cruas. |
| **Camadas geológicas distinguíveis** | APROVADO | 7 camadas independentes e selecionáveis (`basalt`, `celadonite`, `agate`, `chalcedony`, `milky_quartz`, `amethyst`, `accessories`), cada uma com casca volumétrica real, borda de corte dedicada, isolamento individual e controle de separação concêntrica. |
| **Crescimento visual contínuo** | APROVADO | `applyGeologicTimeToRig` em `src/engine/GeodeSceneController.ts` interpola continuamente (`0% → 100%`) os 5 estágios (cavidade vulcânica com resfriamento, celadonita, bandas de sílica, nucleação e alongamento escalonado dos cristais + calcita), permitindo avançar e retroceder sem saltos visuais. |
| **Instrumentos efetivamente funcionais** | APROVADO | Todos os 9 instrumentos possuem efeito real no motor 3D: Lupa (`2×–12×` com FOV óptico e retículo), Luz Rasante (`SpotLight` seguindo ponteiro), Transiluminação (luz traseira + uniforme GLSL), Lanterna UV 365 nm (cone UV reativo em calcita e hialita), Pinça (raycasting + marcador 3D + ficha), Plano de Corte (`THREE.Plane` + guia visual + sombras recortadas), Comparador (2 espécimes lado a lado), Temperatura de Cor (Kelvin→RGB + PMREM) e Régua 3D + barra de escala projetada. |
| **Ausência de artefatos graves de transparência** | APROVADO | Materiais cristalinos evitam `transmission` e blending transparente sem ordenação em `InstancedMesh`; a profundidade óptica é sintetizada via shader Beer-Lambert + Fresnel IOR 1.544 + refração interna aproximada com `depthWrite: true`, eliminando glitches de Z-sorting. |
| **Reinício determinístico da amostra** | APROVADO | Toda geração geométrica e textural usa `SeededRandom` (Mulberry32) e ruídos determinísticos com semente explícita (`seed`). O botão **Reiniciar** restaura o espécime, câmera e instrumentos ao estado exato da semente atual. |

---

### 3. Auditoria de Renderização e Desempenho (P06)

- **Cadeia de Pós-Processamento (`src/engine/postprocessing.ts`)**:
  - `WebGLRenderer` criado com `antialias: false`.
  - `EffectComposer` em `HalfFloatType` com MSAA 4× (*Cinema*) e 2× (*Equilibrada*), bypass direto no perfil *Leve* e em WebGL por software.
  - `FilteredGTAOPass` operando em **meia resolução** exclusivamente no *Cinema*, ignorando objetos marcados com `userData.noAO = true`.
  - `UnrealBloomPass` calibrado em meia resolução com threshold `0.90–0.92`.
  - **Pass final único** (`FinalGradeShader`): ACES Filmic + Linear→sRGB + lift/gain/contraste/saturação + vinheta + grão sutil + aberração cromática exclusiva do *Cinema* (sem `OutputPass` duplicado).
- **Sombras e Reflexos**:
  - `THREE.PCFShadowMap` com `shadow.radius = 3.5` (compatível com Three.js r187).
  - `shadowMap.autoUpdate = false` com atualização sob demanda (`refreshShadows()`).
  - `shadow.camera.updateProjectionMatrix()` chamado após configuração do frustum.
  - Ambiente PMREM gerado a partir do próprio estúdio mineralógico (`buildStudioEnvironmentMap`) e regenerado após transições de temperatura de cor ou modo UV.
- **Resolução Dinâmica e Pausas**:
  - Orçamentos de pixel por nível: `3,6 MP` (*Cinema*), `1,15 MP` (*Equilibrada*), `0,55 MP` (*Leve*) com ajuste adaptativo de escala baseado na média móvel do tempo de quadro (> 24 ms reduz 10%; < 17 ms recupera gradualmente).
  - Pausa automática via `document.visibilitychange` e `IntersectionObserver`.
  - Tratamento explícito de `webglcontextlost` com opção de alternar para o perfil *Leve* sem tela preta.
- **Gestão de Memória**:
  - `dispose()` completo de geometrias, materiais, `DataTexture`/`CanvasTexture`, `PMREM` envMap, `EffectComposer`, `OrbitControls`, `AudioContext` e listeners ao desmontar ou trocar espécime.

---

### 4. Validação de Compilação e Tipagem
- Verificação estática TypeScript (`npm run lint` / `tsc --noEmit`) e bundle de produção (`npm run build` / Vite) executados ao final dos passes P01–P06 com zero erros de compilação ou importações ausentes.
