# Império dos Aromas: proposta refinada do jogo completo

Data: 23/12/2026. Situação: aprovada pelo autor em 23/12/2026, nada implementado. Plano: `../plans/2026-12-23-imperio-completo.md`. Os números das seções 3, 4 e 5 foram ajustados depois da aprovação por um protótipo de simulação; os ajustes estão no fim da seção 5.

Substitui `2026-12-22-tycoon-design.md` e `../plans/2026-12-22-tycoon-entrega-1.md`. Reúne a proposta completa enviada em 23/12, as seis imagens de referência e as respostas dadas no mesmo dia.

## 1. Decisões do autor

| Tema | Decisão |
| --- | --- |
| Entrega | As seis fases em uma publicação, construídas direto, sem paradas para aprovação |
| Arte 3D | Salas, móveis e pessoas por código, mais seis modelos GLB de destaque |
| Origem dos GLB | O autor gera com os prompts da seção 10; a implementação valida e integra |
| Falta de GLB | A publicação espera os seis modelos |
| Retratos | As dez ilustrações de `src/character/` podem ser usadas no jogo |
| Produtos | Cone, vareta e bolinha; óleos essenciais a partir da fase 3; sem sachês |
| Venda no balcão | O cliente só compra se o jogador atender |
| Perfil clássico | Regras, saves e cena não mudam |

## 2. O que mudou em relação à proposta enviada

| Ponto da proposta | Problema encontrado | Ajuste |
| --- | --- | --- |
| Visual isométrico das imagens | Parecia exigir arte nova | O jogo já tem câmera ortográfica. Girar 45° e baixar a inclinação já aproxima muito a cena atual (`../referencias/cena-atual-camera-45.jpg`). Vira o primeiro passo visual |
| Toda venda é de cliente ativo | A fase 5 pede perto de 200 unidades por dia de 5 minutos. Não dá para atender uma a uma | Vendedor atende a partir da fase 4; encomendas e atacado levam o volume (seção 5) |
| 12 estações com 4 níveis | 48 variações de arte | 6 estações com 4 níveis, mais o destilador (seção 7) |
| Melhorias de 100, 500 e 2.000 | Baratas demais para as metas das fases | 250, 1.200 e 4.000 (seção 7) |
| "Não integrar ao launcher" | O launcher recompila sozinho quando o código muda, então o modo apareceria pela metade | A entrada do Império fica oculta até a versão final (seção 11) |
| `Sistema/scripts/...` | A pasta não existe | Usar `Launcher/scripts/...`, como diz o `LEIA-ME.md` |
| Playwright "já disponível" e `check_glb.py` | Nenhum dos dois está no projeto | Testar pelo navegador do aplicativo; escrever um verificador pequeno em `tools/check-glb.mjs` |
| Hash da árvore | A pasta não tem git | Cópia zip antes de começar e ao fim de cada etapa |
| Personagens em GLB | Os dois GLB existentes não têm esqueleto nem animação | Pessoas continuam por código, com roupas e cores dos retratos |
| Botão "+" ao lado das moedas, clima e sachês nas imagens | Sugerem compra com dinheiro real ou sistemas sem função | Ficam fora |

## 3. Ciclo de jogo

Um dia dura 300 s e pausa com o jogo.

1. **Manhã:** ver tendência, estoque e metas.
2. **Dia aberto:** produzir, cuidar da horta, atender clientes e aceitar encomendas.
3. **Fechamento:** custos, salários, resultado e reputação. Nenhuma venda automática.

Atender não pode obrigar o jogador a largar a bancada. As fichas que já aparecem acima do menu mostram quem está no balcão, e um toque nelas vende de qualquer aba.

- O cliente escolhe um produto da prateleira conforme gosto, orçamento, preço e qualidade, e pede de 1 a 4 unidades.
- Toque em **Vender** conclui a compra. Sem atendimento, ele sai quando a paciência acaba.
- Paciência inicial: 60 s. Atender com mais da metade dela restante rende gorjeta de 10%.
- Cliente que sai sem atendimento: o primeiro do dia não conta; depois, −1 de reputação cada, no máximo −2 por dia.
- Sem produto adequado, o cliente diz o que queria e sai sem penalidade. Isso orienta a próxima produção.
- O balcão comporta 3 clientes nas fases 1 e 2, 4 na fase 3 e 5 depois.

