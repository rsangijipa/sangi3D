# Estabilização do Ateliê dos Aromas — 29/11/2026

Integração realizada no projeto oficial `Jogos/Ateliê dos Aromas`, preservando o ID `ateli-dos-aromas` e sua rota no launcher. Desenvolvimento em cópia temporária apenas do jogo, revisão individual, testes e comparação de snapshot local, HEAD e ancestral comum antes da integração. A cópia temporária própria foi removida; alterações concorrentes dos demais jogos foram preservadas.

Foram tratados recuperação de saves, origem das reservas de material, unidades virtuais versionadas, preservação de lotes expirados, foco/contraste, pausa e retomada, barramentos de áudio, diário por módulo e secagem úmida. O gerador de precache foi tornado determinístico.

Validação: 169 testes, typecheck e build aprovados; 24 casos funcionais no Chrome headless e ensaio adicional offline aprovados; catálogo regenerado com 177 entradas, zero erros e zero avisos; smoke de 177/177 rotas. A validação global encontrou uma entrada concorrente de Praia de rio sem capa: foi adicionada uma captura real ao diretório de capas, sem alterar o código da cena.

A execução foi individual, sem commit ou push por esta tarefa. Metas de desempenho, aparelhos físicos, escuta e leitor de tela permanecem pendentes. Não declarar produção com base apenas nestas evidências.

Detalhes e hashes: [relatório do jogo](<../../Jogos/Ateliê dos Aromas/docs/estabilizacao/IMPLEMENTACAO.md>) e [validação](<../../Jogos/Ateliê dos Aromas/docs/estabilizacao/VALIDACAO.md>).