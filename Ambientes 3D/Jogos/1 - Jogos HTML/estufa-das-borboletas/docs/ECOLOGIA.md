# Documentação da Simulação Ecológica

## 1. Diferenciação entre Tempo Acelerado e Tempo Biológico Real
A estufa utiliza um modelo ilustrativo calibrado para condições tropicais controladas (24–28 °C), permitindo observar o ciclo completo em poucos minutos de sessão. Os dados reais em campo são exibidos no **Laboratório de Observação** para comparação científica.

## 2. Espécies de Borboletas (8 espécies reais)
| Espécie | Nome comum | Hospedeiras na estufa | Alimentação adulta | Ritmo |
|---|---|---|---|---|
| *Danaus plexippus* | Borboleta-monarca | *Asclepias curassavica* | Néctar | Diurna |
| *Morpho menelaus* | Morfo-azul | *Inga edulis* | Frutas fermentadas / néctar | Diurna |
| *Heliconius erato* | Borboleta-carteiro | *Passiflora edulis* | Néctar + pólen | Diurna |
| *Caligo illioneus* | Borboleta-coruja | *Heliconia rostrata* | Frutas fermentadas | Crepuscular |
| *Dryas iulia* | Borboleta-júlia | *Passiflora edulis* | Néctar | Diurna |
| *Papilio thoas* | Caixão-de-defunto | *Piper umbellatum* | Néctar | Diurna |
| *Agraulis vanillae* | Borboleta-paixão | *Passiflora edulis* | Néctar | Diurna |
| *Greta oto* | Asa-de-vidro | *Cestrum nocturnum* | Néctar | Umbrófila |

*Nota*: A coexistência de espécies neotropicais e de distribuição ampla é apresentada como coleção experimental de borboletário.

## 3. Regras de Microclima e Capacidade de Suporte
- **Temperatura e umidade**: Calculadas continuamente a partir do ciclo solar (24 h), clima externo (`clear`, `overcast`, `light_rain`, `tropical_rain`, `fog`, `breezy`), abertura das venezianas (`ventilation`) e irrigação ativa.
- **Capacidade do habitat (`computeCarryingCapacity`)**: Limita a reprodução conforme quantidade, maturidade e saúde das plantas nos 12 canteiros, impedindo crescimento populacional ilimitado em jardins sem recursos.
- **Herbivoria e néctar**: Lagartas consomem folhas da hospedeira (reduzindo temporariamente a área foliar visual); borboletas adultas consomem néctar floral que se regenera com umidade e luminosidade.