## 4. Fases

O lucro da meta conta só dentro da fase. Há também totais da partida inteira.

| Fase | Cenário | Novidades | Meta | Dias |
| --- | --- | --- | --- | --- |
| 1. Cozinha de casa | cozinha com mesa e pilão | produzir, atender | lucro 300 e 10 vendas | 3 a 5 |
| 2. Banca de feira | barraca ao ar livre | preço, embalagem, encomendas, jardineiro | lucro 1.500 e reputação 55 | 6 a 8 |
| 3. Ateliê | oficina com horta | nível 2, maestria, artesão, pesquisa, destilador | lucro 5.000 e 8 receitas dominadas | 8 a 10 |
| 4. Loja própria | loja de rua com vitrine | nível 3, vendedor, concorrentes | lucro 14.000 e reputação 75 | 10 a 13 |
| 5. Manufatura | galpão | nível 4, comprador, linhas, atacado | lucro 40.000 e 3 contratos grandes | 12 a 15 |
| 6. Marca dos Aromas | sede e feira internacional | filiais, exportação, produto assinatura | vencer a Grande Feira | 12 a 15 |

Total: 51 a 66 dias, perto de 4 a 5 horas e meia. Depois da fase 6 há metas semanais sem fim.

**Receita dominada** é a que tem maestria 3. Cada lote manual com qualidade 75 ou mais dá 1 ponto, e 90 ou mais dá 2; a maestria 3 exige 4 pontos. Oito receitas precisam de 16 a 32 lotes, o que cabe nas fases 1 a 3.

**Grande Feira:** três dias seguidos. A nota soma qualidade do produto assinatura, variedade de receitas em estoque e encomendas entregues. Perder permite tentar de novo após cinco dias.

Filiais e exportação são regras no painel, sem salas 3D novas: cada filial custa 26.000 (valor final da simulação), recebe 10 unidades por dia e devolve 1.000 no fechamento. São no máximo três, e as três são exigidas para entrar na Grande Feira. Exportação são os pedidos de atacado da fase 6.

## 5. Economia

### Fórmulas

- Rendimento por lote: cone 12, vareta 10, bolinha 16.
- Preço de referência: cone 4, vareta 6, bolinha 3, vezes a raridade. Com as receitas atuais ela vai de 1,0 a 1,75, e até 2,0 com óleo.
- Interesse do cliente: `(referência/preço)^1,6 × (0,5 + qualidade/100) × (0,5 + reputação/100) × tendência × embalagem`. O valor define a chance de compra e quantos clientes chegam.
- Estrelas pela qualidade: 90, 75, 60 e 40 separam de 5 a 1.
- Preço permitido: de 1 a 3 vezes a referência, em números inteiros.
- A previsão "vende ~N por dia" é só informativa.

### Volume necessário por dia

Conta com a meta de lucro dividida pelos dias, a margem estimada por unidade e 11 unidades por lote. É estimativa para orientar a simulação.

| Fase | Lucro por dia | Margem por unidade | Unidades | Lotes | Quem dá conta |
| --- | --- | --- | --- | --- | --- |
| 1 | 60 a 100 | 4,5 | 13 a 22 | 2 | jogador |
| 2 | 188 a 250 | 7 | 27 a 36 | 3 a 4 | jogador; encomendas levam um terço |
| 3 | 500 a 625 | 8 | 63 a 78 | 6 a 7 | jogador e artesão; encomendas levam metade |
| 4 | 1.077 a 1.400 | 11 | 98 a 127 | 9 a 12 | artesãos e vendedor |
| 5 | 2.667 a 3.333 | 14 | 190 a 238 | 17 a 22 | linhas de produção e atacado |

Um lote manual pede mais de 40 toques além da dosagem. Por isso o volume só pode crescer com automação, e o artesão precisa chegar cedo na fase 3.

A simulação roda antes das telas. Se uma faixa não fechar, mudam os dados, e a mudança é registrada aqui.

