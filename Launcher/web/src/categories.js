// Fonte única de categorias, títulos e descrições do launcher.
// Jogo novo sem linha em ITEMS cai numa categoria padrão e usa a descrição do catálogo.
export const CATEGORIES = [
  { slug: 'oficinas', name: 'Oficinas e Jogos', color: '#f0a35e', icon: '✂', description: 'Crie, monte, restaure e resolva: atividades com as mãos.' },
  { slug: 'ecossistemas', name: 'Ecossistemas Vivos', color: '#6fd28a', icon: '❀', description: 'Cuide de colmeias, estufas e jardins que crescem e reagem.' },
  { slug: 'ciencia', name: 'Ciência e Descoberta', color: '#6fb6ff', icon: '⌬', description: 'Fenômenos e organismos vistos por dentro, em corte ou bem de perto.' },
  { slug: 'calma', name: 'Calma e Refúgio', color: '#b59cff', icon: '☾', description: 'Ambientes tranquilos para desacelerar, ouvir e respirar.' },
  { slug: 'paisagens', name: 'Paisagens e Lugares', color: '#56cfc4', icon: '△', description: 'Caminhos, rios, cidades e refúgios para explorar.' },
  { slug: 'flores', name: 'Flores e Folhas', color: '#f58bb0', icon: '✿', description: 'Estudos botânicos em macro, com luz e vento ajustáveis.' },
  { slug: 'texturas', name: 'Texturas da Mata', color: '#d6b67a', icon: '◍', description: 'Cascas, musgos, rochas e madeiras para observar em detalhe.' },
  { slug: 'vinculos', name: 'Emoções e Vínculos', color: '#ff9d8a', icon: '♡', description: 'Espaços para memórias, sentimentos e relações.' },
];

const C = '7-cenas-3d-';
const J = '1-jogos-html-';

