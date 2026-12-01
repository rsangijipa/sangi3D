# Laboratório da Chama

Laboratório 3D contemplativo para observar uma pequena chama (Three.js r170, WebGL 2).
Abra `index.html`. É um arquivo único, que funciona sem internet.

## Recursos
- Chama volumétrica procedural, fumaça, correntes de ar (soprador, vento desenhado, sopro).
- Instrumentos: luz visível, térmico, regiões e Schlieren (os três últimos são ilustrativos).
- Câmera lenta, pausa, avanço de quadro e rebobinagem de cerca de 4 s simulados.
- Sombras, espelho plano, reflexo na esfera, anteparo, termopar e fotômetro virtuais.
- Desfazer, reiniciar, modo sem interface, captura PNG, qualidade adaptativa, estímulo reduzido.

## Atalhos
Espaço pausa · . quadro · 1–4 instrumentos · M ferramenta · B soprar · R apagar/acender ·
Z desfazer · H sem interface · P foto · F foco · Q/E girar · setas câmera (com Shift movem o objeto) · +/- zoom

## Ciência e limites
Não é CFD nem medição. As temperaturas são interpoladas de fontes de divulgação, que divergem.
Os detalhes e as fontes estão no botão "Ciência".

No feixe de 3 pavios o tempo real fica bloqueado por padrão, para evitar cintilação perto de 10 Hz.
Isso é uma precaução de projeto, não uma garantia de segurança para pessoas fotossensíveis.

## Testes (30/11/2026)
Chrome headless com WebGL por software.
- 27 verificações de controles com mouse e teclado: aprovadas. Depois delas houve só um ajuste nos
  rótulos do modo Regiões e do fotômetro; o arquivo final foi reaberto sem erros no console.
- Celular (390×780, emulado): só a tela inicial foi conferida visualmente. O roteiro foi interrompido.
- Não testados: aparelho real, toque com dois dedos, taxa de quadros em GPU real, WebGPU (não implementado).

## Gerar de novo
    cd fonte && npm install && npm run build
A saída fica em `fonte/dist/`; copie para `../index.html`.
