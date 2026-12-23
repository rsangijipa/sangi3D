// Customer and staff portraits, with the initial as fallback.
import { el } from '../widgets.js';

const files = import.meta.glob('../../assets/tycoon/retratos/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const slug = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');

/** Decorative: the name always stands next to it. */
export function portrait(client: string): HTMLElement {
  const url = files[`../../assets/tycoon/retratos/${slug(client)}.webp`];
  const frame = el('span', url ? undefined : client.charAt(0), 'portrait') as HTMLElement;
  frame.setAttribute('aria-hidden', 'true');
  if (url) {
    const img = el('img') as HTMLImageElement;
    img.src = url;
    img.alt = '';
    img.width = img.height = 44;
    img.decoding = 'async';
    frame.append(img);
  }
  return frame;
}
