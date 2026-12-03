# Poça de Maré — threejs-skills

Aplicadas threejs-director → lighting → tsl-materials → water, mantendo Three 0.187.0 e contratos existentes. Fonte de API: https://threejs.org/docs/pages/TSL.html (normais e transformNormalToView), conferida também no código local r187.

## Alterações

- Importmap local para build/core/TSL e OrbitControls r187. Vendor copiado do pacote Three instalado no projeto Quintal ao Sol, sem alterações, acompanhado de licença MIT e manifest.json com SHA-256. Não depende de node_modules em execução/publicação.
- Céu auxiliar do PMREM era MeshStandardNodeMaterial sem luzes na cena auxiliar; alterado para MeshBasicNodeMaterial, produzindo iluminação de ambiente em vez de sombras sem preenchimento. Fundo coerente com a neblina.
- Câmera geral mais alta e afastada revela interior da bacia e organismos; projeção ajustada ao aspecto retrato. Lente macro preservada.
- Água: ondas analíticas perturbam normal de iluminação/reflexão por TSL; rugosidade diferencia mar/poça e responde à intensidade de ondas. Reduzido realce artificial pintado no albedo. Não acrescentado passe de reflexão.
- Título ganha fundo para contraste com céu claro; ações superiores ficam abaixo dele no celular. Barra inferior pode rolar horizontalmente para alcançar os controles.

## Verificação

`node docs/audit/threejs-skills-mare/qa.mjs before` e `after`: desktop 1280×720 e retrato 390×844. Chrome instalado, headless, flags de WebGPU e SwiftShader. URLs locais interceptados com arquivos reais e toda rede externa bloqueada. Sem pageerror, console.error, pedidos externos ou overflow; um canvas de cena em cada dimensão. Título e ações não se sobrepõem. Depois: tutorial fechado, Ajustes aberto, qualidade baixa selecionada, Lua em crescente selecionada e pointercancel executado. O teste injeta apenas leitura do backend no HTML respondido, não nos arquivos de produção.

O backend efetivamente usado foi WebGL2 (`webgpu:false` nas duas dimensões), pela compatibilidade que já existia na cena. Assim, a compilação dos nós TSL nesse backend foi verificada; WebGPU real continua sem comprovação. Não foi introduzido outro fallback.

`node "Cenas 3D/Jogos/7 - Cenas 3D/poca-de-mare-e-o-relogio-da-lua/tests/sim.test.mjs"`: todos os 23 testes determinísticos passaram (maré, extremos, poça retida, exposição e organismos).

Capturas before/after mostram a vista inicial com o mesmo tutorial, mas simulação/animação e tempo de compilação variam, não são comparação pixel a pixel. O before usa importmap reescrito em memória para dependência local da mesma versão, permitindo isolar as mudanças visuais. Sem teste físico, FPS sustentado ou WebGPU físico.
