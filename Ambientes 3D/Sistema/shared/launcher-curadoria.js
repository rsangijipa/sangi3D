(() => {
  'use strict';

  const mobileIds = new Set([
    '6-adultos-e-marcas-16_bancada-do-florista',
    '1-jogos-html-colmeia-transparente-colmeia-transparente-html',
    '1-jogos-html-confeitaria-de-bolos-3d',
    '1-jogos-html-cozinha-das-descobertas-cozinha-das-descobertas-html',
    '1-jogos-html-jardim-dos-fungos-jardim_dos_fungos_microfloresta_interativa_3d-html',
    '1-jogos-html-lago-3d-interativo-lago-3d-interativo-html',
    '6-adultos-e-marcas-17_maquete-que-se-monta',
    '6-adultos-e-marcas-20_maquina-de-garra-de-brindes',
    '1-jogos-html-moinho-hidraulico-moinho_hidr_ulico_simulador_3d_interativo-html',
    '1-jogos-html-oficina-de-bonsais-oficina-de-bonsais-2-0-html',
    '1-jogos-html-oficina-de-estofados-index-html',
    '1-jogos-html-restauro-de-azulejos-index-html',
    '1-jogos-html-semaforo-das-emocoes-semaforo-das-emocoes-html',
    '6-adultos-e-marcas-13_trem-de-engrenagens',
    '5-sangi3d-15-experiencias-05-trem-sem-destino',
    '2-projetos-tear-dos-vinculos',
    '3-expressao-e-desenvolvimento-02-trilha-do-mestre-mandou',
    '3-expressao-e-desenvolvimento-06-galeria-dos-equilibrios-impossiveis',
    '3-expressao-e-desenvolvimento-07-sala-das-cadeiras-possiveis',
    '3-expressao-e-desenvolvimento-10-agencia-de-investigacao-dos-pensamentos',
    '3-expressao-e-desenvolvimento-12-maquina-das-consequencias',
    '3-expressao-e-desenvolvimento-13-central-dos-planos-alternativos',
    '4-kit-17-jogos-01-cartografia-dos-sons',
    '4-kit-17-jogos-12-cidade-das-conversas',
    '4-kit-17-jogos-17-ensaio-do-cotidiano',
    '5-sangi3d-15-experiencias-05-trem-sem-destino',
    '5-sangi3d-15-experiencias-14-refugio-da-chuva',
    '6-adultos-e-marcas-01_sala-de-espera-sonora-sala-de-espera-sonora-html',
    '6-adultos-e-marcas-12_pinball-de-madeira-pinball-de-madeira-html',
    '6-adultos-e-marcas-15_barista-de-bancada',
    '6-adultos-e-marcas-18_orgao-do-perfumista',
  ]);
  const curatedGroups = [
    {
      title: 'Oficinas e criação',
      entries: [
        { id: '2-projetos-ateliemascaras', reason: 'Esculpa, pinte e decore máscaras em 3D.' },
        { id: '6-adultos-e-marcas-16_bancada-do-florista', reason: 'Combine flores, folhagens e acabamentos para montar um buquê.' },
        { id: '1-jogos-html-confeitaria-de-bolos-3d', reason: 'Monte o bolo em camadas e escolha recheio, cobertura e decoração.' },
        { id: '1-jogos-html-cozinha-das-descobertas-cozinha-das-descobertas-html', reason: 'Interaja com os ingredientes e utensílios da cozinha e consulte o livro de receitas.' },
        { id: '2-projetos-oficina-dos-gestos-compartilhados-projeto', reason: 'Experimente pintura, argila, areia, fitas e ritmo nas estações da oficina.' },
      ],
    },
    {
      title: 'Natureza e contemplação',
      entries: [
        { id: '1-jogos-html-colmeia-transparente-colmeia-transparente-html', reason: 'Observe os quadros da colmeia, plante e acompanhe as rotas das abelhas.' },
        { id: '1-jogos-html-estufa-das-borboletas-estufa-das-borboletas-html', reason: 'Plante espécies hospedeiras e acompanhe os estágios das borboletas.' },
        { id: '2-projetos-jardim-dos-ciclos', reason: 'Explore a estufa botânica e reorganize os objetos da bancada.' },
        { id: '1-jogos-html-jardim-dos-fungos-jardim_dos_fungos_microfloresta_interativa_3d-html', reason: 'Ajuste o substrato e observe a microfloresta de fungos.' },
        { id: '1-jogos-html-lago-3d-interativo-lago-3d-interativo-html', reason: 'Explore as fases do lago, provoque ondulações e acompanhe os peixes.' },
        { id: '1-jogos-html-oficina-de-bonsais-oficina-de-bonsais-2-0-html', reason: 'Cultive um bonsai com ações de poda, aramação e rega.' },
        { id: '1-jogos-html-terrario-de-vidro-terrario_de_vidro_2-html', reason: 'Monte um terrário de vidro e trabalhe a composição do jardim em miniatura.' },
      ],
    },
    {
      title: 'Exploração e histórias',
      entries: [
        { id: '4-kit-17-jogos-15-casa-das-memorias', reason: 'Explore uma casa dedicada a lembranças e registros.' },
        { id: '1-jogos-html-escada-da-coragem-escada-da-coragem-tcc-2-0-html', reason: 'Defina um objetivo, construa a escada e explore os degraus.' },
        { id: '2-projetos-mochila-da-travessia-projeto-mochila-da-travessia-html', reason: 'Organize os itens da mochila respeitando o espaço, o volume e o peso.' },
        { id: '2-projetos-territorio-dos-vinculos-index-html', reason: 'Explore a Casa da Árvore e a Caixa de Lembranças no território.' },
        { id: '5-sangi3d-15-experiencias-05-trem-sem-destino', reason: 'Percorra os vagões, sente-se à janela e prepare chá durante a viagem.' },
      ],
    },
  ];

  window.SangiLauncherCuration = { mobileIds, curatedGroups };
})();
