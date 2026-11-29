import { PROGRESSION_LEVELS } from '../core/Config.js';

export function createProgressionSystem() {
  let xp = 0;
  let mode = 'free'; // free, school, orders, reproduce, lab, contemplative, therapeutic
  let schoolLesson = 0;
  let therapeuticTask = 0;

  try {
    const savedXp = Number(localStorage.getItem('amelie-xp') || '0');
    if (Number.isFinite(savedXp) && savedXp >= 0) xp = savedXp;
  } catch {
    /* Ignore */
  }

  function addXP(amount) {
    xp += Math.max(0, amount);
    try {
      localStorage.setItem('amelie-xp', String(xp));
    } catch {
      /* Ignore */
    }
    return getRank();
  }

  function getRank() {
    let rank = PROGRESSION_LEVELS[0];
    for (const r of PROGRESSION_LEVELS) {
      if (xp >= r.xp) rank = r;
    }
    const next = PROGRESSION_LEVELS.find((r) => r.xp > xp) || null;
    return { ...rank, xp, nextXp: next?.xp ?? null };
  }

  const schoolLessons = [
    { title: '1. Preparo de ingredientes', hint: 'Peneire a farinha, quebre os ovos e pese na balança.' },
    { title: '2. Mistura e batedeira', hint: 'Ligue a batedeira planetária até obter massa homogênea.' },
    { title: '3. Cozimento no forno', hint: 'Ajuste o forno a 180°C e asse até o ponto dourado.' },
    { title: '4. Montagem e recheio', hint: 'Empilhe as camadas e espalhe o recheio entre os discos.' },
    { title: '5. Cobertura e bicos', hint: 'Cubra o bolo, alise com a espátula e finalize com bicos.' },
  ];

  const therapeuticTasks = [
    { title: 'Sequência Clássica', hint: 'Organize: 1) Massa, 2) Recheio, 3) Massa, 4) Cobertura.' },
    { title: 'Ritmo e Coordenação', hint: 'Aplique uma coroa de 8 rosetas no topo do bolo.' },
    { title: 'Expressão Criativa', hint: 'Escolha 3 cores harmônicas de frutas e macarons.' },
  ];

  return {
    get mode() {
      return mode;
    },
    set mode(m) {
      mode = m;
    },
    get schoolLesson() {
      return schoolLesson;
    },
    set schoolLesson(v) {
      schoolLesson = v;
    },
    get therapeuticTask() {
      return therapeuticTask;
    },
    set therapeuticTask(v) {
      therapeuticTask = v;
    },
    schoolLessons,
    therapeuticTasks,
    addXP,
    getRank,
  };
}
