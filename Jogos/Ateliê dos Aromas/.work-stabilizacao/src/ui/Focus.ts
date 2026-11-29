interface FocusState { key: string; owner: string }
function identity(node: HTMLElement): FocusState {
  const owner = node.closest('.entry, .line');
  return { key: node.getAttribute('aria-label') ?? node.dataset.focusKey ?? node.id ?? '', owner: owner?.querySelector('strong, .item')?.textContent ?? '' };
}
export function capturePanelFocus(panel: HTMLElement): FocusState | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && panel.contains(active) ? identity(active) : null;
}
export function restorePanelFocus(panel: HTMLElement, previous: FocusState | null, stepChanged: boolean): void {
  if (!previous) return;
  const controls = [...panel.querySelectorAll<HTMLElement>('button,input,select,textarea,[tabindex]')];
  const target = !stepChanged ? controls.find(node => { const current = identity(node); return current.key === previous.key && current.owner === previous.owner && !(node as HTMLButtonElement).disabled; }) : null;
  if (target) { target.focus({ preventScroll: true }); return; }
  const heading = panel.querySelector<HTMLElement>('h2');
  if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
}
