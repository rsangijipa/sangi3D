# Manifesto de Objetos e Materiais — Oficina de Bonsais 2.0

## 1. Espécies Botânicas (`src/data/species.js`)
| ID | Nome | Nome Científico | Folhagem | Casca |
|---|---|---|---|---|
| `pinus-thunbergii` | Pinheiro negro | *Pinus thunbergii* | Agulhas pareadas (`pine_paired`) | Placas fissuradas (`fissured_plates`) |
| `acer-palmatum` | Ácer japonês | *Acer palmatum* | Palmada 5 lóbulos (`palmate`) | Lisa cinzenta (`smooth_grey`) |
| `juniperus-chinensis` | Junípero | *Juniperus chinensis* | Escamiforme (`scale`) | Fibrosa retorcida (`stringy_twisted`) |
| `ficus-retusa` | Ficus | *Ficus microcarpa* | Oval brilhante (`glossy_oval`) + raízes aéreas | Lisa com lenticelas (`smooth_lenticels`) |
| `azalea-satsuki` | Azaleia Satsuki | *Rhododendron indicum* | Oval pequena + flores (`flower`) | Escamosa (`flaky_grey`) |
| `wisteria-floribunda` | Glicínia | *Wisteria floribunda* | Pinada + cachos pendentes (`raceme`) | Sinuosa (`sinewy_grey`) |
| `plinia-cauliflora` | Jabuticabeira | *Plinia cauliflora* | Lanceolada + frutos caulifloros (`fruit`) | Marmorizada (`peeling_mottled`) |
| `ulmus-parvifolia` | Ulmeiro chinês | *Ulmus parvifolia* | Serrilhada (`serrated_oval`) | Esfoliante (`exfoliating_bark`) |
| `olea-europaea` | Oliveira | *Olea europaea* | Prateada (`lance_silver`) | Retorcida milenar (`gnarled_ancient`) |
| `bougainvillea-spectabilis` | Bougainvillea | *Bougainvillea spectabilis* | Oval + brácteas (`flower`) | Fibrosa (`fibrous_tan`) |
| `ginkgo-biloba` | Ginkgo | *Ginkgo biloba* | Leque bilobado (`fan_bilobed`) | Sulcada (`furrowed_cork`) |

## 2. Vasos e Substratos (`src/data/potsAndSubstrates.js`)
- **Vasos (9 modelos):** Cerâmica celadon (`MeshPhysicalMaterial` com `clearcoat: 0.6`), Grés escuro oxidado, Terracota artesanal, Porcelana marfim, Esmaltado oval cobalto, Hexagonal artesanal, Assimétrico Tokonoma, Vaso profundo Cascata e Laje de pedra Kurama.
- **Substratos (6 tipos):** Akadama, Pedra-pomes, Rocha vulcânica, Areia grossa, Matéria orgânica e Musgo de superfície.

## 3. Ferramentas 3D (`src/render/tools3d.js`)
16 modos/ferramentas representados na bancada e painel: Explorar, Tesoura de precisão, Alicate côncavo, Alicate de arame, Pinça, Rastelo de raízes, Escova, Regador, Borrifador, Pá, Peneira, Espátula, Palito, Alicate Jin, Lupa e Mesa giratória.

## 4. Complexo Botânico 3D (`src/render/environment.js`)
- Oficina principal (bancada, mesa giratória, painel shoji)
- Viveiro principal (bancada lateral com exemplares)
- Estufa de propagação (estrutura em madeira e vidro translúcido com mudas)
- Jardim japonês, lago ornamental animado, caminho de pedras, bambuzal e lanterna de pedra com iluminação noturna
- Galeria Tokonoma, Ateliê de cerâmica e Casa de chá
