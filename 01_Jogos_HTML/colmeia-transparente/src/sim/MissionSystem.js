/**
 * MissionSystem.js — 8-chapter ecological campaign + 5 game modes.
 * Evaluates deterministically from SimulationState so undo/import/reset stay consistent.
 */

export const GAME_MODES = {
  sandbox:      { label: 'Sandbox',       desc: 'Liberdade total para experimentar, plantar e observar o ecossistema.' },
  beekeeper:    { label: 'Apicultor',     desc: 'Gerencie quadros, saúde da colônia, temperatura e colheitas sustentáveis.' },
  scientist:    { label: 'Cientista',     desc: 'Conduza experimentos controlados, compare cenários A/B e exporte dados.' },
  photographer: { label: 'Fotógrafo',     desc: 'Explore a câmera macro e registre descobertas no diário de campo.' },
  contemplative:{ label: 'Contemplativo', desc: 'Sem objetivos obrigatórios ou pressão temporal; apenas observe a natureza.' },
};

export const CAMPAIGN_CHAPTERS = [
  {
    id: 1,
    title: 'Cap. 1 — O despertar da colônia',
    desc: 'Conheça as abelhas e garanta as primeiras fontes de alimento no jardim.',
    tasks: [
      { id: 'c1_frames', text: 'Manter ao menos 2 quadros ativos na colmeia', check: (s) => s.frames.filter(f => f.active).length >= 2 },
      { id: 'c1_flowers', text: 'Ter ao menos 5 flores plantadas no jardim', check: (s) => s.flowers.length >= 5 },
      { id: 'c1_visits', text: 'Registrar 15 visitas florais', check: (s) => s.visits >= 15 },
    ],
  },
  {
    id: 2,
    title: 'Cap. 2 — O jardim dos polinizadores',
    desc: 'Cultive espécies botânicas variadas e observe a polinização cruzada.',
    tasks: [
      { id: 'c2_div', text: 'Cultivar pelo menos 4 espécies diferentes de flores', check: (s) => new Set(s.flowers.map(f => f.type)).size >= 4 },
      { id: 'c2_poll', text: 'Alcançar 8 eventos de polinização efetiva', check: (s) => s.pollinations >= 8 },
    ],
  },
  {
    id: 3,
    title: 'Cap. 3 — A arquitetura da cera',
    desc: 'Amplie o apiário e acompanhe as operárias construtoras moldando alvéolos.',
    tasks: [
      { id: 'c3_allframes', text: 'Ativar todos os 3 quadros de cera', check: (s) => s.frames.every(f => f.active) },
      { id: 'c3_cells', text: 'Ter ao menos 45 células ocupadas (cria, pólen ou mel)', check: (s) => countOccupiedCells(s) >= 45 },
    ],
  },
  {
    id: 4,
    title: 'Cap. 4 — O nascimento de uma geração',
    desc: 'Observe a postura da rainha e o ciclo ovo → larva → pupa → abelha adulta.',
    tasks: [
      { id: 'c4_brood', text: 'Manter ao menos 6 células com cria (ovo, larva ou pupa)', check: (s) => countBroodCells(s) >= 6 },
      { id: 'c4_pop', text: 'Atingir população de 26 abelhas na colônia', check: (s) => s.agents.length >= 26 },
    ],
  },
  {
    id: 5,
    title: 'Cap. 5 — A linguagem das abelhas',
    desc: 'Acompanhe as exploradoras executando a dança do requebrado.',
    tasks: [
      { id: 'c5_dance', text: 'Observar ou registrar ao menos 1 dança do requebrado', check: (s) => (s.stats?.dancesObserved || 0) >= 1 || s.agents.some(a => a.phase === 'waggle_dance') },
      { id: 'c5_visits', text: 'Alcançar 60 visitas florais', check: (s) => s.visits >= 60 },
    ],
  },
  {
    id: 6,
    title: 'Cap. 6 — A fábrica de mel',
    desc: 'Acompanhe a desidratação do néctar, maturação e operculação dos favos.',
    tasks: [
      { id: 'c6_ripe', text: 'Produzir ao menos 10 células de mel operculado', check: (s) => countCappedHoneyCells(s) >= 10 },
      { id: 'c6_harvest', text: 'Colher 1 pote de mel maduro', check: (s) => s.jars >= 1 },
    ],
  },
  {
    id: 7,
    title: 'Cap. 7 — Mudanças no ambiente',
    desc: 'Observe como o clima e a disponibilidade hídrica afetam a colônia.',
    tasks: [
      { id: 'c7_water', text: 'Manter a hidratação média das flores acima de 50%', check: (s) => avgHydration(s) >= 0.5 },
      { id: 'c7_temp', text: 'Manter temperatura interna próxima de 34.5 °C (32–37 °C)', check: (s) => s.hiveTemp >= 32 && s.hiveTemp <= 37 },
    ],
  },
  {
    id: 8,
    title: 'Cap. 8 — O ecossistema equilibrado',
    desc: 'Sustente uma colônia próspera com biodiversidade floral e reservas saudáveis.',
    tasks: [
      { id: 'c8_div', text: 'Manter 6+ espécies florais no jardim', check: (s) => new Set(s.flowers.map(f => f.type)).size >= 6 },
      { id: 'c8_jars', text: 'Colher 3 potes de mel sem esgotar a colônia', check: (s) => s.jars >= 3 && s.agents.length >= 20 },
      { id: 'c8_disc', text: 'Desbloquear 5 entradas na Enciclopédia', check: (s) => s.discoveries.length >= 5 },
    ],
  },
];

