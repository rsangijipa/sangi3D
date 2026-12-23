# Ateliê dos Aromas: Tycoon (proposta)

> **Substituído em 23/12/2026** por `docs/specs/2026-12-23-imperio-completo-design.md`. Mantido só como histórico.

Data: 22/12/2026. Situação: aprovada em 22/12/2026, nada implementado.

## 1. Intenção

Transformar o Ateliê dos Aromas em um jogo de negócio completo: criar incensos, produzir, precificar, vender, reinvestir e crescer de uma cozinha de casa até uma marca conhecida. O trabalho artesanal continua sendo o diferencial, mas deixa de ser a única coisa a fazer.

## 2. Análise do jogo atual

Base: navegação pelo jogo (um pedido aceito até a tela de dosagem e as abas principais) e leitura do código de pedidos, produção, campanha e economia. Nenhum lote foi concluído e nenhuma fase da campanha foi jogada; o que se diz sobre essas partes vem do código.

### O que já existe e vale preservar

- Produção em 7 etapas: dosagem, trituração, peneira, mistura, modelagem, secagem e teste.
- 40 receitas, 3 formatos, 50 fases em 10 capítulos.
- Horta com plantio, secagem e assistente contratável.
- Loja infinita com reputação, gorjeta e aluguel.
- Modos Criativo, Contemplativo, Laboratório e Escola com 15 módulos.
- Cenário 3D coerente, save com recuperação, pausa e versão offline.

### O que falta para ser um tycoon

| Problema observado no código | Efeito para o jogador |
| --- | --- |
| O preço do pedido é sorteado e não depende da receita | Escolher receita não é decisão econômica |
| Cada lote vira um único item | Não há estoque de produtos nem escala |
| Não há prateleira, preço próprio nem demanda | O jogador não vende, apenas atende |
| Lote sem pedido paga `12 + qualidade × 0,26` (até 38), enquanto um pedido simples paga de 22 a 43 com reputação 50 | Ignorar clientes pode render igual ou mais |
| O aluguel nunca deixa o saldo negativo | Não há risco |
| Upgrades e assistente somam 940 moedas | Depois disso o dinheiro quase perde função |
| `equipment.json` lista 10 equipamentos, a loja do jogo melhora 5 | Balança, misturador, embalagem, irrigação e loja não existem na prática |
| Todo lote exige as 7 etapas manuais | Produzir em volume vira repetição |
| Campanha e Loja infinita têm estoques separados | A campanha não constrói o negócio |

## 3. Abordagens consideradas

| Abordagem | Ganha | Perde |
| --- | --- | --- |
| **A. Novo modo "Império" dentro do Ateliê (recomendada)** | Reaproveita bancada, horta, receitas e arte; modos atuais e saves ficam intactos | Exige separar o estado do tycoon do estado atual |
| B. Substituir a Loja infinita e a campanha pela progressão tycoon | Um jogo só, sem modos concorrentes | Maior risco para saves e para as 50 fases já testadas |
| C. Jogo novo do zero | Arquitetura limpa | Refaz produção, render e áudio que já funcionam |

Escolha: **A**, um modo em que o negócio cresce, fica mais premium e moderno e evolui em todo o processo. As 50 fases atuais continuam como "Desafios".

## 4. Ciclo do jogo

Um dia dura cerca de 5 minutos e tem quatro momentos:

1. **Manhã:** ver tendências, comprar insumos, colher, escolher o que produzir.
2. **Produção:** fazer lotes na bancada ou delegar à equipe.
3. **Loja aberta:** clientes compram da prateleira; encomendas especiais chegam.
4. **Fechamento:** balanço com receita, custos, lucro, reputação e próxima meta.

Ciclo longo: lucrar, melhorar equipamento e equipe, criar receitas, abrir novos canais, mudar de fase.

## 5. Economia

Valores iniciais, a calibrar por simulação automatizada antes do lançamento.

### Lote e produto

- Um lote rende 12 cones, 10 varetas ou 16 bolinhas.
- Custo do lote: soma dos insumos usados, em torno de 10 moedas nas receitas simples.
- Preço de referência por unidade: cone 4, vareta 6, bolinha 3, multiplicado pela raridade da receita (1,0 a 3,0).
- A qualidade do lote define estrelas do produto (1 a 5).

### Preço e demanda

O jogador define o preço de cada produto. A demanda diária é:

`demanda = base do canal × (preço de referência / preço)^1,6 × (0,5 + qualidade/100) × (0,5 + reputação/100) × tendência`

A tela mostra a previsão antes de confirmar o preço, para a decisão ser compreensível.

### Custos e risco

