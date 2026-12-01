import { useCallback, useEffect, useRef, useState } from 'react';
import { Cloud } from 'lucide-react';
import { ImmersiveHUD } from './components/ImmersiveHUD';
import { CloudSanctuaryApp } from './engine/CloudSanctuaryApp';
import {
  CameraViewId,
  CloudShapeId,
  CloudTool,
  QualityTier,
  SelectedCloudSummary,
  SensorySettings,
  WeatherPresetId,
} from './engine/types';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getInitialCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CloudSanctuaryApp | null>(null);

  const [ready, setReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState(8);
  const [loadPhrase, setLoadPhrase] = useState('Reunindo nuvens macias…');
  const [contextLost, setContextLost] = useState(false);

  const [activeTool, setActiveTool] = useState<CloudTool>('juntar');
  const [weather, setWeather] = useState<WeatherPresetId>('manha');
  const [selectedCloud, setSelectedCloud] = useState<SelectedCloudSummary | null>(null);
  const [cloudCount, setCloudCount] = useState(4);
  const [canUndo, setCanUndo] = useState(false);
  const [detectedQuality, setDetectedQuality] = useState<QualityTier>('equilibrada');
  const [statusMessage, setStatusMessage] = useState('');
  const [cloudPovActive, setCloudPovActive] = useState(false);

  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed);
  const [openPanel, setOpenPanel] = useState<'none' | 'settings' | 'camera' | 'shapes'>('none');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [settings, setSettings] = useState<SensorySettings>(() => ({
    ambienceVolume: 0.45,
    sfxVolume: 0.65,
    voiceEnabled: false,
    brightness: 1.0,
    particles: 'normal',
    reducedMotion: getInitialReducedMotion(),
    contemplative: false,
    quality: 'auto',
  }));

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Mount Three.js engine once inside isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const app = new CloudSanctuaryApp(mount, settingsRef.current, {
      onStatus: (msg, speak) => {
        setStatusMessage(msg);
        if (speak) {
          app.audio.speak(msg);
        }
      },
      onSelectionChange: (sel) => setSelectedCloud(sel),
      onCloudCountChange: (count) => setCloudCount(count),
      onUndoAvailableChange: (avail) => setCanUndo(avail),
      onDetectedQuality: (tier) => setDetectedQuality(tier),
      onLoadProgress: (progress, phrase) => {
        setLoadProgress(progress);
        setLoadPhrase(phrase);
      },
      onReady: () => setReady(true),
      onContextLost: () => setContextLost(true),
      onCloudPovChange: (active) => setCloudPovActive(active),
    });

    engineRef.current = app;

    return () => {
      app.dispose();
      engineRef.current = null;
    };
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage quota errors
      }
      if (next) setOpenPanel('none');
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

  const handleSelectTool = useCallback((tool: CloudTool) => {
    setActiveTool(tool);
    setOpenPanel((p) => (p === 'shapes' ? 'none' : p));
    engineRef.current?.setTool(tool);
  }, []);

  const handleSelectWeather = useCallback((w: WeatherPresetId) => {
    setWeather(w);
    engineRef.current?.setWeatherPreset(w);
  }, []);

  const handleSelectCamera = useCallback((view: CameraViewId) => {
    engineRef.current?.flyToCameraView(view);
  }, []);

  const handleApplyShape = useCallback((shape: CloudShapeId) => {
    engineRef.current?.applyShapeToSelected(shape);
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<SensorySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.updateSettings(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts for full accessibility (1-4 tools, H collapse, Esc close, Z undo, F fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (openPanel !== 'none') {
          setOpenPanel('none');
        } else if (cloudPovActive) {
          engineRef.current?.exitCloudPov();
        }
      } else if (key === 'h') {
        handleToggleCollapse();
      } else if (key === '1') {
        handleSelectTool('juntar');
      } else if (key === '2') {
        handleSelectTool('esticar');
      } else if (key === '3') {
        handleSelectTool('modelar');
      } else if (key === '4') {
        handleSelectTool('separar');
      } else if (key === 'z' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
        engineRef.current?.undo();
      } else if (key === 'f' && !e.ctrlKey && !e.metaKey) {
        handleToggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openPanel, cloudPovActive, handleToggleCollapse, handleSelectTool, handleToggleFullscreen]);

  const handleRecoverLightMode = () => {
    setContextLost(false);
    handleUpdateSettings({ quality: 'leve', particles: 'minimas' });
    engineRef.current?.forceLightQuality();
    window.location.reload();
  };

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-gradient-to-b from-[#7cb3e8] via-[#b8d8f5] to-[#f8ead8]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Ambiente 3D interativo acima das nuvens"
      />

      {/* Interactive Immersive HUD */}
      {ready && !contextLost && (
        <ImmersiveHUD
          activeTool={activeTool}
          onSelectTool={handleSelectTool}
          weather={weather}
          onSelectWeather={handleSelectWeather}
          onSelectCamera={handleSelectCamera}
          onApplyShape={handleApplyShape}
          onSpawnCloud={() => engineRef.current?.spawnNewCloud()}
          onUndo={() => engineRef.current?.undo()}
          canUndo={canUndo}
          onReset={() => engineRef.current?.resetEnvironment()}
          selectedCloud={selectedCloud}
          cloudCount={cloudCount}
          onSelectTint={(hex) => engineRef.current?.setSelectedTint(hex)}
          onScaleCloud={(f) => engineRef.current?.adjustSelectedScale(f)}
          onRemoveCloud={() => engineRef.current?.removeSelectedCloud()}
          onEnterCloudPov={() => engineRef.current?.enterCloudPov()}
          onExitCloudPov={() => engineRef.current?.exitCloudPov()}
          cloudPovActive={cloudPovActive}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          detectedQuality={detectedQuality}
          statusMessage={statusMessage}
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          openPanel={openPanel}
          onSetOpenPanel={setOpenPanel}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* Atmospheric Loading Veil */}
      {!ready && !contextLost && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 bg-gradient-to-b from-[#6ea8e0] via-[#b0d4f4] to-[#fbead7] text-slate-800 transition-opacity duration-500"
          role="progressbar"
          aria-valuenow={loadProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Carregando Ateliê das Nuvens"
        >
          <div className="w-16 h-16 rounded-2xl bg-white/85 flex items-center justify-center shadow-lg shadow-sky-900/10 mb-5">
            <Cloud className="w-9 h-9 text-sky-600" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-800 mb-2">
            Ateliê das Nuvens
          </h1>
          <p className="text-sm sm:text-base text-slate-700 mb-6 text-center">{loadPhrase}</p>
          <div className="w-64 h-2.5 rounded-full bg-white/60 overflow-hidden shadow-inner">
            <div
              className="h-full bg-sky-600 rounded-full transition-all duration-300"
              style={{ width: `${loadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Graceful WebGL Context Loss Recovery */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-gradient-to-b from-[#6ea8e0] to-[#e9eef6]">
          <div className="max-w-md w-full rounded-2xl bg-white p-6 shadow-xl text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <Cloud className="w-6 h-6" />
            </div>
            <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
              O céu precisou de uma pequena pausa
            </h2>
            <p className="text-sm text-slate-600 mb-5">
              O gráfico 3D foi interrompido pelo dispositivo. Você pode reabrir no modo Leve para uma experiência mais suave.
            </p>
            <button
              type="button"
              onClick={handleRecoverLightMode}
              className="min-h-[48px] px-6 rounded-xl bg-sky-600 text-white font-semibold text-sm hover:bg-sky-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              Reabrir no modo Leve
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
