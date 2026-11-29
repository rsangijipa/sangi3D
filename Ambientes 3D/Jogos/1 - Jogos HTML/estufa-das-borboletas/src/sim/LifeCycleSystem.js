/**
 * Utilitários visuais e descritivos para os 4 estágios da metamorfose.
 * Diferencia tempo biológico real em campo do tempo acelerado ilustrativo da estufa.
 */

import { BUTTERFLY_SPECIES, STAGE_NAMES } from '../data/species.js';

export function getMetamorphosisProgress(agent) {
  const sp = BUTTERFLY_SPECIES[agent.species] || BUTTERFLY_SPECIES.monarch;
  const totalStageDays = sp.durations[agent.stage] || 7;
  const ratio = Math.max(0, Math.min(1, agent.age / totalStageDays));

  let detail = '';
  if (agent.stage === 0) {
    detail = ratio > 0.78 ? 'Escurecimento pré-eclosão' : 'Desenvolvimento embrionário';
  } else if (agent.stage === 1) {
    const instar = Math.min(5, (agent.molts || 0) + 1);
    detail = `${instar}º ínstar · alimentando-se`;
  } else if (agent.stage === 2) {
    detail = ratio > 0.82 ? 'Cutícula translúcida (pré-emergência)' : 'Histólise e organogênese';
  } else {
    detail = agent.age < 0.1 ? 'Expandindo asas' : 'Voo e forrageamento';
  }

  return {
    stageIndex: agent.stage,
    stageName: STAGE_NAMES[agent.stage],
    ratio,
    totalStageDays,
    detail,
    realFieldNote: sp.realFieldDays
  };
}
