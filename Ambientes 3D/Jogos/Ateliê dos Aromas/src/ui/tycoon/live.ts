// Panel sections that follow the running clock without redrawing the whole panel.
import { capturePanelFocus, restorePanelFocus } from '../Focus';
import { el } from '../widgets.js';

interface Section { root: HTMLElement; key: () => string; build: (root: HTMLElement) => () => void; built: string; update: () => void }
let sections: Section[] = [];

export const resetLive = () => { sections = []; };

/** `key` names what is on screen: a new key rebuilds the section, otherwise only `update` runs. */
export function live(panel: HTMLElement, key: () => string, build: (root: HTMLElement) => () => void): void {
  const root = el('div') as HTMLElement;
  const built = key();
  sections.push({ root, key, build, built, update: build(root) });
  panel.append(root);
}

export function refreshLive(): void {
  for (const part of sections) {
    if (!part.root.isConnected) continue;
    const key = part.key();
    if (key !== part.built) {
      const focused = capturePanelFocus(part.root);
      part.root.replaceChildren();
      part.update = part.build(part.root);
      part.built = key;
      if (focused) restorePanelFocus(part.root.closest<HTMLElement>('#panel') ?? part.root, focused, false);
    }
    part.update();
  }
}