// id: [categoria, título (ou null para manter), descrição]
export const ITEMS = {
  'ateli-dos-aromas': ['oficinas', null, 'Cultive ervas, produza incensos artesanais e atenda pedidos na sua loja.'],
  [J + 'confeitaria-de-bolos-3d']: ['oficinas', null, 'Misture, asse, monte e decore bolos numa confeitaria artesanal.'],
  [J + 'a-prensa-de-gravuras-index-html']: ['oficinas', null, 'Entalhe a matriz, escolha as tintas e imprima gravuras numa prensa de ferro.'],
  [J + 'oficina-das-velas-artesanais-oficina_das_velas_artesanais_ateli_3d_interativo-html']: ['oficinas', null, 'Escolha molde e materiais e faça velas, no modo guiado, livre ou com desafios.'],
  [J + 'restauro-de-azulejos-index-html']: ['oficinas', null, 'Quebra-cabeça de encaixe: restaure quatro painéis de azulejos.'],
  [C + '37-atelie-de-aquarela']: ['oficinas', 'Ateliê de Aquarela', 'Pinte com pincéis e pigmentos que se espalham como aquarela de verdade.'],
  '9-arquivados-atelie-do-gesto-lento-html': ['oficinas', null, 'Modele cerâmica no torno sem nota nem modelo obrigatório.'],

  [J + 'colmeia-transparente-colmeia-transparente-html']: ['ecossistemas', 'Colmeia Transparente', 'Encaixe quadros, plante flores, acompanhe as abelhas e colha mel.'],
  [J + 'colmeia-transparente-index-html']: ['ecossistemas', 'Colmeia Transparente: Simulador', 'Gerencie população, néctar e pólen ao longo dos dias.'],
  [J + 'estufa-das-borboletas-estufa-das-borboletas-simulador-html']: ['ecossistemas', 'Estufa das Borboletas', 'Cultive a estufa e acompanhe a metamorfose das borboletas.'],
  [J + 'terrario-de-vidro-terrario_de_vidro_2-html']: ['ecossistemas', null, 'Monte camadas de substrato, plante e acompanhe o ciclo da água.'],
  '2-projetos-jardim-dos-ciclos': ['ecossistemas', null, 'Cuide de uma estufa botânica e veja o tempo agir sobre as plantas.'],
  '2-projetos-expedicao-pelo-igarape': ['ecossistemas', null, 'Navegue de canoa pela Amazônia e registre espécies no diário naturalista.'],
  [C + '57-rede-de-physarum']: ['ecossistemas', null, 'Mova o alimento e veja a rede do physarum crescer, engrossar e recuar.'],

  'novos-atlas-botanico-vivo': ['ciencia', null, 'Catorze vistas em corte: armadilhas, sementes que voam, desertos, manguezais e gelo, com física ajustável.'],
  [J + 'laboratorio-da-chama-index-html']: ['ciencia', null, 'Investigue a chama de uma vela: regiões, temperatura, luz e sombra.'],
  [C + '56-soap-bubble-lab-experiencia-3d']: ['ciencia', 'Laboratório de Bolhas', 'Ajuste a espessura da película, veja as cores de interferência e estoure bolhas.'],
  [C + '55-germinacao-em-corte-phaseolus-vulgaris']: ['ciencia', null, 'Acompanhe o feijão germinar em um corte do solo.'],
  [C + '53-cidade-de-cera']: ['ciencia', null, 'Ninho de abelha jataí em corte: favos, potes de alimento e entrada.'],
  [C + '51-a-engenharia-da-teia-de-aranha']: ['ciencia', null, 'Toque os fios e veja a vibração percorrer a teia ao amanhecer.'],
  [C + '52-vitoria-regia-a-face-oculta']: ['ciencia', null, 'Vire a vitória-régia: nervuras, espinhos e o ciclo da folha sob a água.'],
  [C + '48-um-mundo-dentro-do-orvalho']: ['ciencia', null, 'Entre numa gota de orvalho e veja como ela funciona como lente.'],
  [C + '50-anatomia-de-um-maracuja']: ['ciencia', null, 'Corte, gire e separe as partes de um maracujá maduro.'],
  [C + '43-engrenagem-natural-da-pinha']: ['ciencia', null, 'Veja como as escamas da pinha abrem e fecham com a umidade.'],
  [C + '42-arquitetura-das-lamelas']: ['ciencia', null, 'Explore as lamelas de um cogumelo e a liberação dos esporos.'],
  [C + '54-o-baculo-que-se-desenrola']: ['ciencia', null, 'A folha jovem da samambaia se desenrola diante de você.'],

  [J + 'chuva-na-janela-index-html']: ['calma', 'Chuva na Janela', 'Desenhe no vidro embaçado enquanto a chuva cai lá fora.'],
  '5-sangi3d-15-experiencias-14-refugio-da-chuva': ['calma', null, 'Prepare um chá no abrigo e observe a chuva leve.'],
  '5-sangi3d-15-experiencias-05-trem-sem-destino': ['calma', 'Trem sem Destino', 'Viaje de trem pelos Alpes, com chá, leitura e paisagem na janela.'],
  [C + '04-santuario-zen']: ['calma', null, 'Incenso, tigela tibetana e luminárias para meditar.'],
  [J + 'jardim-de-areia-index-html']: ['calma', null, 'Risque a areia com o rastelo e posicione pedras.'],
  [J + 'lago-3d-interativo-lago-3d-interativo-html']: ['calma', 'Lago Contemplativo', 'Ondule a água, alimente os peixes e mude a hora do dia.'],
  '6-adultos-e-marcas-03_rochas-em-equilibrio-rochas-em-equilibrio-html': ['calma', 'Rochas em Equilíbrio', 'Empilhe seixos à beira do rio e respire no ritmo da água.'],
  [C + 'atelie-das-luzes']: ['calma', null, 'Acenda abajures e lanternas e brinque com luz e sombra.'],
  [C + 'campo-dos-cataventos']: ['calma', null, 'Um prado florido onde o vento move cataventos artesanais.'],

  [J + 'a-cidade-sob-uma-redoma-index-html']: ['paisagens', 'A Cidade sob uma Redoma', 'Controle o clima de uma pequena cidade em miniatura.'],
  [J + 'casa-de-barro-index-html']: ['paisagens', null, 'Veja como o joão-de-barro constrói o ninho, etapa por etapa.'],
  [C + '14-passarela-na-mata-tropical']: ['paisagens', null, 'Caminhe pela passarela de madeira no meio da mata.'],
  [C + '15-poca-pos-chuva-e-espirradeiras']: ['paisagens', null, 'Faça ondas na poça e veja as espirradeiras depois da chuva.'],
  [C + '20-edificio-santa-cecilia']: ['paisagens', null, 'Percorra uma fachada antiga e suas marcas do tempo.'],
  [C + '22-canion-com-rio-cristalino']: ['paisagens', null, 'Paredes rochosas e um leito raso de água clara.'],
  [C + '23-abrigo-na-serra']: ['paisagens', null, 'Abra a porta de um abrigo entre o capim dourado e as montanhas.'],
  [C + '27-beira-do-igarape']: ['paisagens', null, 'Um recanto de água e folhagem tropical.'],
  [C + '31-crepusculo-beira-rio']: ['paisagens', null, 'O fim de tarde refletido no rio.'],
  [C + '34-lago-das-vitorias-regias']: ['paisagens', null, 'Explore o lago amazônico e mergulhe sob as folhas.'],
  [C + '36-jardim-de-orquideas']: ['paisagens', null, 'Irrigue e explore uma estufa de orquídeas.'],
  [C + '38-deserto-que-floresce']: ['paisagens', null, 'Traga a chuva e acorde as flores do deserto.'],
  [C + '40-banco-na-praca']: ['paisagens', null, 'Uma praça brasileira do amanhecer à noite.'],
  [C + 'floresta-de-bambu-ao-amanhecer']: ['paisagens', null, 'Bambus, córregos e pontes sob a primeira luz do dia.'],
  [C + 'jardim-suspenso-de-bromelias']: ['paisagens', null, 'Passarelas entre árvores, bromélias, orquídeas e chuva.'],

  [C + '01-folha-em-contraluz']: ['flores', null, 'Alinhe o sol atrás da folha e revele as nervuras.'],
  [C + '02-folhagem-reticulada-e-inflorescencias']: ['flores', 'Folhagem Reticulada', 'Folhas em relevo, orvalho e flores vermelhas com polinizadores.'],
  [C + '05-bico-de-papagaio-poinsettia']: ['flores', null, 'Descubra por que as "pétalas" vermelhas são folhas.'],
  [C + '07-coleus-macro-jardim']: ['flores', null, 'Folhagem aveludada, musgo e gotas em macro.'],
  [C + '08-hibiscus-rosa-sinensis']: ['flores', 'Hibisco Amarelo', 'Explore estame e cálice e compare com a fotografia original.'],
  [C + '09-flor-macro']: ['flores', null, 'Uma flor rosa em três dimensões, vista de muito perto.'],
  [C + '10-suculenta-espinhosa-macro']: ['flores', null, 'Espinhos e geometria de uma suculenta em macro.'],
  [C + '11-bougainvillea']: ['flores', 'Primavera (Bougainvillea)', 'Um quintal em flor, com brácteas e luz ajustável.'],
  [C + '13-cosmos-e-hesperiidae']: ['flores', 'Cosmos e Borboleta', 'Cinco enquadramentos de uma borboleta pousada no cosmos.'],
  [C + '13-ipe-rosa']: ['flores', null, 'Mova os ramos floridos do ipê e mude a luz.'],
  [C + '18-flores-contra-o-ceu']: ['flores', null, 'Corolas douradas em contraluz, balançando ao vento.'],
  [C + '21-herbario-vivo-folha-dourada']: ['flores', 'Herbário Vivo', 'Observação guiada de uma folha dourada: verso, contraluz e umidade.'],
  [C + '26-euphorbia-sob-o-ceu']: ['flores', null, 'A forma esculpida da euphorbia contra o céu.'],
  [C + '28-cosmos-sulphureus']: ['flores', null, 'Pétalas translúcidas atravessadas pelo sol.'],
  [C + '29-cosmo-laranja']: ['flores', null, 'Toque as pétalas e ajuste o clima e a luz.'],
  [C + '30-rosa-de-jardim']: ['flores', 'Rosa de Jardim', 'Uma rosa em macro, pétala por pétala.'],
  [C + '33-arvore-fractal-viva']: ['flores', null, 'Sorteie e cultive árvores geradas por regras matemáticas.'],
  [C + '35-universo-dentro-de-uma-flor']: ['flores', null, 'Viaje pela anatomia interna de uma rosa.'],
  [C + '41-ixora-vermelha']: ['flores', 'Ixora Vermelha', 'Cachos de pequenas flores vermelhas vistos de perto.'],
  [C + '47-orquidea-exploracao-botanica-macro']: ['flores', 'Orquídea Cattleya', 'Conheça as partes da Cattleya labiata.'],

  [C + '03-tronco-com-rosetas-de-musgo-estrelado']: ['texturas', 'Musgo Estrelado', 'Use a lanterna macro nas colônias de musgo sobre a casca.'],
  [C + '06-copa-nuvens']: ['texturas', null, 'Galhos, copa e nuvens; toque para soprar uma brisa.'],
  [C + '16-rocha-com-sulcos']: ['texturas', 'Rocha com Sulcos', 'Mude a direção da luz para revelar fissuras e umidade.'],
  [C + '17-mourao-raizes-e-cacto']: ['texturas', 'Mourão, Raízes e Cacto', 'Madeira envelhecida, raízes expostas e um cacto.'],
  [C + '19-tronco-com-musgo']: ['texturas', 'Tronco com Musgo', 'Camadas de musgo num tronco de mata fechada.'],
  [C + '44-arte-dos-materiais-naturais']: ['texturas', null, 'Combine materiais, borrife água e semeie musgo.'],
  [C + '45-cartografia-da-casca']: ['texturas', null, 'Examine uma casca com lupa, camadas e cortes.'],
  [C + '46-galho-seco-geometria-organica']: ['texturas', null, 'A geometria de um galho seco numa bancada de naturalista.'],
  [C + '49-o-ourico-da-castanha']: ['texturas', null, 'O fruto lenhoso da castanha-do-pará, fechado e aberto.'],

  [C + '58-jardim-de-suculentas']: ['flores', null, 'Toque nas folhas e nas gotas, borrife água e mude a luz do jardim.'],
  [C + '59-pedras-da-corredeira']: ['calma', null, 'Empilhe e solte pedras à beira de uma corredeira.'],
  [C + '60-rosa-de-orvalho']: ['flores', null, 'Toque nas pétalas orvalhadas e mude a atmosfera e o desabrochar.'],
  [C + '61-rosa-macro']: ['flores', 'Rosa Macro', 'Uma rosa vermelha em macro, com gotas, brisa e luz ajustável.'],
  [C + '62-sob-a-copa']: ['texturas', null, 'Olhe a árvore de baixo para cima, do tronco à copa.'],
  [C + '63-folha-de-cordyline']: ['flores', 'Folha de Cordyline', 'Toque a folha molhada de chuva e solte uma gota.'],

  '2-projetos-territorio-dos-vinculos-index-html': ['vinculos',null, 'Casa na árvore, caixa de areia e santuário para explorar vínculos.'],
  '4-kit-17-jogos-15-casa-das-memorias': ['vinculos', null, 'Visite os cômodos e organize seus símbolos.'],
  [J + 'jardim-das-joaninhas-index-html']: ['oficinas', null, 'Encontre as seis joaninhas escondidas no jardim.'],
};

export const fold = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const categoryBySlug = slug => CATEGORIES.find(c => c.slug === slug);

export function enrich(app) {
  // O servidor agrupa versões pelo título e pode promover a "versão anterior"; aqui volta a atual.
  let { id, url } = app;
  if (id.endsWith('-versao-anterior-html')) {
    id = id.replace('-versao-anterior-html', '');
    url = app.versions?.[0]?.url || url;
  }
  const [slug, title, description] = ITEMS[id] || [app.collection === 'Cenas 3D' ? 'paisagens' : 'oficinas'];
  return {
    ...app, id, url,
    category: categoryBySlug(slug),
    mini: `/launcher/capas/mini/${encodeURIComponent(id)}.webp`, // gerada por Launcher/scripts/gerar-capas.mjs
    title: title || String(app.name || app.fullTitle || 'Experiência').replace(/^\d+\.\s*/, ''),
    description: description || app.description || '',
  };
}
