# Caminho das Pedras — melhoria visual

**Baseline:** captura da rota do catálogo em Chrome headless, SwiftShader, 1280×720. A composição tinha hastes lineares muito esparsas na margem e água quase uniforme; a plataforma central e a bandeja de pedras precisavam permanecer livres.

**Alteração:** `src/engine/environment.ts` acrescenta folhas pequenas em geometria instanciada às touceiras já existentes e reflexos fragmentados e discretos ao shader da água. Nenhum novo objeto é registrado como suporte para seleção ou corpo físico. Os recursos novos são descartados pelo ciclo de vida do ambiente; a geração é determinística.

**Comparação:** `antes-desktop.png` e `depois-desktop.png`; `depois-mobile.png` mostra viewport emulado 390×844. A cena é animada e os instantes das capturas podem diferir. As folhas e o brilho da água estão visíveis; não foi medido desempenho em hardware real.

**Verificação:** `npm run lint` passou. Build Vite 8 em pasta isolada com configuração temporária equivalente de React/Tailwind passou; o comando normal falhou porque o node_modules é um link para outra pasta sem permissão de escrita e o loader tentou criar `.vite-temp` nesse link. O HTML anterior está em `index-antes.html`, os assets antigos permanecem em `dist/assets` e o HTML do `dist` aponta para o novo bundle. O aviso de bridge não empacotada é esperado por usar `/Sistema/shared/sangi-bridge.js`.

A rota de `dist` respondeu HTTP 200 e inicializou no Chrome headless com WebGL/SwiftShader em 1280×720 e 390×844. Foram acionados controles de câmera Margem, Plataforma, Rente à Água e Galeria nos dois formatos, e Pedras no desktop; sem `pageerror`. Não se testaram colocação de pedras, física, todas as opções, celular físico ou GPU real. No retrato, o título da barra superior já aparece cortado; a usabilidade dessa barra requer outra revisão.
