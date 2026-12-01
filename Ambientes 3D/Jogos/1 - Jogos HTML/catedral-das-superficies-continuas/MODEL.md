# Modelo geométrico e navegação

Domínio: x ∈ [-10,10] m, y ∈ [0,11] m, z ∈ [-12,12] m; câmera a 1,65 m. Campo trigonométrico aproximado de gyroid:

`F = sin(f*x)*cos(f*y+0.65) + sin(f*y+0.65)*cos(f*z) + sin(f*z)*cos(f*x) - t`

As duas faces são extraídas em F = ±0,14 por marching tetrahedra (6 tetraedros por célula). A espessura é definida no campo escalar, portanto varia em metros com o gradiente. Normais analíticas a partir do gradiente. A malha não é fechada nas fronteiras do domínio ou no corte visual; não serve para fabricação ou cálculo estrutural. Frequência 0,36–0,70 rad/m, limiar -0,25–0,25 adimensional. A resolução da amostragem varia entre 0,30 e 0,55 m. O corte GPU descarta fragmentos acima de y; CPU descarta triângulos pelo centroide.

Navegação: amostra F no volume de um avatar simplificado com raio horizontal 0,25 m e alturas de 0,25 a 1,9 m. Todos os pontos precisam estar fora da membrana e no mesmo lado do campo. Não há dinâmica estrutural. O deslocamento tem delta limitado, com colisão separada por eixo. A planta discretiza o piso em células de 0,4 m; busca em largura com 4 vizinhos encontra regiões conectadas e uma rota na maior região. O indicador “Maior região livre” é a porcentagem das células livres pertencentes ao maior componente, não a porcentagem da área total. Regiões menores podem estar isoladas. A rota é uma aproximação; os testes confirmam os centros livres, não toda a superfície contínua entre células.

Visibilidade local: porcentagem de 24 raios horizontais de 4 m que não encontram membrana na amostragem de 0,2 m à altura dos olhos. Não é análise luminotécnica. Luz: direção variável, atenuação aproximada por amostragem do campo e ruído procedural de pedra no WebGL; fallback CPU usa luz direcional e ordenação por centroide. Passos e vento sintetizados; não há reverberação por zonas.

Presets: Original (0,49, 0), Fluida (0,40, 0,10), Densa (0,62, -0,10).
