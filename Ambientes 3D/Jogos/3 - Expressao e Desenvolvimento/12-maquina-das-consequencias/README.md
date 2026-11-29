# Máquina das Consequências

Construa uma previsão, escolha uma bifurcação e libere uma esfera. Observe o percurso físico e experimente outra configuração.

Em **Construir**, alterne entre o desvio A, marcado por um círculo, e o desvio B, marcado por um losango. Registre a previsão, libere a esfera em **Testar** e acompanhe a chegada no estado do circuito. **Rever percurso** mostra a tentativa mais recente de cada desvio. Restaure a esfera para alterar a previsão ou o desvio. A comparação também está disponível em **Interagir** quando o navegador não oferece WebGL2, com chegadas calculadas pelo grafo.

Abra pelo launcher na raiz de Ambientes 3D ou sirva `dist/` por HTTP. Não é necessário CDN, conta ou conexão depois do cache instalado. Para desenvolver, `npm ci`, `npm run dev`; para exportar, `npm run build`.

Os arquivos desta pasta são independentes dos outros jogos. Nesta máquina, as dependências locais são compartilhadas na pasta superior; o build dist é autônomo.

Mouse/toque: selecionar e arrastar objetos. Câmera: arrastar fora dos objetos e zoom. Alternativas por botões e teclado nos controles. Espaço pausa; H recolhe; Esc fecha painel; Ctrl+Z desfaz. Opções oferece qualidade, captura, importação, exportação, salvamento voluntário e exclusão.

A física é uma aproximação para interação. O teste `npm run test:browser` verifica as chegadas nos dois receptores, a previsão, a pausa durante o movimento e a alternativa pelo grafo. Use a variável de ambiente `SANGI_MACHINE_QA_DIR` para direcionar as capturas e o relatório a outra pasta.
