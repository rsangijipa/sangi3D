import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SENSORY_SETTINGS,
  type BathEngineState,
  type InteractionTool,
  type SensorySettings,
  type ToyKind,
} from './types/bath';
import type { BathExperience } from './scene/BathExperience';
import { BathHUD } from './components/BathHUD';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ToysPopover } from './components/ToysPopover';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

const INITIAL_ENGINE_STATE: BathEngineState = {
  tool: 'play',
  faucetOn: false,
  waterLevel: 0.68,
  foamCount: 0,
  toyCount: 6,
  cameraPreset: 'geral',
  detectedQuality: 'equilibrada',
  activeQuality: 'equilibrada',
  canUndo: false,
  statusMessage: 'Toque na água, mova os patinhos ou ligue a torneira.',
  isPaused: false,
  contextLost: false,
};

/**
 * Non-blocking frame yield that never hangs in background tabs.
 */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(finish);
    window.setTimeout(finish, 60);
  });
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BathExperience | null>(null);

  const [engineState, setEngineState] = useState<BathEngineState>(INITIAL_ENGINE_STATE);
  const [settings, setSettings] = useState<SensorySettings>(DEFAULT_SENSORY_SETTINGS);
  const [loadingProgress, setLoadingProgress] = useState(0.12);
  const [loadingPhrase, setLoadingPhrase] = useState('Aquecendo o banheirinho…');
  const [isReady, setIsReady] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toysOpen, setToysOpen] = useState(false);
  const [toyCounts, setToyCounts] = useState<Record<ToyKind, number>>({
    'duck-mama': 1,
    'duck-baby-yellow': 1,
    'duck-baby-mint': 1,
    sailboat: 1,
    whale: 1,
    starfish: 1,
    'bath-cup': 0,
  });

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Persist HUD collapsed preference across sessions
  const updateCollapsed = useCallback((next: boolean) => {
    setCollapsed(next);
    if (next) {
      setSettingsOpen(false);
      setToysOpen(false);
    }
    try {
      localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // storage optional
    }
  }, []);

  // Dynamically load & initialize the 3D scene engine once in an isolated canvas mount container
  useEffect(() => {
    let cancelled = false;
    let instance: BathExperience | null = null;

    const boot = async () => {
      const mount = canvasMountRef.current;
      if (!mount) return;

      await nextFrame();
      if (cancelled) return;

      const mod = await import('./scene/BathExperience');
      if (cancelled) return;

      instance = new mod.BathExperience(mount, DEFAULT_SENSORY_SETTINGS, {
        onStateChange: (next) => {
          if (!cancelled) setEngineState(next);
        },
        onProgress: (p, phrase) => {
          if (!cancelled) {
            setLoadingProgress(p);
            setLoadingPhrase(phrase);
          }
        },
        onReady: () => {
          if (!cancelled) {
            window.setTimeout(() => {
              if (!cancelled) setIsReady(true);
            }, 220);
          }
        },
      });

      engineRef.current = instance;
      setToyCounts(instance.getToyCounts());
    };

    boot().catch(() => {
      if (!cancelled) setIsReady(true);
    });

    return () => {
      cancelled = true;
      if (instance) {
        instance.dispose();
      }
      engineRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts: H toggles collapsed HUD, Esc closes panels, Space toggles faucet
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setToysOpen(false);
      } else if (e.key === 'h' || e.key === 'H') {
        updateCollapsed(!collapsed);
      } else if (e.key === '1') {
        engineRef.current?.setTool('play');
      } else if (e.key === '2') {
        engineRef.current?.setTool('waves');
      } else if (e.key === '3') {
        engineRef.current?.setTool('foam');
      } else if (e.key === 'f' || e.key === 'F') {
        engineRef.current?.toggleFaucet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collapsed, updateCollapsed]);

  // Fullscreen change listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSettingsChange = useCallback(
    (patch: Partial<SensorySettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        engineRef.current?.applySensorySettings(next);
        if (patch.contemplativeMode === true) {
          updateCollapsed(true);
        }
        return next;
      });
    },
    [updateCollapsed],
  );

  const handleSelectTool = useCallback((tool: InteractionTool) => {
    engineRef.current?.setTool(tool);
  }, []);

  const handleToggleFaucet = useCallback(() => {
    engineRef.current?.toggleFaucet();
  }, []);

  const handleAdjustWater = useCallback((delta: number) => {
    engineRef.current?.adjustWaterLevel(delta);
  }, []);

  const handleSetWaterLevel = useCallback((level: number) => {
    engineRef.current?.setWaterLevel(level, false);
  }, []);

  const handleAddToy = useCallback((kind: ToyKind) => {
    engineRef.current?.addToy(kind);
    if (engineRef.current) setToyCounts(engineRef.current.getToyCounts());
  }, []);

  const handleRemoveToy = useCallback((kind: ToyKind) => {
    engineRef.current?.removeToy(kind);
    if (engineRef.current) setToyCounts(engineRef.current.getToyCounts());
  }, []);

  const handlePumpSoap = useCallback(() => {
    engineRef.current?.pumpSoapBottle();
  }, []);

  const handleClearFoam = useCallback(() => {
    engineRef.current?.clearFoam();
  }, []);

  const handleUndo = useCallback(() => {
    engineRef.current?.undo();
    if (engineRef.current) setToyCounts(engineRef.current.getToyCounts());
  }, []);

  const handleReset = useCallback(() => {
    engineRef.current?.resetEnvironment();
    if (engineRef.current) setToyCounts(engineRef.current.getToyCounts());
  }, []);

  const handleToggleMute = useCallback(() => {
    handleSettingsChange({ muted: !settings.muted });
  }, [handleSettingsChange, settings.muted]);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.setPaused(!engineState.isPaused);
  }, [engineState.isPaused]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const isNight = settings.lightingMood === 'noite';

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#e6f1f2]">
      {/* Dedicated isolated WebGL canvas container (never torn down by React state updates) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Banheira infantil tridimensional interativa"
      />

      {/* Interactive Minimalist HUD */}
      <BathHUD
        state={engineState}
        settings={settings}
        collapsed={collapsed}
        isFullscreen={isFullscreen}
        toysOpen={toysOpen}
        onToggleCollapse={() => updateCollapsed(!collapsed)}
        onSelectTool={handleSelectTool}
        onToggleFaucet={handleToggleFaucet}
        onAdjustWater={handleAdjustWater}
        onSetWaterLevel={handleSetWaterLevel}
        onToggleToys={() => {
          setSettingsOpen(false);
          setToysOpen((v) => !v);
          if (engineRef.current) setToyCounts(engineRef.current.getToyCounts());
        }}
        onCycleCamera={() => engineRef.current?.cycleCameraPreset()}
        onUndo={handleUndo}
        onReset={handleReset}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onOpenSettings={() => {
          setToysOpen(false);
          setSettingsOpen(true);
        }}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {/* On-demand Toy Basket Popover */}
      <ToysPopover
        open={toysOpen && !collapsed}
        isNight={isNight}
        counts={toyCounts}
        onAddToy={handleAddToy}
        onRemoveToy={handleRemoveToy}
        onPumpSoap={handlePumpSoap}
        onClearFoam={handleClearFoam}
        onClose={() => setToysOpen(false)}
      />

      {/* On-demand Settings & Sensory Accessibility Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        isNight={isNight}
        settings={settings}
        detectedQuality={engineState.detectedQuality}
        onClose={() => setSettingsOpen(false)}
        onChange={handleSettingsChange}
      />

      {/* WebGL Context Lost Recovery Card */}
      {engineState.contextLost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#e6f1f2]/95">
          <div className="max-w-sm w-full rounded-3xl bg-white border border-[#1e323d]/12 shadow-xl p-6 text-center flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold text-[#1e323d]">
              Pausa rápida no gráfico 3D
            </h2>
            <p className="text-sm text-[#516876]">
              O navegador precisou descansar a placa de vídeo. Você pode continuar brincando no modo Leve.
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.forceLightModeAfterContextLoss()}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-[#0d9488] text-white font-semibold text-sm cursor-pointer hover:bg-[#0f766e]"
            >
              Continuar no Modo Leve
            </button>
          </div>
        </div>
      )}

      {/* Cozy Loading Screen Overlay */}
      {!isReady && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#e8f3f4] transition-opacity duration-300"
          role="status"
          aria-live="polite"
        >
          <div className="max-w-xs w-full text-center flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-3xl bg-[#0d9488] text-white flex items-center justify-center shadow-lg">
              <span className="font-display text-2xl font-bold">3D</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#1e323d]">
              Banho de Espuma
            </h1>
            <div className="w-full h-3 rounded-full bg-[#1e323d]/12 overflow-hidden">
              <div
                className="h-full bg-[#0d9488] rounded-full transition-all duration-200"
                style={{ width: `${Math.round(loadingProgress * 100)}%` }}
              />
            </div>
            <p className="text-sm font-medium text-[#4a6370]">{loadingPhrase}</p>
          </div>
        </div>
      )}
    </main>
  );
}
