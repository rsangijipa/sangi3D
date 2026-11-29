import { useCallback, useEffect, useRef, useState } from 'react';
import { JellyWorld } from './scene/JellyWorld';
import { ActivePanel, ImmersiveHUD } from './components/ImmersiveHUD';
import {
  CameraViewId,
  ResolvedQuality,
  SensorySettings,
  SpawnConfig,
  ToolMode,
} from './types/jelly';

const CONTROLS_STORAGE_KEY = 'ambientes:controles-recolhidos';

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getInitialControlsHidden(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CONTROLS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<JellyWorld | null>(null);

  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingPhrase, setLoadingPhrase] = useState('Preparando a mesa do ateliê…');
  const [isReady, setIsReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [tool, setTool] = useState<ToolMode>('squeeze');
  const [cameraView, setCameraView] = useState<CameraViewId>('table');
  const [statusMessage, setStatusMessage] = useState('');
  const [canUndo, setCanUndo] = useState(false);
  const [jellyCount, setJellyCount] = useState(6);

  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [controlsHidden, setControlsHidden] = useState<boolean>(getInitialControlsHidden);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [detectedQuality, setDetectedQuality] = useState<ResolvedQuality>('equilibrada');

  const [settings, setSettings] = useState<SensorySettings>(() => ({
    volume: 0.65,
    muted: false,
    voiceHints: false,
    lightPreset: 'golden',
    lightIntensity: 1.0,
    reducedParticles: false,
    reducedMotion: getInitialReducedMotion(),
    contemplativeMode: false,
    qualitySetting: 'auto',
  }));

  const [spawnConfig, setSpawnConfig] = useState<SpawnConfig>({
    flavorId: 'morango',
    consistency: 'elastic',
    shape: 'cube',
    size: 'md',
  });

  // Mount Three.js world exactly once inside isolated ref container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const world = new JellyWorld(container, settings, {
      onLoadingProgress: (progress, phrase) => {
        setLoadingProgress(progress);
        setLoadingPhrase(phrase);
      },
      onReady: (gpuInfo) => {
        setDetectedQuality(gpuInfo.detected);
        setIsReady(true);
      },
      onStatus: (message, undoable, count) => {
        setStatusMessage(message);
        setCanUndo(undoable);
        setJellyCount(count);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    worldRef.current = world;

    return () => {
      world.dispose();
      worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts: H collapses controls, Esc closes panels, 1-5 select tools, Space shakes tray
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setActivePanel('none');
      } else if (e.key === 'h' || e.key === 'H') {
        setControlsHidden((prev) => {
          const next = !prev;
          try {
            window.localStorage.setItem(CONTROLS_STORAGE_KEY, next ? '1' : '0');
          } catch {
            // ignore storage errors
          }
          return next;
        });
      } else if (e.key === '1') {
        handleSelectTool('squeeze');
      } else if (e.key === '2') {
        handleSelectTool('stack');
      } else if (e.key === '3') {
        handleSelectTool('slice');
      } else if (e.key === '4') {
        handleSelectTool('mix');
      } else if (e.key === '5') {
        handleSelectTool('shake');
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        worldRef.current?.undo();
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
  }, []);

  const handleSelectTool = useCallback((nextTool: ToolMode) => {
    setTool(nextTool);
    worldRef.current?.setTool(nextTool);
  }, []);

  const handleSelectCameraView = useCallback((view: CameraViewId) => {
    setCameraView(view);
    worldRef.current?.flyToCamera(view);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<SensorySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      worldRef.current?.updateSettings(next);
      if (patch.contemplativeMode) {
        setActivePanel('none');
      }
      return next;
    });
  }, []);

  const handleToggleControlsHidden = useCallback(() => {
    setControlsHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CONTROLS_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleTogglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      worldRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const handleSpawnJelly = useCallback(() => {
    worldRef.current?.spawnJelly(
      spawnConfig.flavorId,
      spawnConfig.consistency,
      spawnConfig.shape,
      spawnConfig.size,
    );
  }, [spawnConfig]);

  const handleSwitchToLightRecovery = useCallback(() => {
    handleUpdateSettings({ qualitySetting: 'leve', reducedParticles: true });
    window.location.reload();
  }, [handleUpdateSettings]);

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#ECE2D4]">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Cena tridimensional interativa de blocos de gelatina translúcida"
      />

      {/* Immersive Cozy HUD Overlay */}
      {isReady && !contextLost && (
        <ImmersiveHUD
          tool={tool}
          onSelectTool={handleSelectTool}
          cameraView={cameraView}
          onSelectCameraView={handleSelectCameraView}
          statusMessage={statusMessage}
          canUndo={canUndo}
          jellyCount={jellyCount}
          onUndo={() => worldRef.current?.undo()}
          onReset={() => worldRef.current?.reset()}
          activePanel={activePanel}
          onTogglePanel={setActivePanel}
          controlsHidden={controlsHidden}
          onToggleControlsHidden={handleToggleControlsHidden}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          isPaused={isPaused}
          onTogglePause={handleTogglePause}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          detectedQuality={detectedQuality}
          spawnConfig={spawnConfig}
          onUpdateSpawnConfig={(patch) => setSpawnConfig((prev) => ({ ...prev, ...patch }))}
          onSpawnJelly={handleSpawnJelly}
        />
      )}

      {/* Cozy Ceramic Loading Screen */}
      {!isReady && !contextLost && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#F4EBE0] px-6 text-center">
          <div className="w-full max-w-sm">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#2F241D]">
              Atelier Gelatina
            </h1>
            <p className="mt-2 text-sm font-medium text-[#6F5C4E]">{loadingPhrase}</p>
            <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-[#2F241D]/12">
              <div
                className="h-full rounded-full bg-[#D95D39] transition-all duration-300"
                style={{ width: `${Math.max(8, loadingProgress)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Graceful WebGL Context Loss Recovery */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#F4EBE0] p-6">
          <div className="w-full max-w-md rounded-2xl border border-[#2F241D]/12 bg-[#FFFBF4] p-6 text-center shadow-lg">
            <h2 className="font-display text-xl font-bold text-[#2F241D]">
              O gráfico precisou descansar um instante
            </h2>
            <p className="mt-2 text-sm text-[#6F5C4E]">
              A conexão gráfica do navegador foi interrompida. Você pode recarregar o ateliê no modo Leve para uma experiência ainda mais fluida.
            </p>
            <button
              type="button"
              onClick={handleSwitchToLightRecovery}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#D95D39] px-5 text-sm font-semibold text-[#FFFBF4] hover:bg-[#C4502E]"
            >
              Abrir em modo Leve
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