### Ajustes do protótipo de simulação (23/12/2026)

Cem partidas por estilo, com regras simplificadas. A tarefa 6 do plano repete a medição com as regras reais.

| Ajuste | Motivo |
| --- | --- |
| Loja melhor aceita preço maior: referência × 1, 1,15, 1,4 e 1,8 por nível | sem isso as fases 4 e 5 não alcançavam a meta |
| Embalagem aumenta o preço, não a demanda: kraft × 1,15, caixa × 1,3 | mesmo motivo |
| Vender com média de 4 estrelas ou mais dá +2 de reputação por dia; 2 ou menos tira 2 | com +1 a fase 2 não chegava a reputação 55 |
| Encomenda entregue dá +1 de reputação, no máximo +4 por dia | recompensa cumprir prazo |
| Preço médio acima de 1,3 vez a referência tira 1 de reputação por dia; acima de 2 vezes, tira 2 | preço extremo passa a ter custo |

| Fase | 1 | 2 | 3 | 4 | 5 | 6 | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dias, mediana do estilo equilibrado | 4 | 8 | 9 | 12 | 13 | 13 | 60 (mediana do total) |

Totais dos outros estilos: preço alto 58, preço baixo 71, pouco atendimento 68. Nenhum travou. Cobrar sempre o triplo da referência travou 72 de 100 partidas na reputação da fase 2. O protótipo supõe de 1 a 3 lotes manuais por dia, conforme a fase, o que só uma partida real confirma.

### Encomendas e contratos

- Trazem receita, formato, unidades, qualidade mínima, prazo em dias e valor. Aceitar ou recusar não custa nada.
- A entrega retira unidades prontas da prateleira. Não há lote preso a um pedido.
- Encomenda aceita e vencida: −4 de reputação, uma única vez.
- Fechar o dia com entrega vencendo hoje pede confirmação.
- Atacado, na fase 5: de 60 a 200 unidades, com prazo de 2 a 4 dias.

### Dívida

- O caixa pode ficar negativo. Com caixa negativo só é possível comprar insumos básicos, até um limite diário.
- Após três fechamentos negativos seguidos, aparece um empréstimo sem juros e sem prazo, um por vez. O valor cobre a dívida mais dois dias de custos.
- O jogador paga quando quiser, em parte ou por inteiro.
- Após nova sequência de três fechamentos negativos com empréstimo ativo, o jogo oferece reiniciar a fase. Volta ao caixa e estoque de entrada, zera meta e contratos e encerra o empréstimo. Receitas, maestria e melhorias ficam.
- Quem não tem moedas, produtos nem insumos recebe um kit básico, no máximo uma vez por dia.

## 6. Produtos novos e equipe

**Óleos essenciais (fase 3).** O destilador usa 6 ervas secas do mesmo tipo e produz 3 frascos em 90 s, sem etapas manuais. O frasco pode ser vendido, com referência de 10 moedas, ou usado em receitas que pedem aquele óleo. As receitas atuais já têm esse campo, hoje sem custo. O óleo usado conta no custo do lote e soma 0,25 à raridade.

| Função | Fase | Faz | Limite |
| --- | --- | --- | --- |
| Jardineiro | 2 | rega, colhe e seca | ritmo do nível da estufa |
| Artesão | 3 | produz receitas dominadas | máximo de 4 estrelas |
| Vendedor | 4 | atende o balcão | sem gorjeta |
| Comprador | 5 | repõe insumos por regra | respeita um teto de gasto |

Só lotes manuais chegam a 5 estrelas. O salário é diário e aparece antes da contratação.

## 7. Evolução das estações

Níveis: rústico (fase 1), artesanal (fase 3), profissional (fase 4) e premium moderno (fase 5). O jogador escolhe a ordem.

| Estação | Reúne | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| Estufa | canteiros, irrigação | 4 vasos na janela, regador | 8 canteiros, madeira e vidro | 12, gotejamento | 16, luz de cultivo, rega automática |
| Secagem | ervas | varal, 4 | bandejas ventiladas, 8 | armário, 12 | câmara de vidro, 20 |
| Preparo | dosagem, moagem, peneira, mistura | pilão e tigela | moinho manual, metade dos toques | moinho elétrico, etapa única | misturador automático |
| Modelagem | formas | à mão | moldes | prensa | extrusora |
| Cura | secagem final | 2 lotes | 6 | 12 | 24 |
| Loja | balcão, embalagem | mesa | balcão e prateleira | vitrine | showroom |

