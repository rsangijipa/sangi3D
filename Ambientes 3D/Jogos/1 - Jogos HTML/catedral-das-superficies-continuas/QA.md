# QA — execução local

Ambiente: Chromium headless via Playwright, 1280×800, 390×844 e 844×390. Navegação file:// e URL de teste foram bloqueadas pela política do ambiente; conteúdo HTML inserido diretamente via set_content. WebGL indisponível, fallback CPU executado. Não houve exceções JS durante o teste executado.

| Teste | Resultado |
|---|---|
| Inicialização e renderização CPU | Passou |
| Original | 79.110 triângulos, rota 37 células, maior componente 303 células |
| Fluida | 63.306 triângulos, rota 34 células, maior componente 461 células |
| Densa | 98.202 triângulos, rota 31 células, maior componente 190 células |
| Todos os centros da rota são livres, nos 3 presets | Passou |
| Corte para 4 m e reset para 11 m | Passou |
| Tecla W altera posição e posição final é livre | Passou |
| Exportação JSON | Passou (download estudo-catedral.json) |
| Alternar pausa e som | Passou (estado DOM; áudio audível não verificado) |
| Capturas desktop, retrato e paisagem | Executado |
| WebGL, shader GPU, FPS em hardware real | Não executado (WebGL indisponível) |
| Completar os 3 pontos andando, toque físico e pinça | Não executado |
| Persistência local em origem real, execução file://, teste de encerramento repetido | Não executado |
| Three.js, integração no launcher, verificação de estrutura física | Não implementado / fora da validação disponível |

As capturas evidenciam o fallback CPU e não representam o shader GPU. Não há dependências externas no HTML, mas abertura offline via file:// não foi testada por bloqueio de navegação do ambiente. Algumas regiões da planta são isoladas; a rota é restrita à maior região. O corte é visual e sem tampas. A renderização por CPU é aproximada. Não há garantia de 30/60 FPS. 
