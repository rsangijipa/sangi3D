# SANGI3D — Documentação Técnica dos Materiais e Óptica

Este documento detalha os mapas procedurais, modelos PBR e extensões GLSL (`onBeforeCompile`) implementados em `src/engine/textures.ts` e `src/engine/materials.ts`.

---

## 1. Geração Procedural de Texturas PBR (`src/engine/textures.ts`)

Nenhuma textura externa (`.png`/`.jpg`) é carregada. Todos os mapas são sintetizados deterministamente por semente em `THREE.DataTexture`:
- **Ruído Periódico Sem Emenda**: `periodicFbm2D` e `periodicWorley2D` garantem repetição contínua sem costuras visíveis.
- **Mapa de Normais por Diferenças Centrais**: derivado matematicamente do campo de altura procedural com wrap periódico nas bordas.
- **Espaços de Cor**: mapas de albedo em `THREE.SRGBColorSpace`; mapas de normal e rugosidade em espaço linear (`THREE.NoColorSpace`), com filtragem anisotrópica até 8×.
- **Resolução Adaptativa**: `512×512` (heróis) e `256×256` (secundários) nos perfis *Cinema* e *Equilibrada*; `256×256` / `128×128` no perfil *Leve*.

---

## 2. Catálogo de Materiais Minerais (`src/engine/materials.ts`)

| Camada | Classe Three.js | Rugosidade | Clearcoat / IOR | Extensões GLSL (`onBeforeCompile`) |
|---|---|---|---|---|
| **Basalto** | `MeshStandardMaterial` | `0.94` + mapa | — | Incandescência vulcânica residual (`uVolcanicGlow`) ativa exclusivamente no Estágio 1 do Tempo Geológico. |
| **Celadonita** | `MeshStandardMaterial` | `0.84` + mapa | — | Acabamento mineral terroso verde-acinzentado com mapa normal granulado. |
| **Ágata** | `MeshPhysicalMaterial` | `0.28` + mapa | `0.45` / `1.535` | Bandamento concêntrico 3D por distância radial deformada, garantindo anéis nítidos mesmo em cortes oblíquos; resposta suave à transiluminação. |
| **Calcedônia** | `MeshPhysicalMaterial` | `0.25` + mapa | `0.55` / `1.536` | Textura botrioidal; espalhamento interno azul-leitoso sob transiluminação; **fluorescência verde-limão localizada** em microveias de hialita/opala sob o cone UV 365 nm. |
| **Quartzo Leitoso** | `MeshPhysicalMaterial` | `0.34` + mapa | `0.45` / `1.544` | Difusão clara sob transiluminação, formando a transição entre calcedônia e raízes de ametista. |
| **Ametista** | `MeshPhysicalMaterial` | `0.12` + estrias | `1.0` / `1.544` | Shader óptico Beer-Lambert + zoneamento em chevron + refração interna aproximada + iridescência em microfraturas + inclusões com paralaxe + transiluminação + inércia UV realista. |
| **Calcita (Acessório)** | `MeshPhysicalMaterial` | `0.16` | `0.85` / `1.58` | Romboedros âmbar-mel com **forte fluorescência âmbar-rosada/coral** ativada dentro do cone da Lanterna UV 365 nm (emissivo > 1.0 para bloom sutil). |
| **Goethita (Acessório)** | `MeshStandardMaterial` | `0.42` | metalness `0.48` | Feixes aciculares marrom-dourados submetálicos junto às raízes dos cristais. |

---

## 3. Estratégia Óptica sem `transmission` (Ausência de Artefatos de Transparência)

O recurso nativo `transmission` do Three.js dispara uma segunda renderização completa da cena por quadro e degrada drasticamente o desempenho em GPUs integradas, além de `InstancedMesh` com `transparent: true` sofrer artefatos graves de ordenação de profundidade (*sorting glitches*) entre centenas de cristais sobrepostos.

Para entregar fidelidade gemológica **com zero artefatos de ordenação e alto desempenho**:
1. **Escrita de profundidade sólida (`depthWrite: true`)** em todas as faces cristalinas prismáticas e romboédricas.
2. **Absorção Cromática Beer-Lambert no Fragment Shader**:
   - Calcula o comprimento aproximado do percurso óptico interno via `optPath = clamp(0.45 / (NdotV + 0.18), 0.35, 2.2)`.
   - Atenua seletivamente comprimentos de onda verde/amarelo (`exp(-vec3(0.42, 0.95, 0.22) * optPath)`), aprofundando o violeta nas bordas oblíquas e terminações.
3. **Zoneamento Cromático Natural**: transição contínua da raiz leitosa (`vCrystalUv.y ≈ 0`) ao prisma lavanda e à terminação violeta-real com bandas em chevron.
4. **Refração Interna Aproximada e Microfraturas Iridescentes**:
   - Vetor refratado `refract(-V, N, 1.0 / 1.544)` amostra brilho de faces opostas (*facet fire*), inclusões escuras em paralaxe 3D e franjas de interferência arco-íris restritas a microfraturas localizadas.
5. **Estrias Horizontais de Crescimento**: geradas no mapa normal `crystalStriations` perpendicularmente ao eixo *c* do prisma, mais marcadas na zona prismática e suavizadas nas faces romboédricas da ponta.
6. **Transiluminação**: espalhamento frontal dependente da espessura da ponta (`smoothstep(0.08, 0.98, tipH)`), iluminando os cristais por trás quando a fonte traseira é ligada.

---

## 4. Rigor Científico na Fluorescência UV (365 nm)

- **Ametista**: cientificamente **inerte** sob UV de ondas longas (365 nm). No shader, os cristais de ametista escurecem de forma realista sob a câmara UV — nunca recebem brilho violeta uniforme — exibindo no máximo raríssimas microinclusões pontuais (<6%) junto à raiz.
- **Calcita acessória**: exibe fluorescência intensa âmbar-rosada/alaranjada (ativação ilustrativa por Mn²⁺) restrita ao feixe da lanterna UV.
- **Calcedônia translúcida**: exibe veias pontuais de fluorescência verde-esmeralda/limão (traços de sílica opalina/hialita com íons uranila UO₂²⁺) somente quando atingidas pelo cone UV.

---

## 5. Adaptação por Nível de Qualidade

- **Cinema**: `clearcoat: 1.0`, estrias e inclusões em paralaxe completas, iridescência de microfraturas, MSAA 4× em alvo `HalfFloat`, GTAO em meia resolução (`FilteredGTAOPass`), `UnrealBloomPass` contido (threshold `0.90`), 1 `RectAreaLight` de estúdio e pass final único com ACES + sRGB + gradação + aberração cromática sutil.
- **Equilibrada**: MSAA 2× em alvo `HalfFloat`, sem GTAO e sem `RectAreaLight`, `UnrealBloomPass` (threshold `0.92`) e pass final único sem aberração cromática.
- **Leve / Software WebGL**: renderização direta sem `EffectComposer`, `clearcoat` reduzido, sem paralaxe multi-amostra nas inclusões, sombras simplificadas e resolução dentro do orçamento de `0,55 MP`.