O destilador tem dois níveis, nas fases 3 e 5.

| Nível | Custo por estação | Seis estações | Parte da meta da fase |
| --- | --- | --- | --- |
| 2 | 250 | 1.500 | 30% de 5.000 |
| 3 | 1.200 | 7.200 | 51% de 14.000 |
| 4 | 4.000 | 24.000 | 60% de 40.000 |

Nas fases 1 e 2 a evolução visível vem da troca de cenário.

## 8. Direção visual

- **Câmera do Império:** giro de 45° e inclinação perto de 34°, com duas paredes de fundo. O clássico mantém a câmera dele. Ao entrar em uma etapa da bancada, a câmera desce para o enquadramento atual, porque arrastar ingredientes depende desse ângulo.
- **Salas:** as quatro atuais ganham a segunda parede e conjuntos de móveis por nível. Bancada, prateleiras de secagem e pontos de trabalho não mudam de lugar, porque a física e as ferramentas usam essas posições.
- **Paleta:** verde-sálvia, madeira quente, latão e terracota, com luz de janela. O nível 4 usa nogueira, vidro e aço escovado, sem perder o verde e o latão.
- **Balões na cena:** no máximo dois ao mesmo tempo, para cliente esperando e tarefa pronta.
- **Retratos:** recorte de busto das dez ilustrações em WebP de até 40 KB cada. Os PNG originais somam cerca de 19 MB e não entram no jogo.

## 9. Telas

Referência: as imagens enviadas. Títulos com serifa, texto comum sem serifa, cartões verde-escuros, dourado só para ação e meta.

- **Computador:** cabeçalho com dia, fase, caixa, reputação e meta; cena; painel à direita; menu embaixo.
- **Celular:** cena em cima, cartões embaixo, menu fixo. Alvos de toque de pelo menos 44 px, sem depender de arraste.
- **Abas:** Loja, Oficina, Horta, Mercado, Evoluir, Equipe (a partir da fase 2), Receitas e Ajustes. No celular ficam cinco abas e o resto em "Mais".
- **Loja:** fila com retrato, pedido e paciência; encomendas; prateleira com preço, estoque e previsão.
- **Evoluir:** estação com nível atual, próximo, custo e o que muda.
- **Fechamento:** vendas, custos, lucro, reputação e um conselho curto. Gráfico em SVG com tabela equivalente.
- Teclado, texto grande, alto contraste e movimento reduzido continuam funcionando.

## 10. Modelos GLB para o autor gerar

Esta é a tarefa de maior espera, e a publicação depende dela. Convém começar já. Até cada modelo chegar, uma versão por código ocupa o lugar.

| Arquivo | Fase | Peça | Medidas em metros (L × P × A) |
| --- | --- | --- | --- |
| `banca-feira.glb` | 2 | barraca de madeira com toldo listrado verde e creme, caixotes e bancada vazia | 1,8 × 0,9 × 2,0 |
| `destilador-cobre.glb` | 3 | alambique de cobre sobre base de tijolos, serpentina e frasco coletor | 1,3 × 0,8 × 1,5 |
| `vitrine-loja.glb` | 4 | vitrine de nogueira e latão com três prateleiras vazias | 1,6 × 0,6 × 1,5 |
| `armario-cura.glb` | 4 | armário de secagem com portas de vidro, bandejas e grelhas de ventilação | 1,2 × 0,7 × 1,6 |
| `extrusora-linha.glb` | 5 | máquina extrusora compacta, aço escovado e verde-sálvia, com esteira curta | 2,2 × 0,8 × 1,3 |
| `expositor-feira.glb` | 6 | estande premiado de feira, nogueira e latão, com pedestal central vazio | 2,0 × 1,2 × 2,2 |

Prompt-base, com a descrição da peça no lugar indicado:

