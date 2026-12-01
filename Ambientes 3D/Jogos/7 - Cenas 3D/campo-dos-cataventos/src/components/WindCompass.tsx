import React, { useRef } from 'react';
import { Wind } from 'lucide-react';
import { WindState } from '../types/meadow';

interface WindCompassProps {
  wind: WindState;
  onChangeWind: (patch: Partial<WindState>) => void;
  onTriggerGust: () => void;
}

function directionToCardinal(rad: number): string {
  // 0 rad = +X (Leste), PI/2 = +Z (Sul), PI = -X (Oeste), -PI/2 = -Z (Norte)
  const deg = ((rad * 180) / Math.PI + 360) % 360;
  const labels = ['Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste', 'Norte', 'Nordeste'];
  return labels[Math.round(deg / 45) % 8];
}

function speedToLabel(speed: number): string {
  if (speed < 1.0) return 'Calmaria';
  if (speed < 4.5) return 'Brisa leve';
  if (speed < 9.5) return 'Brisa fresca';
  if (speed < 14.0) return 'Vento alegre';
  return 'Ventania';
}

export const WindCompass: React.FC<WindCompassProps> = ({
  wind,
  onChangeWind,
  onTriggerGust,
}) => {
  const dialRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateAngleFromPointer = (clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(clientY - cy, clientX - cx);
    onChangeWind({ direction: angle });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    updateAngleFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateAngleFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const arrowDeg = (wind.direction * 180) / Math.PI;

  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 px-4 py-3 bg-[#fbf9f4]/95 border border-[#1f2e24]/14 rounded-2xl shadow-lg max-w-[94vw]">
      {/* Interactive 360° Wind Compass Dial */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          ref={dialRef}
          role="slider"
          tabIndex={0}
          aria-label="Direção do vento"
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(((arrowDeg + 360) % 360))}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              onChangeWind({ direction: wind.direction + Math.PI / 8 });
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              onChangeWind({ direction: wind.direction - Math.PI / 8 });
            }
          }}
          className="relative w-16 h-16 rounded-full bg-[#eef3e8] border-2 border-[#2d6a4f]/30 flex items-center justify-center cursor-pointer touch-none shrink-0"
          title="Gire para escolher a direção do vento"
        >
          <span className="absolute top-0.5 text-[9px] font-semibold text-[#3c5443]">N</span>
          <span className="absolute bottom-0.5 text-[9px] font-semibold text-[#3c5443]">S</span>
          <span className="absolute left-1.5 text-[9px] font-semibold text-[#3c5443]">O</span>
          <span className="absolute right-1.5 text-[9px] font-semibold text-[#3c5443]">L</span>

          <div
            className="w-11 h-11 flex items-center justify-center pointer-events-none"
            style={{ transform: `rotate(${arrowDeg}deg)` }}
          >
            <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
              <line
                x1="8"
                y1="20"
                x2="29"
                y2="20"
                stroke="#2d6a4f"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <polygon points="34,20 24,13.5 26.5,20 24,26.5" fill="#d96b43" />
              <circle cx="9" cy="20" r="2.8" fill="#2d6a4f" />
            </svg>
          </div>
        </div>

        <div className="min-w-[82px]">
          <div className="text-xs font-medium text-[#526557]">Direção</div>
          <div className="text-sm font-semibold text-[#1b2920] whitespace-nowrap">
            {directionToCardinal(wind.direction)}
          </div>
        </div>
      </div>

      <div className="hidden sm:block w-px h-10 bg-[#1f2e24]/12 shrink-0" />

      {/* Wind Speed Slider */}
      <div className="flex-1 min-w-[165px]">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-medium text-[#526557]">Força do vento</span>
          <span className="text-xs font-semibold text-[#1b2920] tabular-nums whitespace-nowrap">
            {speedToLabel(wind.speed)} · {Math.round(wind.speed * 3.6)} km/h
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={17}
          step={0.2}
          value={wind.speed}
          aria-label="Intensidade do vento"
          onChange={(e) => onChangeWind({ speed: Number(e.target.value) })}
          className="meadow-range w-full"
        />
      </div>

      {/* Tactile Gust Impulse Button */}
      <button
        type="button"
        onClick={onTriggerGust}
        className="flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#2d6a4f] text-[#fbf9f4] text-sm font-semibold hover:bg-[#245640] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
      >
        <Wind className="w-4 h-4" />
        <span>Rajada</span>
      </button>
    </div>
  );
};
