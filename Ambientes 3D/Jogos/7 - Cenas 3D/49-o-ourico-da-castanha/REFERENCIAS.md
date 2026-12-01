# Ficha de referência — O Ouriço da Castanha

Consulta em 30/11/2026. Espécie: *Bertholletia excelsa*.

## Fontes

1. [New York Botanical Garden — taxon details](https://sweetgum.nybg.org/science/projects/lp/taxon-details/?irn=133412): fruto globoso, parede lenhosa, abertura opercular menor que as sementes; fruto cai com sementes retidas; cutias como dispersoras. Dimensões e contagens variam. A ficha registra aproximadamente 10–16 cm, parede em torno de 20 mm e 10–25 sementes. O conteúdo relevante foi encontrado no resultado indexado; a abertura direta da página retornou timeout durante a consulta.
2. [Tsou & Mori (2002), Seed coat anatomy and its relationship to seed dispersal…](https://ejournal.sinica.edu.tw/bbas/content/2002/1/bot431-05.html): artigo consultado em texto integral; testa e especialização da dispersão em Lecythidaceae; roedura do fruto por cutias e retenção das sementes após a queda.
3. [NParks — Bertholletia excelsa](https://www.nparks.gov.sg/florafaunaweb/flora/3/2/3277): descrição institucional, variação na forma/tamanho do fruto e casca resistente das sementes. Consulta pelo conteúdo indexado.

## Decisões morfológicas

| Estrutura | Representação | Classificação |
|---|---|---|
| Pericarpo | Duas superfícies separadas, parede espessa e borda opercular que conecta as superfícies | ● estrutura; ◐ proporções e relevo |
| Abertura | Pequena, superior; permanece escura e menor que uma semente | ● mecanismo; ◐ contorno e orientação |
| Sementes | 18 malhas com variações determinísticas de contorno, inclinação e cor; três camadas ilustrativas | ● presença/testa; ◐ número e encaixe |
| Textura lenhosa | Campos de ruído 3D amostrados em UV esférica contínua; relevo geométrico e bump linear | ◐ aparência, sem validade histológica |
| Serrapilheira | Folhas com faces superior/inferior, bordas fechadas, curvatura e nervuras; fragmentos instanciados | ◐ cenário genérico |
| Corte | Plano móvel com seção anular acompanhando a abertura | ✦ recurso didático |
| Explodida | Interpolação de sementes para posições de estudo | ✦ recurso didático, sem simulação de dispersão |

Não se representa uma cutia nem se anima queda/abertura natural. A dispersão é explicada no painel, distinguindo o mecanismo documentado dos recursos didáticos.

Escala ilustrativa: a cena não foi calibrada em milímetros e não exibe régua métrica. Fontes divergem em intervalos; o modelo não é uma média amostral.

Este modelo não serve para identificar espécies nem para decidir sobre consumo ou manejo.

## Materiais, luz e composição

Casca e testa: MeshStandardMaterial, sem metal, roughness variável, mapa de albedo em sRGB e bump/roughness em espaço de dados. Folhas secas sem transmissão artificial. Luz principal, preenchimento, hemisférica e recorte. ACESFilmicToneMapping e saída sRGB.

Mata construída com geometrias e sprites radiais procedurais. Desfoque de profundidade em passagem posterior, desligado em Baixa. Não há fotografia, áudio, fonte externa ou asset visual baixado.

## Método e limites

O modo `?blockout` permite revisar a silhueta sem mapas da casca. As capturas de frente, superior e interior documentam esse modo; não constituem comprovação de um processo separado de modelagem anterior ao detalhamento. Capturas finais permitem comparação do resultado com esse estudo.

Aspectos ainda sintéticos: distribuição das sementes em camadas, seção de corte relativamente uniforme, folhas derivadas de uma malha base e mata abstrata. O relevo não reproduz uma amostra real. Não há reconstrução histológica, simulação de crescimento, decomposição ou dispersão.