- Fixos: aluguel, salários, energia dos equipamentos.
- Variáveis: insumos, embalagens, taxa da feira.
- Saldo negativo por 3 dias oferece um empréstimo. Sem pagar, o jogador volta ao início da fase atual, mantendo receitas e maestria. Não há fim de jogo definitivo.

### Mercado vivo

- Tendências semanais por aroma e formato (festa junina, fim de ano, inverno, lua cheia).
- Preço dos insumos raros varia; estocar na baixa compensa.
- Concorrentes com preço e estilo próprios a partir da fase 4.

## 6. Criação de incensos

- O Laboratório atual vira a mesa de **pesquisa e desenvolvimento**.
- O jogador mistura livremente, testa a queima e recebe os três indicadores que já existem: acende, queima por igual, perfuma.
- Uma mistura aprovada ganha nome, rótulo e embalagem e vira produto da marca.
- Cada receita tem **maestria** de 1 a 5: produzir bem à mão aumenta a maestria.

## 7. Automação sem perder o artesanato

- O primeiro lote de cada receita é sempre manual, nas 7 etapas.
- Com maestria 3, um funcionário pode produzir a receita; a qualidade dele é limitada pela maestria.
- Lotes manuais continuam valendo mais: só eles chegam a 5 estrelas.

| Função | Faz | Libera na fase |
| --- | --- | --- |
| Jardineiro | rega, colhe, seca (assistente atual) | 2 |
| Artesão | produz receitas dominadas | 3 |
| Vendedor | atende o balcão e sugere preços | 4 |
| Comprador | repõe insumos por regra | 5 |

## 8. Fases

| Fase | Cenário | Mecânica nova | Meta para avançar | Dias (alvo) |
| --- | --- | --- | --- | --- |
| 1. Cozinha de casa | Uma mesa, pilão e uma bandeja | Produzir e vender para vizinhos | lucro acumulado 300 e 10 vendas | 3 a 5 |
| 2. Banca de feira | Barraca de fim de semana | Preço próprio, demanda, embalagem | lucro acumulado 1.500 e reputação 55 | 6 a 8 |
| 3. Ateliê | A oficina atual, com horta | Cultivo, artesão, encomendas | lucro acumulado 5.000 e 8 receitas dominadas | 8 a 10 |
| 4. Loja própria | Vitrine na rua | Decoração, vendedor, concorrentes, coleções | lucro acumulado 14.000 e reputação 75 | 10 a 13 |
| 5. Manufatura | Galpão com estações | Linhas de produção, comprador, atacado, contratos | lucro acumulado 40.000 e 3 contratos grandes | 12 a 15 |
| 6. Marca dos Aromas | Feira internacional e filiais | Filiais, exportação, linha assinatura | Vencer a Grande Feira | 12 a 15 |

Duração alvo da campanha completa: 50 a 65 dias de jogo, cerca de 4 a 5 horas. Depois da fase 6, há modo infinito com metas semanais.

Cada fase termina em um **evento de passagem** (por exemplo, a primeira feira da cidade), com pedido grande e tempo limitado, reaproveitando o sistema atual de fases com estrelas.

### Equipamentos por fase

Parte dos 10 equipamentos de `equipment.json` e acrescenta um quarto nível premium (seção 9).

## 9. Evolução do espaço e do processo

O crescimento precisa ser visto na cena 3D. São quatro níveis, e cada estação é melhorada separadamente: o jogador escolhe onde investir primeiro. A fase atual limita o nível máximo disponível.

| Nível | Disponível a partir da | Estilo | Materiais e luz |
| --- | --- | --- | --- |
| 1. Rústico | fase 1 | casa simples | madeira gasta, barro, luz da janela |
| 2. Artesanal | fase 3 | ateliê caprichado | madeira tratada, cerâmica, luminárias quentes |
| 3. Profissional | fase 4 | loja de bairro elegante | pedra clara, latão, vidro, trilhos de luz |
| 4. Premium moderno | fase 5 | marca de referência | concreto polido, nogueira, aço escovado, luz embutida, telas |

### Estações

| Estação | 1. Rústico | 2. Artesanal | 3. Profissional | 4. Premium moderno |
| --- | --- | --- | --- | --- |
| Estufa | vasos na janela, 4 canteiros | estufa de madeira e vidro, 8 canteiros | estufa de alumínio com bancadas, 12 canteiros | estufa climatizada com luz de cultivo, 16 canteiros |
| Irrigação | regador | gotejamento | sensores de umidade | controle automático com painel |
| Secagem de ervas | varal, 4 vagas | bandejas ventiladas, 8 | armário com ventilação, 12 | câmara de vidro com umidade controlada, 20 |
| Dosagem | colheres | balança | balança digital | dosador automático |
| Trituração | pilão | moinho manual | moinho elétrico | moinho silencioso com várias cubas |
| Peneira | peneira de mão | jogo de malhas | peneira vibratória | peneira integrada ao moinho |
| Mistura | tigela e jarra | tigela grande com medidor | misturador | misturador com hidratação automática |
| Modelagem | à mão | moldes | prensa | extrusora |
| Cura final | 1 bandeja, 2 lotes | prateleiras, 6 lotes | armário de cura, 12 lotes | sala de cura climatizada, 24 lotes |
| Teste | pires | suporte de cerâmica | cabine de teste | laboratório com análise na tela |
| Embalagem | papel kraft | caixa com carimbo | estação com rótulos | linha com caixas da marca |
| Loja | mesa na porta | balcão e prateleira | vitrine iluminada | showroom com expositores e caixa digital |

