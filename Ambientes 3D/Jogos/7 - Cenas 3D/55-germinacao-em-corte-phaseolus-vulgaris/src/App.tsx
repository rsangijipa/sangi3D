/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { ControlOverlay } from './components/ControlOverlay';
import { ScienceModal } from './components/ScienceModal';
import { ProceduralAudio } from './scene/audio';
import { GerminationEngine } from './scene/GerminationEngine';
import {
  CameraViewId,
  EngineDiagnostics,
  SimulationParams,
  STRUCTURES,
  StructureId,
} from './types/botany';

const STRUCTURE_KEYS: StructureId[] = Object.keys(STRUCTURES) as StructureId[];

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GerminationEngine | null>(null);
  const audioRef = useRef<ProceduralAudio | null>(null);

  const [params, setParams] = useState<SimulationParams>(() => ({
    day: 4.0, // Opens directly on an expressive silhouette (alça + radícula + pelos!)
    playing: false,
    speedMultiplier: 1,
    vesselTiltDeg: 0,
    moisture: 0.72,
    lightIntensity: 0.82,
    lightingPreset: 'manha',
    quality: 'auto',
    reducedMotion: detectReducedMotion(),
    selectedStructure: null,
    isolateSelected: false,
  }));

  const [activeView, setActiveView] = useState<CameraViewId>('bancada');
  const [hoveredStructure, setHoveredStructure] = useState<StructureId | null>(null);
  const [contemplarMode, setContemplarMode] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [scienceOpen, setScienceOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.35);
  const [diagnostics, setDiagnostics] = useState<EngineDiagnostics | null>(null);

  // Loading & WebGL recovery state
  const [loadingPct, setLoadingPct] = useState(5);
  const [loadingStage, setLoadingStage] = useState('Iniciando cena WebGL…');
  const [isReady, setIsReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const paramsRef = useRef(params);
  paramsRef.current = params;

  const updateParams = useCallback((patch: Partial<SimulationParams>) => {
    setParams((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.updateParams(next);
      return next;
    });
  }, []);

  // Initialize Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    audioRef.current = new ProceduralAudio();

    let engine: GerminationEngine;
    try {
      engine = new GerminationEngine(container, paramsRef.current, {
        onStageProgress: (label, pct) => {
          setLoadingStage(label);
          setLoadingPct(pct);
        },
        onReady: () => {
          setIsReady(true);
        },
        onDayUpdate: (day) => {
          setParams((prev) => ({
            ...prev,
            day,
            playing: day >= 12 ? false : prev.playing,
          }));
        },
        onStructureSelect: (id) => {
          audioRef.current?.playWoodTap(id ? 520 : 340);
          setParams((prev) => {
            const nextSel = prev.selectedStructure === id ? null : id;
            const next: SimulationParams = {
              ...prev,
              selectedStructure: nextSel,
              isolateSelected: nextSel ? prev.isolateSelected : false,
            };
            engineRef.current?.updateParams(next);
            return next;
          });
        },
        onStructureHover: (id) => {
          setHoveredStructure(id);
        },
        onDiagnostics: (diag) => {
          setDiagnostics(diag);
        },
        onContextLost: () => {
          setContextLost(true);
        },
        onContextRestored: () => {
          setContextLost(false);
        },
      });

      engineRef.current = engine;
      void engine.initialize().catch((err) => {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Não foi possível inicializar o contexto WebGL.',
        );
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Seu navegador ou dispositivo não suporta WebGL neste momento.',
      );
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  const handleSelectView = useCallback((view: CameraViewId) => {
    setActiveView(view);
    engineRef.current?.setCameraView(view);
    audioRef.current?.playWoodTap(440);
  }, []);

  const handleReset = useCallback(() => {
    setActiveView('bancada');
    setParams((prev) => ({
      ...prev,
      day: 0,
      playing: false,
      vesselTiltDeg: 0,
      selectedStructure: null,
      isolateSelected: false,
    }));
    engineRef.current?.resetSimulation();
    audioRef.current?.playWoodTap(360);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      if (next) audioRef.current?.setVolume(audioVolume);
      return next;
    });
  }, [audioVolume]);

  const handleAudioVolume = useCallback((vol: number) => {
    setAudioVolume(vol);
    audioRef.current?.setVolume(vol);
  }, []);

  // Keyboard accessibility & shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'Escape') {
        if (scienceOpen) {
          setScienceOpen(false);
        } else if (paramsRef.current.selectedStructure) {
          updateParams({ selectedStructure: null, isolateSelected: false });
        }
        return;
      }

      if (scienceOpen) return;

      const lower = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        updateParams({ playing: !paramsRef.current.playing });
      } else if (lower === 'h') {
        setContemplarMode((p) => !p);
      } else if (lower === 'q') {
        handleSelectView('bancada');
      } else if (lower === 'w') {
        handleSelectView('corte');
      } else if (lower === 'e') {
        handleSelectView('macro_raiz');
      } else if (lower === 'r') {
        handleSelectView('brotacao');
      } else if (e.key === 'ArrowLeft') {
        engineRef.current?.nudgeCamera(-1, 0);
      } else if (e.key === 'ArrowRight') {
        engineRef.current?.nudgeCamera(1, 0);
      } else if (e.key === 'ArrowUp') {
        engineRef.current?.nudgeCamera(0, -1);
      } else if (e.key === 'ArrowDown') {
        engineRef.current?.nudgeCamera(0, 1);
      } else if (/^[1-8]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        const id = STRUCTURE_KEYS[idx];
        if (id) {
          const same = paramsRef.current.selectedStructure === id;
          updateParams({
            selectedStructure: same ? null : id,
            isolateSelected: same ? false : paramsRef.current.isolateSelected,
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectView, scienceOpen, updateParams]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#121512]">
      {/* Isolated WebGL canvas mount */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full"
        aria-label="Cena 3D interativa da germinação do feijão em corte"
      />

      {/* Interactive HUD */}
      {isReady && !errorMsg && !contextLost && (
        <ControlOverlay
          params={params}
          activeView={activeView}
          hoveredStructure={hoveredStructure}
          contemplarMode={contemplarMode}
          dockCollapsed={dockCollapsed}
          audioEnabled={audioEnabled}
          audioVolume={audioVolume}
          onToggleContemplar={() => setContemplarMode((p) => !p)}
          onToggleDock={() => setDockCollapsed((p) => !p)}
          onSelectView={handleSelectView}
          onReset={handleReset}
          onOpenScience={() => setScienceOpen(true)}
          onUpdateParams={updateParams}
          onToggleAudio={handleToggleAudio}
          onAudioVolumeChange={handleAudioVolume}
        />
      )}

      {/* Scientific Transparency Modal */}
      <ScienceModal
        open={scienceOpen}
        onClose={() => setScienceOpen(false)}
        diagnostics={diagnostics}
      />

      {/* Staged Loading Screen */}
      {!isReady && !errorMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#121512] p-6"
        >
          <div className="w-full max-w-sm rounded-xl border border-stone-800 bg-[#171b16] p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-stone-50">
                Germinação em Corte
              </h2>
              <p className="text-xs text-stone-400 italic mt-0.5">
                Phaseolus vulgaris · Modelo procedural offline
              </p>
            </div>
            <div className="space-y-2">
              <div className="h-1.5 w-full rounded-full bg-stone-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${loadingPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-stone-300 font-mono tabular-nums">
                <span>{loadingStage}</span>
                <span>{loadingPct}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WebGL Error or Context Loss Screen */}
      {(errorMsg || contextLost) && (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121512]/95 p-6"
        >
          <div className="w-full max-w-md rounded-xl border border-rose-500/40 bg-[#1a1817] p-6 space-y-4 text-stone-100">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-stone-50">
                  {contextLost
                    ? 'Contexto gráfico WebGL interrompido'
                    : 'Não foi possível iniciar a cena 3D'}
                </h2>
                <p className="text-xs text-stone-300 mt-1.5 leading-relaxed">
                  {contextLost
                    ? 'A GPU reiniciou ou liberou o contexto gráfico. Recarregue para reconstruir o recipiente e o corte de solo.'
                    : errorMsg}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full rounded-lg bg-amber-400 text-stone-950 text-xs font-semibold hover:bg-amber-300 inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar aplicação
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
