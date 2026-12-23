# Linha de base antes do Império

Medida em 23/12/2026, antes de qualquer mudança no código.

| Verificação | Resultado |
| --- | --- |
| `npx vitest run` | 169 de 169 testes, 10 arquivos |
| `npx tsc --noEmit` | sem erros |
| `vite build` | sem erros; `index` 251 kB, `three` 667 kB, `rapier` 2.058 kB |
| `dist/` publicado | 3.363.442 bytes |
| Desempenho | `performance-candidato-headless.json`: p95 41,8 ms, 72 chamadas, 36.596 triângulos |

A cena clássica está travada por `tests/tycoon/classic-scene.test.ts`, com um resumo SHA-256 por sala. As quatro salas foram conferidas no navegador em 1366 × 768. As capturas anteriores da bancada continuam nesta pasta.

Cópia dos arquivos: `docs/backups/antes-do-imperio.zip`.
