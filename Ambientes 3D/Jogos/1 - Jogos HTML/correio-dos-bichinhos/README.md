# O Correio dos Bichinhos

Jogo infantil 3D de associação e sequência (4–7 anos) na vila do Sangi3D: **escolha o envelope certo, encontre a casa do bichinho e entregue**. A entrega muda o mundo — o bichinho pula, acena, um coração sobe, confete explode e a caixa de correio ganha um adesivo.

- Coleção: `Ambientes 3D/Jogos/1 - Jogos HTML/`
- Slug do catálogo: `correio-dos-bichinhos`
- Motor: Three.js r187 (vendor compartilhado do repositório), geometria e materiais **100% procedurais** (nenhum arquivo de modelo, textura ou áudio externo)

## Como executar

A partir da raiz do repositório (`C:\Users\aless\Downloads\3D`):

```bash
node Launcher/server.mjs --port 5299 --no-prebuild
```

Depois abra no navegador:

```
http://127.0.0.1:5299/Ambientes%203D/Jogos/1%20-%20Jogos%20HTML/correio-dos-bichinhos/index.html
```

O launcher oficial (`Abrir Launcher.cmd`) também abre o jogo na aba **Explorar → Cotidiano e escolhas → O Correio dos Bichinhos**.

## Controles

| Ação | Mouse / toque | Teclado |
|---|---|---|
| Escolher envelope | toque/clique no cartão grande | `Tab` até o cartão, `↑`/`↓` percorrem, `Enter` escolhe |
| Escolher a casa | toque/clique na caixa de correio com o símbolo | `←`/`→` percorrem as casas (a forma da caixa é anunciada), `Enter` entrega |
| Girar a vila | arrastar o fundo | — |
| Aproximar | roda do mouse ou pinça | — |
| Repetir instrução | botão **🔊 Repetir** | — |
| Pausa / reinício / sair | botões da barra superior | — |

Sem áudio obrigatório: o botão **Som** e o modo **Silencioso** desligam tudo e o jogo continua idêntico. A instrução também aparece escrita no cartão do pedido e no painel `#status` (leitor de tela).

## Níveis e modos

| Nível | Associação | Como funciona |
|---|---|---|
| 1 | Só o símbolo | O pedido mostra um desenho (coração, estrela, gota, folha, bolinha, losango). A silhueta distingue o símbolo sem depender de cor. |
| 2 | Símbolo **e** nome | O envelope passa a mostrar o nome do destinatário: os dois atributos precisam bater. |
| 3 | Rota organizada | Três encomendas, ordem definida pela rota. O jogador organiza tudo no carrinho antes de sair. |

Modos: **Iniciante** (uma encomenda por vez), **Avançado** (organiza duas ou três antes de sair) e **Livre** (entrega o que quiser, sem contagem).

Erros **nunca** tiram pontos nem encerram a rodada: aparece aviso, o cartão treme e o jogador tenta de novo. Há **Pista** (2 no nível 1–2, 1 no nível 3, desativável nos Ajustes) e **Desfazer** (devolve a última entrega; indisponível no modo Avançado, onde a rota já está em andamento).

## Arquitetura

```
index.html            tela única, importmap para o Three.js compartilhado
src/estado.js         lógica pura: catálogo, níveis, casamento símbolo+nome, máquina de estados, persistência
src/cena.js           geometria procedural (vila, casas, caixas, bichinhos, carrinho), materiais PBR, luz e sombras, rota
src/interface.js      HUD, cartões, ajustes, pausa, mensagens (aria-live)
src/entrada.js        ponteiro (mouse/toque), raycasting, teclado
src/audio.js          áudio sintetizado (sino, rodinhas, acerto) — sem arquivos
src/principal.js      orquestração, laço de render, qualidade adaptativa, pausa em segundo plano
test/estado.test.mjs  testes unitários da lógica (node --test)
test/jogo.test.mjs    teste ponta a ponta em navegador real (node --test)
```

Estado da partida: `pedido → seleção → deslocamento → entrega → (próximo pedido | concluído)`, com o modo Avançado passando por `pronto` (rota montada) antes de `deslocamento`.

Eventos emitidos por `src/estado.js`: `estado:pedido`, `estado:selecao`, `estado:pronto`, `estado:deslocamento`, `estado:entrega`, `estado:concluido`, `estado:reiniciado`, `entrega:ok`, `entrega:erro`, `entrega:desfeita`, `pista:usada`.

## Testes

```bash
# lógica principal (rápido, sem navegador)
node --test "Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/test/estado.test.mjs"

# ponta a ponta no navegador (usa o Playwright já instalado no workspace)
node --test "Ambientes 3D/Jogos/1 - Jogos HTML/correio-dos-bichinhos/test/jogo.test.mjs"

# checagem oficial da plataforma
node Launcher/scripts/check-all-games.mjs correio-dos-bichinhos
node Launcher/scripts/generate-catalog.mjs
node Launcher/scripts/verify-catalog.mjs
node Launcher/scripts/smoke-test.mjs
```

## Acessibilidade

- Alvos de toque ≥ 44 px, foco visível (contorno de 4 px) e ordem de tabulação previsível.
- `role="status"` com `aria-live="polite"` anuncia pedidos, acertos e erros.
- Texto alternativo da cena e descrição da tarefa em português na página (`#texto-alternativo`).
- Símbolos distinguíveis por **silhueta**, não por cor.
- Opções de volume, modo silencioso, redução de movimento e qualidade gráfica (Leve / Equilibrado / Cinema).
- Todo o conteúdo da instrução está escrito; o áudio é redundante.

## Persistência

`localStorage`, duas chaves versionadas:

- `correio-dos-bichinhos:v1` — progresso da rodada (entregas, tentativas, pistas, nível, modo). Botão **Apagar meus dados** remove tudo.
- `correio-dos-bichinhos:preferencias:v1` — volume, silencioso, movimento reduzido, qualidade, nível e modo preferidos.

Nenhum dado pessoal ou identificação é coletado.

## Limites conhecidos

- A rodada em andamento **não** é retomada: ao recarregar, o contador de progresso é preservado, mas a entrega pendente recomeça.
- O "repetir instrução" usa a voz do sistema quando disponível (`speechSynthesis`); em aparelhos sem voz em português, o texto na tela cobre a função.
- A rota do modo Avançado é percorrida automaticamente pelo carrinho; o jogador organiza as encomendas, mas não escolhe a ordem das paradas (ela vem do pedido).
- O caminho do carrinho é uma curva fechada com movimento cinemático (sem motor de física): a mecânica precisa é de roteirização, não de simulação rígida.
- Sem WebGL o jogo cai no **modo simplificado** em cartões (escolher envelope e nome da casa), sem animação de estrada.
- Desempenho não foi medido em aparelho físico; os perfis de qualidade reduzem pixel ratio, sombras e partículas, mas 30/60 FPS continuam sendo metas, não garantias.

## Assets

Todos os assets são gerados em código (geometria, materiais PBR e áudio sintetizado). Nenhum arquivo de terceiros, nenhuma textura externa e nenhum modelo GLB. A capa (`miniatura.jpg`) e as capturas (`capturas/desktop.png`, `capturas/mobile.png`) foram geradas a partir da cena real em execução headless.
