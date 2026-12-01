import type { PhysarumNetwork } from '../sim/network';
import { PLATE } from '../sim/network';

export interface MapCamera {
  x: number;
  z: number;
  angle: number;
}

/**
 * Mapa de rede: vista superior esquemática com os vasos desenhados por fluxo,
 * junções por junção e as fontes de alimento destacadas.
 */
export class NetworkMap {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private padding = 12;

  constructor(width = 260, height = 178) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width * 2;
    this.canvas.height = height * 2;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(2, 2);
  }

  private project(x: number, z: number): [number, number] {
    const w = this.canvas.width / 2;
    const h = this.canvas.height / 2;
    const px = this.padding + ((x + PLATE.halfX) / (PLATE.halfX * 2)) * (w - this.padding * 2);
    const py = this.padding + ((z + PLATE.halfZ) / (PLATE.halfZ * 2)) * (h - this.padding * 2);
    return [px, py];
  }

  draw(network: PhysarumNetwork, time: number, showFlow: boolean, camera: MapCamera): void {
    const ctx = this.ctx;
    const w = this.canvas.width / 2;
    const h = this.canvas.height / 2;
    ctx.clearRect(0, 0, w, h);

    // contorno da placa
    const [x0, y0] = this.project(-PLATE.halfX, -PLATE.halfZ);
    const [x1, y1] = this.project(PLATE.halfX, PLATE.halfZ);
    ctx.fillStyle = 'rgba(120, 148, 118, 0.05)';
    ctx.strokeStyle = 'rgba(168, 196, 164, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 6);
    ctx.fill();
    ctx.stroke();

    // vasos
    for (const edge of network.edges) {
      if (edge.radius <= 0.0009) continue;
      const [ax, ay] = this.project(edge.startX, edge.startZ);
      const [bx, by] = this.project(edge.endX, edge.endZ);
      const strength = Math.min(1, Math.abs(edge.flux) / 0.3);
      ctx.strokeStyle = `rgba(${Math.round(190 + strength * 60)}, ${Math.round(140 + strength * 70)}, ${Math.round(50 + strength * 40)}, ${0.22 + strength * 0.72})`;
      ctx.lineWidth = Math.max(0.7, edge.radius * 190);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      if (showFlow && Math.abs(edge.flux) > 0.02) {
        const dir = edge.flowDir >= 0 ? 1 : -1;
        const dx = (bx - ax) * dir;
        const dy = (by - ay) * dir;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const phase = (time * 0.35) % 1;
        const px = ax + dx * phase;
        const py = ay + dy * phase;
        ctx.fillStyle = `rgba(255, 226, 160, ${0.25 + strength * 0.55})`;
        ctx.beginPath();
        ctx.moveTo(px + ux * 3.4, py + uy * 3.4);
        ctx.lineTo(px - ux * 2 + uy * 2.2, py - uy * 2 - ux * 2.2);
        ctx.lineTo(px - ux * 2 - uy * 2.2, py - uy * 2 + ux * 2.2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // junções
    for (const node of network.nodes) {
      if (!node.alive || node.food) continue;
      const [px, py] = this.project(node.x, node.z);
      ctx.fillStyle = `rgba(226, 190, 104, ${0.3 + node.p * 0.6})`;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.9, node.radius * 120), 0, Math.PI * 2);
      ctx.fill();
    }

    // fontes de alimento
    for (const food of network.foods) {
      const [px, py] = this.project(food.x, food.z);
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.6 + food.seed * 6.28);
      ctx.strokeStyle = `rgba(255, 214, 150, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 3.4 + pulse * 1.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 236, 198, 0.92)';
      ctx.beginPath();
      ctx.arc(px, py, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // posição da câmera
    const [cx, cy] = this.project(camera.x, camera.z);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(camera.angle);
    ctx.fillStyle = 'rgba(150, 200, 255, 0.75)';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.4, 4);
    ctx.lineTo(-3.4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
