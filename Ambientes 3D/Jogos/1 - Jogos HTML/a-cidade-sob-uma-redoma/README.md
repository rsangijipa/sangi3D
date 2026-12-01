# Sangi3D — A cidade sob uma redoma portátil

Experiência de maquetaria interativa, implementada em HTML, CSS e JavaScript ES modules com Three.js 0.160.1. Projeto novo, sem backend ou integração de launcher presumida.

## Executar

1. Extraia todo o ZIP em uma pasta.
2. Instale Node.js 18+ (recomendado 22).
3. No terminal da pasta, execute `npm install` e depois `npm start`.
4. Abra `http://localhost:8080` no navegador. Não abra index.html diretamente pelo explorador: os módulos requerem HTTP.

O motor é importado de node_modules; se não estiver instalado, há tentativa de CDN. Uma vez instalado localmente, os assets procedurais não exigem internet. A instalação e o funcionamento offline completo não foram comprovados neste ambiente.

## Controles

- Arraste para orbitar; roda do mouse ou botões +/− para zoom; Interior alterna enquadramento; Vidro alterna transparência.
- Observar: toque em uma célula para medir seu microclima. Árvore e Água: toque em um terreno livre para adicionar/remover. Via: toque em uma rua para bloquear/liberar.
- Sol e ventilação são ajustáveis; Dia/Noite alternam iluminação e comportamento; Chuva eleva umidade.
- Comparar: primeiro clique registra A, altere o mundo, segundo clique registra B e mostra A; próximos alternam A/B. Desfazer recupera a última intervenção. Salvar persiste localmente; restaurar nas configurações.
- Configurações: dois bairros, três perfis de qualidade, movimento reduzido, volume e restauração. O botão de pausa interrompe os moradores e chuva animada, não a edição.
- Teclado: Tab, setas para órbita, +/−, WASD para selecionar células, Enter para aplicar.

## Arquitetura

`src/sim.js`: grade 9×9, índices climáticos abstratos, comandos e busca BFS de caminhos. `src/scene.js`: geometria e materiais, iluminação, câmera, seleção, chuva e moradores. `src/main.js`: interface, estados, áudio sintetizado e loop. `style.css`: layout responsivo. `server.mjs`: servidor local. `tests/sim.test.mjs`: testes de lógica.

O microclima é uma representação ficcional, não previsão meteorológica. A transparência do vidro é aproximada (não há refração física de objetos atrás da redoma); o dia/noite é selecionado manualmente. Os moradores percorrem rotas de rua e têm velocidades diferenciadas, sem simulação social completa ou agenda individual. O áudio é ruído ambiente sintetizado, não gravações de passos. Qualidade gráfica é selecionável manualmente; não há ajuste automático por frame time. O enquadramento interior é uma câmera aproximada, não navegação em primeira pessoa. A geometria usa cache de malhas e materiais, mas não instancing generalizado. Nenhum asset pago.

## Assets

Ver `ASSETS.md`. O motor Three.js é dependência de terceiros sob licença MIT. Todo o restante é procedural/original do projeto, sem arquivos externos de modelos ou sons.

## Validação

`npm test` e `node --check src/main.js`, `node --check src/scene.js`, `node --check src/sim.js`. Ver `QA.md` para resultados reais e pendências.
