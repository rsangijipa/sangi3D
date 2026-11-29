# Colmeia Transparente 3D — Ecossistema Vivo

Simulador tridimensional interativo de uma colônia de *Apis mellifera* integrada a um ecossistema vivo, construído com Three.js 0.160.0 (vendored localmente para execução offline).

## Como Executar

> **Importante:** Módulos ES (`type="module"`) e `importmap` exigem servidor HTTP local. Não abra diretamente via `file://`.

1. **Via Sangi3D Launcher** (na raiz do repositório):
   ```bash
   node launcher/server.mjs
   ```
   Abra o catálogo e selecione **Colmeia Transparente 3D**.

2. **Via servidor HTTP estático local**:
   ```bash
   npx serve Jogos/1 - Jogos HTML/colmeia-transparente
   ```
   Acesse `http://localhost:3000` (ou a porta exibida).

## Controles Principais

- **Orbitar / Zoom / Pan**: Arrastar, roda do mouse ou pinça multitoque.
- **Interação Direta**: Clique em abelhas (inspecionar/seguir), alvéolos dos favos (ver estado, umidade, temperatura), canteiros (plantar/regar) ou no microscópio/diário na bancada do laboratório.
- **Atalhos**: `Esc` pausa ou fecha painéis; `H` oculta/exibe a interface.
