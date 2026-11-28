import { $ } from '../core/Utils.js';

export function setupAccessibility({ onToggleInterface, onClosePanel, onUndoRedo, onSelectToolIndex }) {
  document.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      document.querySelector('dialog[open]') ||
      event.target.closest('input, select, textarea, [contenteditable]')
    ) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'h' && !event.ctrlKey && !event.metaKey) {
      onToggleInterface();
    } else if (event.key === 'Escape') {
      onClosePanel();
    } else if ((event.ctrlKey || event.metaKey) && key === 'z') {
      event.preventDefault();
      onUndoRedo(!event.shiftKey);
    } else if (/^[1-9]$/.test(key) && !event.ctrlKey && !event.metaKey) {
      onSelectToolIndex(Number(key) - 1);
    }
  });
}

export function announce(message) {
  const el = $('status');
  if (el) el.textContent = message;
}
