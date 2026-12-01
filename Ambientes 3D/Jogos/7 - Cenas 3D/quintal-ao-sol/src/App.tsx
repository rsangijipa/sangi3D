import { useCallback, useEffect, useRef, useState } from 'react';
import { Sun, RefreshCw } from 'lucide-react';
import { ImmersiveHUD } from './components/ImmersiveHUD';
import {
  CLOTHESPIN_COLORS,
  type CameraPreset,
  type EngineSnapshot,
  type LightPreset,
  type PanelId,
  type QualitySetting,
  type SensorySettings,
  type ToolMode,
  type WindLevel,
} from './types';
import type { BackyardEngine } from './engine/BackyardEngine';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const DEFAULT_SENSORY: SensorySettings = {
  masterVolume: 0.72,
  ambienceVolume: 0.65,
  sfxVolume: 0.85,
  muted: false,
  voiceGuidance: false,
  lightIntensity: 1.0,
  reducedParticles: false,
  reducedMotion: getInitialReducedMotion(),
  contemplativeMode: false,
};

const EMPTY_SNAPSHOT: EngineSnapshot = {
  garments: [],
  selectedGarmentId: null,
  activeTool: 'pendurar',
  selectedPinColorId: CLOTHESPIN_COLORS[0].id,
  lightPreset: 'sol_pleno',
  windLevel: 'vento_suave',
  cameraPreset: 'geral',
  canUndo: false,
  qualitySetting: 'auto',
  activeQuality: 'equilibrada',
  detectedQuality: 'equilibrada',
  statusMessage: 'Preparando o quintal ensolarado…',
  isPaused: false,
  contextLost: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BackyardEngine | null>(null);

  const [snapshot, setSnapshot] = useState<EngineSnapshot>(EMPTY_SNAPSHOT);
  const [sensory, setSensory] = useState<SensorySettings>(DEFAULT_SENSORY);
  const [activePanel, setActivePanel] = useState<PanelId>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(6);
  const [loadPhrase, setLoadPhrase] = useState('Abrindo as janelas para o quintal…');
  const [initError, setInitError] = useState<string | null>(null);

  // Dynamic import of the 3D engine package so initial shell renders immediately
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let cancelled = false;
    let instance: BackyardEngine | null = null;

    (async () => {
      try {
        const mod = await import('./engine/BackyardEngine');
        if (cancelled) return;
        instance = new mod.BackyardEngine(mountEl, DEFAULT_SENSORY, {
          onSnapshot: (snap) => {
            if (!cancelled) setSnapshot(snap);
          },
          onProgress: (p, phrase) => {
            if (!cancelled) {
              setLoadProgress(p);
              setLoadPhrase(phrase);
            }
          },
        });
        engineRef.current = instance;
        await instance.init();
        if (!cancelled) {
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setInitError(
            err instanceof Error
              ? err.message
              : 'Não foi possível iniciar o ambiente 3D neste navegador.'
          );
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      instance?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts: H = collapse/expand HUD, Esc = close panel, Z/Ctrl+Z = undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setActivePanel(null);
      } else if (e.key === 'h' || e.key === 'H') {
        setCollapsed((prev) => {
          const next = !prev;
          try {
            window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
          } catch {
            // ignore
          }
          return next;
        });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        engineRef.current?.undo();
      } else if (e.key === '1') {
        engineRef.current?.setTool('pendurar');
      } else if (e.key === '2') {
        engineRef.current?.setTool('pregador');
      } else if (e.key === '3') {
        engineRef.current?.setTool('recolher');
      } else if (e.key === '4') {
        engineRef.current?.setTool('observar');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fullscreen sync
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
        // ignore
      }
      if (next) setActivePanel(null);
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

  const handleUpdateSensory = useCallback((next: SensorySettings) => {
    setSensory(next);
    engineRef.current?.updateSensory(next);
  }, []);

  const handleSetTool = useCallback((t: ToolMode) => engineRef.current?.setTool(t), []);
  const handleSelectGarment = useCallback((id: string) => engineRef.current?.selectGarment(id), []);
  const handleHangNextSlot = useCallback(() => engineRef.current?.hangSelectedInNextSlot(), []);
  const handleSelectPinColor = useCallback((c: string) => engineRef.current?.selectPinColor(c), []);
  const handleTogglePin = useCallback(
    (id: string) => engineRef.current?.toggleOrColorPinOnGarment(id),
    []
  );
  const handleCollect = useCallback((id: string) => engineRef.current?.collectGarment(id), []);
  const handleTriggerGust = useCallback(() => engineRef.current?.triggerWindGust(), []);
  const handleSetLight = useCallback((p: LightPreset) => engineRef.current?.setLightPreset(p), []);
  const handleSetWind = useCallback((w: WindLevel) => engineRef.current?.setWindLevel(w), []);
  const handleSetCamera = useCallback((c: CameraPreset) => engineRef.current?.setCameraPreset(c), []);
  const handleUndo = useCallback(() => engineRef.current?.undo(), []);
  const handleReset = useCallback(() => engineRef.current?.resetYard(), []);
  const handleTogglePause = useCallback(
    () => engineRef.current?.setPaused(!snapshot.isPaused),
    [snapshot.isPaused]
  );
  const handleSetQuality = useCallback(
    (q: QualitySetting) => engineRef.current?.setQualitySetting(q),
    []
  );

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#e8dfd0]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Cena 3D interativa do quintal ensolarado com varais, roupas e pregadores"
      />

      {/* Immersive HUD Overlay */}
      {!loading && !initError && !snapshot.contextLost && (
        <ImmersiveHUD
          snapshot={snapshot}
          sensory={sensory}
          activePanel={activePanel}
          collapsed={collapsed}
          isFullscreen={isFullscreen}
          onToggleCollapse={handleToggleCollapse}
          onSetPanel={setActivePanel}
          onSetTool={handleSetTool}
          onSelectGarment={handleSelectGarment}
          onHangNextSlot={handleHangNextSlot}
          onSelectPinColor={handleSelectPinColor}
          onTogglePinOnGarment={handleTogglePin}
          onCollectGarment={handleCollect}
          onTriggerGust={handleTriggerGust}
          onSetLightPreset={handleSetLight}
          onSetWindLevel={handleSetWind}
          onSetCameraPreset={handleSetCamera}
          onUndo={handleUndo}
          onReset={handleReset}
          onTogglePause={handleTogglePause}
          onToggleFullscreen={handleToggleFullscreen}
          onUpdateSensory={handleUpdateSensory}
          onSetQuality={handleSetQuality}
        />
      )}

      {/* Cozy Loading Screen */}
      {loading && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#f2e8d7] p-6 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c76b30]/15 text-[#c76b30]">
            <Sun className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="font-display mt-4 text-3xl font-bold text-[#2a1f16]">Quintal ao Sol</h1>
          <p className="mt-2 text-sm font-medium text-[#5c4a3a]">{loadPhrase}</p>
          <div className="mt-5 h-2.5 w-64 overflow-hidden rounded-full bg-[#3a2b1e]/15">
            <div
              className="h-full rounded-full bg-[#c76b30] transition-all duration-300"
              style={{ width: `${Math.max(8, loadProgress)}%` }}
            />
          </div>
        </div>
      )}

      {/* WebGL Context Lost / Error Recovery Card (never a black screen) */}
      {(initError || snapshot.contextLost) && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#f2e8d7] p-6">
          <div className="max-w-md rounded-2xl border border-[#3a2b1e]/15 bg-[#fcf8f1] p-6 text-center shadow-lg">
            <h2 className="font-display text-2xl font-bold text-[#2a1f16]">
              O quintal precisou descansar um instante
            </h2>
            <p className="mt-2 text-sm text-[#5c4a3a]">
              {initError ||
                'O contexto gráfico 3D foi interrompido. Você pode reabrir no modo Leve para uma experiência mais suave.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setQualitySetting('leve');
                  window.location.reload();
                }}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#c76b30] px-5 py-2.5 text-sm font-semibold text-[#fffdf9] hover:bg-[#b05c27]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Abrir no modo Leve</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
