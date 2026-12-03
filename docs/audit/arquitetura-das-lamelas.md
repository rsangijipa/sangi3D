# Auditoria focal — A Arquitetura das Lamelas

## 00. Escopo e evidência

Auditoria de uma cena, com foco em renderização, vistas, presets de luz, captura e layout. A investigação não abrange integralmente a coleção, nem comprova acessibilidade, performance ou uso em aparelho físico. Experiência contemplativa e educativa de espécime micológico fictício; as recomendações urbanas do plano original não correspondem ao assunto observado.

## 01. Inventário e arquitetura

Entrada `Cenas 3D/Jogos/7 - Cenas 3D/42-arquitetura-das-lamelas/index.html`; Three.js r187 empacotado no módulo inline, com WebGPU e alternativa WebGL 2; integração com `/Sistema/shared/sangi-bridge.js`. Sem fontes separadas visíveis na pasta. Modelagem, esporos e microscopia procedurais; seleção por raycast e opções de luz, camadas e movimento. A imagem `cena.png` é miniatura da pasta.

## 02. Evidências de execução

Chrome headless no Windows, WebGL 2 forçado e renderização SwiftShader; servidor local real `node Launcher/server.mjs --port 5190 --no-prebuild`. Rota respondeu 200, `window.__ready` verdadeiro; sem `pageerror` ou respostas HTTP de erro no teste pelo launcher. Viewport emulado 390×844: cinco vistas e cinco presets de iluminação responderam com `aria-pressed=true`. Em 1280×720, as cinco vistas responderam. Capturas exploratórias: `lamelas-micro-desktop.png` e `lamelas-micro-mobile-painel.png`; a segunda foi obtida após redimensionar do desktop e com painel aberto, portanto não representa o estado inicial mobile. Em teste separado com viewport mobile desde o início, painel iniciou fechado.

## 03. Achados e prioridades

- **LAM-01 — P1, confirmado e corrigido:** botão Foto produzia PNG inteiramente transparente: 0 pixels opacos em 390×844. A função de captura já tentava renderizar `window.__lamelas.scene`, mas a cena não era exportada. A interface agora fornece getter para a cena principal ou microscópica conforme a vista ativa. Em WebGL 2, imagens Gerais e Micro passaram a ter 329.160 pixels opacos cada. Confiança alta para o backend testado; WebGPU continua não verificado.
- **LAM-02 — P2, requer teste em hardware real:** em SwiftShader a cena relatou cerca de 1 quadro/s durante o carregamento da cena de média qualidade (527.352 triângulos, 208 lamelas e até 1.649 partículas no instante da leitura). Trata-se de software rendering headless, não de medição de hardware real e não permite inferir desempenho mobile. Próxima ação: medir p50/p95 de frame time em dispositivos reais e avaliar partículas, qualidade e resolução por perfil.
- **LAM-03 — P2, requer teste adicional:** painéis e microscopia se sobrepõem a grande parte da área útil em viewport estreito com painel aberto; a imagem de evidência decorre de redimensionamento e deve ser complementada por abertura/fechamento e orientações desde o início no navegador. Aceite: controles e conteúdo permanecem identificáveis e o usuário consegue fechar o painel.
- **LAM-04 — P1, não verificado:** perda e recuperação de WebGL/WebGPU, seleção direta por toque, ciclo completo de pausa/retomada e eventos do launcher; testar sem presumir que um screenshot prove comportamento.

## 04. Interação e fluxo

Há modos Geral, Ventral, Macro, Anatomia e Micro, escolha de luz, ajuste de camadas, painel e reset. Nesta rodada foram verificadas apenas as seleções das cinco vistas e cinco iluminações; não se declara teste integral dos sliders, seleção de lamelas, ajuda ou reset.

## 05. Arte, materiais e assets

Cena observada e renderizada, com materiais e objetos procedurais; cinco presets de luz selecionáveis. A comparação artística antes/depois não foi efetuada; geometria e acabamento não receberam nota. A imagem da microscopia tem caráter ilustrativo e o aviso permanece visível.

## 06. Interface, mobile e acessibilidade

O painel inicia fechado em 390×844 quando a página é carregada diretamente nesse viewport. Teclado, leitores de tela, orientação horizontal e alvos de toque não foram integralmente auditados. Emulação não substitui uso em Android/iOS.

## 07. Física, áudio e desempenho

N/A para física de colisão e pontuação ou progressão competitiva nesta experiência de observação. Comportamento visual dos esporos não foi validado como simulação física. Áudio, memória, estabilidade prolongada e consumo energético não verificados. O número de qps registrado em SwiftShader não é meta nem métrica de GPU física.

## 08. Testes e limitações

Inicialização, rota, erros de execução, cinco vistas e cinco presets em Chrome/Windows software foram observados. Para a correção de foto, o teste falhou antes e passou depois em Geral e Micro. Não executados: Safari/Firefox, WebGPU, GPU física, mobile físico, teste prolongado, seleção por raycast e ciclo integral de ponte.

## 09. Recursos e orçamento

Não foram adicionados modelos, texturas nem dependências. A correção não aumenta o número permanente de objetos; renderiza a cena uma vez por foto. Não foram feitas medições de memória ou orçamento em hardware real.

## 10. Próximos passos

Testar captura em WebGPU, seleção e gesto em celulares reais; medir performance e examinar painel em retrato e paisagem curta. Se WebGPU não permitir leitura síncrona, avaliar captura no laço de renderização usando a API suportada pela versão do renderizador, com teste antes de alterar.

## 11. Critérios de aceite pendentes

Não declarar a cena concluída enquanto WebGPU, seleção, reset, ponte do launcher e layouts restantes não forem testados. Preservar sempre o conteúdo micológico e os controles existentes.
