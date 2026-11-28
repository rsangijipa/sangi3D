# Escada da Coragem — Jardins da TCC 2.0

Experiência terapêutica interativa 3D inspirada nas práticas de **exposição gradual** da Terapia Cognitivo-Comportamental (TCC), desenvolvida com Three.js modular, texturas PBR procedurais, áudio espacial Web Audio API e alternativa funcional sem WebGL.

## Princípios Éticos e Clínicos

- **Sem pontuação competitiva:** o sofrimento emocional nunca é convertido em pontos, medalhas competitivas ou rankings.
- **Ritmo autônomo:** o usuário nunca é obrigado a avançar entre os degraus.
- **Registro livre:** não é necessário reduzir a ansiedade para registrar uma experiência ou reflexão.
- **Apoio, não substituição:** a ferramenta não realiza diagnósticos e não substitui acompanhamento psicológico ou médico profissional.

## Estrutura Modular

```text
01_Jogos_HTML/escada-da-coragem/
├── escada_da_coragem_jardins_da_tcc_experi_ncia_3d.html   # Ponto de entrada principal
├── README.md                                              # Instruções de execução e integração
├── RELATORIO_TESTES.md                                    # Relatório de validação automatizada
└── src/
    ├── styles/main.css            # Estilos responsivos, glassmorphism, acessibilidade
    ├── core/
    │   ├── prng.js                # PRNG determinístico (mulberry32) e ruído FBM 2D
    │   └── state.js               # Estado terapêutico, persistência local, migração v2→v3
    ├── graphics/
    │   ├── textures.js            # Texturas PBR procedurais (pedra, musgo, madeira, terracota, medalhões)
    │   ├── environment.js         # Ciclo ambiental configurável, céu shader, raios solares, pólen/vagalumes
    │   ├── staircase.js           # Escadaria irregular de 7 degraus, estações, pergolado e lanternas
    │   ├── water.js               # Riacho animado com shader GLSL, reflexos Fresnel e ondulações
    │   ├── flora.js               # Terreno, árvores, hortênsias, samambaias e grama responsiva ao vento
    │   ├── wildlife.js            # Borboletas e pássaros animados
    │   └── scene.js               # Motor 3D, modos Orbital / 1ª Pessoa / Guiada e qualidade adaptativa
    ├── audio/
    │   └── soundscape.js          # Áudio espacial procedural com mixer de volumes individuais
    └── ui/
        ├── fallback2d.js          # Alternativa funcional acessível sem WebGL
        └── app.js                 # Controlador de interface, diário, modo terapeuta e exportação
```

## Recursos Locais e Execução

O projeto utiliza as bibliotecas locais vendored do repositório (`../../shared/vendor/three.module.js` e `../../shared/vendor/addons/controls/OrbitControls.js`), sem dependência de CDNs externas.

Para executar localmente a partir da raiz do repositório:

```bash
python -m http.server 4173
```

Em seguida, abra no navegador:

`http://127.0.0.1:4173/01_Jogos_HTML/escada-da-coragem/escada_da_coragem_jardins_da_tcc_experi_ncia_3d.html`

Para testar explicitamente o modo acessível sem WebGL, adicione `?nowebgl=1` à URL.

## Integração e Persistência

- **Armazenamento local:** utiliza `localStorage` sob a chave `escada_da_coragem_3d_v3` (com migração automática de `escada_da_coragem_3d_v2`).
- **Privacidade:** nenhum dado sai do dispositivo; o usuário pode exportar em `.json`, `.txt` ou capturar foto limpa `.png` do jardim, além de excluir todos os dados locais pelo modal de Privacidade.
- **Atalhos de acessibilidade:** teclas `1–7` (selecionar degrau), `R` (recentralizar câmera), `H` (Modo Contemplação), `WASD` / Setas (caminhar em 1ª Pessoa), `Esc` (fechar modais).