> Modelo 3D original para jogo aconchegante em diorama isométrico: [PEÇA]. Estilo semi-ilustrado, silhueta limpa e legível de longe, proporções levemente robustas. Madeira com veios sutis, latão envelhecido, cerâmica fosca. Objeto único e centralizado, base plana no chão, sem cenário, sem pessoas, sem letras, sem logotipos, sem peças soltas. Baixa contagem de polígonos, uma textura.

Limites por arquivo: 8 mil triângulos, um material, textura de até 1024 px, 600 KB, origem no centro da base. Modelos acima do limite passam por simplificação antes de serem recusados. Para cada um, registrar em `src/assets/tycoon/manifest.json` a ferramenta, a data, o prompt e a licença de uso comercial.

## 11. Técnica

- **Save:** o Império tem perfil próprio, com chaves separadas para gravação e recuperação. Trocar de modo grava e recarrega a página.
- **Regras:** módulos em `src/gameplay/tycoon/`, sem acesso à tela, com números em `data/tycoon.json`. O sorteio usa semente gravada no save, para recarregar não mudar os clientes.
- **Entrada oculta:** o botão do Império só aparece com `released: true` em `data/tycoon.json`. Antes disso, abre com `?imperio=1`.
- **Cena:** ao subir de nível, só a sala afetada é reconstruída. O Canvas de reserva usa sempre a versão por código.
- **Offline:** tudo que entra na compilação é baixado na primeira visita, hoje cerca de 3,4 MB. Modelos e retratos podem somar até 4 MB.
- **Desempenho:** a última medição, sem tela e com vídeo integrado Intel, deu 41,8 ms por quadro no p95. Meta do Império no mesmo ensaio: não passar de 46 ms (10% a mais), com até 110 chamadas de desenho e 80 mil triângulos.
- **Som:** o som sintetizado atual cobre os eventos novos. Música gerada fica para depois da publicação e não a bloqueia.

## 12. Ordem de construção

Sem paradas para aprovação. Cada etapa termina com testes, checagem de tipos e cópia zip.

1. Cópia de segurança, linha de base e retrato da cena clássica para comparação.
2. Perfil, save e dados.
3. Regras completas das seis fases e simulação. **Nenhuma tela antes de a simulação fechar as faixas da seção 4.**
4. Câmera, segunda parede e salas das seis fases.
5. Telas e atendimento, com as fases 1 e 2 jogáveis de ponta a ponta no navegador.
6. Fases 3 a 6: equipe, óleos, concorrentes, atacado, filiais e Grande Feira.
7. Integração dos seis GLB, retratos e efeitos.
8. Revisão final e publicação.

O maior risco da entrega única é descobrir tarde que atender e precificar não diverte. Para reduzir isso, a etapa 5 deixa a versão jogável pelo endereço oculto. O autor pode jogar quando quiser, e o trabalho não espera.

## 13. Critérios de aceite

- As seis fases terminam em navegador, com estado de teste acelerado e uma partida simulada completa.
- Cem partidas simuladas por estilo (equilibrado, preço alto, preço baixo, pouco atendimento) fecham sem travar. O estilo equilibrado fica nas faixas de dias.
- Uma unidade nunca é vendida duas vezes, o estoque nunca fica negativo e fechar duas vezes cobra uma vez.
- Recarregar mantém fila, encomendas, relógio e semente.
- Save do Império com defeito abre a recuperação, e o save clássico fica idêntico.
- A cena e as abas clássicas não mudam.
- Uso completo em 1366 × 768, 390 × 844 e 320 px de largura, por toque e por teclado.
- Funciona offline e sem WebGL.
- Os seis GLB têm licença registrada.
- Celular físico e som ouvido por uma pessoa ficam marcados como NÃO VALIDADO até alguém testar.
- Catálogo: `node Launcher/scripts/generate-catalog.mjs`, `verify-catalog.mjs` sem erros e `smoke-test.mjs`.

A publicação na internet só acontece com ordem explícita do autor.

## 14. Fora do escopo

Multijogador, ranking, compras com dinheiro real, sachês, clima, promessas terapêuticas, personagens em GLB e serviços pagos sem aprovação.
