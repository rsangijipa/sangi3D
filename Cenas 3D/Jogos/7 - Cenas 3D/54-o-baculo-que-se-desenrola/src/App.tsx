import { useCallback, useEffect, useRef, useState } from 'react';
import { SceneHUD } from './components/SceneHUD';
import { ScientificModal } from './components/ScientificModal';
import { FernSceneController } from './scene/FernSceneController';
import type {
  CameraViewId,
  LightingPresetId,
  MoistureStateId,
  QualityPresetId,
  ResolvedQualityTier,
  StructureId,
} from './types/botany';

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<FernSceneController | null>(null);

  const [loadStage, setLoadStage] = useState('Iniciando cena botânica…');
  const [loadPct, setLoadPct] = useState(5);
  const [isReady, setIsReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Narrow viewports start with dock collapsed so protagonist occupies >= 60% height
  const [dockExpanded, setDockExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [contemplateMode, setContemplateMode] = useState(false);
  const [scientificOpen, setScientificOpen] = useState(false);

  const [activeView, setActiveView] = useState<CameraViewId>('barranco');
  const [development, setDevelopment] = useState(0.38);
  const [isPlaying, setIsPlaying] = useState(false);
  const [slowMotion, setSlowMotion] = useState(false);
  const [activeMoisture, setActiveMoisture] = useState<MoistureStateId>('umido');
  const [activeLight, setActiveLight] = useState<LightingPresetId>('manha');

  const [selectedStructure, setSelectedStructure] = useState<StructureId | null>(null);
  const [hoveredStructure, setHoveredStructure] = useState<StructureId | null>(null);
  const [isolatedStructure, setIsolatedStructure] = useState<StructureId | null>(null);

  const [qualityPreset, setQualityPreset] = useState<QualityPresetId>('auto');
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQualityTier>('media');

  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundVolume, setSoundVolume] = useState(0.35);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  // Sync reduced motion media query changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      controllerRef.current?.setReducedMotion(e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Mount Three.js scene once in isolated ref container
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    setIsReady(false);
    setErrorMsg(null);
    setContextLost(false);

    const ctrl = new FernSceneController(host, {
      onStageProgress: (stage, pct) => {
        setLoadStage(stage);
        setLoadPct(pct);
      },
      onReady: () => {
        ctrl.setQualityPreset(qualityPreset);
        setIsReady(true);
      },
      onDevelopmentChange: (val) => {
        setDevelopment(val);
        if (val >= 0.999) setIsPlaying(false);
      },
      onStructureSelect: (id) => {
        setSelectedStructure(id);
      },
      onStructureHover: (id) => {
        setHoveredStructure(id);
      },
      onQualityResolved: (tier) => {
        setResolvedQuality(tier);
      },
      onContextLost: () => {
        setContextLost(true);
      },
      onContextRestored: () => {
        setContextLost(false);
      },
      onError: (msg) => {
        setErrorMsg(msg);
      },
    });

    ctrl.setReducedMotion(reducedMotion);
    controllerRef.current = ctrl;

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadNonce]);

  const handleSelectView = useCallback((view: CameraViewId) => {
    setActiveView(view);
    controllerRef.current?.setView(view);
  }, []);

  const handleReset = useCallback(() => {
    setActiveView('barranco');
    setDevelopment(0.38);
    setIsPlaying(false);
    setSlowMotion(false);
    setActiveMoisture('umido');
    setActiveLight('manha');
    setSelectedStructure(null);
    setIsolatedStructure(null);
    controllerRef.current?.resetScene();
  }, []);

  const handleDevelopmentChange = useCallback((val: number) => {
    setDevelopment(val);
    setIsPlaying(false);
    controllerRef.current?.setPlaying(false);
    controllerRef.current?.setDevelopment(val);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      controllerRef.current?.setPlaying(next);
      return next;
    });
  }, []);

  const handleToggleSlowMotion = useCallback(() => {
    setSlowMotion((prev) => {
      const next = !prev;
      controllerRef.current?.setSlowMotion(next);
      return next;
    });
  }, []);

  const handleSelectMoisture = useCallback((m: MoistureStateId) => {
    setActiveMoisture(m);
    controllerRef.current?.setMoisture(m);
  }, []);

  const handleSelectLight = useCallback((l: LightingPresetId) => {
    setActiveLight(l);
    controllerRef.current?.setLightingPreset(l);
  }, []);

  const handleToggleIsolate = useCallback((id: StructureId) => {
    setIsolatedStructure((prev) => {
      const next = prev === id ? null : id;
      controllerRef.current?.setIsolatedStructure(next);
      return next;
    });
  }, []);

  const handleFocusStructure = useCallback((id: StructureId) => {
    controllerRef.current?.focusStructure(id);
  }, []);

  const handleSelectQuality = useCallback((q: QualityPresetId) => {
    setQualityPreset(q);
    controllerRef.current?.setQualityPreset(q);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      controllerRef.current?.setAudioEnabled(next);
      return next;
    });
  }, []);

  const handleSoundVolume = useCallback((v: number) => {
    setSoundVolume(v);
    controllerRef.current?.setAudioVolume(v);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      controllerRef.current?.setReducedMotion(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setContemplateMode((p) => !p);
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.code === 'Space' && !scientificOpen) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === '1') {
        handleSelectView('barranco');
      } else if (e.key === '2') {
        handleSelectView('fronde');
      } else if (e.key === '3') {
        handleSelectView('macro');
      } else if (e.key === '4') {
        handleSelectView('verso');
      } else if (e.key === 'Escape') {
        if (scientificOpen) setScientificOpen(false);
        else if (contemplateMode) setContemplateMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scientificOpen, contemplateMode, handleReset, handleTogglePlay, handleSelectView]);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0d110e]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasHostRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Cena 3D interativa: O Báculo que se Desenrola"
      />

      {/* Interactive HUD */}
      {isReady && !contextLost && !errorMsg && (
        <SceneHUD
          contemplateMode={contemplateMode}
          onToggleContemplate={() => setContemplateMode((p) => !p)}
          dockExpanded={dockExpanded}
          onToggleDock={() => setDockExpanded((p) => !p)}
          activeView={activeView}
          onSelectView={handleSelectView}
          onReset={handleReset}
          development={development}
          onDevelopmentChange={handleDevelopmentChange}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          slowMotion={slowMotion}
          onToggleSlowMotion={handleToggleSlowMotion}
          activeMoisture={activeMoisture}
          onSelectMoisture={handleSelectMoisture}
          activeLight={activeLight}
          onSelectLight={handleSelectLight}
          selectedStructure={selectedStructure}
          hoveredStructure={hoveredStructure}
          isolatedStructure={isolatedStructure}
          onSelectStructure={setSelectedStructure}
          onToggleIsolate={handleToggleIsolate}
          onFocusStructure={handleFocusStructure}
          qualityPreset={qualityPreset}
          resolvedQuality={resolvedQuality}
          onSelectQuality={handleSelectQuality}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          soundVolume={soundVolume}
          onSoundVolumeChange={handleSoundVolume}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={handleToggleReducedMotion}
          onOpenScientific={() => setScientificOpen(true)}
        />
      )}

      {/* Scientific Honesty Modal */}
      <ScientificModal open={scientificOpen} onClose={() => setScientificOpen(false)} />

      {/* Multi-Stage Loading Screen */}
      {!isReady && !errorMsg && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0d110e] px-6 text-center"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-sm space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#f3f6ef]">
              O Báculo que se Desenrola
            </h1>
            <p className="text-sm text-[#b9c6b6]">{loadStage}</p>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#8ec164] transition-all duration-200"
                style={{ width: `${loadPct}%` }}
              />
            </div>
            <p className="text-xs font-mono-tabular text-[#8ca089]">{loadPct}%</p>
          </div>
        </div>
      )}

      {/* WebGL Context Loss or Error Screen */}
      {(contextLost || errorMsg) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d110e]/95 px-6"
          role="alert"
        >
          <div className="w-full max-w-md rounded-xl bg-[#141b15] border border-white/15 p-6 text-center space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#f3f6ef]">
              {contextLost ? 'Contexto gráfico interrompido' : 'Não foi possível iniciar a cena 3D'}
            </h2>
            <p className="text-sm text-[#c4d0c1] leading-relaxed">
              {contextLost
                ? 'O navegador suspendeu a aceleração gráfica WebGL. Você pode recarregar a cena ou reduzir a qualidade.'
                : errorMsg}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="min-h-[44px] px-5 rounded-lg bg-[#8ec164] text-[#0d120e] text-sm font-medium hover:bg-[#a4cf7c] transition-colors"
              >
                Recarregar cena
              </button>
              <button
                type="button"
                onClick={() => {
                  setQualityPreset('baixa');
                  setReloadNonce((n) => n + 1);
                }}
                className="min-h-[44px] px-4 rounded-lg bg-white/10 text-[#eef2ec] text-sm font-medium border border-white/15 hover:bg-white/15 transition-colors"
              >
                Tentar em qualidade Baixa
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
