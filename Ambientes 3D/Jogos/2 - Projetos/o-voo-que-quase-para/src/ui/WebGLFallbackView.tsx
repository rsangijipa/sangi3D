import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { HummingbirdSimulation, PERCH_POSITION } from '../simulation/flightSim';

interface WebGLFallbackViewProps {
  mode: 'error' | 'context-lost';
  message: string;
  onTryLowQuality: () => void;
  onReload: () => void;
}

/**
 * Functional 2D top-down schematic fallback when WebGL is unavailable or context is lost,
 * powered by the exact same deterministic HummingbirdSimulation.
 */
export const WebGLFallbackView: React.FC<WebGLFallbackViewProps> = ({
  mode,
  message,
  onTryLowQuality,
  onReload,
}) => {
  const [sim] = useState(() => new HummingbirdSimulation('primeira-rota', 4207));
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (mode !== 'error') return;
    let id = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      sim.advanceRealTime(dt);
      setTick((t) => (t + 1) % 10000);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [mode, sim]);

  const tel = sim.getTelemetry();
  const routes = sim.getRouteComparison();
  void tick;

  const mapX = (x: number) => 200 + x * 240;
  const mapY = (z: number) => 130 + z * 240;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#121613]/95 p-4">
      <div className="hud-surface w-full max-w-lg rounded-2xl p-5 text-[#f2ece0]">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <h2 className="font-display text-lg font-medium text-[#fbf6eb]">
              {mode === 'context-lost'
                ? 'Contexto gráfico WebGL interrompido'
                : 'Modo esquemático 2D ativo (WebGL indisponível)'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#cfc8b6]">{message}</p>
          </div>
        </div>

        {mode === 'error' && (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#0d110e] p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#c5beae]">
              <span>Varanda em planta (simulação ativa)</span>
              <span className="font-mono-tabular text-amber-200">{tel.stateLabel}</span>
            </div>
            <svg viewBox="0 0 400 240" className="h-48 w-full rounded-lg bg-[#161d17]">
              {/* Route polyline */}
              {routes.current.points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#63f0be"
                  strokeWidth="2"
                  strokeOpacity="0.7"
                  points={routes.current.points.map((p) => `${mapX(p.x)},${mapY(p.z)}`).join(' ')}
                />
              )}
              {/* Perch */}
              <circle cx={mapX(PERCH_POSITION.x)} cy={mapY(PERCH_POSITION.z)} r="6" fill="#8b6b43" />
              <text
                x={mapX(PERCH_POSITION.x)}
                y={mapY(PERCH_POSITION.z) + 18}
                textAnchor="middle"
                fill="#c7bfa9"
                fontSize="10"
              >
                Poleiro
              </text>
              {/* Feeders */}
              {sim.feeders.map((f) => (
                <g key={f.id}>
                  <circle
                    cx={mapX(f.position.x)}
                    cy={mapY(f.position.z)}
                    r="10"
                    fill={f.id === 'A' ? '#c92c3e' : f.id === 'B' ? '#d9871c' : '#4e5cd1'}
                  />
                  <text
                    x={mapX(f.position.x)}
                    y={mapY(f.position.z) + 4}
                    textAnchor="middle"
                    fill="#fff"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {f.id}
                  </text>
                </g>
              ))}
              {/* Bird */}
              <circle cx={mapX(tel.position.x)} cy={mapY(tel.position.z)} r="6" fill="#34d399" />
            </svg>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onTryLowQuality}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-[#18150f] hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-amber-200"
          >
            Tentar perfil Leve
          </button>
          <button
            type="button"
            onClick={onReload}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-[#f5efe2] hover:bg-white/16 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Recarregar
          </button>
        </div>
      </div>
    </div>
  );
};
