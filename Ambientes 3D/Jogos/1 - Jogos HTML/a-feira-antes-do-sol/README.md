# A feira antes do sol

Experiência Sangi3D — feira urbana, gestão leve, sem monetização ou backend.

## Executar

Requer Node.js 18+ (preferencialmente 20+) e conexão para instalar as dependências:

```sh
npm install
npm run dev
```

Abra o endereço informado pelo Vite. Para distribuir: `npm run build` e publique a pasta `dist`. Alternativa sem Vite: `python -m http.server 8000` nesta pasta, abra `http://localhost:8000`; nesse modo o motor é carregado pela CDN jsDelivr (requer internet). Não abra index.html por duplo clique: os módulos exigem servidor HTTP. Three.js fixado em 0.170.0. O ZIP não inclui node_modules nem a biblioteca, pois a rede do ambiente de criação estava indisponível.

## Como jogar

Monte a lona; selecione uma caixa pela cena ou catálogo; use Expor / repor para transferir até 2 kg (em múltiplos da unidade) ao expositor, que comporta 3 kg por produto. Guarde lotes no estoque de reserva. Escolha os produtos pedidos no caderno, pese unidades e confira os gramas. Entregue o pedido completo; recolha as embalagens. Seis pedidos encerram o turno. Novo dia altera a ordem dos clientes. Modo livre permite reorganizar sem metas. Desfazer recupera até 40 ações na sessão. A cena tem três enquadramentos, arraste para girar e roda do mouse para zoom. Teclas 1–8 selecionam; E expõe e P pesa. Os botões também funcionam como alternativas ao teclado.

## Sistemas e limites

- Estoque inteiro em gramas; massas unitárias fixas e simplificadas. A representação 3D das frutas é proporcional ao volume exposto, não uma correspondência peça por peça. A balança 3D tem resposta amortecida; o HUD usa o valor exato imediatamente.
- Transferências por lotes e destinos fixos; restrições lógicas de capacidade, sem física de colisão de caixas livre nem pilhas manipuláveis.
- Variação de amanhecer, chuva, vento e material do piso. Chuva não degrada frutas nem altera o inventário. Não há economia ou perda de alimentos.
- NPCs procedurais simples, movimento limitado; os clientes mudam no caderno, não possuem aparência individual por pedido. Áudio sintético de vento e ações, sem gravações de vozes, pássaros ou caminhão.
- Estado mantido durante a sessão; não há persistência após recarregar. Sem integração com launcher existente, pois o repositório e seus contratos não foram fornecidos nesta tarefa.
- Perfis gráfico baixo, médio, alto e adaptativo; alvos de FPS não foram verificados. Iluminação e geometria ainda exigem inspeção visual real. Não é uma entrega de fotorrealismo comprovado.

## Arquivos

- `index.html`, `style.css`: interface responsiva e controles DOM.
- `main.mjs`: integração, entrada, áudio e ciclo de atualização.
- `simulation.mjs`: estado e invariantes de estoque.
- `scene.mjs`: ambiente, objetos, materiais, luz, câmera, animação, qualidade.
- `test.mjs`: testes Node independentes do motor 3D.
- `ASSETS.md`: manifesto de assets. `QA.md`: evidências e pendências.
