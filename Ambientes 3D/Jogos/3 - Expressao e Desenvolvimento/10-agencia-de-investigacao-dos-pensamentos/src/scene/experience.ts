import * as T from 'three';
import { atelier } from '../core/environments';
import { books, box, cylinder, label, material, pick, pipe, rod, table, V } from '../core/models';
import type { Env, Experience } from '../core/types';
import { createEvidenceTools } from '../ui/evidence';
import { clear, meshTorus } from './shared';

export async function createExperience(e: Env): Promise<Experience> {
  const { ui, store, send, complete } = e;
  const root = new T.Group();
  const cards = new T.Group();
  const wires = new T.Group();
  atelier(root, e.config.palette, 'office');
  table(root, 5.6, 2.3, .82);
  root.add(cards, wires);
  box(root, 5.2, 2.8, .16, material('#71583c', 'wood'), 0, 2, -1.84);
  box(root, 4.98, 2.56, .08, material('#b29970', 'sand'), 0, 2, -1.72);
  books(root, -1.9, .91, -.3);
  const steel = material('#b9a67d', 'metal');
  const lens = meshTorus(root, .2, .025, steel);
  lens.position.set(1.8, 1.02, .2);
  lens.rotation.x = -Math.PI / 2;
  rod(root, V(1.8, 1, .4), V(2, 1, .8), .025, steel);
  box(root, .9, .18, .6, material('#d5c2a0'), 1.4, .96, -.4);

  const frame = new T.PlaneGeometry(1.24, .63);
  const selection = new T.LineSegments(
    new T.EdgesGeometry(frame), new T.LineBasicMaterial({ color: '#fff2c0' })
  );
  frame.dispose();
  root.add(selection);
  const meshes = new Map<string, T.Group>();
  let cardKey = '';
  let linkKey = '';

  function sync() {
    const { entities, links, values } = store.state.sceneState;
    const nextCardKey = JSON.stringify(entities.map(card => [card.id, card.type, card.label]));
    if (nextCardKey !== cardKey) {
      cardKey = nextCardKey;
      clear(cards);
      meshes.clear();
      for (const card of entities) {
        const group = new T.Group();
        pick(group, card.id);
        cards.add(group);
        box(group, 1.18, .57, .025, material('#ecdfc4'), 0, 0, 0, .012);
        label(group, card.label, 0, .04, .02, 1.1);
        label(group, card.type === 'pendente' ? 'A investigar' : card.type, 0, -.2, .023, .78);
        cylinder(group, .025, .025, .04, steel, 0, .25, .025).rotation.x = Math.PI / 2;
        meshes.set(card.id, group);
      }
    }
    for (const card of entities) meshes.get(card.id)!.position.set(card.x, card.y + .8, card.z);
    const selected = entities[Math.round(values.selected)] ?? entities[0];
    selection.visible = Boolean(selected);
    if (selected) selection.position.set(selected.x, selected.y + .8, selected.z + .028);

    const nextLinkKey = JSON.stringify([links, entities.map(card => [card.id, card.x, card.y, card.z])]);
    if (nextLinkKey === linkKey) return;
    linkKey = nextLinkKey;
    clear(wires);
    for (const link of links) {
      const a = entities.find(card => card.id === link.a);
      const b = entities.find(card => card.id === link.b);
      if (!a || !b) continue;
      pipe(wires, [
        V(a.x, a.y + 1.04, a.z + .06),
        V((a.x + b.x) / 2, (a.y + b.y) / 2 + .78, (a.z + b.z) / 2 + .15),
        V(b.x, b.y + 1.04, b.z + .06)
      ], .008, material('#8f4c43'), 20);
    }
  }

  return {
    root,
    camera: [5, 3.4, 7],
    target: [0, 1.7, -.9],
    sync,
    step: () => {},
    summary: () => store.state.sceneState.strings.case,
    tools: createEvidenceTools(ui, store, send, complete),
    pointer(id, point, phase) {
      const scene = store.state.sceneState;
      const card = scene.entities.find(entity => entity.id === id);
      if (!card) return;
      if (phase === 'start') {
        scene.values.selected = scene.entities.indexOf(card);
        store.changed();
        return new T.Plane(V(0, 0, 1), 1.7);
      }
      if (phase === 'move') {
        card.x = Math.max(-1.85, Math.min(1.85, point.x));
        card.y = Math.max(.1, Math.min(2.25, point.y - .8));
        sync();
      }
    },
    dispose() {
      selection.geometry.dispose();
      selection.material.dispose();
    }
  };
}
