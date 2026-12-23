# Simulação do Império

Medida em 23/12/2026 com as regras reais do jogo: 100 partidas por estilo, valores de 10%, mediana e 90% em dias por fase.

```
equilibrado travou 0 empr 0 rein 0 F1 3-3-4 | F2 6-6-7 | F3 8-9-11 | F4 10-11-13 | F5 11-13-14 | F6 12-13-15 total 56
poucoAtendimento travou 0 empr 0 rein 0 F1 4-6-8 | F2 6-7-14 | F3 8-9-10 | F4 10-11-12 | F5 12-13-14 | F6 12-13-15 total 60
precoAlto travou 0 empr 0 rein 0 F1 3-3-4 | F2 5-6-6 | F3 7-9-12 | F4 9-10-12 | F5 11-12-14 | F6 10-12-13 total 53
precoBaixo travou 0 empr 0 rein 0 F1 3-3-4 | F2 6-7-8 | F3 8-9-12 | F4 12-13-14 | F5 12-14-15 | F6 13-14-16 total 61
```

Repetir: `SIM_RUNS=100 npx vitest run tests/tycoon/pace`.
