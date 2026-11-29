import { useEffect, useRef } from 'react';
import type { SoundEngine } from '../audio/soundEngine';
import { MATERIAL_SPECS } from '../config/materialsConfig';
import type { MaterialId } from '../types/experience';

interface SpectrumCanvasProps {
  soundEngine: SoundEngine;
  selectedMaterial: MaterialId;
  tension: number;
  lastPeakHz: number;
  muted: boolean;
}

export function SpectrumCanvas({
  soundEngine,
  selectedMaterial,
  tension,
  lastPeakHz,
  muted,
}: SpectrumCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fft = new Uint8Array(128);
    let rafId = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(244, 239, 234, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const y = (h / 4) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Modal reference markers for active material scaled by tension
      const spec = MATERIAL_SPECS[selectedMaterial];
      spec.modalFrequenciesHz.forEach((hz, idx) => {
        const scaled = hz * tension;
        const normX = Math.min(1, Math.log2(Math.max(60, scaled) / 60) / 7);
        const x = normX * w;
        ctx.strokeStyle = 'rgba(212, 155, 84, 0.28)';
        ctx.beginPath();
        ctx.moveTo(x, 4);
        ctx.lineTo(x, h - 4);
        ctx.stroke();

        if (idx === 0) {
          ctx.fillStyle = 'rgba(212, 155, 84, 0.85)';
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.fillText(`${Math.round(scaled)} Hz`, Math.min(w - 46, x + 4), 12);
        }
      });

      // Live FFT bars
      soundEngine.getSpectrumBytes(fft);
      const bars = 40;
      const gap = 2;
      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i++) {
        const binIdx = Math.min(fft.length - 1, Math.floor(Math.pow(i / bars, 1.35) * 64));
        const val = muted ? 0 : fft[binIdx] / 255;
        const barH = Math.max(2, val * (h - 14));
        const x = i * (barW + gap);
        const y = h - barH;
        ctx.fillStyle = val > 0.45 ? '#d49b54' : 'rgba(244, 239, 234, 0.52)';
        ctx.fillRect(x, y, barW, barH);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [soundEngine, selectedMaterial, tension, muted]);

  return (
    <div className="rounded-lg border border-white/10 bg-[#110f0d] p-2.5">
      <div className="mb-1.5 flex items-center justify-between text-xs text-[#b8afa6]">
        <span>Espectro acústico</span>
        <span className="font-mono-tabular text-[#f4efea]">
          {muted ? 'Silenciado' : lastPeakHz > 0 ? `Pico ${lastPeakHz} Hz` : 'Pronto'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={280}
        height={76}
        className="h-[76px] w-full rounded"
        aria-label="Espectro visual de frequências em tempo real"
      />
    </div>
  );
}
