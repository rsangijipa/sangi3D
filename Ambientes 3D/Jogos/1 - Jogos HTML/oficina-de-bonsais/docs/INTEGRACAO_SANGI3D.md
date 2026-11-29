# Instruções de Integração com o Launcher Sangi3D

## 1. Pontos de Entrada
- **Versão 2.0 (Modular Offline):** `Jogos/1 - Jogos HTML/oficina-de-bonsais/oficina-de-bonsais-2.0.html`
- **Versão 1.0 (Preservada):** `Jogos/1 - Jogos HTML/oficina-de-bonsais/Oficina de Bonsais — HTML 3D interativo.html`

## 2. Parâmetros de Inicialização (Query String)
- `?mode=<id>`: inicia diretamente em um dos modos de experiência (`free`, `journey`, `apprentice`, `restoration`, `sculpture`, `lab`, `collector`, `photo`, `contemplation`, `exhibition`).
- `?standalone=1`: desativa a navegação para `/` no botão `← Launcher` quando executado fora do servidor Sangi3D.

## 3. Comunicação e Encerramento
- Ao clicar em `← Launcher` dentro de um iframe do Sangi3D, a aplicação envia:
  ```js
  window.parent.postMessage({ type: 'sangi3d:exit', app: 'oficina-de-bonsais' }, '*');
  ```
- Quando aberta diretamente via `file://`, o botão `← Launcher` exibe uma notificação informativa em vez de redirecionar para uma rota inexistente.
- Para encerrar e liberar recursos WebGL externamente, chame `window.bonsaiActions.dispose()`.

## 4. Dependências Locais e Licenças
- Three.js `r160.0` (`vendor/three/three.module.js` e `vendor/three/addons/controls/OrbitControls.js`) sob licença MIT (`vendor/three/LICENSE`). Nenhuma dependência externa de CDN é necessária.
