# Endocosmo — O organismo que contém um universo

Experiência Three.js independente, baseada no briefing 050. Biologia fictícia, não simulador médico.

## Executar
Abra `index.html` em navegador com WebGL2 e internet. A dependência Three.js r170 é carregada de jsDelivr (versão fixa). Se o navegador bloquear arquivo local, abra um terminal nesta pasta, execute `python -m http.server 8000` e visite `http://localhost:8000`. Para um celular na mesma rede, use o IP do computador e a porta 8000; não exponha o servidor à internet. Não é uma distribuição offline. Para torná-la offline, obtenha legalmente `three.module.js` r170, coloque-o ao lado do HTML e substitua a URL do import por `./three.module.js`; sirva por HTTP local.

## Jornada
- Superfície → poro → rio → floresta → núcleo. Avance pelos botões ou aproxime-se dos portais; retorne pelo atlas ou pela navegação.
- Sincronize um nó no poro, outro na floresta e o terceiro no núcleo. No rio, ligue o scanner e regule a válvula até estabilizar a colônia. A ação contextual altera a válvula em incrementos, retornando à abertura baixa depois de 100%.
- Explore em modo livre, ancore para inspecionar ou ative modo contemplativo nas configurações.
- Desktop: WASD/setas, Q/E, arrastar para olhar; F interage com alvo ou ação contextual, R scanner, Espaço ancoragem, Esc configurações. Roda para ampliar com ancoragem.
- Celular: joystick, arrastar, subir/descer, pinça com ancoragem, botões contextuais.
- Progresso e preferências no localStorage; reinício nas configurações. Áudio sintetizado após primeira interação.

## Implementação
HTML autocontido quanto ao código próprio; estilos, interface, geração procedural, simulação, entrada, áudio, persistência e renderização no mesmo arquivo. Uma região por vez; coordenadas locais e transição de membrana por fade. Materiais Standard PBR com mapas de relevo procedurais e emissividade; células e placas instanciadas. Modelo de vazão dirigido simplificado, sem validade biológica. Perfis variam DPR e quantidade de partículas, com adaptação por tempo de quadro. Não há integração com launcher ou SDK não verificado.

## Limitações
Protótipo funcional em código, não validado visualmente com Three.js real neste ambiente. Colisões por limites locais, não por malha; sem SSS físico, caustics físicas, impostores dedicados, áudio espacial completo ou exportação GLB. O fade substitui uma travessia de túnel sem corte. Sem metas de FPS comprovadas. Veja QA.md e ASSETS.md.
