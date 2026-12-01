# Relatório de entrega — O Ouriço da Castanha

Data: 30/11/2026. Resultado automatizado: **passed**.

## Entrega

Um único index.html autossuficiente, gerado de módulos, com Three.js 0.160.1, licença MIT incorporada, sem CDN, fontes externas ou imagens de fundo. Semente fixa: 274109. Os demais arquivos são fontes, pesquisa e evidências; não são necessários para executar o HTML.

SHA-256 do HTML: 7155e42df6b7a8a30b413578da852da04717fe3dac32cf872802fce14b4cded6.

## Ambiente e métricas observadas

Windows x64, Node v26.5.0, Chromium/Chrome via Playwright. Viewport desktop 1440×960; tablet 768×1024; celular emulado 390×844; deviceScaleFactor 1. O dispositivo físico, CPU e GPU real não foram caracterizados.

Renderizador reportado: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver).

| Medida | Resultado |
|---|---|
| Arquivo HTML | 551.465 bytes (538.5 KiB) |
| Inicialização da cena | 3854 ms, amostra única em renderização por software |
| Chamadas de desenho — Geral / Alta | 55, inclui passagem de desfoque; não soma chamadas internas do mapa de sombras |
| Triângulos — Geral / Alta | 298.244, submetidos na passagem da cena mais o quad de composição |
| Objetos após cinco reinícios | 167 → 167 |
| Geometrias registradas pelo renderer | 55 → 55 |
| Texturas registradas pelo renderer | 12 → 12 |
| Erros de console / página | 0 |
| Requisições HTTP da cena | 0 |

**FPS não foi medido nem declarado como desempenho de hardware.** SwiftShader é renderização por software; esta execução serve para verificar funcionalidade e evidências visuais. O controle automático usa intervalos de quadro internamente, sem apresentá-los como benchmark.

## Testes executados

- Blockout: frente, superior e interior capturados em modo sem mapas.
- Todas as seis vistas, incluindo Ouriço, acionáveis.
- Quatro presets de luz.
- Três estados, extremos do corte, retirar/devolver sementes.
- Seleção por lista e isolamento das quatro estruturas.
- Cinco reinícios: contagem de objetos, geometrias e texturas estável.
- Fontes, Contemplar, Escape e navegação por teclado.
- Evento de perda de contexto exibe botão de recarregar.
- 768×1024: abre offline, painel recolhido, sem overflow, lista e corte.
- 390×844: abre offline, painel recolhido, sem overflow, lista e corte.
- prefers-reduced-motion respeitado.
- Arquivo file:// com contexto offline e nenhuma requisição HTTP; console sem erros.

- Build executado com esbuild 0.28.2. Sintaxe dos três módulos JS verificada com node --check.
- Revisão visual de Geral, Corte, Macro e celular; refinamento do fundo, da geometria de sementes, das fibras tangentes e do enquadramento em retrato.
- A perda de contexto foi testada por despacho do evento webglcontextlost: confirma o tratamento de UI, não uma falha real do driver.
- Pausar, retomar, câmera lenta e seletores de qualidade foram acionados. A bateria confirma os estados dos controles; não constitui medição temporal precisa das transições.

## Capturas

- [Geral](evidencias/geral-desktop.png)
- [Detalhe](evidencias/detalhe-desktop.png)
- [Macro](evidencias/macro-desktop.png)
- [Corte](evidencias/corte-desktop.png)
- [Explodida](evidencias/explodida-desktop.png)
- [Tablet](evidencias/geral-768.png)
- [Celular](evidencias/geral-390.png)
- Estudos sem mapas: blockout-frente.png, blockout-superior.png e blockout-interior.png, na pasta evidencias.

Os estudos sem mapas foram reconstruídos a partir da mesma geometria para revisão, não registrados como uma etapa anterior independente de detalhamento.

## Testes não executados

- Aparelhos físicos, GPU por hardware, FPS, energia, memória total do navegador e teste prolongado.
- Firefox, Safari/WebKit e navegadores móveis reais.
- Gestos multitoque em aparelho físico e navegação com leitor de tela.
- Validação especializada da anatomia ou do encaixe de sementes; prova geométrica de ausência de todas as interpenetrações.
- Perda real de contexto no driver, recuperação automática do driver e teste automatizado de aba oculta.
- Medição visual automatizada da fração da altura útil ocupada pelo protagonista e calibração de dimensões físicas.
- Medição isolada da histerese adaptativa sob carga controlada; os quatro modos de qualidade foram acionados.

## Limites visuais e científicos

O ouriço é uma aproximação procedural. A seção anular é simplificada, o encaixe interno é ilustrativo e as folhas compartilham uma geometria base. A superfície permanece mais regular que uma amostra real e o microdetalhe não representa histologia. O fundo é uma mata abstrata com desfoque por profundidade. A escala não está calibrada; a tela informa “escala ilustrativa”.

Não se simula o gesto de uma cutia, queda, dispersão natural ou decomposição. Corte, abertura ampla e vista explodida são ficção didática explicitamente identificada. As fontes e classificações estão em “O que é real aqui” e em REFERENCIAS.md.

Este modelo não serve para identificar espécies nem para decidir sobre consumo ou manejo.

## Arquivos e preservação

Todas as alterações desta entrega ficaram em Cenas 3D/Jogos/7 - Cenas 3D/49-o-ourico-da-castanha. A integração adicionou a cena aos catálogos do launcher e à categoria Natureza e cultivo, preservando os demais registros. Consulte LEIA-ME.md para execução e reconstrução.

## Integração com o launcher

A cena foi movida de Novos para esta coleção, como item 49. Entrada adicionada ao catálogo do launcher principal e a Cenas 3D/cenas.json, com capa própria e categoria Macro botânico. Os arquivos-fonte e o build foram ajustados para o novo caminho; não há cópia duplicada na pasta Novos.

Verificação executada em Chromium/SwiftShader: busca por “castanha”, clique no cartão e inicialização no visualizador do launcher principal; busca e inicialização no iframe da galeria Cenas 3D. Nenhum pageerror. Evidências: evidencias/launcher-qa.json, launcher-principal.png e launcher-cenas.png.
