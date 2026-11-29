# Relatório de Testes — Escada da Coragem (Jardins da TCC 2.0)

**Data:** 28/11/2026  
**Ferramenta de validação:** Playwright `1.65.1` (Chromium headless com SwiftShader WebGL)  
**Resultado geral:** **16 / 16 verificações aprovadas** (`0` erros de console ou página)

## Casos Validados

| # | Categoria | Cenário Testado | Resultado | Observação |
|---|-----------|-----------------|-----------|------------|
| 1 | Renderização 3D | Montagem do canvas WebGL em desktop (`1366×820`) | PASS | Canvas ativo (`1366×820`) |
| 2 | Interação 3D/UI | Seleção de degrau por chip (`Degrau 5`) | PASS | Título atualizado para `Degrau 5 de 7` |
| 3 | Acessibilidade | Atalho de teclado (`Tecla 2`) | PASS | Título atualizado para `Degrau 2 de 7` |
| 4 | Hierarquia | Reordenação dos degraus na Etapa 2 (`Mover para baixo`) | PASS | Degrau 1 movido para posição 2 |
| 5 | Diário | Criação de registro no Diário de Experiências | PASS | Registro adicionado ao histórico |
| 6 | Persistência | Recarregamento completo da página (`localStorage`) | PASS | Registro mantido após `reload` |
| 7 | Modo Terapeuta | Notas clínicas, tabela comparativa e telemetria | PASS | Telemetria exibida (`Draw calls: 537`, `Triângulos: 176.878` após instancing) |
| 8 | Navegação | Modo 1ª Pessoa + HUD WASD/Toque | PASS | HUD exibido e câmera reposicionada |
| 9 | Navegação | Modo Exploração Guiada + controles Anterior/Pausar/Próximo | PASS | HUD guiado exibido |
| 10 | Ciclo Ambiental | Troca de preset (`Amanhecer` → `Entardecer`) | PASS | Rótulo e iluminação atualizados |
| 11 | Contemplação | Ativação via tecla `H` e saída pelo botão flutuante | PASS | Classe `contemplation-mode` alternada |
| 12 | Áudio Espacial | Alternância de áudio procedural (`btn-sound`) | PASS | Estado `aria-pressed="true"` sem erros |
| 13 | Privacidade | Exclusão total de dados locais via modal de privacidade | PASS | `localStorage` limpo e histórico zerado |
| 14 | Estabilidade | Ausência de erros de console ou exceções em desktop | PASS | `0` erros |
| 15 | Mobile | Viewport `390×844` com toque e recolhimento da folha inferior | PASS | `collapsed=true`, `overflowX=false` |
| 16 | Sem WebGL | Fallback funcional (`?nowebgl=1`) e seleção de degrau | PASS | `Degrau 6 de 7` selecionado no modo 2D |

## Otimizações Aplicadas Durante a Validação

- Conversão de floretes de hortênsias, folhas, samambaias, margaridas e arbustos floridos para `THREE.InstancedMesh` em [flora.js](file:///c:/Users/aless/.gemini/antigravity/worktrees/Ambientes%203D/butterfly_ecosystem_simulator/01_Jogos_HTML/escada-da-coragem/src/graphics/flora.js), reduzindo as draw calls de `1435` para `537`.
- Tratamento defensivo de `AudioContext` em [soundscape.js](file:///c:/Users/aless/.gemini/antigravity/worktrees/Ambientes%203D/butterfly_ecosystem_simulator/01_Jogos_HTML/escada-da-coragem/src/audio/soundscape.js) para ambientes sem dispositivo de áudio físico.
