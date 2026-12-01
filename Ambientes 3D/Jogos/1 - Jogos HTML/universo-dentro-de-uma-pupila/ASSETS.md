# Manifesto de assets

Todos procedurais e originais; sem GLB, imagens externas ou serviços pagos. Contagens são parâmetros de geração, não medições de GPU.

| ID | Função | Técnica / orçamento (Equilibrado) | Fallback |
|---|---|---|---|
| P01 | Esclera e córnea | esfera com abertura (72×48) + calota curva 64×28, textura de esclera procedural 512×256 | — |
| P02 | Íris anular dinâmica | malha polar 128×24 (≈6 mil tri; 96×16 a 256×48), raio interno recalculado | menos segmentos |
| P03 | Fibras maiores | 800 fitas (500–1500) em uma geometria, ≈8 mil tri | 500 |
| P04 | Mapa de pigmento/relevo | canvas polar 1024×256 (512 / 2048), `map` + `bumpMap` | 512×128 |
| P05 | Conjunto óptico | anel-base, anel de luz, régua com 21 marcas; lente = retículo CSS | — |
| P06 | Cosmos | pontos 12 mil (5–30 mil), filamentos 300 (150–800), 16 sprites de névoa | menos pontos |
| ENV | Ambiente refletido | PMREM de cena com janela retangular emissiva (128–512 px) | — |
| AUD | Áudio | Web Audio (osciladores) | sem som |
| DEP | Three.js r187 | `vendor/`, licença MIT em `vendor/LICENSE` | — |
