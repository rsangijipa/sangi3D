# Aquário de Organismos Atmosféricos — Sangi3D

Versão inicial de implementação, ainda não homologada. Ficção naturalista: nomes, anatomias, altitudes e regras são imaginários; não é uma simulação meteorológica ou biológica científica.

## Executar
- Extraia o ZIP. Abra `index.html` em Chrome, Edge ou Firefox atualizado, com aceleração WebGL2 e acesso à internet. O Three.js r170 é carregado de `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`. Não há outros assets remotos.
- Se o navegador bloquear arquivos locais, no diretório extraído execute `python -m http.server 8000` e acesse `http://localhost:8000`. A CDN ainda precisa estar acessível. O HTML não é offline.
- Para distribuição offline, obtenha o arquivo oficial da mesma versão, inclua a licença MIT e troque a URL do import dinâmico por `./three.module.js`; sirva via HTTP local.

## Controles
- Arrastar: órbita; scroll/pinça: zoom; toque/clique em criatura: seleção. Os botões de família permitem selecionar indivíduos sem raycasting, aproximando a câmera.
- Setas: órbita; +/−: zoom; H: vista inicial; F: seguir; Espaço: pausa; Esc: modo naturalista e limpar seleção.
- Naturalista: selecionar, seguir, soltar, catalogar. Ecossistema: ajustar vento, temperatura e nutrientes; liberar pulso local e amostrar. Contemplar: painel oculto e acompanhamento automático, sem pontuação.
- Ajustes: quatro níveis gráficos ou automático, redução de movimento, áudio de vento e volume, reiniciar mundo (com confirmação). Capturar: PNG da cena 3D.
- Caderno e configurações são salvos em localStorage (schema 1), com validação e tolerância a falhas. O estado de cada organismo não persiste.

## Arquitetura
HTML único: CSS responsivo, configuração/persistência, cena procedural, modelos, drones, simulação de agentes e nutrientes, tentáculos, câmera/entrada, qualidade, UI, áudio e loop fixo de 30 Hz. 24 organismos, 280 partículas no máximo. Perfis alteram DPR, quantidade de nuvens, transparência e tentáculos visíveis. A simulação é steering/Verlet aproximada; sem engine de rígidos.

A integração com o launcher não foi feita: não foi disponibilizado um contrato de integração para este projeto. Execução independente, redimensionamento e pausa em aba oculta; limpeza de recursos em pagehide. `window.atlasDiagnostics()` fornece uma leitura do estado para QA em navegador.

## Assets e licenças
| Asset | Origem |
|---|---|
| Sinos, bolsas, nervuras, pólipos, membranas, filamentos | Geometria procedural original |
| Penhasco, plataforma, sensores, drones | Geometria procedural original |
| Nuvens e partículas | CanvasTexture procedural original |
| Céu | Shader procedural original |
| Áudio | Ruído filtrado sintetizado via Web Audio |
| Three.js | r170, MIT, https://github.com/mrdoob/three.js/blob/r170/LICENSE |

## Limitações
Nuvens são impostores de camadas, não volumetria física. O modelo de energia, temperatura e altitude é ilustrativo. O cenário usa uma câmera orbital com foco móvel, não navegação pedestre. Drones seguem trajetórias de patrulha, não IA de acompanhamento individual. O nível econômico oculta parte dos tentáculos, sem reduzir o número de pontos por cadeia. Sem instanciamento generalizado e sem reflexos ambientais PMREM. A biblioteca CDN não foi incorporada ao pacote por indisponibilidade de rede. A qualidade estética, desempenho e funcionamento WebGL ainda exigem validação real. Consulte QA.md.
