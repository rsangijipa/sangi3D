# Observatório da Luz (S3D-075)

Experiência 3D interativa em **Three.js 0.187.0 (WebGPURenderer + TSL)** para explorar iluminação, temperatura de cor (Kelvin), ângulo de painéis ópticos, persianas e dispersão em prisma de vidro.

## Execução e Testes
- `npm run dev` — servidor de desenvolvimento Vite
- `npm test` — testes unitários (`vitest`)
- `npm run build` — verificação TypeScript (`tsc --noEmit`) + build de produção em `dist/`

## Controles
- Teclas `1`, `2`, `3`: selecionar Painel A, Painel B ou Ambos
- Tecla `P`: alternar prisma de dispersão
- Ponteiro no canvas: arrastar sliders físicos na bancada
