# Banco na Praça — evolução visual

A avaliação em Chrome headless/SwiftShader mostrou um solo relativamente vazio e o banco cortado lateralmente na abertura em 390×844.

Foram adicionadas folhas de silhueta orgânica, pequenas pedras e gravetos em três malhas instanciadas, sem novos assets. A densidade segue o perfil de qualidade e os objetos usam o sistema de descarte existente. O preset inicial amplia o campo de visão apenas em retrato; lateral e macro preservam suas configurações de câmera.

Em 1280×720 e 390×844, a rota retornou 200 e foram acionados os três presets de câmera, o painel e o perfil leve, sem pageerror. Capturas: `antes-desktop.png`, `depois-desktop.png`, `antes-mobile.png`, `depois-mobile.png`. As imagens são comparações visuais, não medições de desempenho; testes em dispositivo físico, GPU física e avaliação de longo prazo continuam pendentes.
