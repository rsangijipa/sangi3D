import { useCallback, useEffect, useRef, useState } from 'react';
import { GEOLOGICAL_STAGES, LOADING_PHRASES, SPECIMEN_PRESETS } from './data/minerals';
import { MineralAudioEngine } from './engine/audio';
import { GeodeSceneController } from './engine/GeodeSceneController';
import { StudioHUD } from './components/StudioHUD';
import type {
  ActivePanelId,
  CameraViewId,
  ExplorationMode,
  GeodeDimensions,
  GeodeEngineState,
  MineralLayerId,
  ScaleBarState,
  SelectedMineralDetail,
} from './types/mineralogy';

const HUD_STORAGE_KEY = 'ambientes:controles-recolhidos';

function createInitialState(): GeodeEngineState {
  const defaultPreset = SPECIMEN_PRESETS[0];
  return {
    mode: 'specimen',
    seed: defaultPreset.seed,
    specimenPresetId: defaultPreset.id,
    compareSeed: SPECIMEN_PRESETS[1].seed,
    compareEnabled: false,

    loupeEnabled: false,
    loupeZoom: 4,
    rakingLightEnabled: false,
    transilluminationEnabled: false,
    transilluminationStrength: 0.72,
    uvLightEnabled: false,
    tweezersEnabled: true,
    rulerEnabled: false,

    cutEnabled: false,
    cutAxis: 'z',
    cutPosition: 0.12,
    cutInvert: false,

    geologicTime: 1.0,
    geologicPlaying: false,

    lightPreset: 'studio_neutral',
    colorTempKelvin: 5500,
    keyAngleDeg: 34,

    layerVisibility: {
      basalt: true,
      celadonite: true,
      agate: true,
      chalcedony: true,
      milky_quartz: true,
      amethyst: true,
      accessories: true,
    },
    isolatedLayer: null,
    explodeFactor: 0,

    qualitySetting: 'auto',
    detectedQuality: 'equilibrada',
    activeQuality: 'equilibrada',
    audioEnabled: true,
    audioVolume: 0.45,
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<GeodeSceneController | null>(null);
  const audioRef = useRef<MineralAudioEngine | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const lastStageIdxRef = useRef<number>(5);

  const [engineState, setEngineState] = useState<GeodeEngineState>(createInitialState);
  const [activePanel, setActivePanel] = useState<ActivePanelId>('none');
  const [hudCollapsed, setHudCollapsedState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HUD_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0.05);
  const [loadPhrase, setLoadPhrase] = useState(LOADING_PHRASES[0]);
  const [contextLost, setContextLost] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(
    'Arraste para orbitar · Clique com a pinça em qualquer camada para inspecionar'
  );
  const [hoveredLayer, setHoveredLayer] = useState<MineralLayerId | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SelectedMineralDetail | null>(null);
  const [dimensions, setDimensions] = useState<GeodeDimensions | null>(null);
  const [compareDimensions, setCompareDimensions] = useState<GeodeDimensions | null>(null);
  const [scaleBar, setScaleBar] = useState<ScaleBarState>({
    label: '5 cm',
    pixels: 88,
    realCm: 5,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  const showStatus = useCallback((msg: string, durationMs = 3800) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, durationMs);
  }, []);

  const setHudCollapsed = useCallback((collapsed: boolean) => {
    setHudCollapsedState(collapsed);
    try {
      localStorage.setItem(HUD_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Initialize Three.js Scene & Web Audio once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new MineralAudioEngine();
    audioRef.current = audio;

    const initial = createInitialState();
    const ctrl = new GeodeSceneController(container, initial, {
      onProgress: (fraction, phrase) => {
        setLoadProgress(fraction);
        setLoadPhrase(phrase);
      },
      onReady: ({ detectedQuality, activeQuality, dimensions: dims, compareDimensions: cDims }) => {
        setDimensions(dims);
        setCompareDimensions(cDims);
        setEngineState((prev) => ({
          ...prev,
          detectedQuality,
          activeQuality,
        }));
        setLoading(false);
      },
      onSelectMineral: (detail) => {
        setSelectedDetail(detail);
        if (detail) {
          audioRef.current?.playMineralTap(detail.layerId);
          setActivePanel('fiche');
        }
      },
      onHoverMineral: (layerId) => {
        setHoveredLayer(layerId);
      },
      onScaleBarUpdate: (bar) => {
        setScaleBar((prev) =>
          prev.label === bar.label && Math.abs(prev.pixels - bar.pixels) < 2 ? prev : bar
        );
      },
      onGeologicTimeTick: (t) => {
        setEngineState((prev) => ({
          ...prev,
          geologicTime: t,
          geologicPlaying: t < 0.999 ? prev.geologicPlaying : false,
        }));
        const stage =
          GEOLOGICAL_STAGES.find((s) => t >= s.range[0] && t <= s.range[1]) ??
          GEOLOGICAL_STAGES[4];
        if (stage.index !== lastStageIdxRef.current) {
          lastStageIdxRef.current = stage.index;
          audioRef.current?.playStageDetent(stage.index);
        }
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });

    controllerRef.current = ctrl;
    void ctrl.init();

    // Auto-clear initial invitation after 5 seconds
    statusTimerRef.current = window.setTimeout(() => setStatusMessage(null), 5200);

    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      ctrl.dispose();
      controllerRef.current = null;
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Push reactive state changes into the WebGL controller & Audio engine
  const updateState = useCallback((patch: Partial<GeodeEngineState>) => {
    setEngineState((prev) => {
      const next: GeodeEngineState = { ...prev, ...patch };
      if (patch.audioEnabled !== undefined) {
        audioRef.current?.setEnabled(patch.audioEnabled);
      }
      if (patch.audioVolume !== undefined) {
        audioRef.current?.setVolume(patch.audioVolume);
      }
      if (
        patch.loupeEnabled !== undefined ||
        patch.rakingLightEnabled !== undefined ||
        patch.transilluminationEnabled !== undefined ||
        patch.uvLightEnabled !== undefined ||
        patch.cutEnabled !== undefined ||
        patch.rulerEnabled !== undefined ||
        patch.compareEnabled !== undefined
      ) {
        audioRef.current?.playInstrumentClick(true);
      }
      controllerRef.current?.applyState(next);
      return next;
    });
  }, []);

  // Switch between the 5 Exploration Modes with curated ergonomics
  const handleSelectMode = useCallback(
    (mode: ExplorationMode) => {
      audioRef.current?.playInstrumentClick(true);
      if (mode === 'specimen') {
        updateState({ mode, loupeEnabled: false, cutEnabled: false, geologicPlaying: false });
        showStatus('Modo Espécime Completo · Explore livremente em 360°');
      } else if (mode === 'section') {
        updateState({
          mode,
          cutEnabled: true,
          loupeEnabled: false,
          geologicPlaying: false,
          geologicTime: 1.0,
        });
        showStatus('Corte Mineral Progressivo · Deslize o plano para revelar as camadas internas');
      } else if (mode === 'loupe') {
        updateState({
          mode,
          loupeEnabled: true,
          cutEnabled: false,
          geologicPlaying: false,
          geologicTime: 1.0,
        });
        showStatus('Lupa Gemológica · Observe estrias de crescimento, zoneamento e inclusões');
      } else if (mode === 'geologic_time') {
        updateState({
          mode,
          loupeEnabled: false,
          cutEnabled: false,
          isolatedLayer: null,
          geologicTime: engineState.geologicTime >= 0.98 ? 0.08 : engineState.geologicTime,
          geologicPlaying: true,
        });
        showStatus('Tempo Geológico · Acompanhe a formação da cavidade vulcânica à cristalização');
      } else if (mode === 'lighting_lab') {
        updateState({ mode, loupeEnabled: false, geologicPlaying: false });
        showStatus('Laboratório de Iluminação · Ajuste temperatura Kelvin, ângulo e fontes ópticas');
      }
    },
    [engineState.geologicTime, showStatus, updateState]
  );

  const handleToggleLayerVisibility = useCallback(
    (id: MineralLayerId) => {
      audioRef.current?.playInstrumentClick(true);
      setEngineState((prev) => {
        const nextVis = { ...prev.layerVisibility, [id]: !prev.layerVisibility[id] };
        const next: GeodeEngineState = {
          ...prev,
          isolatedLayer: null,
          layerVisibility: nextVis,
        };
        controllerRef.current?.applyState(next);
        return next;
      });
    },
    []
  );

  const handleIsolateLayer = useCallback(
    (id: MineralLayerId | null) => {
      audioRef.current?.playMineralTap(id ?? 'amethyst');
      updateState({ isolatedLayer: id });
      if (id) {
        setSelectedDetail({ layerId: id });
        showStatus('Camada isolada · Clique novamente para restaurar o conjunto');
      }
    },
    [showStatus, updateState]
  );

  const handleSelectSpecimenPreset = useCallback(
    (presetId: string) => {
      const preset = SPECIMEN_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      audioRef.current?.playInstrumentClick(true);
      const altPreset = SPECIMEN_PRESETS.find((p) => p.id !== preset.id) ?? SPECIMEN_PRESETS[1];
      updateState({
        specimenPresetId: preset.id,
        seed: preset.seed,
        compareSeed: altPreset.seed,
        geologicTime: 1.0,
        geologicPlaying: false,
      });
      showStatus(`Espécime carregado · ${preset.name} (${preset.catalogCode})`);
    },
    [showStatus, updateState]
  );

  const handleRandomSeed = useCallback(() => {
    const newSeed = Math.floor(10000 + Math.random() * 89999);
    audioRef.current?.playInstrumentClick(true);
    updateState({ seed: newSeed, geologicTime: 1.0, geologicPlaying: false });
    showStatus(`Nova variação procedural gerada · Semente #${newSeed}`);
  }, [showStatus, updateState]);

  const handleResetSpecimen = useCallback(() => {
    const preset =
      SPECIMEN_PRESETS.find((p) => p.id === engineState.specimenPresetId) ?? SPECIMEN_PRESETS[0];
    audioRef.current?.playInstrumentClick(false);
    const reset = createInitialState();
    reset.specimenPresetId = preset.id;
    reset.seed = preset.seed;
    reset.detectedQuality = engineState.detectedQuality;
    reset.activeQuality = engineState.activeQuality;
    reset.qualitySetting = engineState.qualitySetting;
    reset.audioEnabled = engineState.audioEnabled;
    reset.audioVolume = engineState.audioVolume;
    setEngineState(reset);
    setSelectedDetail(null);
    controllerRef.current?.applyState(reset, true);
    controllerRef.current?.flyToView('hero');
    showStatus(`Amostra reiniciada deterministicamente · Semente #${preset.seed}`);
  }, [
    engineState.activeQuality,
    engineState.audioEnabled,
    engineState.audioVolume,
    engineState.detectedQuality,
    engineState.qualitySetting,
    engineState.specimenPresetId,
    showStatus,
  ]);

  const handleFlyToView = useCallback((viewId: CameraViewId) => {
    audioRef.current?.playInstrumentClick(true);
    controllerRef.current?.flyToView(viewId);
  }, []);

  const handleSelectStage = useCallback(
    (stageIndex: number) => {
      const stage = GEOLOGICAL_STAGES.find((s) => s.index === stageIndex);
      if (!stage) return;
      audioRef.current?.playStageDetent(stage.index);
      const mid = stage.index === 5 ? 1.0 : (stage.range[0] + stage.range[1]) * 0.52;
      updateState({ geologicTime: mid, geologicPlaying: false });
    },
    [updateState]
  );

  const handleCapturePhoto = useCallback(() => {
    const dataUrl = controllerRef.current?.capturePhotograph();
    if (!dataUrl) return;
    audioRef.current?.playInstrumentClick(true);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `sangi3d-geodo-${engineState.seed}.png`;
    a.click();
    showStatus('Fotografia gemológica exportada em PNG');
  }, [engineState.seed, showStatus]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts: H = collapse HUD, Esc = close panel, 1-5 = exploration modes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setHudCollapsed(!hudCollapsed);
      } else if (e.key === 'Escape') {
        setActivePanel('none');
      } else if (e.key === '1') {
        handleSelectMode('specimen');
      } else if (e.key === '2') {
        handleSelectMode('section');
      } else if (e.key === '3') {
        handleSelectMode('loupe');
      } else if (e.key === '4') {
        handleSelectMode('geologic_time');
      } else if (e.key === '5') {
        handleSelectMode('lighting_lab');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectMode, hudCollapsed, setHudCollapsed]);

  return (
    <main className="relative w-screen h-dvh overflow-hidden bg-[#0b0d10]">
      {/* Dedicated isolated WebGL canvas mount container */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Visualização tridimensional interativa de um geodo de ametista"
      />

      {/* Progressive Specimen Loading Screen */}
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0d11] px-6 text-center">
          <div className="max-w-sm w-full space-y-5">
            <div className="space-y-1">
              <div className="font-serif text-3xl font-semibold tracking-tight text-[#f4f5f8]">
                SANGI3D
              </div>
              <div className="text-xs text-[#9aa3b2]">
                Geodo de Ametista · Gabinete Mineralógico Interativo
              </div>
            </div>

            <div className="space-y-2">
              <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#8b5cf6] transition-[width] duration-200"
                  style={{ width: `${Math.round(loadProgress * 100)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#a5aebe]">
                <span>{loadPhrase}</span>
                <span className="font-mono tabular-nums">{Math.round(loadProgress * 100)}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Recovery Banner */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d11]/95 px-6">
          <div className="max-w-md w-full rounded-xl bg-[#12151d] border border-white/12 p-6 space-y-4 text-center">
            <h2 className="font-serif text-2xl text-white">Contexto Gráfico Interrompido</h2>
            <p className="text-sm text-[#a6aebd] leading-relaxed">
              O navegador suspendeu o contexto WebGL temporariamente. Você pode alternar para o modo Leve para reduzir o consumo de memória gráfica ou recarregar o gabinete.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  updateState({ qualitySetting: 'leve' });
                  setContextLost(false);
                }}
                className="h-10 px-4 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-medium text-white cursor-pointer"
              >
                Alternar para modo Leve
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-10 px-4 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-[#eceef2] cursor-pointer"
              >
                Recarregar cena
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gemological Bench HUD */}
      {!loading && !contextLost && (
        <StudioHUD
          state={engineState}
          activePanel={activePanel}
          setActivePanel={setActivePanel}
          hudCollapsed={hudCollapsed}
          setHudCollapsed={setHudCollapsed}
          statusMessage={statusMessage}
          hoveredLayer={hoveredLayer}
          selectedDetail={selectedDetail}
          dimensions={dimensions}
          compareDimensions={compareDimensions}
          scaleBar={scaleBar}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onUpdateState={updateState}
          onSelectMode={handleSelectMode}
          onToggleLayerVisibility={handleToggleLayerVisibility}
          onIsolateLayer={handleIsolateLayer}
          onSelectSpecimenPreset={handleSelectSpecimenPreset}
          onRandomSeed={handleRandomSeed}
          onResetSpecimen={handleResetSpecimen}
          onFlyToView={handleFlyToView}
          onCapturePhoto={handleCapturePhoto}
          onSelectStage={handleSelectStage}
        />
      )}
    </main>
  );
}