### O que cada melhoria muda no jogo

Toda melhoria altera pelo menos um destes: capacidade, velocidade, qualidade máxima, número de ações manuais ou preço que o cliente aceita.

- Nível 1: todas as etapas manuais, lote pequeno.
- Nível 2: menos cliques por etapa.
- Nível 3: a etapa pode ser delegada.
- Nível 4: a etapa roda sozinha; o jogador ajusta e confere. O modo manual continua disponível para lotes de assinatura.

### Ambiente

A cada fase o cômodo cresce e ganha áreas: cozinha, barraca, oficina com horta, loja de rua, galpão, sede da marca. Piso, paredes, iluminação, fachada, uniforme da equipe e perfil dos clientes acompanham o nível. A tela de melhoria mostra o antes e depois, e a troca acontece com uma animação curta da obra.

Custo inicial por estação, a calibrar: nível 2 cerca de 100, nível 3 cerca de 500, nível 4 cerca de 2.000 moedas.

Exceção da primeira entrega: como ela termina na fase 2, o nível 2 de estufa, secagem e loja libera já na fase 2.

## 10. Telas novas

```
┌ Dia 12 · Fase 2 · ◈ 840 · rep. 57 ───────── Meta: 1.200 ┐
│                                                         │
│                    [cena 3D da banca]                   │
│                                                         │
├─ Produtos ──────────────────────────────────────────────┤
│ Mel e Lavanda ★★★★  24 un.  preço [ 5 ]  vende ~9/dia   │
│ Cravo e Canela ★★★  12 un.  preço [ 6 ]  vende ~5/dia   │
├─────────────────────────────────────────────────────────┤
│ Produzir · Comprar · Loja · Criar · Equipe · Evoluir    │
└─────────────────────────────────────────────────────────┘
```

Fechamento do dia: receita, custos, lucro, produto mais vendido, um conselho curto.

## 11. Técnica

- Mesma base: Three.js, TypeScript, Vite, dados em JSON.
- Cena por níveis: cada estação ganha um construtor por nível, com paleta de materiais compartilhada por nível, a partir do cenário procedural atual.
- Novos módulos: `gameplay/tycoon/Economy.ts`, `Market.ts`, `Shelf.ts`, `Staff.ts`, `Phases.ts`; dados em `data/phases.json` e `data/market.json`.
- Estado do tycoon em área própria do save, com versão. O save atual não é alterado.
- Economia escrita como funções puras, para simular centenas de partidas nos testes.
- Orientação para toque: preço com botões grandes, sem exigir arraste.

## 12. Entregas

Cada entrega é jogável sozinha.

1. **Fatia mínima:** fases 1 e 2, lote com várias unidades, prateleira, preço, demanda, fechamento do dia, e os níveis 1 e 2 de estufa, secagem e loja. Objetivo: descobrir se vender e ver a loja evoluir é divertido.
2. **Criação:** pesquisa de receitas, maestria, marca e embalagem.
3. **Crescimento:** fases 3 e 4, equipe, automação, tendências, níveis 2 e 3 de todas as estações.
4. **Escala:** fases 5 e 6, nível premium, contratos, filiais, concorrentes.
5. **Acabamento:** balanceamento simulado, tutorial, áudio, desempenho em celular, catálogo da plataforma.

## 13. Fora do escopo

- Multiplayer, ranking online e compras com dinheiro real.
- Promessas terapêuticas sobre aromas.
- Química realista: as regras são de jogo.

## 14. Riscos

- **Repetição das 7 etapas:** mitigada pela delegação com maestria 3; validar na entrega 1.
- **Volume de arte 3D:** são 48 variações de estação mais os ambientes; é o maior custo da proposta. Reaproveitar geometria e trocar materiais onde a silhueta não precisa mudar.
- **Desempenho no celular:** o nível premium tem mais luz e vidro; respeitar os perfis de qualidade atuais.
- **Economia desbalanceada:** os números acima são hipóteses; simular antes de fixar.
- **Interface pesada no celular:** o painel atual já disputa espaço com a cena.
