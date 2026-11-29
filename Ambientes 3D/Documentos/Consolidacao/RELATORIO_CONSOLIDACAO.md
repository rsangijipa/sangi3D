# Relatório de Consolidação — 2026-11-28

## Origem
Os três diretórios são **o mesmo repositório Git** (`rsangijipa/sangi3D`):

| Diretório | Tipo | Branch | Commit |
|---|---|---|---|
| `Downloads/Ambientes 3D` | worktree principal | `feat/s3d-117-folha-contraluz-piloto` | `cc3a416` |
| `.gemini/antigravity/worktrees/Ambientes 3D/colmeia_transparente_3d_ecosystem` | git worktree | `colmeia_transparente_3d_ecosystem` | `e70fe67` |
| `.gemini/antigravity/worktrees/Ambientes 3D/butterfly_ecosystem_simulator` | git worktree | `butterfly_ecosystem_simulator` | `fef8ca0` |

Ancestral comum: `a87f539`. Cada worktree tem 1 commit à frente e 78 atrás. Os worktrees usam a estrutura antiga
(`01_Jogos_HTML/`, `launcher/`, `shared/`); a principal já foi reorganizada (`Jogos/1 - Jogos HTML/`, `Sistema/`).
Por isso **merge Git não é adequado** (renomeações em massa + reestruturação); foi feita migração controlada por conteúdo.

## Pontos de recuperação
- Branch `backup/pre-consolidacao-2026-11-28` → `cc3a416` (HEAD antes da operação).
- Ref `refs/backup/pre-consolidacao-wip` → `cd7c8f8` (snapshot `git stash create` das alterações rastreadas não commitadas).
- Os dois worktrees e suas branches foram mantidos intactos (somente leitura).
- Cópias das versões substituídas: scratchpad da sessão (`bak/`).

## Resultado
- 233 arquivos dos worktrees auditados: 229 idênticos ao que já estava (não commitado) na principal; 4 diferiam apenas nos caminhos de import (principal já correta).
- **Regressões detectadas e corrigidas**: a cópia anterior (não commitada) havia sobrescrito versões premium mais novas da principal
  (Oficina de Bonsais, Bancada do Florista, Estufa das Borboletas, Escada da Coragem, Colmeia, Confeitaria). Ver `RELATORIO_DE_CONFLITOS.md`.
- Catálogo: 164 → **169** entradas, 0 erros, 0 avisos, todas com capa.
- Testes: ver `RELATORIO_DE_TESTES.md` — todas as suítes das experiências integradas passam.

Documentos relacionados: `MAPA_DE_MIGRACAO.md`, `INVENTARIO_DE_EXPERIENCIAS.md`, `RELATORIO_DE_CONFLITOS.md`,
`RELATORIO_DE_TESTES.md`, `ALTERACOES_INTEGRADAS.md`, `PENDENCIAS_REAIS.md`.

## Recuperação
```
git checkout backup/pre-consolidacao-2026-11-28 -- <arquivo>
git stash apply refs/backup/pre-consolidacao-wip
```
