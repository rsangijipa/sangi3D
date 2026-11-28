export type ExhibitKind = 'now' | 'before' | 'heard' | 'absent';
export type PersonId = 0 | 1 | 2;

export interface ExhibitDef {
  person: PersonId;
  divider: number;
  boxX: number;
  kind: ExhibitKind;
  initialSeen?: PersonId[];
  absent?: PersonId;
  hint: string;
}

export const NAMES = ['Mostarda', 'Terracota', 'Verde'] as const;
export const OBSERVER_POSITIONS: ReadonlyArray<[number, number]> = [
  [-1.46, 0.08],
  [0.08, -0.99],
  [1.44, 0.32],
];

export const EXHIBITS: ExhibitDef[] = [
  { person: 0, divider: 0, boxX: 0.43, kind: 'now', hint: 'Mova a divisória e compare sua posição com a linha de visão.' },
  { person: 2, divider: 0.45, boxX: 0.42, kind: 'now', hint: 'Compare Verde e Mostarda com a caixa no mesmo lugar.' },
  { person: 0, divider: 0, boxX: 0.44, kind: 'before', initialSeen: [0], hint: 'Mostarda observou a caixa antes de ela mudar de lado.' },
  { person: 2, divider: 0, boxX: -0.42, kind: 'heard', hint: 'Use “Contar sobre a caixa” para registrar um relato para o observador escolhido.' },
  { person: 1, divider: 0, boxX: 0.48, kind: 'absent', absent: 1, hint: 'Terracota saiu da vitrine. Não há registro do que aconteceu antes.' },
  { person: 1, divider: -0.56, boxX: 0.43, kind: 'now', hint: 'A caixa pode estar visível para uma pessoa, mesmo quando outra tem a visão bloqueada.' },
];

export interface MuseuState {
  version: string;
  index: number;
  free: boolean;
  review: boolean;
  accepted: boolean;
  person: PersonId;
  divider: number;
  boxX: number;
  pov: boolean;
  absent?: PersonId;
  seen: PersonId[];
  heard: PersonId[];
  answers: Array<[string, string]>;
  paused: boolean;
  muted: boolean;
  quality: 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA' | 'AUTO';
}

interface Vec3 { x: number; y: number; z: number; }

function rayBoxDistance(
  origin: Vec3,
  dir: Vec3,
  min: Vec3,
  max: Vec3
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const inv = 1 / (dir[axis] === 0 ? 1e-12 : dir[axis]);
    let t1 = (min[axis] - origin[axis]) * inv;
    let t2 = (max[axis] - origin[axis]) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmax >= 0 ? Math.max(0, tmin) : null;
}

export function blockedDistance(origin: Vec3, heading: Vec3, maxDist: number, divider: number): number {
  let dist = maxDist;
  const d1 = rayBoxDistance(origin, heading, { x: divider - 0.041, y: 1.257, z: -0.358 }, { x: divider + 0.041, y: 1.897, z: 0.468 });
  if (d1 !== null) dist = Math.min(dist, d1);
  const d2 = rayBoxDistance(origin, heading, { x: -0.81, y: 1.151, z: -0.46 }, { x: 0.81, y: 1.251, z: 0.74 });
  if (d2 !== null) dist = Math.min(dist, d2);
  return dist;
}

export function observerSeesBox(person: PersonId, state: Pick<MuseuState, 'absent' | 'divider' | 'boxX'>): boolean {
  if (person === state.absent) return false;
  const [px, pz] = OBSERVER_POSITIONS[person];
  const flen = Math.hypot(-px, 0.21 - pz);
  const fx = -px / flen;
  const fz = (0.21 - pz) / flen;
  const origin: Vec3 = { x: px + fx * 0.15, y: 1.561, z: pz + fz * 0.15 };

  const samples: Array<[number, number, number]> = [
    [0, 0.19, 0], [-0.18, 0.242, -0.15], [-0.18, 0.242, 0.15], [0.18, 0.242, -0.15], [0.18, 0.242, 0.15],
  ];
  return samples.some(([sx, sy, sz]) => {
    const dx = state.boxX + sx - origin.x;
    const dy = 1.258 + sy - origin.y;
    const dz = 0.29 + sz - origin.z;
    const len = Math.hypot(dx, dy, dz);
    const dir = { x: dx / len, y: dy / len, z: dz / len };
    const horiz = Math.hypot(dir.x, dir.z);
    const dot = dir.x * fx + dir.z * fz;
    return len <= 3.6 && dot / horiz >= Math.cos(0.475) && blockedDistance(origin, dir, len, state.divider) >= len - 0.002;
  });
}

export function loadExhibitState(index: number, isFree = false, prev?: Partial<MuseuState>): MuseuState {
  const item = EXHIBITS[index] ?? EXHIBITS[0];
  return {
    version: '2.0.0',
    index,
    free: isFree,
    review: false,
    accepted: false,
    person: item.person,
    divider: item.divider,
    boxX: item.boxX,
    pov: false,
    absent: isFree ? undefined : item.absent,
    seen: isFree ? [] : [...(item.initialSeen ?? [])],
    heard: [],
    answers: prev?.answers ?? [],
    paused: prev?.paused ?? false,
    muted: prev?.muted ?? false,
    quality: prev?.quality ?? 'AUTO',
  };
}

export function getChoices(state: MuseuState): Array<[string, string, boolean]> {
  const item = EXHIBITS[state.index];
  const seesNow = observerSeesBox(state.person, state);
  const hasSeen = state.seen.includes(state.person);
  const hasHeard = state.heard.includes(state.person);
  if (!state.free && item.kind === 'before') {
    return [
      ['VIU_ANTES', 'Viu a caixa antes', hasSeen],
      ['OUVIU', 'Só ouviu contar', !hasSeen && hasHeard],
      ['INCERTO', 'Não dá para saber', !hasSeen && !hasHeard],
    ];
  }
  if (!state.free && item.kind === 'heard') {
    return [
      ['VIU', 'Vê agora', seesNow],
      ['OUVIU', 'Ouviu o relato', hasHeard],
      ['INCERTO', 'Não há relato registrado', !hasHeard && !seesNow],
    ];
  }
  return [
    ['VIU', 'Vê a caixa agora', seesNow],
    ['BLOQUEADO', 'A divisória bloqueia a visão', state.person !== state.absent && !seesNow],
    ['INCERTO', 'Não dá para saber', state.person === state.absent],
  ];
}
