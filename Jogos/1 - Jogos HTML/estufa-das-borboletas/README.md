# Estufa das Borboletas 3.0 — Living Ecosystem Simulator

Experiência tridimensional interativa que integra arquitetura de estufa tropical, botânica procedural, anatomia de lepidópteros, voo aerodinâmico, metamorfose em 4 estágios, microclima, fotografia com álbum em IndexedDB e laboratório científico.

## Como executar

### 1. Via Launcher Sangi3D (recomendado)
Execute `Abrir Launcher.cmd` na raiz do repositório ou:
```bash
node launcher/server.mjs --open
```
Acesse `http://127.0.0.1:5170/Jogos/1%20-%20Jogos%20HTML/estufa-das-borboletas/estufa-das-borboletas-simulador.html`.

### 2. Testes automatizados
```bash
# Testes puros da simulação ecológica, clima, física de voo e comportamento (sem WebGL)
node test/estufa-sim.test.mjs

# Testes E2E no navegador (Chrome/SwiftShader), métricas e capturas
node test/estufa-browser.test.mjs
```

## Controles e atalhos
- **Arrastar / Pinça**: Orbitar e aproximar a câmera.
- **Clique / Toque no canteiro**: Selecionar um dos 12 canteiros elevados.
- **W A S D / Setas**: Caminhar no modo **1ª Pessoa** ou mover no modo **Livre**.
- **H**: Ocultar/mostrar HUD (modo contemplativo / tela limpa).
- **Esc**: Fechar laboratório/painel ou pausar simulação.
