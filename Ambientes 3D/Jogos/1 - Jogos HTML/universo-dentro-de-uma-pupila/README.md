# O Universo Dentro de uma Pupila — Sangi3D

Instalação macro e surreal: um espécime ocular digital numa bancada óptica; ao ampliar, as fibras da íris viram filamentos de uma paisagem cósmica. A passagem é uma **metáfora visual** (rotulada como ficção na interface), não uma afirmação de que existe cosmos num olho, nem diagnóstico ou visão clínica.

## Executar
Three.js r187 (MIT) em `vendor/`, sem CDN. Módulos ES exigem HTTP: no launcher já funciona; avulso, na pasta `Ambientes 3D` rode `python -m http.server 8000` e abra `/Jogos/1%20-%20Jogos%20HTML/universo-dentro-de-uma-pupila/index.html`. Requer WebGL2. Usa o `sangi-bridge.js` do launcher quando presente.

## Modos e controles
- **Observação:** mova a fonte de luz (botão 💡 Luz ou tecla L; arraste), regule a intensidade e acompanhe a resposta pupilar gradual. *Travar fonte* e os presets Frontal/Rasante/Lateral fixam ângulos para comparar reflexo e relevo.
- **Microscópio:** roda/pinça ou +/− ampliam; [ ] ajustam o foco (A = automático; fora de foco desfoca, opcional). O mapa radial escolhe setor e região; os quatro cartões (pupila, colarete, fibras radiais, esclera/córnea) são opcionais.
- **Transição:** três faixas (macro → microscópio → ficção cósmica). O setor angular escolhido é conservado; ↩ Setor (R) volta ao mesmo setor.
- **Composição:** pigmentação (castanho esverdeado, âmbar, azul acinzentado); capturar pares macro/cósmico (até 6 presets com miniaturas), reabrir, exportar/importar JSON.
- Setas: ←/→ ângulo e ↑/↓ raio do setor · P foto · Espaço pausa · Esc fecha.
- Toque: arrastar orbita (ou move a luz), pinça amplia, botões ≥ 44 px; painel como gaveta.

## Implementação (`src/`)
- `eye.js` — esclera com abertura frontal e córnea como calota curva (filme reflexivo; reflexo da janela vem de um ambiente PMREM procedural que acompanha a luz); íris anular com raio interno dinâmico, textura polar procedural (criptas, colarete, pigmento) + bump + relevo geométrico; 500–1500 fibras em fitas numa única geometria; pupila como abertura escura; base, anel de luz e régua graduada. O **campo polar** (`irisField`) alimenta textura, relevo e a densidade do cosmos (pontos, filamentos e névoa limitada), que tem origem local própria no ponto do setor.
- `main.js` — câmera por ampliação (target e distância por faixa), pupila por dois filtros de 1ª ordem em cascata (atraso + resposta), mapa radial, histograma luminoso (amostragem 64×36 a 2 Hz), presets, qualidade automática com histerese, persistência (`localStorage`, schema 1, validado), ciclo de vida/bridge, perda de contexto.
- `audio.js` — zumbido de laboratório que vira atmosfera espacial (opcional, por gesto).

## Limitações
Lente = retículo CSS (não geometria). Desfoque (profundidade de campo) é CSS sobre o canvas, não aparece no PNG capturado. Sem pós-processamento 3D. Escalas são ilustrativas ("ampliação relativa", sem calibração). Veja `QA.md` e `ASSETS.md`.
