# Instalação de seis cenas — 30/11/2026

Resultado: 6/6 instaladas e verificadas.

| Item | Cena | Ação acionada no launcher |
|---|---|---|
| 50 | Anatomia de um Maracujá | Abrir corte |
| 51 | A Engenharia da Teia de Aranha | Tensões |
| 52 | Vitória-Régia: a Face Oculta | Por baixo |
| 53 | Cidade de Cera | Corte |
| 54 | O Báculo que se Desenrola | Fronde |
| 55 | Germinação em Corte | Corte |

Os ZIPs originais permanecem em Downloads. As seis experiências estão em Cenas 3D/Jogos/7 - Cenas 3D, com fonte e build dist, capa gerada do canvas, cadastro no launcher principal e na galeria Cenas 3D, categoria Macro botânico. Demais entradas dos catálogos preservadas.

## Verificações executadas

- Compilação dos seis projetos React/Three.js com Vite 8.4.0 e ferramentas locais.
- URLs de assets relativas para funcionar no visualizador do launcher.
- Renderização real em Chromium/SwiftShader: HTTP 200, canvas com chamadas WebGL e controles carregados.
- Capturas em 1440×960 e 390×844; sem rolagem horizontal na checagem.
- Busca e abertura de cada cartão no launcher principal; um controle principal acionado em cada cena.
- Zero erros de console/página e zero respostas HTTP de erro nas cenas após remover fontes externas opcionais.
- IDs únicos e arquivos de entrada/capa presentes nos dois catálogos.

## Alterações de integração

Adaptador compartilhado de build, base relativa, script build-launcher.mjs e package.original.json para preservar a configuração recebida. Não foram executados scripts de instalação dos ZIPs. Não houve redesenho das cenas nem revisão de suas afirmações científicas. O Báculo conserva Three.js 0.174.0, baixado como pacote sem executar scripts; demais cenas usam 0.187.0.

## Limites

Teste de instalação, não auditoria funcional completa: não foram testados todos os controles, sessões longas, leitores de tela, navegadores alternativos ou aparelhos físicos. Viewport móvel é emulação; não comprova toque real. Não há benchmark de FPS/GPU física. Os JSONs desta pasta guardam as evidências de execução; capturas estão em cada experiência.
