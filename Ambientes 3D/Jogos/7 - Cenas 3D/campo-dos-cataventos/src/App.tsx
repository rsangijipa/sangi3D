import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Compass,
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  Palette,
  PlusCircle,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  CAMERA_VIEWS,
  CameraViewId,
  getPaletteById,
  getStyleInfo,
  InteractionTool,
  LIGHTING_PRESETS,
  LightingPreset,
  PINWHEEL_PALETTES,
  PINWHEEL_SIZES,
  PINWHEEL_STYLES,
  PinwheelConfig,
  PinwheelSize,
  PinwheelSnapshot,
  ResolvedQuality,
  SensorySettings,
  WindState,
} from './types/meadow';
import { MeadowSceneController } from './engine/MeadowScene';
import { PinwheelGlyph } from './components/PinwheelIcons';
import { SettingsPanel } from './components/SettingsPanel';
import { WindCompass } from './components/WindCompass';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

type OpenPanel = null | 'luz' | 'camera' | 'ajustes';

const INITIAL_SENSORY: SensorySettings = {
  masterVolume: 0.72,
  windVolume: 0.65,
  chimeVolume: 0.78,
  muted: false,
  brightness: 1.0,
  reduceMotion:
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  reduceParticles: false,
  contemplativeMode: false,
  voiceHints: false,
  quality: 'auto',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MeadowSceneController | null>(null);

  const [loadingDone, setLoadingDone] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [pinwheelCount, setPinwheelCount] = useState(36);
  const [undoDepth, setUndoDepth] = useState(0);
  const [selectedPinwheel, setSelectedPinwheel] = useState<PinwheelSnapshot | null>(null);
  const [povActive, setPovActive] = useState(false);

  const [tool, setTool] = useState<InteractionTool>('explorar');
  const [plantConfig, setPlantConfig] = useState<PinwheelConfig>({
    style: 'classic',
    size: 'medio',
    palette: 'primavera',
  });
  const [wind, setWind] = useState<WindState>({
    speed: 6.2,
    direction: 0.42,
    gustiness: 0.46,
  });
  const [lighting, setLighting] = useState<LightingPreset>('tarde');
  const [activeCamera, setActiveCamera] = useState<CameraViewId>('geral');
  const [sensory, setSensory] = useState<SensorySettings>(INITIAL_SENSORY);

  const [detectedQuality, setDetectedQuality] = useState<ResolvedQuality>('equilibrada');
  const [activeQuality, setActiveQuality] = useState<ResolvedQuality>('equilibrada');

  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [statusText, setStatusText] = useState<string>(
    'Toque em um catavento para girar ou escolha Plantar para criar o seu',
  );
  const statusTimerRef = useRef<number>(0);

  const showStatus = useCallback((msg: string) => {
    setStatusText(msg);
    window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusText('');
    }, 5200);
  }, []);

  // Mount Three.js MeadowSceneController once inside isolated container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const controller = new MeadowSceneController(mountEl, INITIAL_SENSORY, {
      onPinwheelCountChange: (count) => setPinwheelCount(count),
      onUndoDepthChange: (depth) => setUndoDepth(depth),
      onSelectionChange: (snap) => setSelectedPinwheel(snap),
      onPovModeChange: (active) => setPovActive(active),
      onStatusMessage: (msg) => showStatus(msg),
      onQualityDetected: (detected, active) => {
        setDetectedQuality(detected);
        setActiveQuality(active);
      },
      onContextLost: (lost) => setContextLost(lost),
    });

    controllerRef.current = controller;
    const readyTimer = window.setTimeout(() => setLoadingDone(true), 220);

    return () => {
      window.clearTimeout(readyTimer);
      window.clearTimeout(statusTimerRef.current);
      controller.dispose();
      controllerRef.current = null;
    };
  }, [showStatus]);

  // Persist collapse preference & bind keyboard shortcuts (H = toggle HUD, Esc = close panels/POV)
  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, controlsCollapsed ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
  }, [controlsCollapsed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setControlsCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (openPanel) {
          setOpenPanel(null);
        } else if (povActive) {
          controllerRef.current?.exitPovMode(true);
        } else if (selectedPinwheel) {
          controllerRef.current?.selectPinwheel(null);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        controllerRef.current?.undo();
      }
    };
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [openPanel, povActive, selectedPinwheel]);

  // Handlers
  const handleSelectTool = (next: InteractionTool) => {
    setTool(next);
    setOpenPanel(null);
    controllerRef.current?.audio.unlock();
    controllerRef.current?.setTool(next);
  };

  const handleUpdatePlantConfig = (patch: Partial<PinwheelConfig>) => {
    setPlantConfig((prev) => {
      const next = { ...prev, ...patch };
      controllerRef.current?.setPlantConfig(next);
      return next;
    });
  };

  const handleChangeWind = (patch: Partial<WindState>) => {
    setWind((prev) => {
      const next = { ...prev, ...patch };
      controllerRef.current?.setWind(next);
      return next;
    });
  };

  const handleChangeLighting = (preset: LightingPreset) => {
    setLighting(preset);
    controllerRef.current?.audio.unlock();
    controllerRef.current?.setLightingPreset(preset);
    const info = LIGHTING_PRESETS.find((l) => l.id === preset);
    if (info) showStatus(`${info.label} — ${info.hint}`);
  };

  const handleSelectCamera = (view: CameraViewId) => {
    setActiveCamera(view);
    setOpenPanel(null);
    controllerRef.current?.setCameraView(view);
  };

  const handleUpdateSensory = (patch: Partial<SensorySettings>) => {
    setSensory((prev) => {
      const next = { ...prev, ...patch };
      controllerRef.current?.updateSensorySettings(next);
      return next;
    });
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleCycleSelectedSize = () => {
    if (!selectedPinwheel) return;
    const order: PinwheelSize[] = ['pequeno', 'medio', 'grande'];
    const nextSize = order[(order.indexOf(selectedPinwheel.size) + 1) % order.length];
    controllerRef.current?.updateSelectedPinwheel({ size: nextSize });
  };

  const currentLightingLabel =
    LIGHTING_PRESETS.find((l) => l.id === lighting)?.label ?? 'Tarde';

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#dbe9df]">
      {/* Isolated 3D WebGL Viewport — 100% full window, never recreated on React re-renders */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Campo florido interativo em três dimensões com cataventos"
      />

      {/* Warm initial loading veil */}
      {!loadingDone && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#e9f0e4] text-[#1b2920] transition-opacity duration-300">
          <div className="w-12 h-12 rounded-2xl bg-[#2d6a4f] text-[#fbf9f4] flex items-center justify-center mb-4 shadow-md">
            <PinwheelGlyph styleId="classic" className="w-7 h-7" />
          </div>
          <p className="font-display text-2xl font-semibold tracking-tight mb-1">
            Campo dos Cataventos
          </p>
          <p className="text-sm text-[#4a5e50]">
            Semeando as flores e preparando a brisa da tarde…
          </p>
        </div>
      )}

      {/* WebGL Context Loss Fallback (never a black screen) */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#e9f0e4]/95 p-6">
          <div className="max-w-sm w-full bg-[#fbf9f4] border border-[#1f2e24]/15 rounded-2xl shadow-xl p-6 text-center space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#1b2920]">
              A cena 3D precisou descansar
            </h2>
            <p className="text-sm text-[#4b5f51]">
              O contexto gráfico foi interrompido pelo navegador. Você pode continuar no Modo Leve para maior estabilidade.
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => {
                  handleUpdateSensory({ quality: 'leve' });
                  setContextLost(false);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#2d6a4f] text-[#fbf9f4] text-sm font-semibold cursor-pointer"
              >
                Usar Modo Leve
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-4 rounded-xl bg-[#eef3e8] text-[#1b2920] text-sm font-semibold cursor-pointer"
              >
                Recarregar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsed Zen Mode Restore Button */}
      {controlsCollapsed && (
        <button
          type="button"
          onClick={() => setControlsCollapsed(false)}
          className="fixed z-30 top-4 right-4 flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#fbf9f4]/92 border border-[#1f2e24]/15 shadow-md text-sm font-semibold text-[#1b2920] hover:bg-[#fbf9f4] transition-colors cursor-pointer"
        >
          <Eye className="w-4 h-4 text-[#2d6a4f]" />
          <span>Mostrar controles</span>
        </button>
      )}

      {/* POV ("Ver do lugar") prominent exit button */}
      {povActive && (
        <div className="fixed z-30 top-20 left-1/2 -translate-x-1/2">
          <button
            type="button"
            onClick={() => controllerRef.current?.exitPovMode(true)}
            className="flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#2d6a4f] text-[#fbf9f4] text-sm font-semibold shadow-lg hover:bg-[#23563f] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4" />
            <span>Voltar para o campo</span>
          </button>
        </div>
      )}

      {/* BARRA IMERSIVA — Top Bar */}
      {!controlsCollapsed && (
        <header className="fixed z-20 top-3 inset-x-3 sm:inset-x-4 flex items-center justify-between gap-3 pointer-events-none">
          {/* Title & Clean Unboxed Count */}
          <div className="pointer-events-auto flex items-center gap-3 px-4 min-h-[48px] rounded-2xl bg-[#fbf9f4]/92 border border-[#1f2e24]/12 shadow-sm">
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#1b2920] whitespace-nowrap">
              Campo dos Cataventos
            </h1>
            <span className="hidden md:inline text-[#1f2e24]/25" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-xs font-medium text-[#4a5e50] tabular-nums whitespace-nowrap">
              {pinwheelCount} cataventos
            </span>
          </div>

          {/* Right Utility Actions */}
          <div className="pointer-events-auto flex items-center gap-1.5 px-2 py-1 rounded-2xl bg-[#fbf9f4]/92 border border-[#1f2e24]/12 shadow-sm">
            {/* Lighting Presets */}
            <button
              type="button"
              onClick={() => setOpenPanel((p) => (p === 'luz' ? null : 'luz'))}
              aria-expanded={openPanel === 'luz'}
              title="Iluminação natural"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                openPanel === 'luz'
                  ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                  : 'text-[#1b2920] hover:bg-[#1f2e24]/8'
              }`}
            >
              <Sun className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">{currentLightingLabel}</span>
            </button>

            {/* Camera Viewpoints */}
            <button
              type="button"
              onClick={() => setOpenPanel((p) => (p === 'camera' ? null : 'camera'))}
              aria-expanded={openPanel === 'camera'}
              title="Pontos de vista"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                openPanel === 'camera'
                  ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                  : 'text-[#1b2920] hover:bg-[#1f2e24]/8'
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Câmera</span>
            </button>

            {/* Undo */}
            <button
              type="button"
              disabled={undoDepth === 0}
              onClick={() => controllerRef.current?.undo()}
              title="Desfazer última ação (Ctrl+Z)"
              aria-label="Desfazer última ação"
              className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-[#1b2920] hover:bg-[#1f2e24]/8 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>

            {/* Quick Mute / Unmute */}
            <button
              type="button"
              onClick={() => {
                controllerRef.current?.audio.unlock();
                handleUpdateSensory({ muted: !sensory.muted });
              }}
              title={sensory.muted ? 'Ativar som' : 'Silenciar som'}
              aria-label={sensory.muted ? 'Ativar som' : 'Silenciar som'}
              className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-[#1b2920] hover:bg-[#1f2e24]/8 transition-colors cursor-pointer"
            >
              {sensory.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {/* Sensory & Graphics Settings */}
            <button
              type="button"
              onClick={() => setOpenPanel((p) => (p === 'ajustes' ? null : 'ajustes'))}
              aria-expanded={openPanel === 'ajustes'}
              title="Ajustes e acessibilidade"
              aria-label="Ajustes e acessibilidade"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[44px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                openPanel === 'ajustes'
                  ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                  : 'text-[#1b2920] hover:bg-[#1f2e24]/8'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Ajustes</span>
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className="hidden sm:flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-[#1b2920] hover:bg-[#1f2e24]/8 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Collapse HUD (H) */}
            <button
              type="button"
              onClick={() => {
                setOpenPanel(null);
                setControlsCollapsed(true);
              }}
              title="Recolher controles (H)"
              aria-label="Recolher controles"
              className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-[#1b2920] hover:bg-[#1f2e24]/8 transition-colors cursor-pointer"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* Gentle Inviting Status Banner (below top bar) */}
      {!controlsCollapsed && statusText && !povActive && (
        <div
          role="status"
          aria-live="polite"
          className="fixed z-10 top-[70px] left-1/2 -translate-x-1/2 pointer-events-none px-4 py-1.5 rounded-xl bg-[#fbf9f4]/88 border border-[#1f2e24]/10 shadow-sm text-xs sm:text-sm font-medium text-[#27382c] max-w-[90vw] text-center truncate"
        >
          {statusText}
        </div>
      )}

      {/* On-Demand Lighting Popover */}
      {!controlsCollapsed && openPanel === 'luz' && (
        <aside
          aria-label="Iluminação natural"
          className="fixed z-30 right-4 top-20 w-[min(300px,calc(100vw-2rem))] bg-[#fbf9f4]/96 border border-[#1f2e24]/15 rounded-2xl shadow-xl p-4 text-[#1b2920]"
        >
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#1f2e24]/10">
            <h2 className="font-display text-base font-semibold">Luz do Dia</h2>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Fechar"
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#1f2e24]/8 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-1.5">
            {LIGHTING_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleChangeLighting(preset.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl transition-colors cursor-pointer ${
                  lighting === preset.id
                    ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                    : 'bg-[#eef3e8]/75 text-[#1b2920] hover:bg-[#e3ecd9]'
                }`}
              >
                <div className="text-sm font-semibold">{preset.label}</div>
                <div
                  className={`text-xs ${
                    lighting === preset.id ? 'text-[#e2f0e6]' : 'text-[#526557]'
                  }`}
                >
                  {preset.hint}
                </div>
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* On-Demand Camera Viewpoints Popover */}
      {!controlsCollapsed && openPanel === 'camera' && (
        <aside
          aria-label="Pontos de vista"
          className="fixed z-30 right-4 top-20 w-[min(260px,calc(100vw-2rem))] bg-[#fbf9f4]/96 border border-[#1f2e24]/15 rounded-2xl shadow-xl p-4 text-[#1b2920]"
        >
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#1f2e24]/10">
            <h2 className="font-display text-base font-semibold">Pontos de Vista</h2>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Fechar"
              className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#1f2e24]/8 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {CAMERA_VIEWS.map((view) => (
              <button
                key={view.id}
                type="button"
                onClick={() => handleSelectCamera(view.id)}
                className={`w-full text-left px-3.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  activeCamera === view.id
                    ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                    : 'bg-[#eef3e8]/75 text-[#1b2920] hover:bg-[#e3ecd9]'
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* On-Demand Settings & Sensory Panel */}
      {!controlsCollapsed && openPanel === 'ajustes' && (
        <SettingsPanel
          settings={sensory}
          detectedQuality={detectedQuality}
          activeQuality={activeQuality}
          onUpdate={handleUpdateSensory}
          onResetMeadow={() => controllerRef.current?.resetMeadow()}
          onClose={() => setOpenPanel(null)}
        />
      )}

      {/* BARRA IMERSIVA — Unified Bottom Dock */}
      {!controlsCollapsed && !povActive && (
        <div className="fixed z-20 bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2.5 max-w-[96vw]">
          {/* Contextual Sub-Bar: Selected Pinwheel Inspector */}
          {selectedPinwheel && tool !== 'plantar' && tool !== 'vento' && (
            <div className="flex items-center gap-2 px-3 py-2 bg-[#fbf9f4]/95 border border-[#1f2e24]/14 rounded-2xl shadow-lg overflow-x-auto no-scrollbar max-w-[94vw]">
              <div className="px-2 shrink-0">
                <div className="text-xs font-semibold text-[#1b2920] whitespace-nowrap">
                  {getStyleInfo(selectedPinwheel.style).label} ·{' '}
                  {PINWHEEL_SIZES[selectedPinwheel.size].label}
                </div>
                <div className="text-[11px] text-[#526557] tabular-nums whitespace-nowrap">
                  {selectedPinwheel.rpm} giros/min · {getPaletteById(selectedPinwheel.palette).label}
                </div>
              </div>

              <div className="w-px h-8 bg-[#1f2e24]/12 shrink-0" />

              <button
                type="button"
                onClick={() => controllerRef.current?.spinSelectedPinwheel()}
                className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#2d6a4f] text-[#fbf9f4] text-xs font-semibold hover:bg-[#23563f] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Girar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = controllerRef.current?.getNextStyle(selectedPinwheel.style);
                  if (next) controllerRef.current?.updateSelectedPinwheel({ style: next });
                }}
                className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#eef3e8] text-[#1b2920] text-xs font-semibold hover:bg-[#e1ead8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <PinwheelGlyph styleId={selectedPinwheel.style} className="w-4 h-4 text-[#2d6a4f]" />
                <span>Formato</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = controllerRef.current?.getNextPalette(selectedPinwheel.palette);
                  if (next) controllerRef.current?.updateSelectedPinwheel({ palette: next });
                }}
                className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#eef3e8] text-[#1b2920] text-xs font-semibold hover:bg-[#e1ead8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Palette className="w-4 h-4 text-[#d96b43]" />
                <span>Cor</span>
              </button>

              <button
                type="button"
                onClick={handleCycleSelectedSize}
                className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#eef3e8] text-[#1b2920] text-xs font-semibold hover:bg-[#e1ead8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Tam. {PINWHEEL_SIZES[selectedPinwheel.size].shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => controllerRef.current?.enterPovForSelected()}
                className="flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#eef3e8] text-[#1b2920] text-xs font-semibold hover:bg-[#e1ead8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eye className="w-4 h-4 text-[#2d6a4f]" />
                <span>Ver daqui</span>
              </button>

              <button
                type="button"
                onClick={() => controllerRef.current?.removeSelectedPinwheel()}
                aria-label="Retirar catavento"
                title="Retirar catavento"
                className="flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl bg-[#f9ece8] text-[#b4432a] hover:bg-[#f2dcd5] transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => controllerRef.current?.selectPinwheel(null)}
                aria-label="Fechar seleção"
                className="flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl text-[#4a5e50] hover:bg-[#1f2e24]/8 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Contextual Sub-Bar: Plantar Builder (Visual Shape + Size + Color Palette) */}
          {tool === 'plantar' && (
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-2.5 px-3.5 py-2.5 bg-[#fbf9f4]/95 border border-[#1f2e24]/14 rounded-2xl shadow-lg max-w-[94vw] overflow-x-auto no-scrollbar">
              {/* 6 Shapes */}
              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Formato do catavento">
                {PINWHEEL_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleUpdatePlantConfig({ style: st.id })}
                    title={st.label}
                    aria-label={st.label}
                    className={`flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl transition-colors cursor-pointer ${
                      plantConfig.style === st.id
                        ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                        : 'bg-[#eef3e8] text-[#283a2e] hover:bg-[#e1ead8]'
                    }`}
                  >
                    <PinwheelGlyph styleId={st.id} className="w-5 h-5" />
                  </button>
                ))}
              </div>

              <div className="hidden sm:block w-px h-7 bg-[#1f2e24]/12 shrink-0" />

              {/* 3 Sizes */}
              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Tamanho do catavento">
                {(['pequeno', 'medio', 'grande'] as PinwheelSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => handleUpdatePlantConfig({ size: sz })}
                    className={`min-w-[40px] min-h-[42px] px-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      plantConfig.size === sz
                        ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                        : 'bg-[#eef3e8] text-[#283a2e] hover:bg-[#e1ead8]'
                    }`}
                  >
                    {PINWHEEL_SIZES[sz].shortLabel}
                  </button>
                ))}
              </div>

              <div className="hidden sm:block w-px h-7 bg-[#1f2e24]/12 shrink-0" />

              {/* 6 Color Palettes */}
              <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Cores do catavento">
                {PINWHEEL_PALETTES.map((pal) => {
                  const active = plantConfig.palette === pal.id;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => handleUpdatePlantConfig({ palette: pal.id })}
                      title={pal.label}
                      aria-label={`Cores ${pal.label}`}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#2d6a4f] ring-offset-2 ring-offset-[#fbf9f4] scale-105'
                          : 'hover:scale-105'
                      }`}
                      style={{
                        background: `conic-gradient(${pal.colors[0]} 0deg 120deg, ${pal.colors[1]} 120deg 240deg, ${pal.colors[2]} 240deg 360deg)`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Contextual Sub-Bar: Interactive Wind Compass & Intensity */}
          {tool === 'vento' && (
            <WindCompass
              wind={wind}
              onChangeWind={handleChangeWind}
              onTriggerGust={() => controllerRef.current?.triggerGustAtCenter()}
            />
          )}

          {/* Primary 4-Tool Bottom Dock (Large Kid-Friendly Touch Targets) */}
          <nav
            aria-label="Ferramentas do prado"
            className="flex items-center gap-1.5 p-1.5 bg-[#fbf9f4]/95 border border-[#1f2e24]/14 rounded-2xl shadow-lg overflow-x-auto no-scrollbar max-w-[94vw]"
          >
            {(
              [
                { id: 'explorar', label: 'Explorar', icon: Hand },
                { id: 'plantar', label: 'Plantar', icon: PlusCircle },
                { id: 'soprar', label: 'Soprar', icon: Wind },
                { id: 'vento', label: 'Vento', icon: Compass },
              ] as { id: InteractionTool; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTool(item.id)}
                  className={`flex items-center gap-2 px-4 sm:px-5 min-h-[48px] rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2d6a4f] text-[#fbf9f4] shadow-sm'
                      : 'text-[#223227] hover:bg-[#eef3e8]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </div>
  );
}
