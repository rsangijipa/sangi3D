import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Weight,
  X,
} from 'lucide-react';
import {
  BOTANICAL_STRUCTURES,
  FLOWER_STAGES,
  getFlowerStageInfo,
  LIGHT_PRESETS,
  LightPresetId,
  QualitySetting,
  QualityTier,
  StructureId,
  THREE_VERSION_PINNED,
  VIEW_PRESETS,
  ViewId,
} from './data/botanicalData';
import { BotanicalAudioEngine } from './scene/audio';
import { EngineTelemetry, WaterLilyEngine } from './scene/WaterLilyEngine';
import { ScientificDrawer } from './components/ScientificDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WaterLilyEngine | null>(null);
  const audioRef = useRef<BotanicalAudioEngine | null>(null);

  const [engineEpoch, setEngineEpoch] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStage, setLoadingStage] = useState('Iniciando cena botânica…');
  const [ready, setReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [activeView, setActiveView] = useState<ViewId>('lagoa');
  const [activeLight, setActiveLight] = useState<LightPresetId>('estudio');
  const [cycleT, setCycleT] = useState(0.26);
  const [cyclePlaying, setCyclePlaying] = useState(false);
  const [slowMotion, setSlowMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const [loadActive, setLoadActive] = useState(false);

  const [selectedStructure, setSelectedStructure] = useState<StructureId | null>(null);
  const [isolatedStructure, setIsolatedStructure] = useState<StructureId | null>(null);
  const [hoveredStructure, setHoveredStructure] = useState<StructureId | null>(null);

  const [qualitySetting, setQualitySetting] = useState<QualitySetting>('auto');
  const [detectedTier, setDetectedTier] = useState<QualityTier>('media');
  const [gpuString, setGpuString] = useState('WebGL2');
  const [telemetry, setTelemetry] = useState<EngineTelemetry | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(0.35);

  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (window.innerWidth < 768) return true;
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [contemplateMode, setContemplateMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'ciclo' | 'luz' | 'anatomia'>('ciclo');
  const [scienceOpen, setScienceOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const selectedInfo = useMemo(
    () => BOTANICAL_STRUCTURES.find((s) => s.id === selectedStructure) ?? null,
    [selectedStructure]
  );

  const hoveredInfo = useMemo(
    () => BOTANICAL_STRUCTURES.find((s) => s.id === hoveredStructure) ?? null,
    [hoveredStructure]
  );

  const flowerStage = useMemo(() => getFlowerStageInfo(cycleT), [cycleT]);

  // Initialize WebGL Engine inside stable isolated ref container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setReady(false);
    setErrorMsg(null);
    setContextLost(false);
    setLoadingProgress(0.05);

    const audio = new BotanicalAudioEngine();
    audio.setMuted(muted);
    audio.setVolume(volume);
    audioRef.current = audio;

    const engine = new WaterLilyEngine(container, audio, {
      onLoadingProgress: (p, label) => {
        setLoadingProgress(p);
        setLoadingStage(label);
      },
      onReady: () => {
        setReady(true);
      },
      onError: (msg) => {
        setErrorMsg(msg);
      },
      onContextLost: () => {
        setContextLost(true);
      },
      onContextRestored: () => {
        setContextLost(false);
      },
      onStructureSelect: (id) => {
        setSelectedStructure(id);
        if (!id) setIsolatedStructure(null);
      },
      onHoverStructure: (id) => {
        setHoveredStructure(id);
      },
      onTelemetry: (stats) => {
        setTelemetry(stats);
      },
    });

    const detected = engine.getDetectedQuality();
    setDetectedTier(detected.tier);
    setGpuString(detected.gpuString);
    engineRef.current = engine;
    void engine.init();

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, [engineEpoch]);

  // Sync cycle animation
  useEffect(() => {
    if (!cyclePlaying || paused) return;
    let raf = 0;
    let prev = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const rate = slowMotion ? 0.022 : 0.075;
      setCycleT((curr) => {
        const next = (curr + dt * rate) % 1.0;
        engineRef.current?.setFlowerCycleT(next);
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cyclePlaying, paused, slowMotion]);

  // Persist dock collapsed state on desktop
  const toggleDockCollapsed = useCallback(() => {
    setDockCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleSelectView = useCallback((viewId: ViewId) => {
    setActiveView(viewId);
    engineRef.current?.applyView(viewId);
  }, []);

  const handleResetAll = useCallback(() => {
    setActiveView('lagoa');
    setActiveLight('estudio');
    setCycleT(0.26);
    setCyclePlaying(false);
    setSlowMotion(false);
    setPaused(false);
    setLoadActive(false);
    setSelectedStructure(null);
    setIsolatedStructure(null);

    const eng = engineRef.current;
    if (eng) {
      eng.setPaused(false);
      eng.setLightPreset('estudio');
      eng.setFlowerCycleT(0.26);
      eng.setLoadActive(false);
      eng.setIsolatedStructure(null);
      eng.applyView('lagoa');
    }
  }, []);

  const handleSelectStructure = useCallback((id: StructureId) => {
    setSelectedStructure(id);
    const info = BOTANICAL_STRUCTURES.find((s) => s.id === id);
    if (info && engineRef.current) {
      if (id === 'carga') {
        setLoadActive(true);
        engineRef.current.setLoadActive(true);
      }
      engineRef.current.focusCoordinates(info.focusCamera, info.focusTarget);
    }
  }, []);

  const handleToggleIsolate = useCallback(
    (id: StructureId) => {
      setIsolatedStructure((curr) => {
        const next = curr === id ? null : id;
        const info = BOTANICAL_STRUCTURES.find((s) => s.id === id);
        engineRef.current?.setIsolatedStructure(next, info?.focusTarget);
        return next;
      });
    },
    []
  );

  // Keyboard shortcuts & camera accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'Escape') {
        if (scienceOpen) setScienceOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (contemplateMode) setContemplateMode(false);
        else if (isolatedStructure || selectedStructure) {
          setIsolatedStructure(null);
          setSelectedStructure(null);
          engineRef.current?.setIsolatedStructure(null);
        }
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        setContemplateMode((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetAll();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => {
          const next = !p;
          engineRef.current?.setPaused(next);
          return next;
        });
      } else if (e.key === '1') handleSelectView('lagoa');
      else if (e.key === '2') handleSelectView('linha_agua');
      else if (e.key === '3') handleSelectView('por_baixo');
      else if (e.key === '4') handleSelectView('macro');
      else if (e.key === '5') handleSelectView('anatomia');
      else if (e.key === 'ArrowLeft') engineRef.current?.nudgeCamera(0.12, 0, 1.0);
      else if (e.key === 'ArrowRight') engineRef.current?.nudgeCamera(-0.12, 0, 1.0);
      else if (e.key === 'ArrowUp') engineRef.current?.nudgeCamera(0, -0.09, 1.0);
      else if (e.key === 'ArrowDown') engineRef.current?.nudgeCamera(0, 0.09, 1.0);
      else if (e.key === '+' || e.key === '=') engineRef.current?.nudgeCamera(0, 0, 0.88);
      else if (e.key === '-') engineRef.current?.nudgeCamera(0, 0, 1.14);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    scienceOpen,
    settingsOpen,
    contemplateMode,
    isolatedStructure,
    selectedStructure,
    handleResetAll,
    handleSelectView,
  ]);

  const handleLightChange = (presetId: LightPresetId) => {
    setActiveLight(presetId);
    engineRef.current?.setLightPreset(presetId);
  };

  const handleCycleChange = (t: number) => {
    setCycleT(t);
    engineRef.current?.setFlowerCycleT(t);
  };

  const handleToggleLoad = () => {
    setLoadActive((prev) => {
      const next = !prev;
      engineRef.current?.setLoadActive(next);
      return next;
    });
  };

  const handleMutedChange = (nextMuted: boolean) => {
    setMuted(nextMuted);
    audioRef.current?.setMuted(nextMuted);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    audioRef.current?.setVolume(nextVol);
  };

  const handleQualityChange = (q: QualitySetting) => {
    setQualitySetting(q);
    engineRef.current?.setQualitySetting(q);
  };

  const handleReducedMotionChange = (val: boolean) => {
    setReducedMotion(val);
    engineRef.current?.setReducedMotion(val);
  };

  const currentViewMeta = VIEW_PRESETS.find((v) => v.id === activeView);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#070e0b] text-[#f3efe6]">
      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Cena 3D interativa da Victoria amazonica"
      />

      {/* Loading overlay */}
      {!ready && !errorMsg && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#070e0b] px-6 text-center">
          <p className="text-xs tracking-widest text-[#e0b36a]">Victoria amazonica</p>
          <h1 className="font-editorial mt-2 text-3xl font-semibold text-[#f7f4ec] sm:text-4xl">
            Vitória-Régia: a Face Oculta
          </h1>
          <p className="mt-4 text-sm text-[#c2ccc5]" aria-live="polite">
            {loadingStage}
          </p>
          <div className="mt-4 h-1.5 w-64 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-[#e0b36a] transition-all duration-200"
              style={{ width: `${Math.round(loadingProgress * 100)}%` }}
            />
          </div>
          <p className="font-tabular mt-2 text-xs text-[#8f9c94]">
            {Math.round(loadingProgress * 100)}% · Three.js {THREE_VERSION_PINNED}
          </p>
        </div>
      )}

      {/* Error or WebGL Context Lost overlay */}
      {(errorMsg || contextLost) && (
        <div
          className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#070e0b]/95 px-6 text-center"
          role="alert"
        >
          <h2 className="font-editorial text-2xl font-semibold text-[#f7f4ec]">
            {contextLost ? 'Contexto gráfico WebGL interrompido' : 'Não foi possível iniciar a cena 3D'}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#c5cfc8]">
            {errorMsg ||
              'A placa de vídeo ou o navegador suspendeu o contexto WebGL. Você pode recarregar a cena ou alternar para qualidade Baixa.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setEngineEpoch((n) => n + 1)}
              className="min-h-[44px] rounded-lg bg-[#e0b36a] px-5 py-2 text-sm font-semibold text-[#0a140f] hover:bg-[#eab96b]"
            >
              Recarregar cena
            </button>
            <button
              type="button"
              onClick={() => {
                setQualitySetting('baixa');
                engineRef.current?.setQualitySetting('baixa');
                setEngineEpoch((n) => n + 1);
              }}
              className="min-h-[44px] rounded-lg border border-white/20 bg-white/5 px-5 py-2 text-sm font-medium text-[#f3efe6] hover:bg-white/10"
            >
              Usar qualidade Baixa
            </button>
          </div>
        </div>
      )}

      {/* Top Immersive Bar */}
      {!contemplateMode && (
        <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-3 pt-3 sm:px-5 sm:pt-4">
          <div className="pointer-events-auto flex min-w-0 items-center gap-3 rounded-xl border border-white/12 bg-[#0b1511]/90 px-3.5 py-2 shadow-lg">
            <div className="min-w-0">
              <h1 className="font-editorial truncate text-base font-semibold text-[#f7f4ec] sm:text-lg">
                Vitória-Régia: a Face Oculta
              </h1>
              <p className="hidden truncate text-xs text-[#a8b6ad] sm:block">
                Victoria amazonica · Lâmina Ø 1,80 m · Flor Ø 34 cm
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-xl border border-white/12 bg-[#0b1511]/90 p-1 shadow-lg">
            <button
              type="button"
              onClick={() => setScienceOpen(true)}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#f3efe6] transition-colors hover:bg-white/10 sm:px-3 whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4 text-[#e0b36a]" />
              <span className="hidden sm:inline">O que é real aqui</span>
              <span className="sm:hidden">Fontes</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Abrir ajustes"
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#f3efe6] transition-colors hover:bg-white/10 sm:px-3 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Ajustes</span>
            </button>

            <button
              type="button"
              onClick={() => setContemplateMode(true)}
              aria-label="Modo contemplar: esconder painéis"
              title="Modo contemplar (H)"
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#f3efe6] transition-colors hover:bg-white/10 sm:px-3 whitespace-nowrap shrink-0"
            >
              <EyeOff className="h-4 w-4" />
              <span className="hidden md:inline">Contemplar</span>
            </button>
          </div>
        </header>
      )}

      {/* Restore UI button in Contemplate Mode */}
      {contemplateMode && (
        <div className="pointer-events-auto absolute right-4 top-4 z-30">
          <button
            type="button"
            onClick={() => setContemplateMode(false)}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-[#0b1511]/90 px-4 text-xs font-medium text-[#f3efe6] shadow-lg hover:bg-[#13221c]"
          >
            <Eye className="h-4 w-4 text-[#e0b36a]" />
            <span>Mostrar controles (H)</span>
          </button>
        </div>
      )}

      {/* Subtle status / hover caption (quiet unboxed text, aria-live) */}
      {!contemplateMode && (hoveredInfo || (currentViewMeta && !selectedInfo)) && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute left-1/2 top-16 z-10 hidden -translate-x-1/2 rounded-lg bg-[#0a130f]/82 px-3.5 py-1.5 text-center text-xs text-[#d6dfd9] sm:block"
        >
          {hoveredInfo ? (
            <span>
              <strong className="text-[#e0b36a]">{hoveredInfo.epistemic}</strong> {hoveredInfo.name} — toque para inspecionar
            </span>
          ) : (
            <span>{currentViewMeta?.description}</span>
          )}
        </div>
      )}

      {/* Selected botanical structure inspection card */}
      {!contemplateMode && selectedInfo && (
        <aside
          aria-label="Estrutura selecionada"
          className="pointer-events-auto absolute left-3 top-18 z-20 w-[min(360px,calc(100vw-24px))] rounded-xl border border-[#e0b36a]/30 bg-[#0b1511]/94 p-4 shadow-2xl sm:left-5 sm:top-20"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-[#e0b36a]">
                {selectedInfo.epistemic} · {selectedInfo.latinTerm}
              </p>
              <h2 className="font-editorial mt-0.5 text-lg font-semibold text-[#f7f4ec]">
                {selectedInfo.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedStructure(null);
                setIsolatedStructure(null);
                engineRef.current?.setIsolatedStructure(null);
              }}
              aria-label="Fechar ficha da estrutura"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/5 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#d7e0da]">{selectedInfo.functionText}</p>
          <p className="font-tabular mt-2 text-[11px] text-[#9eb0a5]">
            {selectedInfo.dimensionsNote}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleIsolate(selectedInfo.id)}
              className={`min-h-[40px] flex-1 rounded-lg border px-3 text-xs font-medium transition-colors ${
                isolatedStructure === selectedInfo.id
                  ? 'border-[#e0b36a] bg-[#e0b36a]/20 text-[#f7f4ec]'
                  : 'border-white/15 bg-white/5 text-[#dfe6e1] hover:bg-white/10'
              }`}
            >
              {isolatedStructure === selectedInfo.id ? 'Mostrar tudo' : 'Isolar estrutura'}
            </button>
            <button
              type="button"
              onClick={() =>
                engineRef.current?.focusCoordinates(selectedInfo.focusCamera, selectedInfo.focusTarget)
              }
              className="min-h-[40px] rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#dfe6e1] hover:bg-white/10"
            >
              Focar
            </button>
          </div>
        </aside>
      )}

      {/* Calibrated Scale Bar (grounded in Kew / Prance & Arias sources) */}
      {!contemplateMode && (
        <div
          aria-label="Barra de escala"
          className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-2 rounded-lg bg-[#0b1511]/82 px-2.5 py-1.5 text-[11px] text-[#c7d2cb] lg:flex"
        >
          <div className="h-1.5 w-14 border-b-2 border-l-2 border-r-2 border-[#e0b36a]" />
          <span className="font-tabular">50 cm · Lâmina Ø 1,80 m</span>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      {!contemplateMode && (
        <div className="pointer-events-none fixed inset-x-0 bottom-2 z-20 flex flex-col items-center px-2 sm:bottom-4">
          {/* Collapse / Expand toggle pill */}
          <button
            type="button"
            onClick={toggleDockCollapsed}
            aria-expanded={!dockCollapsed}
            className="pointer-events-auto mb-1.5 flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b1511]/92 px-3 py-1 text-xs font-medium text-[#e4e9e5] shadow-md hover:bg-[#13221c]"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-4 w-4 text-[#e0b36a]" />
                <span>Controles</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4 text-[#e0b36a]" />
                <span>Recolher</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <nav
              aria-label="Controles da cena"
              className="pointer-events-auto w-full max-w-[940px] rounded-xl border border-white/15 bg-[#0b1511]/92 p-2 shadow-2xl sm:p-2.5"
            >
              {/* Row 1: Named Camera Views + Reset + Quick Audio & Pause */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-1 items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
                  {VIEW_PRESETS.map((view) => {
                    const active = activeView === view.id;
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => handleSelectView(view.id)}
                        className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                          active
                            ? 'bg-[#e0b36a] text-[#09120e] font-semibold'
                            : 'bg-white/[0.04] text-[#dce3de] hover:bg-white/10'
                        }`}
                      >
                        {view.shortLabel}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleResetAll}
                    title="Reiniciar cena (R)"
                    className="flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/12 bg-white/[0.03] px-2.5 text-xs font-medium text-[#c8d2cc] hover:bg-white/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reiniciar</span>
                  </button>
                </div>

                {/* Quick mode tabs + Sound + Pause */}
                <div className="flex shrink-0 items-center gap-1">
                  <div className="flex items-center rounded-lg bg-white/[0.04] p-0.5">
                    {(
                      [
                        { id: 'ciclo', label: 'Ciclo' },
                        { id: 'luz', label: 'Luz' },
                        { id: 'anatomia', label: 'Partes' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`min-h-[36px] whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition-colors ${
                          activeTab === tab.id
                            ? 'bg-white/15 text-[#f7f4ec]'
                            : 'text-[#aebbb2] hover:text-[#f3efe6]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !paused;
                      setPaused(next);
                      engineRef.current?.setPaused(next);
                    }}
                    aria-label={paused ? 'Retomar cena' : 'Pausar cena'}
                    title={paused ? 'Retomar (Espaço)' : 'Pausar (Espaço)'}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#f3efe6] hover:bg-white/10"
                  >
                    {paused ? <Play className="h-4 w-4 text-[#e0b36a]" /> : <Pause className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMutedChange(!muted)}
                    aria-label={muted ? 'Ativar áudio' : 'Silenciar áudio'}
                    title={muted ? 'Som desligado' : 'Som ativo'}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#f3efe6] hover:bg-white/10"
                  >
                    {muted ? (
                      <VolumeX className="h-4 w-4 text-[#9fb0a5]" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[#e0b36a]" />
                    )}
                  </button>
                </div>
              </div>

              {/* Row 2: Active Tab Content (compact single-strip) */}
              <div className="mt-2 border-t border-white/10 pt-2">
                {activeTab === 'ciclo' && (
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCyclePlaying((p) => !p)}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#f3efe6] hover:bg-white/10 whitespace-nowrap"
                      >
                        {cyclePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 text-[#e0b36a]" />}
                        <span>{cyclePlaying ? 'Pausar ciclo' : 'Animar flor'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSlowMotion((s) => !s)}
                        className={`min-h-[40px] rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                          slowMotion
                            ? 'border-[#e0b36a] bg-[#e0b36a]/20 text-[#e0b36a]'
                            : 'border-white/12 bg-white/[0.03] text-[#c2ccc5] hover:bg-white/10'
                        }`}
                      >
                        0,25×
                      </button>
                    </div>

                    <div className="flex min-w-[180px] flex-1 items-center gap-2.5">
                      <label htmlFor="flower-cycle-slider" className="sr-only">
                        Estágio do ciclo floral
                      </label>
                      <input
                        id="flower-cycle-slider"
                        type="range"
                        min={0}
                        max={1}
                        step={0.005}
                        value={cycleT}
                        onChange={(e) => {
                          setCyclePlaying(false);
                          handleCycleChange(parseFloat(e.target.value));
                        }}
                        className="botanical-slider w-full"
                      />
                      <span className="font-tabular shrink-0 text-xs text-[#e0b36a]">
                        {flowerStage.hourLabel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleLoad}
                      title="Ensaio ilustrativo de deformação sob peso central (◐)"
                      className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                        loadActive
                          ? 'border-[#e0b36a] bg-[#e0b36a]/20 text-[#f7f4ec]'
                          : 'border-white/12 bg-white/[0.03] text-[#cbd4ce] hover:bg-white/10'
                      }`}
                    >
                      <Weight className="h-3.5 w-3.5 text-[#e0b36a]" />
                      <span>Peso sobre folha ◐</span>
                    </button>

                    <div className="hidden w-full items-center justify-between text-[11px] text-[#b4c0b7] sm:flex">
                      <span>
                        <strong className="text-[#e0b36a]">{flowerStage.epistemic}</strong> {flowerStage.title} — {flowerStage.phase}
                      </span>
                      <div className="flex items-center gap-2">
                        {FLOWER_STAGES.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setCyclePlaying(false);
                              handleCycleChange(st.t);
                            }}
                            className="hover:text-[#e0b36a] underline-offset-2 hover:underline"
                          >
                            {st.hourLabel.split('·')[1]?.trim()}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'luz' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-1 items-center gap-1.5 overflow-x-auto">
                      {(Object.keys(LIGHT_PRESETS) as LightPresetId[]).map((pid) => {
                        const preset = LIGHT_PRESETS[pid];
                        const active = activeLight === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => handleLightChange(pid)}
                            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                              active
                                ? 'border-[#e0b36a] bg-[#e0b36a]/20 text-[#f7f4ec]'
                                : 'border-white/12 bg-white/[0.03] text-[#c8d2cc] hover:bg-white/10'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="hidden text-xs text-[#9eaba2] md:block">
                      {LIGHT_PRESETS[activeLight].description}
                    </p>
                  </div>
                )}

                {activeTab === 'anatomia' && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {BOTANICAL_STRUCTURES.map((st) => {
                      const active = selectedStructure === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => handleSelectStructure(st.id)}
                          className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#e0b36a] bg-[#e0b36a]/20 text-[#f7f4ec]'
                              : 'border-white/12 bg-white/[0.03] text-[#cfd8d2] hover:bg-white/10'
                          }`}
                        >
                          <span className="mr-1 text-[#e0b36a]">{st.epistemic}</span>
                          {st.name.split('(')[0].trim()}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>
          )}
        </div>
      )}

      {/* Drawers */}
      <ScientificDrawer open={scienceOpen} onClose={() => setScienceOpen(false)} />
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        qualitySetting={qualitySetting}
        detectedTier={detectedTier}
        onQualityChange={handleQualityChange}
        reducedMotion={reducedMotion}
        onReducedMotionChange={handleReducedMotionChange}
        muted={muted}
        volume={volume}
        onMutedChange={handleMutedChange}
        onVolumeChange={handleVolumeChange}
        telemetry={telemetry}
        gpuString={gpuString}
      />
    </div>
  );
}