function countOccupiedCells(s) {
  let n = 0;
  for (const f of s.frames) if (f.active) for (const c of f.cells) if (c.state !== 'empty' && c.state !== 'cleaning') n++;
  return n;
}
function countBroodCells(s) {
  let n = 0;
  for (const f of s.frames) if (f.active) for (const c of f.cells) if (c.state === 'egg' || c.state === 'larva' || c.state === 'pupa' || c.state === 'capped_brood') n++;
  return n;
}
function countCappedHoneyCells(s) {
  let n = 0;
  for (const f of s.frames) if (f.active) for (const c of f.cells) if (c.state === 'capped_honey') n++;
  return n;
}
function avgHydration(s) {
  if (!s.flowers.length) return 0;
  return s.flowers.reduce((a, f) => a + f.hydration, 0) / s.flowers.length;
}

export class MissionSystem {
  constructor(bus) {
    this.bus = bus;
    this._completedTasks = new Set();
  }

  syncFromState(state) {
    this._completedTasks.clear();
    for (const ch of CAMPAIGN_CHAPTERS) {
      for (const t of ch.tasks) {
        if (t.check(state)) this._completedTasks.add(t.id);
      }
    }
  }

  evaluate(state) {
    if (state.mode === 'contemplative') return { activeChapter: null, progress: [] };
    let activeChapter = CAMPAIGN_CHAPTERS[CAMPAIGN_CHAPTERS.length - 1];
    const progress = [];
    let foundIncomplete = false;

    for (const ch of CAMPAIGN_CHAPTERS) {
      const taskStates = ch.tasks.map((t) => {
        const ok = t.check(state);
        if (ok && !this._completedTasks.has(t.id)) {
          this._completedTasks.add(t.id);
          if (state.time > 1.5) {
            this.bus?.emit('mission:completed', { chapter: ch.title, task: t.text });
          }
        }
        return { ...t, done: ok };
      });
      const allDone = taskStates.every((t) => t.done);
      if (!allDone && !foundIncomplete) {
        activeChapter = ch;
        foundIncomplete = true;
      }
      progress.push({ id: ch.id, title: ch.title, desc: ch.desc, allDone, tasks: taskStates });
    }
    return { activeChapter, progress };
  }
}
