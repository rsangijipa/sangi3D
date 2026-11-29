# Terrário de Vidro 2.0 — Living Ecosystem Simulator

Simulador botânico 3D interativo preservando a identidade **Verde Miúdo Plantas**, os presets `MARCA`, o modo `?embed=1`, a integração com `sangi-bridge.js` e o arquivo original `terr_rio_de_vidro_verde_mi_do_plantas.html`.

## Execução Local (Offline)

Todas as dependências de Three.js (`../../shared/vendor/three.module.js`, `OrbitControls.js`) e áudio/texturas procedurais são locais.

A partir da raiz do repositório:

```bash
python -m http.server 4173
```

Acesse:

`http://127.0.0.1:4173/Jogos/1 - Jogos HTML/terrario-de-vidro/terrario_de_vidro_2.html`

Parâmetros suportados:
- `?embed=1`: oculta a barra superior mantendo ações flutuantes.
- `?nowebgl=1`: ativa o modo fallback 2D sem WebGL.

## Licenças Locais

Utiliza Three.js (MIT License — ver `../../shared/vendor/LICENSE`).
