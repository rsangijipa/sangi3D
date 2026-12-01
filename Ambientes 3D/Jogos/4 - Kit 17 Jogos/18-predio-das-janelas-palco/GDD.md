# GDD — Prédio das Janelas-Palco (Jogo 18)

**Slogan:** teatro de bonecos onde cada janela é uma resposta.

## Enquadre de uso
Recurso de apoio individualizado (ABA/PEI): discriminação receptiva e expressiva de
**ações**, **objetos**, **preposições** e **perguntas** (quem / o quê / onde).
Referência: PEI do profissional responsável — o aplicador define alvo, campo de
resposta,Help type, delay e registro. A ferramenta **não** infere competência clínica
nem promete eficácia; é um apoio de apoio.

## Cena
Prédio de madeira pintada em miniatura, três níveis visíveis, duas janelas por nível
(6 palcos), sobre base de madeira em estúdio neutro bege. Cada janela revela um
boneco de madeira articulado executando uma ação com objeto: **regar plantas** (topo
esquerdo), **cozinhar** (topo direito), **ler** (meio esquerdo), **tocar tambor**
(meio direito), **dormir** (baixo esquerdo), **escovar o cachorro** (baixo direito).
Na base, à esquerda, o **gato de brinquedo** sob um alpendre — alvo espacial fora das
janelas. Cortinas de tecido abrem e fecham; nunca tapam o alvo durante a pergunta.

## Loop
1. **Livre** — abrir cortinas, tocar numa janela para aproximar e observar a cena.
2. **Guiado** — *Pergunta* gera uma pergunta por semente; a resposta é a janela
   (ou o gato). *Repetir* repete a mesma tentativa; *Dica* não muda o alvo.
3. **Aplicador** — campo de 2 a 8 opções, categoria, modalidade receptiva/expressiva,
   delay da dica, tipo de ajuda (visual/verbal/modelo/nenhum) e registro opcional.

Encerrar ou pular é sempre possível, sem penalidade sonora, cronômetro ou placar
compulsório. Erro leva à correção: a cena destaca a janela correta, sem som negativo.

## Regras e parâmetros (dados configuráveis)
- **Banco de entidades:** `atores`, `ações`, `objetos`, `relações`, `palcos` (6) +
  alvo especial `gato`.
- **Respostas por predicado**, nunca por índice fixo de janela: quem faz o quê,
  onde está o objeto, que preposição vale, em que parte do prédio está a cena.
- **Unicidade:** cada pergunta de escolha única tem exatamente uma resposta
  satisfatória; a geração é rejeitada e refeita se houver zero ou mais de uma.
- **Contrabalanço:** a cada bloco de 6 perguntas, cada uma das 6 posições é alvo
  exatamente uma vez (ordem embaralhada por semente).
- **Independência:** cor de cortina, luz interna e cor da roupa são sorteadas por um
  fluxo de RNG separado e **nunca** determinam a resposta.
- **Registro local:** `id de tentativa`, alvo, tipo, ajuda e resultado — sem dados
  pessoais; exportação CSV opcional e botão Apagar.

## Estados
`carregando → pronto → (tutorial opcional) → explorando/desafio ↔ pausado → concluído → reinício`
Erro recuperável a partir de qualquer estado (perda de dispositivo, queda de contexto,
aba oculta). Reinício devolve o estado inicial exato.

## Acessibilidade e conforto
Alvos ≥ 44×44 px, foco visível, `aria-live` para pergunta/dica/resultado, resposta
também por texto (opções) — nada depende só de cor, som ou texto longo. Painel
sensorial (volume geral/ambiente/efeitos, mudo, partículas, brilho, movimento
reduzido) respeita `prefers-reduced-motion`. Modo retrato usa gaveta inferior.

## O que é real aqui
- ● **Real:** posições, ações, objetos e relações espaciais declarados no banco de
  entidades; escala relativa do prédio (1 unidade = 1 metro, prédio ≈ 2,6 m).
- ◐ **Aproximação:** bonecos são blocos articulados (sem anatomia real); a luz interna
  é emissiva com preenchimento simulado, não seis lâmpadas físicas.
- ✦ **Licença visual/ficção:** a miniatura em madeira pintada e o estúdio bege.

Nenhum número de desempenho é anunciado sem medição; metas do documento-base
(60 FPS desktop, 30 FPS em Baixa) são requisitos de projeto, não resultados.
