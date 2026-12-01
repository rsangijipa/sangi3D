# QA — Jogo 18 `Prédio das Janelas-Palco`

Matriz de testes do prompt 18. Resultado **PASSOU / FALHOU / NÃO EXECUTADO** com evidência.
Nada aqui é preenchido sem execução real.

## 1. Regras de geração (unidade)
| Teste | Resultado | Evidência |
|---|---|---|
| 10.000 gerações reproduzíveis (mesma semente → mesma sequência) | — | `npm test` |
| Nenhuma pergunta ambígua (1 resposta correta) em 10.000 gerações | — | `npm test` |
| Contrabalanço de posições (≤1 de diferença em blocos completos) | — | `npm test` |
| Independência de atributos (cortina/luz/camisa não preveem a resposta) | — | `npm test` |
| Predicados espaciais coerentes com `PalcoDef.relacao` | — | `npm test` |
| Opções com texto distinto e alvo correto | — | `npm test` |
| Estado imutável, histórico limitado a 200, CSV sem identificador pessoal | — | `npm test` |

## 2. Build e inicialização
| Teste | Resultado | Evidência |
|---|---|---|
| `npm install` | — | saída real do npm |
| `npm run build` (tsc + vite) | — | saída real |
| Cena inicial navegável sem erros críticos | — | captura + console |
| `await renderer.compileAsync` antes do 1º quadro | — | inspeção do código da cena |
| `renderer.onDeviceLost` tratado (pausa + aviso + reconstruir) | — | inspeção/código |
| Tela "sem WebGPU" (motivo + Tentar novamente + Voltar + WebGL2 explícito) | — | captura |
| `setAnimationLoop` único, passo fixo 1/60, máx. 5 passos, `dt` limitado | — | inspeção do `main.ts` |

## 3. Ciclo de jogo
| Teste | Resultado | Evidência |
|---|---|---|
| Modo Livre abre cortinas e aproxima a janela tocada | — | E2E |
| Modo Guiado: pergunta → toque na janela corrige/erro sem som negativo | — | E2E |
| Repetir mantém a mesma tentativa | — | E2E |
| Dica não muda o alvo | — | E2E/unitário |
| Abrir cortinas não tapa o alvo durante a pergunta | — | captura |
| Modo Aplicador: campo de 2..8 opções, atraso e tipo de ajuda | — | inspeção + E2E |
| Reset devolve o estado inicial exato | — | E2E |
| Nenhum controle fictício (todo botão tem função) | — | revisão de UI |
| Som da ação desligado por padrão no modo pergunta | — | inspeção `audio.ts` + E2E |

## 4. Interface, mobile e acessibilidade
| Teste | Resultado | Evidência |
|---|---|---|
| 1366×768 | — | captura |
| 390×844 / 360×640 / 844×390 | — | capturas |
| Sem rolagem horizontal | — | E2E |
| Alvos ≥ 44×44 px, foco visível, aria-live, dialogs | — | inspeção |
| `prefers-reduced-motion` respeitado | — | inspeção |
| Teclado: Q/H/C/P/R/F | — | E2E |

## 5. Ciclo de vida e estabilidade
| Teste | Resultado | Evidência |
|---|---|---|
| 10 ciclos de entrar e sair | — | script |
| Aba oculta (pause render + áudio) | — | script |
| Perda de dispositivo (se reproduzível) | — | script/nota |
| Console sem erros | — | E2E |
| Exportação CSV sem identificador pessoal | — | E2E + inspeção do arquivo |
| Apagar registros | — | E2E |

## 6. Desempenho (medição real)
| Métrica | Resultado | Método |
|---|---|---|
| FPS / p50 / p95 de frame time | — | — |
| Draw calls / triângulos | — | `renderer.info` |
| Bytes baixados | — | DevTools/Playwright |
| Tempo até interagir | — | Playwright |

> As metas do documento-base (60 FPS desktop, 30 FPS no perfil Baixa) são **requisitos**,
> não resultados. Sem medição em aparelho, registrar **NÃO MEDIDO**.

## 7. Defeitos abertos
| ID | Severidade | Passos | Esperado | Observado | Evidência |
|---|---|---|---|---|---|
| — | — | — | — | — | — |
