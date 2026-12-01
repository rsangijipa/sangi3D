# A última linha de ônibus — Sangi3D

Versão 0.1, implementação inicial a partir do briefing fornecido. Simulação narrativa de uma linha urbana ficcional durante a madrugada. Rota de 2,9 km; seis paradas. Sem pontuação, autenticação ou backend de aplicação.

## Executar
- Opção simples: extraia o ZIP e abra `index.html` em um navegador WebGL2/WebGL compatível com internet. O carregador tenta a dependência local e depois o CDN fixado.
- Opção local (requer Node.js e internet apenas para instalar a dependência): na pasta, rode `npm install`, `npm start`, e abra `http://localhost:8080`. O servidor é apenas de arquivos estáticos, sem backend de jogo. Após instalar Three.js, o projeto pode carregar sem CDN. Não distribuímos a biblioteca nesta entrega, pois o ambiente não teve acesso ao registro/CDN.
- Testes da simulação: `npm test` (não exige instalação de dependências).
- A versão HTML única fornecida separadamente contém CSS e lógica embutidos, mas carrega Three.js pelo CDN; não é offline.

## Controles
W/↑ acelera e desativa o automático; S/↓ freia; A/D ou setas laterais ajustam a posição dentro da faixa; E abre/fecha portas; L muda o limpador; B toca a campainha; Espaço pausa (quando não há botão focado). Arraste o canvas para olhar. Os controles DOM atendem teclado e toque. No modo passageiro, a direção é automática; o botão de assento alterna entre lugares não reservados. Abra as portas em cada parada no modo manual, aguarde o embarque e feche-as para partir. Na Vila Esperança, decida esperar ou seguir. O modo automático segue se nenhuma escolha for feita. Configurações: qualidade, volume, movimento reduzido, pausa, reinício e diário.

## Arquitetura
- `simulation.js`: estado, rota de paradas, movimento longitudinal, portas, passageiros, regras e eventos.
- `game.js`: adaptação Three.js, geometria procedural, câmera, tráfego decorativo determinístico, áudio sintetizado, HUD e entrada.
- `index.html` + `style.css`: interface responsiva em português.
- `test.cjs`: testes automatizados de regras, sem depender de WebGL.
- `server.cjs`: servidor estático local opcional.
- `assets.json`: manifesto de autoria e dependências.
- `catalog.json`: metadados sugeridos para integração futura, não é contrato oficial do launcher.

## QA e limitações
Node.js 22.16.0 em Linux: `node --check game.js`, `node --check simulation.js`, `node --check server.cjs` e sete testes de estado passaram. Incluem percurso completo automático e manual, bloqueio de portas, embarque/desembarque de três ou quatro pessoas, decisão opcional, pausa, reinícios e campainha. Duração automática simulada: 10,67 min. Isso não constitui teste visual ou de desempenho em navegador.

O ambiente não resolveu o domínio do CDN e não possuía Three.js local; renderização real, clipping visual, áudio, FPS, draw calls, memória, mobile físico e recuperação de contexto não foram validados. A direção usa spline assistida e posição lateral limitada, sem dinâmica de pneus/colisões. Suspensão visual aproximada, gotas por textura canvas e remoção aproximada no limpador (não shader físico), tráfego decorativo sem solver. Os NPCs são procedurais simplificados; não há conversas gravadas, modelos GLB ou reflexos/sombras de alta fidelidade. O realismo visual final depende de revisão com o renderizador disponível. O repositório Sangi3D e o launcher não foram alterados nem validados. Não há persistência entre sessões, apenas durante a viagem. Reinício limpa o estado. A qualidade reduz DPR e alcance de elementos; não promete FPS. O ajuste automático atua somente enquanto o jogador não fixar um perfil. Não há pós-processamento pesado.

Tentativa adicional de abrir a versão HTML no Chromium automatizado (viewport 390 × 844) bloqueada por política do ambiente (`ERR_BLOCKED_BY_ADMINISTRATOR`); portanto nem a tela de contingência foi validada visualmente.
