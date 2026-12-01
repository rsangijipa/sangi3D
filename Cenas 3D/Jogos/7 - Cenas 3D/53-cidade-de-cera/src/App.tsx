import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import {
  LayerKey,
  LightPresetId,
  QualityMode,
  ResolvedQuality,
  StructureId,
  STRUCTURES,
  ViewId,
  VIEWS,
} from './data/nestData';
import { NestSceneController, TelemetrySnapshot } from './scene/NestSceneController';
import { ControlDock } from './components/ControlDock';
import { InspectionCard } from './components/InspectionCard';
import { RealityModal } from './components/RealityModal';
import { ScaleBar } from './components/ScaleBar';

const INITIAL_LAYERS: Record<LayerKey, boolean> = {
  tronco: true,
  batume: true,
  involucro: true,
  favos: true,
  potes: true,
  tubo: true,
  abelhas: true,
};

const CONTROLES_STORAGE_KEY = 'cidade-de-cera:controles-recolhidos';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<NestSceneController | null>(null);

  const [loadStage, setLoadStage] = useState('Preparando cena 3D…');
  const [loadPct, setLoadPct] = useState(5);
  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [activeView, setActiveView] = useState<ViewId>('tronco');
  const [activeLight, setActiveLight] = useState<LightPresetId>('estudio');
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(INITIAL_LAYERS);

  const [selectedStructure, setSelectedStructure] = useState<StructureId | null>(null);
  const [isolated, setIsolated] = useState(false);

  const [paused, setPaused] = useState(false);
  const [slowMo, setSlowMo] = useState(false);
  const [beeActivity, setBeeActivity] = useState(0.65);
  const [insectFree, setInsectFree] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.45);

  const [qualityMode, setQualityMode] = useState<QualityMode>('auto');
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQuality>('media');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      : false,
  );

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem(CONTROLES_STORAGE_KEY);
    if (saved !== null) return saved === '1';
    return window.innerWidth < 768;
  });
  const [contemplateMode, setContemplateMode] = useState(false);
  const [realityOpen, setRealityOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [statusHint, setStatusHint] = useState<string | null>(
    'Toque em qualquer estrutura para inspecionar ou arraste para orbitar.',
  );

  // Initialize Three.js controller once inside dedicated isolated mountRef
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new NestSceneController(container, {
      onLoadProgress: (stage, pct) => {
        setLoadStage(stage);
        setLoadPct(pct);
      },
      onReady: (snap) => {
        setTelemetry(snap);
        setResolvedQuality(snap.resolvedQuality);
        setReady(true);
      },
      onSelectStructure: (id) => {
        setSelectedStructure(id);
        setIsolated(false);
        if (id) {
          const spec = STRUCTURES.find((s) => s.id === id);
          if (spec) setStatusHint(`${spec.name} · ${spec.statusLabel}`);
        }
      },
      onTelemetry: (snap) => {
        setTelemetry(snap);
        setResolvedQuality(snap.resolvedQuality);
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

    controllerRef.current = controller;
    controller.init();

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Auto-fade subtle initial hint after 7s
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      setStatusHint((cur) =>
        cur === 'Toque em qualquer estrutura para inspecionar ou arraste para orbitar.'
          ? null
          : cur,
      );
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [ready]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSelectView = useCallback((v: ViewId) => {
    setActiveView(v);
    controllerRef.current?.setView(v);
    const spec = VIEWS.find((item) => item.id === v);
    if (spec) setStatusHint(`${spec.label}: ${spec.description}`);
  }, []);

  const handleSelectLight = useCallback((l: LightPresetId) => {
    setActiveLight(l);
    controllerRef.current?.setLightPreset(l);
  }, []);

  const handleToggleLayer = useCallback((key: LayerKey) => {
    setLayers((prev) => {
      const nextVal = !prev[key];
      const next = { ...prev, [key]: nextVal };
      controllerRef.current?.setLayerVisibility(key, nextVal);
      if (key === 'abelhas' && nextVal) {
        setInsectFree(false);
        controllerRef.current?.setInsectFree(false);
      }
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    setPaused((p) => {
      const next = !p;
      controllerRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const handleToggleSlowMo = useCallback(() => {
    setSlowMo((s) => {
      const next = !s;
      controllerRef.current?.setTimeScale(next ? 0.25 : 1.0);
      return next;
    });
  }, []);

  const handleChangeBeeActivity = useCallback((val: number) => {
    setBeeActivity(val);
    controllerRef.current?.setBeeActivity(val);
  }, []);

  const handleToggleInsectFree = useCallback(() => {
    setInsectFree((prev) => {
      const next = !prev;
      controllerRef.current?.setInsectFree(next);
      setStatusHint(next ? 'Modo sem insetos ativado.' : 'Abelhas visíveis na cena.');
      return next;
    });
  }, []);

  const handleToggleAudio = useCallback(async () => {
    if (!controllerRef.current) return;
    const next = !audioEnabled;
    const result = await controllerRef.current.setAudioEnabled(next);
    setAudioEnabled(result);
  }, [audioEnabled]);

  const handleChangeAudioVolume = useCallback((v: number) => {
    setAudioVolume(v);
    controllerRef.current?.setAudioVolume(v);
  }, []);

  const handleChangeQuality = useCallback(async (q: QualityMode) => {
    setQualityMode(q);
    if (!controllerRef.current) return;
    const res = await controllerRef.current.setQualityMode(q);
    setResolvedQuality(res);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((r) => {
      const next = !r;
      controllerRef.current?.setReducedMotion(next);
      return next;
    });
  }, []);

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      try {
        window.localStorage.setItem(CONTROLES_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);

  const handleToggleContemplate = useCallback(() => {
    setContemplateMode((m) => !m);
  }, []);

  const handleReset = useCallback(() => {
    setActiveView('tronco');
    setActiveLight('estudio');
    setLayers(INITIAL_LAYERS);
    setSelectedStructure(null);
    setIsolated(false);
    setPaused(false);
    setSlowMo(false);
    setInsectFree(false);
    setBeeActivity(0.65);
    controllerRef.current?.setPaused(false);
    controllerRef.current?.setTimeScale(1.0);
    controllerRef.current?.setInsectFree(false);
    controllerRef.current?.setBeeActivity(0.65);
    controllerRef.current?.resetAll();
    setStatusHint('Cena reiniciada para o enquadramento inicial.');
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  }, []);

  const handleToggleIsolate = useCallback(() => {
    setIsolated((prev) => {
      const next = !prev;
      controllerRef.current?.setIsolated(next);
      return next;
    });
  }, []);

  const handleCloseInspection = useCallback(() => {
    setIsolated(false);
    controllerRef.current?.selectStructure(null);
  }, []);

  const handleSelectStructureFromList = useCallback((id: StructureId) => {
    setIsolated(false);
    controllerRef.current?.focusStructure(id);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === '1') handleSelectView('tronco');
      else if (e.key === '2') handleSelectView('entrada');
      else if (e.key === '3') handleSelectView('corte');
      else if (e.key === '4') handleSelectView('favos');
      else if (e.key === '5') handleSelectView('macro');
      else if (e.key === 'h' || e.key === 'H') handleToggleContemplate();
      else if (e.key === 'r' || e.key === 'R') handleReset();
      else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.key === 'Escape') {
        if (realityOpen) setRealityOpen(false);
        else if (selectedStructure) handleCloseInspection();
        else if (contemplateMode) setContemplateMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSelectView,
    handleToggleContemplate,
    handleReset,
    handleTogglePause,
    handleCloseInspection,
    realityOpen,
    selectedStructure,
    contemplateMode,
  ]);

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#121411]">
      {/* Dedicated WebGL canvas container (isolated from React HUD re-renders) */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        tabIndex={0}
        aria-label="Área interativa 3D. Use setas do teclado para orbitar, + e - para aproximar, teclas 1 a 5 para trocar vistas."
      />

      {/* Subtle status / feedback line below top bar */}
      {ready && !contemplateMode && statusHint && (
        <div
          className="fixed top-[66px] left-1/2 -translate-x-1/2 z-10 pointer-events-none px-3.5 py-1.5 rounded-lg border border-[#e7d4a8]/12 bg-[#121510]/85 text-xs text-[#dfd7c5] max-w-[92vw] text-center truncate"
          aria-live="polite"
        >
          {statusHint}
        </div>
      )}

      {/* Scale Bar + Selected Structure Card positioned cleanly at left without blocking center */}
      {ready && !contemplateMode && (
        <div
          className={`fixed left-3 sm:left-5 z-20 pointer-events-none flex flex-col gap-2.5 max-w-[calc(100vw-1.5rem)] sm:max-w-sm ${
            collapsed ? 'bottom-16 sm:bottom-16' : 'bottom-32 sm:bottom-24'
          }`}
        >
          <InspectionCard
            structureId={selectedStructure}
            isolated={isolated}
            onToggleIsolate={handleToggleIsolate}
            onClose={handleCloseInspection}
          />
          <ScaleBar
            pixelsPerCm={telemetry?.pixelsPerCm ?? 18}
            visible={ready}
          />
        </div>
      )}

      {/* Main controls & top header */}
      {ready && (
        <ControlDock
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          contemplateMode={contemplateMode}
          onToggleContemplate={handleToggleContemplate}
          activeView={activeView}
          onSelectView={handleSelectView}
          activeLight={activeLight}
          onSelectLight={handleSelectLight}
          layers={layers}
          onToggleLayer={handleToggleLayer}
          paused={paused}
          onTogglePause={handleTogglePause}
          slowMo={slowMo}
          onToggleSlowMo={handleToggleSlowMo}
          beeActivity={beeActivity}
          onChangeBeeActivity={handleChangeBeeActivity}
          insectFree={insectFree}
          onToggleInsectFree={handleToggleInsectFree}
          audioEnabled={audioEnabled}
          onToggleAudio={handleToggleAudio}
          audioVolume={audioVolume}
          onChangeAudioVolume={handleChangeAudioVolume}
          qualityMode={qualityMode}
          resolvedQuality={resolvedQuality}
          onChangeQuality={handleChangeQuality}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={handleToggleReducedMotion}
          selectedStructure={selectedStructure}
          onSelectStructureFromList={handleSelectStructureFromList}
          onReset={handleReset}
          onOpenReality={() => setRealityOpen(true)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* Reality / Scientific Honesty Dialog */}
      <RealityModal
        open={realityOpen}
        onClose={() => setRealityOpen(false)}
        telemetry={telemetry}
      />

      {/* Staged Loading Screen */}
      {!ready && !errorMsg && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center p-6 bg-[#121510] text-[#f4ecdc]"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-sm space-y-4">
            <div>
              <h1 className="font-display text-2xl font-semibold text-[#f8ecd2]">
                Cidade de Cera
              </h1>
              <p className="text-xs text-[#bdb5a2] mt-1">
                Ninho de <em>Tetragonisca angustula</em> (Jataí) · Estudo anatômico 3D
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#242820] overflow-hidden">
              <div
                className="h-full bg-[#e0a63b] transition-[width] duration-200"
                style={{ width: `${loadPct}%` }}
              />
            </div>
            <p className="text-xs text-[#d0c8b6]">{loadStage}</p>
          </div>
        </div>
      )}

      {/* WebGL Error or Context Lost Screen */}
      {(errorMsg || contextLost) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#121510]/96 text-[#f4ecdc]"
          role="alert"
        >
          <div className="w-full max-w-md rounded-xl border border-[#e7d4a8]/20 bg-[#181b15] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-6 h-6 text-[#e0a63b] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-[#f8ecd2]">
                  {contextLost ? 'Contexto gráfico interrompido' : 'Falha ao iniciar cena 3D'}
                </h2>
                <p className="text-sm text-[#cfc7b4] leading-relaxed">
                  {errorMsg ??
                    'O navegador liberou a memória de vídeo (WebGL). Você pode recarregar a página ou tentar em qualidade Baixa.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#e0a63b] text-[#141712] text-xs font-semibold hover:bg-[#eab653] inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#f0bc58]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Recarregar página</span>
              </button>
              {contextLost && (
                <button
                  type="button"
                  onClick={() => {
                    setContextLost(false);
                    handleChangeQuality('baixa');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-[#e7d4a8]/20 bg-[#23271e] text-[#f2e9d6] text-xs font-medium hover:bg-[#2d3327] focus-visible:outline-2 focus-visible:outline-[#f0bc58]"
                >
                  Tentar em qualidade Baixa
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
