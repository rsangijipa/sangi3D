import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, RefreshCw } from 'lucide-react';
import type { BeachEngine } from './beach/engine';
import {
  CameraPresetId,
  createInitialCollection,
  EngineStatus,
  SensorySettings,
  SPECIMEN_LIST,
} from './beach/types';
import { ActivePanel, BottomDock } from './components/BottomDock';
import { CollectionPanel } from './components/CollectionPanel';
import { LightPanel } from './components/LightPanel';
import { LoadingOverlay } from './components/LoadingOverlay';
import { SettingsPanel } from './components/SettingsPanel';
import { TopBar } from './components/TopBar';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';
const SETTINGS_STORAGE_KEY = 'enseada-serena:ajustes:v1';

const CAMERA_CYCLE_ORDER: CameraPresetId[] = ['geral', 'beira', 'perto', 'cima'];

function loadInitialSettings(): SensorySettings {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const defaults: SensorySettings = {
    ambientVolume: 0.72,
    sfxVolume: 0.78,
    muted: false,
    brightness: 1.0,
    reduceParticles: false,
    reduceMotion: Boolean(prefersReduced),
    contemplativeMode: false,
    voiceGuide: false,
    qualityPref: 'auto',
  };

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...defaults, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return defaults;
}

function loadInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BeachEngine | null>(null);

  const [settings, setSettings] = useState<SensorySettings>(loadInitialSettings);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(loadInitialCollapsed);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [status, setStatus] = useState<EngineStatus>(() => ({
    loading: true,
    progress: 6,
    loadingMessage: 'Abrindo a enseada…',
    contextLost: false,
    detectedQuality: 'equilibrada',
    activeQuality: 'equilibrada',
    activeTool: 'explore',
    brushSize: 'medium',
    activePlaceType: 'vieira-coral',
    lightPreset: 'manha',
    cameraPreset: 'geral',
    selectedObject: null,
    viewingFromObject: false,
    canUndo: false,
    statusMessage: 'Toque nas conchas para recolher ou escolha uma ferramenta para brincar na areia.',
    collection: createInitialCollection(),
    thumbnails: {},
    beachObjectCount: 0,
  }));

  const initialSettingsRef = useRef(settings);

  // Mount the 3D BeachEngine once via dynamic import in its own chunk
  useEffect(() => {
    let cancelled = false;
    const container = canvasContainerRef.current;
    if (!container) return;

    (async () => {
      try {
        const mod = await import('./beach/engine');
        if (cancelled) return;
        const engine = new mod.BeachEngine(container, initialSettingsRef.current, (nextStatus) => {
          if (!cancelled) {
            setStatus(nextStatus);
          }
        });
        engineRef.current = engine;
        await engine.init();
      } catch (err) {
        // Recover once if a dynamic chunk vanished after a fresh deployment
        const reloadKey = 'enseada-serena:chunk-reloaded';
        if (!sessionStorage.getItem(reloadKey)) {
          sessionStorage.setItem(reloadKey, '1');
          window.location.reload();
        } else {
          console.error('Erro ao iniciar a enseada 3D:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const persistCollapsed = useCallback((next: boolean) => {
    setHudCollapsed(next);
    if (next) setActivePanel(null);
    try {
      localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  const handleSettingsChange = useCallback((next: SensorySettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    engineRef.current?.updateSettings(next);
    if (next.contemplativeMode) {
      setActivePanel(null);
    }
  }, []);

  // Global keyboard shortcuts (H = collapse, Esc = close panels/POV, Ctrl+Z = undo, 1-5 = tools)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        persistCollapsed(!hudCollapsed);
        return;
      }

      if (e.key === 'Escape') {
        if (activePanel) {
          setActivePanel(null);
        } else if (status.viewingFromObject) {
          engineRef.current?.exitViewFromObject(true);
        } else if (status.selectedObject) {
          engineRef.current?.selectItem(null);
        } else if (settings.contemplativeMode) {
          handleSettingsChange({ ...settings, contemplativeMode: false });
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        engineRef.current?.undo();
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '1') engineRef.current?.setTool('explore');
        else if (e.key === '2') engineRef.current?.setTool('draw');
        else if (e.key === '3') engineRef.current?.setTool('sculpt');
        else if (e.key === '4') engineRef.current?.setTool('dig');
        else if (e.key === '5') engineRef.current?.setTool('wet');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePanel,
    handleSettingsChange,
    hudCollapsed,
    persistCollapsed,
    settings,
    status.selectedObject,
    status.viewingFromObject,
  ]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleCycleCamera = useCallback(() => {
    const idx = CAMERA_CYCLE_ORDER.indexOf(status.cameraPreset);
    const next = CAMERA_CYCLE_ORDER[(idx + 1) % CAMERA_CYCLE_ORDER.length];
    engineRef.current?.flyToCameraPreset(next);
  }, [status.cameraPreset]);

  const discoveredCount = SPECIMEN_LIST.filter(
    (s) => status.collection.discovered[s.id]
  ).length;

  const isNight = status.lightPreset === 'luar';
  const hideAllControls = hudCollapsed || settings.contemplativeMode;

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden">
      {/* Isolated Full-Viewport WebGL 3D Canvas Container */}
      <div
        ref={canvasContainerRef}
        className="fixed inset-0 h-full w-full"
        aria-label="Cenário interativo em 3D da Enseada Serena"
      />

      {/* Cozy Coastal Loading Overlay */}
      {status.loading && (
        <LoadingOverlay progress={status.progress} message={status.loadingMessage} />
      )}

      {/* WebGL Context Lost Friendly Recovery Overlay (never black screen) */}
      {status.contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#f4ece0]/95 p-6 text-center text-[#1d2c35]"
        >
          <div className="max-w-sm rounded-2xl border border-[#26353d]/15 bg-white p-6 shadow-xl">
            <h2 className="font-display text-xl font-semibold">A praia precisou descansar um instante</h2>
            <p className="mt-2 text-sm text-[#54656e]">
              O recurso gráfico do navegador foi pausado. Você pode continuar jogando no modo Leve.
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.recoverWithLightQuality()}
              className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0d7c85] px-5 text-sm font-semibold text-white hover:bg-[#0a656d]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Continuar em Modo Leve
            </button>
          </div>
        </div>
      )}

      {/* Immersive HUD Overlay ("Barra Imersiva") */}
      {!status.loading && !status.contextLost && (
        <>
          {hideAllControls ? (
            <div className="pointer-events-none fixed right-4 bottom-4 z-30 safe-bottom">
              <button
                type="button"
                onClick={() => {
                  if (settings.contemplativeMode) {
                    handleSettingsChange({ ...settings, contemplativeMode: false });
                  }
                  persistCollapsed(false);
                }}
                aria-label="Mostrar controles (tecla H)"
                className={`pointer-events-auto flex min-h-[46px] items-center gap-2 rounded-2xl border px-4 text-sm font-semibold shadow-lg transition-colors ${
                  isNight
                    ? 'border-white/18 bg-[#132233]/90 text-[#eef4fa] hover:bg-[#1a2f46]'
                    : 'border-[#26353d]/14 bg-[#fcf8f1]/92 text-[#1d2c35] hover:bg-white'
                }`}
              >
                <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                Mostrar controles
              </button>
            </div>
          ) : (
            <>
              <TopBar
                discoveredCount={discoveredCount}
                totalSpecies={SPECIMEN_LIST.length}
                totalCollected={status.collection.totalCollected}
                lightPreset={status.lightPreset}
                cameraPreset={status.cameraPreset}
                muted={settings.muted}
                voiceGuide={settings.voiceGuide}
                isFullscreen={isFullscreen}
                onToggleMute={() =>
                  handleSettingsChange({ ...settings, muted: !settings.muted })
                }
                onToggleVoice={() =>
                  handleSettingsChange({ ...settings, voiceGuide: !settings.voiceGuide })
                }
                onCycleCamera={handleCycleCamera}
                onToggleFullscreen={handleToggleFullscreen}
                onCollapseHUD={() => persistCollapsed(true)}
              />

              {/* Subtle Inviting Status Message below TopBar */}
              {!activePanel && status.statusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-none fixed inset-x-0 top-[4.5rem] z-10 flex justify-center px-4 sm:top-[4.75rem]"
                >
                  <p
                    className={`max-w-lg truncate rounded-xl border px-3.5 py-1.5 text-center text-xs font-medium shadow-sm transition-colors duration-300 sm:text-[13px] ${
                      isNight
                        ? 'border-white/12 bg-[#132233]/82 text-[#d9e7f5]'
                        : 'border-[#26353d]/10 bg-[#fcf8f1]/84 text-[#2e404a]'
                    }`}
                  >
                    {status.statusMessage}
                  </p>
                </div>
              )}

              {/* On-Demand Side Panels (only one open at a time) */}
              {activePanel === 'collection' && (
                <CollectionPanel
                  collection={status.collection}
                  thumbnails={status.thumbnails}
                  activePlaceType={status.activePlaceType}
                  isPlacing={status.activeTool === 'place'}
                  lightPreset={status.lightPreset}
                  onPlaceSpecimen={(typeId) => engineRef.current?.startPlacingSpecimen(typeId)}
                  onArrangeSpiral={() => engineRef.current?.arrangeSpiralComposition()}
                  onClose={() => setActivePanel(null)}
                />
              )}

              {activePanel === 'light' && (
                <LightPanel
                  activeLight={status.lightPreset}
                  activeCamera={status.cameraPreset}
                  onSelectLight={(id) => engineRef.current?.setLightPreset(id)}
                  onSelectCamera={(id) => engineRef.current?.flyToCameraPreset(id)}
                  onClose={() => setActivePanel(null)}
                />
              )}

              {activePanel === 'settings' && (
                <SettingsPanel
                  settings={settings}
                  detectedQuality={status.detectedQuality}
                  activeQuality={status.activeQuality}
                  lightPreset={status.lightPreset}
                  onChangeSettings={handleSettingsChange}
                  onResetBeach={() => engineRef.current?.resetBeach()}
                  onClose={() => setActivePanel(null)}
                />
              )}

              {/* Unified Kid-Friendly Bottom Tool Dock */}
              <BottomDock
                activeTool={status.activeTool}
                brushSize={status.brushSize}
                activePlaceType={status.activePlaceType}
                activePlaceCount={status.collection.counts[status.activePlaceType] || 0}
                lightPreset={status.lightPreset}
                selectedObject={status.selectedObject}
                viewingFromObject={status.viewingFromObject}
                canUndo={status.canUndo}
                activePanel={activePanel}
                totalCollected={status.collection.totalCollected}
                onSelectTool={(tool) => {
                  engineRef.current?.setTool(tool);
                  if (activePanel === 'collection' && tool !== 'place') {
                    setActivePanel(null);
                  }
                }}
                onSelectBrushSize={(sz) => engineRef.current?.setBrushSize(sz)}
                onUndo={() => engineRef.current?.undo()}
                onTogglePanel={(panel) => setActivePanel(panel)}
                onCollectSelected={() => engineRef.current?.collectSelected()}
                onRotateSelected={() => engineRef.current?.rotateSelected()}
                onViewFromSelected={() => engineRef.current?.toggleViewFromSelected()}
                onListenSelected={() => engineRef.current?.playSelectedSound()}
                onDeselect={() => engineRef.current?.selectItem(null)}
              />
            </>
          )}
        </>
      )}
    </main>
  );
}
