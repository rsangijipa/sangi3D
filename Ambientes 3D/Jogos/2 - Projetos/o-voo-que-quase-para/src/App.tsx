import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Route,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SceneController,
  type CameraPresetId,
  type SceneSnapshot,
} from './scene/SceneController';
import type { BirdFocusPartId } from './scene/hummingbird';
import type { QualitySetting } from './engine/quality';
import {
  clearLocalData,
  getDefaultPreferences,
  loadControlsCollapsed,
  loadPreferences,
  saveControlsCollapsed,
  savePreferences,
  type LightingPresetId,
  type ScenarioId,
  type StoredPreferences,
} from './persistence/storage';
import { ViewfinderOverlay } from './ui/ViewfinderOverlay';
import { SidePanels, type ActivePanelId } from './ui/SidePanels';
import { CatalogExitModal } from './ui/CatalogExitModal';
import { WebGLFallbackView } from './ui/WebGLFallbackView';

const CAMERA_PRESETS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'macro', label: 'Macro' },
  { id: 'varanda', label: 'Varanda' },
  { id: 'flores', label: 'Flores' },
  { id: 'poleiro', label: 'Poleiro' },
];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);

  const [prefs, setPrefs] = useState<StoredPreferences>(() => loadPreferences());
  const [collapsed, setCollapsed] = useState<boolean>(() => loadControlsCollapsed());
  const [activePanel, setActivePanel] = useState<ActivePanelId>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [loadProgress, setLoadProgress] = useState(0);
  const [loadPhrase, setLoadPhrase] = useState('Preparando a luz dourada da varanda…');
  const [sceneReady, setSceneReady] = useState(false);
  const [snapshot, setSnapshot] = useState<SceneSnapshot | null>(null);

  // Persist user preferences cleanly
  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    saveControlsCollapsed(collapsed);
  }, [collapsed]);

  // Mount WebGL SceneController once in an isolated ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialPrefs = loadPreferences();
    const ctrl = new SceneController(
      mountEl,
      {
        quality: initialPrefs.quality,
        lighting: initialPrefs.lighting,
        volume: initialPrefs.volume,
        muted: initialPrefs.muted,
        reducedMotion: initialPrefs.reducedMotion,
        showRoute: initialPrefs.showRoute,
        showFocusPoints: initialPrefs.showFocusPoints,
        scenario: 'primeira-rota',
      },
      {
        onSnapshot: (snap) => setSnapshot(snap),
        onLoadProgress: (p, phrase) => {
          setLoadProgress(p);
          setLoadPhrase(phrase);
        },
        onReady: () => setSceneReady(true),
        onScenarioComplete: (doneScenario) => {
          setPrefs((prev) => {
            const nextCompleted = prev.completedScenarios.includes(doneScenario)
              ? prev.completedScenarios
              : [...prev.completedScenarios, doneScenario];
            return {
              ...prev,
              completedScenarios: nextCompleted,
              bestObservationCount: prev.bestObservationCount + 1,
            };
          });
        },
      },
    );

    controllerRef.current = ctrl;
    void ctrl.init();

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, []);

  // Track Fullscreen API state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleToggleRoute = useCallback(() => {
    setPrefs((prev) => {
      const next = !prev.showRoute;
      controllerRef.current?.setShowRoute(next);
      return { ...prev, showRoute: next };
    });
  }, []);

  const handleToggleFocusPoints = useCallback(() => {
    setPrefs((prev) => {
      const next = !prev.showFocusPoints;
      controllerRef.current?.setShowFocusPoints(next);
      return { ...prev, showFocusPoints: next };
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setPrefs((prev) => {
      const nextMuted = !prev.muted;
      controllerRef.current?.audio.unlock();
      controllerRef.current?.setAudioSettings(prev.volume, nextMuted);
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const handleChangeVolume = useCallback((v: number) => {
    setPrefs((prev) => {
      const muted = v <= 0.01;
      controllerRef.current?.audio.unlock();
      controllerRef.current?.setAudioSettings(v, muted);
      return { ...prev, volume: v, muted };
    });
  }, []);

  const handleChangeQuality = useCallback((q: QualitySetting) => {
    setPrefs((prev) => ({ ...prev, quality: q }));
    controllerRef.current?.setQualitySetting(q);
  }, []);

  const handleChangeLighting = useCallback((l: LightingPresetId) => {
    setPrefs((prev) => ({ ...prev, lighting: l }));
    controllerRef.current?.setLightingPreset(l);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setPrefs((prev) => {
      const next = !prev.reducedMotion;
      controllerRef.current?.setReducedMotion(next);
      return { ...prev, reducedMotion: next };
    });
  }, []);

  const handleCaptureCover = useCallback(() => {
    const dataUrl = controllerRef.current?.captureCoverSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'voo-que-quase-para-capa-16x9.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleClearLocalData = useCallback(() => {
    clearLocalData();
    const defaults = getDefaultPreferences();
    setPrefs(defaults);
    setCollapsed(false);
    controllerRef.current?.setQualitySetting(defaults.quality);
    controllerRef.current?.setLightingPreset(defaults.lighting);
    controllerRef.current?.setAudioSettings(defaults.volume, defaults.muted);
    controllerRef.current?.setReducedMotion(defaults.reducedMotion);
    controllerRef.current?.setShowRoute(defaults.showRoute);
    controllerRef.current?.setShowFocusPoints(defaults.showFocusPoints);
  }, []);

  const handleSelectScenario = useCallback((scenario: ScenarioId) => {
    controllerRef.current?.setScenario(scenario);
    setCatalogOpen(false);
  }, []);

  // Comprehensive keyboard navigation (playable 100% without mouse or audio)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const ctrl = controllerRef.current;
      if (!ctrl) return;

      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (catalogOpen) setCatalogOpen(false);
        else if (activePanel) setActivePanel(null);
        else ctrl.setActiveFocusPart(null);
        return;
      }
      if (key === 'h') {
        e.preventDefault();
        setCollapsed((c) => !c);
        return;
      }
      if (key === ' ') {
        e.preventDefault();
        ctrl.togglePaused();
        return;
      }
      if (key === 't') {
        e.preventDefault();
        ctrl.setTimeScale(ctrl.sim.timeScale < 0.5 ? 1 : 0.25);
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        handleToggleRoute();
        return;
      }
      if (key === 'f') {
        e.preventDefault();
        if (!prefs.showFocusPoints) {
          handleToggleFocusPoints();
        }
        ctrl.cycleFocusPart();
        return;
      }
      if (key === 'a' || key === 'b' || key === 'c') {
        ctrl.selectFeeder(key.toUpperCase() as 'A' | 'B' | 'C');
        return;
      }
      if (key === 'z') {
        ctrl.undoFeederMove();
        return;
      }
      if (key === '1') ctrl.setCameraPreset('macro');
      if (key === '2') ctrl.setCameraPreset('varanda');
      if (key === '3') ctrl.setCameraPreset('flores');
      if (key === '4') ctrl.setCameraPreset('poleiro');

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        ctrl.nudgeSelectedFeeder(-0.08, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        ctrl.nudgeSelectedFeeder(0.08, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        ctrl.nudgeSelectedFeeder(0, -0.07);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        ctrl.nudgeSelectedFeeder(0, 0.07);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePanel, catalogOpen, handleToggleFocusPoints, handleToggleRoute, prefs.showFocusPoints]);

  const togglePanel = (id: ActivePanelId) => {
    setActivePanel((cur) => (cur === id ? null : id));
  };

  const selectedFeederId = snapshot?.selectedFeederId ?? null;
  const obstaclesActive = snapshot?.obstacles.some((o) => o.active) ?? false;

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#111512]">
      {/* Isolated Full-Viewport WebGL Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Cena interativa 3D de um beija-flor em uma varanda tropical"
      />

      {/* Smooth Progressive Loader */}
      {!sceneReady && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111512] p-6 text-center">
          <p className="text-xs text-amber-300/90">Macro e Fauna · Cena Interativa 3D</p>
          <h1 className="font-display mt-2 text-2xl font-medium text-[#fbf6eb] sm:text-3xl">
            O Voo que Quase Para
          </h1>
          <div className="mt-6 h-1.5 w-64 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-amber-400 transition-all duration-200"
              style={{ width: `${loadProgress}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-[#cfc8b6]">{loadPhrase}</p>
        </div>
      )}

      {/* Discreet Macro Photographic Viewfinder & Projected Focus Points */}
      {snapshot && !snapshot.webglError && (
        <ViewfinderOverlay
          telemetry={snapshot.telemetry}
          feeders={snapshot.feeders}
          projectedFocus={snapshot.projectedFocus}
          showFocusPoints={prefs.showFocusPoints}
          activeFocusPart={snapshot.activeFocusPart}
          timeScale={snapshot.timeScale}
          collapsed={collapsed}
          onSelectFocusPart={(part: BirdFocusPartId | null) =>
            controllerRef.current?.setActiveFocusPart(part)
          }
        />
      )}

      {/* BARRA SUPERIOR (Barra Imersiva) */}
      {!collapsed && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 px-3 safe-top sm:px-5">
          <div className="pointer-events-auto hud-surface mx-auto flex max-w-6xl items-center justify-between gap-2 rounded-2xl px-2.5 py-1.5 sm:px-3.5">
            {/* Left: Catalog return & Title */}
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setCatalogOpen(true)}
                aria-label="Voltar ao catálogo e opções da experiência"
                className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#e5decb] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Ambientes</span>
              </button>

              <div className="h-5 w-px bg-white/12 hidden sm:block" aria-hidden="true" />

              <div className="min-w-0">
                <h1 className="font-display truncate text-sm font-medium text-[#fbf6eb] sm:text-base">
                  O Voo que Quase Para
                </h1>
              </div>
            </div>

            {/* Center: Scenario Switcher (desktop/tablet) */}
            {snapshot && (
              <nav
                aria-label="Modos de observação"
                className="hidden lg:flex items-center gap-1 rounded-xl bg-white/6 p-1"
              >
                {(
                  [
                    { id: 'primeira-rota', label: 'Primeira Rota' },
                    { id: 'obstaculos', label: 'Obstáculos' },
                    { id: 'livre', label: 'Modo Livre' },
                  ] as Array<{ id: ScenarioId; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectScenario(item.id)}
                    aria-pressed={snapshot.scenario === item.id}
                    className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      snapshot.scenario === item.id
                        ? 'bg-amber-400/22 text-amber-100'
                        : 'text-[#d2cbb9] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            )}

            {/* Right: Audio, Panels, Fullscreen, Collapse */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={prefs.muted ? 'Ativar som' : 'Silenciar som'}
                aria-pressed={prefs.muted}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#e5decb] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {prefs.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => togglePanel('rotas')}
                aria-expanded={activePanel === 'rotas'}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  activePanel === 'rotas'
                    ? 'bg-amber-400/22 text-amber-100'
                    : 'text-[#e5decb] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Route className="h-4 w-4" />
                <span className="hidden md:inline">Energia</span>
              </button>

              <button
                type="button"
                onClick={() => togglePanel('guia')}
                aria-expanded={activePanel === 'guia'}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  activePanel === 'guia'
                    ? 'bg-amber-400/22 text-amber-100'
                    : 'text-[#e5decb] hover:bg-white/10 hover:text-white'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span className="hidden md:inline">Guia</span>
              </button>

              <button
                type="button"
                onClick={() => togglePanel('ajustes')}
                aria-expanded={activePanel === 'ajustes'}
                className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  activePanel === 'ajustes'
                    ? 'bg-amber-400/22 text-amber-100'
                    : 'text-[#e5decb] hover:bg-white/10 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span className="hidden md:inline">Ajustes</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="hidden sm:flex h-10 w-10 items-center justify-center rounded-xl text-[#e5decb] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCollapsed(true);
                  setActivePanel(null);
                }}
                aria-label="Recolher barras de controle (tecla H)"
                className="flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#d8d0be] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap"
              >
                <ChevronDown className="h-4 w-4" />
                <span className="hidden xl:inline">Recolher</span>
              </button>
            </div>
          </div>

          {/* Translucent invitation status message below top bar */}
          {snapshot?.statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none mx-auto mt-2 flex justify-center"
            >
              <p className="hud-surface-subtle max-w-xl truncate rounded-full px-4 py-1 text-center text-xs text-[#efe8d8]">
                {snapshot.statusMessage}
              </p>
            </div>
          )}
        </header>
      )}

      {/* Discreet Restore Button when Collapsed (Cinema / Zen Mode) */}
      {collapsed && (
        <div className="fixed right-4 bottom-4 z-30 safe-bottom">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="hud-surface flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-[#f3ede0] hover:border-amber-300/45 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <ChevronUp className="h-4 w-4 text-amber-300" />
            Mostrar controles
          </button>
        </div>
      )}

      {/* ON-DEMAND GLASS SIDE PANELS (one at a time) */}
      {snapshot && (
        <SidePanels
          activePanel={collapsed ? null : activePanel}
          onClose={() => setActivePanel(null)}
          telemetry={snapshot.telemetry}
          feeders={snapshot.feeders}
          currentRoute={snapshot.currentRoute}
          previousRoute={snapshot.previousRoute}
          seed={snapshot.seed}
          scenario={snapshot.scenario}
          completedScenarios={prefs.completedScenarios}
          obstaclesActive={obstaclesActive}
          qualitySetting={prefs.quality}
          detectedQualityLabel={snapshot.detectedQualityLabel}
          lightingPreset={prefs.lighting}
          volume={prefs.volume}
          muted={prefs.muted}
          reducedMotion={prefs.reducedMotion}
          onSelectScenario={handleSelectScenario}
          onToggleObstacles={() => controllerRef.current?.toggleObstacles()}
          onResetWithSeed={(s) => controllerRef.current?.resetSimulation(s)}
          onChangeQuality={handleChangeQuality}
          onChangeLighting={handleChangeLighting}
          onChangeVolume={handleChangeVolume}
          onToggleMute={handleToggleMute}
          onToggleReducedMotion={handleToggleReducedMotion}
          onCaptureCover={handleCaptureCover}
          onClearLocalData={handleClearLocalData}
        />
      )}

      {/* BARRA INFERIOR UNIFICADA (Unified Collapsible Bottom Dock) */}
      {!collapsed && snapshot && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 safe-bottom sm:px-5">
          <div className="mx-auto flex max-w-5xl flex-col items-center gap-2">
            {/* Contextual Feeder Fine-Move Bar (accessible touch/keyboard companion when a feeder is selected) */}
            {selectedFeederId && (
              <div className="pointer-events-auto hud-surface flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs">
                <span className="px-1.5 font-medium text-amber-200 whitespace-nowrap">
                  Flor {selectedFeederId}
                </span>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.nudgeSelectedFeeder(-0.08, 0)}
                  aria-label={`Mover flor ${selectedFeederId} para esquerda`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-[#f3ede0] hover:bg-white/16 focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.nudgeSelectedFeeder(0.08, 0)}
                  aria-label={`Mover flor ${selectedFeederId} para direita`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-[#f3ede0] hover:bg-white/16 focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.nudgeSelectedFeeder(0, -0.07)}
                  aria-label={`Afastar flor ${selectedFeederId}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-[#f3ede0] hover:bg-white/16 focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.nudgeSelectedFeeder(0, 0.07)}
                  aria-label={`Aproximar flor ${selectedFeederId}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-[#f3ede0] hover:bg-white/16 focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.selectFeeder(null)}
                  className="min-h-[36px] rounded-lg px-2 text-[11px] text-[#c7bfa9] hover:bg-white/10 hover:text-white"
                >
                  Concluir
                </button>
              </div>
            )}

            {/* Main Single-Row Horizontal Bottom Dock (scrollable on narrow mobile) */}
            <div className="pointer-events-auto hud-surface no-scrollbar flex w-full max-w-fit items-center gap-1.5 overflow-x-auto rounded-2xl p-1.5">
              {/* Play / Pause */}
              <button
                type="button"
                onClick={() => controllerRef.current?.togglePaused()}
                aria-label={snapshot.paused ? 'Retomar simulação' : 'Pausar simulação'}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/35 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/28 focus-visible:outline-2 focus-visible:outline-amber-300 whitespace-nowrap"
              >
                {snapshot.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                <span>{snapshot.paused ? 'Retomar' : 'Pausar'}</span>
              </button>

              {/* Speed Selector: 1x / 0,25x */}
              <div
                role="group"
                aria-label="Velocidade de observação"
                className="flex shrink-0 items-center rounded-xl bg-white/6 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => controllerRef.current?.setTimeScale(1)}
                  aria-pressed={snapshot.timeScale === 1}
                  className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    snapshot.timeScale === 1
                      ? 'bg-[#f5efe2] text-[#171510]'
                      : 'text-[#d8d0be] hover:text-white'
                  }`}
                >
                  1×
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.setTimeScale(0.25)}
                  aria-pressed={snapshot.timeScale === 0.25}
                  className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    snapshot.timeScale === 0.25
                      ? 'bg-amber-400 text-[#171510]'
                      : 'text-[#d8d0be] hover:text-white'
                  }`}
                >
                  0,25×
                </button>
              </div>

              <div className="h-6 w-px shrink-0 bg-white/12" aria-hidden="true" />

              {/* Observar rota */}
              <button
                type="button"
                onClick={handleToggleRoute}
                aria-pressed={prefs.showRoute}
                className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  prefs.showRoute
                    ? 'bg-emerald-500/24 border border-emerald-400/45 text-emerald-100'
                    : 'bg-white/6 border border-transparent text-[#e5decb] hover:bg-white/12'
                }`}
              >
                <Route className="h-4 w-4" />
                <span>Observar rota</span>
              </button>

              {/* Pontos de foco sobre a ave */}
              <button
                type="button"
                onClick={handleToggleFocusPoints}
                aria-pressed={prefs.showFocusPoints}
                className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  prefs.showFocusPoints
                    ? 'bg-amber-400/18 border border-amber-300/40 text-amber-100'
                    : 'bg-white/6 border border-transparent text-[#e5decb] hover:bg-white/12'
                }`}
              >
                <Crosshair className="h-4 w-4" />
                <span className="hidden sm:inline">Foco na ave</span>
              </button>

              <div className="h-6 w-px shrink-0 bg-white/12" aria-hidden="true" />

              {/* Accessible Feeder Selector A / B / C */}
              <div
                role="group"
                aria-label="Selecionar alimentador para mover"
                className="flex shrink-0 items-center gap-1"
              >
                {(['A', 'B', 'C'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      controllerRef.current?.selectFeeder(selectedFeederId === id ? null : id)
                    }
                    aria-pressed={selectedFeederId === id}
                    aria-label={`Mover alimentador ${id}`}
                    className={`min-h-[40px] min-w-[40px] rounded-xl px-2.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      selectedFeederId === id
                        ? 'bg-amber-400 text-[#171510]'
                        : 'bg-white/6 text-[#e5decb] hover:bg-white/14'
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>

              {/* Undo feeder move */}
              <button
                type="button"
                onClick={() => controllerRef.current?.undoFeederMove()}
                disabled={!snapshot.canUndo}
                aria-label="Desfazer última movimentação de alimentador"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl bg-white/6 px-2.5 text-[#e5decb] transition-colors hover:bg-white/14 disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <Undo2 className="h-4 w-4" />
              </button>

              <div className="h-6 w-px shrink-0 bg-white/12 hidden md:block" aria-hidden="true" />

              {/* Camera viewpoint pills */}
              <div
                role="group"
                aria-label="Pontos de vista da câmera"
                className="hidden md:flex shrink-0 items-center gap-1"
              >
                {CAMERA_PRESETS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => controllerRef.current?.setCameraPreset(cam.id)}
                    aria-pressed={snapshot.cameraPreset === cam.id}
                    className={`min-h-[40px] rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      snapshot.cameraPreset === cam.id
                        ? 'bg-white/18 text-white'
                        : 'text-[#cfc8b6] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              {/* Reset simulation */}
              <button
                type="button"
                onClick={() => controllerRef.current?.resetSimulation()}
                aria-label="Reiniciar rota atual"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl bg-white/6 px-2.5 text-[#e5decb] hover:bg-white/14 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Catalog / Exit / Scenario Picker Modal */}
      <CatalogExitModal
        open={catalogOpen}
        onResume={() => setCatalogOpen(false)}
        onStartScenario={handleSelectScenario}
        onRestart={() => {
          controllerRef.current?.resetSimulation();
          setCatalogOpen(false);
        }}
      />

      {/* WebGL Error or Context-Lost Recovery View */}
      {snapshot?.webglError && (
        <WebGLFallbackView
          mode="error"
          message={snapshot.webglError}
          onTryLowQuality={() => {
            handleChangeQuality('leve');
            window.location.reload();
          }}
          onReload={() => window.location.reload()}
        />
      )}
      {snapshot?.contextLost && !snapshot.webglError && (
        <WebGLFallbackView
          mode="context-lost"
          message="A GPU reiniciou o contexto WebGL. Você pode alternar para o perfil Leve ou recarregar a cena."
          onTryLowQuality={() => {
            handleChangeQuality('leve');
            window.location.reload();
          }}
          onReload={() => window.location.reload()}
        />
      )}
    </main>
  );
}
