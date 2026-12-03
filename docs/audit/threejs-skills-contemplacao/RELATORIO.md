# Threejs Skills — Banco e Árvore

## Escopo e método
Somente 40-banco-na-praca e 33-arvore-fractal-viva. Skills lidas: threejs-director → lighting → tsl-materials. Princípios de sol/preenchimento, materiais dielétricos e detalhe em escala aplicados nas versões existentes; nenhuma migração WebGPU/TSL. Fontes js do banco preservadas, sem tocar shared/launcher/catálogo. Alterações locais anteriores não foram revertidas.

## 40 — Banco na praça
Arquivos: js/environment.js, js/bench.js, js/camera.js.
Antes: preset Fim de tarde usava sol alto, a madeira tinha normal forte e verniz relativamente brilhante; pointerup sem rastreamento de clique primário podia ativar interação após gesto secundário, e teclas de caminhada podiam persistir após perda de foco.
Depois: sol baixo e quente com preenchimento de céu mais frio, verniz mais fosco e relevo mais suave; clique ambiental exige início primário correspondente; pointercancel e blur cancelam toque e limpam WASD.
O índice modular e os demais módulos anteriores foram preservados. Nenhuma reescrita do banco.

## 33 — Árvore fractal viva
Arquivos: index.html, studio-local.css, studio-icons.js.
Antes: Tailwind e Lucide eram scripts remotos bloqueantes; sem rede, utilidades não existiam, HUD perdia composição e ícones ficavam vazios. Toque cancelado podia deixar órbita ativa.
Depois: utilidades CSS usadas nesta cena compiladas em stylesheet local; SVGs locais substituem dependência de ícones, preservando controles e classes. HUD em retrato usa duas linhas para manter ações visíveis. Casca e folhas realistas sem metalicidade, mais foscas e com relevo moderado. pointercancel e blur encerram órbita e pan.
Ícones locais são aproximações vetoriais, não cópia pixel a pixel do Lucide. Os gradientes usam cores de início/fim; fontes Google continuam opcionais com fallback do sistema.

## Testes reais
Script: node docs/audit/threejs-skills-contemplacao/qa.mjs interaction
Chrome headless/SwiftShader; uma página por vez. Desktop 1440×900 e retrato emulado 390×844, depois resize para 1280×800 e 844×390.
Nas quatro combinações: zero pageerror, zero console.error de shader (THREE.WebGLProgram/VALIDATE_STATUS/shader error), nenhum overflow horizontal do documento. Banco: painel, macro e referência; árvore: abrir/fechar estúdio e timeline; ambos: arraste, pointercancel, blur e resize. Capturas e JSON before, after e interaction no mesmo diretório. Rede HTTPS bloqueada deliberadamente para comprovar independência de CDN de UI/motor.
Capturas iniciais before são anteriores à implementação. Capturas finais after da árvore fixam timeline em 100% para permitir avaliar copa completa; portanto o estágio de crescimento difere do before e não deve ser confundido com nova geometria de copa. O teste aguarda loaders ocultos.

## Limites
Servidor loopback 5313 indisponível neste ambiente; Playwright serviu arquivos locais por route no mesmo URL, mantendo caminhos relativos. Teste comprova página, módulos e interações, sem comprovar transporte HTTP real do launcher. Mobile emulado, sem aparelho físico. Sem benchmark ou alegação de desempenho garantido. Reflexos e iluminação usam recursos da implementação atual.

## Ajuste final de enquadramento
Árvore: câmera geral amplia distância em retrato proporcionalmente ao campo horizontal disponível, e resize preserva escala relativa de zoom; evita cortar copa na orientação estreita.
Banco: reteste espera especificamente #status-overlay oculto. Arquivos interactionbench.json e beforebench.json substituem a evidência inicial que ainda mostrava carregamento; before reconstruído em memória revertendo apenas materiais/preset de luz.

Validação final da câmera: aftertree.json, desktop e retrato sem erros JS/shader nem overflow; captura retrato inspecionada com árvore madura e copa enquadrada. Todos os browsers encerrados. Before do banco explicitamente reconstruído por substituição em memória de parâmetros, sem pretensão de comparação pixel exata.
