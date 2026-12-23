// Small column chart in SVG with a readout and an equivalent table. One series, zero always on the scale.
import { el } from '../widgets.js';
import { coins } from './texts';

const NS = 'http://www.w3.org/2000/svg';
const WIDTH = 320, HEIGHT = 120, TOP = 18, BOTTOM = 18;

export interface Point { label: string; value: number }

export function chartScale(values: number[]): { min: number; max: number } {
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  return min === max ? { min: 0, max: 1 } : { min, max };
}

function shape(tag: string, attributes: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Column from the zero line with only its far end rounded. */
function column(x: number, zero: number, y: number, width: number): string {
  const height = Math.abs(zero - y), r = Math.min(4, height, width / 2), dir = y < zero ? 1 : -1;
  return `M${x} ${zero}V${y + dir * r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + dir * r}V${zero}Z`;
}

export function barChart(points: Point[], title: string): HTMLElement {
  const figure = el('figure', undefined, 'chart') as HTMLElement;
  const caption = el('figcaption', title);
  const readout = el('output', undefined, 'chart-readout') as HTMLElement;
  const { min, max } = chartScale(points.map(p => p.value));
  const y = (value: number) => TOP + (max - value) / (max - min) * (HEIGHT - TOP - BOTTOM);
  const band = WIDTH / Math.max(1, points.length), width = Math.min(24, band - 6);
  const svg = shape('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'aria-hidden': 'true' });
  svg.append(shape('line', { x1: 0, x2: WIDTH, y1: y(0), y2: y(0), class: 'chart-zero' }));
  const last = points.length - 1;
  const show = (i: number) => {
    readout.textContent = points[i] ? `${points[i].label}: ${coins(points[i].value)}` : '';
    svg.querySelectorAll('.chart-bar').forEach((bar, k) => bar.classList.toggle('current', k === i));
  };
  points.forEach((point, i) => {
    const center = band * (i + 0.5), end = y(point.value);
    svg.append(
      shape('path', { d: column(center - width / 2, y(0), end, width), class: `chart-bar${point.value < 0 ? ' loss' : ''}` }),
      shape('text', { x: center, y: HEIGHT - 4, class: 'chart-tick' }, point.label.replace(/^Dia /, '')),
    );
    if (i === last) svg.append(shape('text', { x: center, y: point.value < 0 ? y(0) - 5 : end - 5, class: 'chart-value' }, coins(point.value).replace(' ◈', '')));
    // The whole band answers to pointer and touch, not only the column.
    const target = shape('rect', { x: band * i, y: 0, width: band, height: HEIGHT, class: 'chart-hit' });
    target.addEventListener('pointerenter', () => show(i));
    target.addEventListener('pointerdown', () => show(i));
    svg.append(target);
  });
  svg.addEventListener('pointerleave', () => show(last));
  const table = el('table'), body = el('tbody');
  for (const point of points) {
    const row = el('tr'), head = el('th', point.label) as HTMLTableCellElement;
    head.scope = 'row';
    row.append(head, el('td', coins(point.value)));
    body.append(row);
  }
  table.append(el('caption', title), body);
  const details = el('details');
  details.append(el('summary', 'Ver em tabela'), table);
  figure.append(caption, readout, svg, details);
  show(last);
  return figure;
}
