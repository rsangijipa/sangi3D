# GDD — Poça de Maré e o Relógio da Lua

**Gesto central:** mover o tempo e a fase da Lua e observar quem fica submerso.

## Enquadre
Educativo (ciclos, previsão, cuidado ambiental). Apoia previsibilidade de mudanças graduais. Sem metáfora emocional obrigatória. Não usar para navegação ou segurança de passeio costeiro (◐).

## Ciclo de jogo
escolher fase e hora → prever a linha da água (gráfico 48 h) → rodar → observar com a lente/corte → registrar (modo guiado). Animais são observáveis, nunca manipuláveis; missões não coletam nem machucam.

## Estados
```
carregando → pronto → tutorial (≤3 passos, pulável/repetível) → explorando ⇄ pausado
     \→ erro recuperável (de qualquer estado) → Tentar novamente / Voltar
     \→ sem-WebGPU (escolha explícita de WebGL2) → pronto
```
Reinício devolve o estado inicial exato. Falha sempre recuperável, sem cronômetro punitivo, vidas, moedas, ranking ou sequência diária.

## Regras (bloco configurável no código, constante `SIM`)
- Maré externa: soma de termos semidiurnos lunar (Tm=12,42 h, Am=1,0 m) e solar (Ts=12 h, As=0,5 m) sobre h0=0 (nível médio). Fase relativa solar↔lunar por fase lunar: alinhada em nova/cheia, oposta nos quartos → amplitude maior em sizígia que em quadratura; dois máximos por dia lunar.
- Poça: soleira em +0,35 m; conectada segue o mar (atraso breve); desconectada retém e drena/evapora devagar até −0,45 m. Histerese ±0,06 m.
- Organismos: exposição por altura real (elevação do organismo vs. nível local) com histerese 3 cm e transições graduais (anêmona abre/fecha, caranguejo vai ao refúgio, estrela retrai). Regras por grupo taxonômico (◐ aproximações explícitas, sem fontes de espécie invocadas).
- Desfazer/voltar no tempo: estado calculado por função pura (janela retroativa amostrada), determinístico, sem fila de eventos.

## Modos
- **Livre:** Lua (4 fases + ajuste fino), Hora (scrub 48 h, play/pausa, velocidades), Lente (zoom contínuo geral↔close), Corte (plano de corte lateral), Linha da maré (régua em cm + marca d'água).
- **Guiado:** 3 missões de observação — (1) sizígia vs. quadratura, (2) quem fica exposto, (3) poça retida — com comparativo no gráfico. Consequência observável; sempre repetível.

## Interface
HUD mínimo (~75% desktop livre): título, Ajustes, Sair; pílulas Lua/Hora; barra Lente/Corte/Linha da maré/Pausar/Reiniciar/Foto; selo de honestidade (● real, ◐ aproximado, ✦ ficção). Gráfico 48 h compacto. Mobile: gaveta inferior, alvos ≥44 px, 100 dvh, sem rolagem horizontal. Toda ação essencial também por teclado; nada essencial só por cor/som.

## Áudio e VFX
Web Audio procedural após gesto, ganho mestre + compressor, suspenso com aba oculta; ondas distantes acompanham o nível, pingos quando a rocha emerge molhada; todo som informativo tem alternativa visual.

## Honestidade (● / ◐ / ✦)
Painel "O que é real aqui" no app. Números exibidos vêm da simulação. Maré é modelo idealizado de dois termos — não é previsão local (◐).
