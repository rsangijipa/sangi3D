# Jardim Zen — detalhe visual e enquadramento

Cena observada no Chrome/Windows com WebGL em software (SwiftShader), via servidor local; sem avaliação em GPU ou celular físicos. A imagem anterior apresentava areia muito clara, com sulcos iniciais pouco perceptíveis e musgo excessivamente claro. A imagem é uma evidência da cena, não comparação de desempenho.

## Alterações

- Tons e granulação procedural da areia calibrados; relevo e sombreamento dos sulcos iniciais ampliados, usando a malha de areia e materiais já existentes.
- Tons do musgo escurecidos e menos saturados; nenhum asset ou dependência novo.
- Campo de visão ajustado progressivamente em retrato e recalculado ao redimensionar, mostrando mais do jardim sem trocar a posição ou o zoom escolhido da câmera.

## Evidências e testes

- `antes-desktop.png` e `depois-desktop.png`: visualização em 1280×720. As folhas animadas mudam entre capturas, portanto a comparação não é determinística em todos os pixels.
- `antes-mobile.png`: página aberta em desktop e depois redimensionada; `depois-390.png`: página carregada diretamente em 390×844. A diferença de procedimento limita a comparação, mas permite ver o enquadramento final.
- `node docs/audit/jardim-zen/teste.cjs`: HTTP 200 e ausência de pageerror, troca de luz, modo pedras, adição/reorganização, modo areia, alisamento, arrasto e preset de câmera em 1280×720 e 390×844. Interação de arrasto foi exercitada sem inspeção automática da forma dos sulcos.
- Durante os testes a URL externa do Three.js r128 foi interceptada e servida com a cópia local existente em `Cenas 3D/Sistema/shared/vendor/three-r128.min.js`; isso não testa a disponibilidade da CDN. A aplicação existente continua a referenciar a CDN.
- Não foram realizados testes em GPU, celular físico, WebGPU ou avaliação prolongada de desempenho; a cena permanece com aceite integral pendente.
