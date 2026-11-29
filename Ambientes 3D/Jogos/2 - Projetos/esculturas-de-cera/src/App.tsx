import { useCallback, useEffect, useRef, useState } from 'react';
import { SettingsModal } from './components/SettingsModal';
import { StudioHUD } from './components/StudioHUD';
import { TitleScreen } from './components/TitleScreen';
import { MOLD_CATALOG } from './config/waxConfig';
import { WaxStudioEngine } from './engine/WaxStudioEngine';
import {
  downloadStateJson,
  loadHudCollapsed,
  loadStoredPreferences,
  saveHudCollapsed,
  saveStoredPreferences,
  validateSerializedState,
} from './state/persistence';
import type {
  AccessibilitySettings,
  AudioSettings,
  ExperienceLifecycle,
  FeedbackMessage,
  LightingPresetId,
  MoldId,
  QualitySetting,
  QualityTier,
  SculptBrushMode,
  StationId,
  TelemetrySnapshot,
  ToolId,
  WaxSimulationSnapshot,
} from './types/wax';

const INITIAL_SIM: WaxSimulationSnapshot = {
  crucibleTempC: 26,
  targetHeatC: 26,
  crucibleVolumeMl: 160,
  crucibleColorHex: '#d99a3e',
  crucibleState: 'solida',
  moldId: 'anfora',
  moldClosed: true,
  moldVolumeMl: 0,
  moldCapacityMl: MOLD_CATALOG.anfora.capacityMl,
  sculptureTempC: 24,
  sculptureState: 'solida',
  turntableAngleDeg: 0,
  coolerActive: false,
  coolerPower: 0.75,
  isPouring: false,
  canUndo: false,
  undoCount: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WaxStudioEngine | null>(null);
  const feedbackTimerRef = useRef<number>(0);

  const storedPrefs = useRef(loadStoredPreferences());

  const [lifecycle, setLifecycle] = useState<ExperienceLifecycle>('loading');
  const [showTitle, setShowTitle] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [sim, setSim] = useState<WaxSimulationSnapshot>(INITIAL_SIM);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [detectedTier, setDetectedTier] = useState<QualityTier>('equilibrado');

  const [activeTool, setActiveTool] = useState<ToolId>('derreter');
  const [activeStation, setActiveStation] = useState<StationId>('geral');
  const [sculptMode, setSculptMode] = useState<SculptBrushMode>('entalhar');
  const [brushRadiusM, setBrushRadiusM] = useState(0.032);
  const [activeColorHex, setActiveColorHex] = useState('#d99a3e');

  const [collapsed, setCollapsed] = useState<boolean>(() => loadHudCollapsed());
  const [guidedMode, setGuidedMode] = useState(false);
  const [guidedStepIndex, setGuidedStepIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const [qualitySetting, setQualitySetting] = useState<QualitySetting>(
    storedPrefs.current?.quality ?? 'auto',
  );
  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>(
    storedPrefs.current?.lightingPreset ?? 'dourada',
  );
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(
    storedPrefs.current?.audio ?? {
      muted: false,
      ambienceVolume: 0.45,
      effectsVolume: 0.65,
    },
  );
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(
    storedPrefs.current?.accessibility ?? {
      reducedMotion: false,
      reducedParticles: false,
      noDragAssist: false,
    },
  );

  const pushFeedback = useCallback((msg: FeedbackMessage) => {
    setFeedback(msg);
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 3600);
  }, []);

  const initEngine = useCallback(async () => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    setLoadError(null);
    setLifecycle('loading');

    engineRef.current?.dispose();
    const engine = new WaxStudioEngine(mount, {
      onSimUpdate: (next) => setSim(next),
      onTelemetryUpdate: (t) => setTelemetry(t),
      onFeedback: (msg) => pushFeedback(msg),
      onActionState: () => {},
      onStationFocus: (station) => setActiveStation(station),
      onPigmentPicked: (hex) => setActiveColorHex(hex),
      onContextLost: (lost) => setContextLost(lost),
    });
    engineRef.current = engine;
    setDetectedTier(engine.getDetectedGpuInfo().detectedTier);

    try {
      await engine.init();
      engine.setQualitySetting(qualitySetting);
      engine.setLightingPreset(lightingPreset);
      engine.setAudioSettings(audioSettings);
      engine.setAccessibilitySettings(accessibility);
      setLifecycle('ready');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o contexto WebGL 3D.';
      setLoadError(msg);
    }
  }, [
    accessibility,
    audioSettings,
    lightingPreset,
    pushFeedback,
    qualitySetting,
  ]);

  useEffect(() => {
    void initEngine();
    return () => {
      window.clearTimeout(feedbackTimerRef.current);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveStoredPreferences({
      quality: qualitySetting,
      audio: audioSettings,
      accessibility,
      lightingPreset,
    });
  }, [qualitySetting, audioSettings, accessibility, lightingPreset]);

  const handleEnterWorkshop = useCallback((guided: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.unlock();
    engine.setTitleShowcaseMode(false);
    setShowTitle(false);
    setGuidedMode(guided);
    setGuidedStepIndex(0);
    setLifecycle('experimenting');
  }, []);

  const handleExitToTitle = useCallback(() => {
    setSettingsOpen(false);
    setShowTitle(true);
    setLifecycle('ready');
    engineRef.current?.setPaused(false);
    engineRef.current?.setTitleShowcaseMode(true);
  }, []);

  const handleOpenPause = useCallback(() => {
    setSettingsOpen(true);
    setLifecycle('paused');
    engineRef.current?.setPaused(true);
  }, []);

  const handleClosePause = useCallback(() => {
    setSettingsOpen(false);
    setLifecycle('experimenting');
    engineRef.current?.setPaused(false);
  }, []);

  const handleSelectTool = useCallback((tool: ToolId) => {
    setActiveTool(tool);
    engineRef.current?.setTool(tool);
  }, []);

  const handleToggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      saveHudCollapsed(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (showTitle) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleEnterWorkshop(false);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (settingsOpen) {
          handleClosePause();
        } else {
          engineRef.current?.cancelActiveAction();
        }
        return;
      }

      if (settingsOpen) return;

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleToggleCollapsed();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleOpenPause();
      } else if (e.key === 'r' || e.key === 'R') {
        engineRef.current?.focusStation('geral');
      } else if (e.key === 'z' || e.key === 'Z') {
        engineRef.current?.undo();
      } else if (e.key === '[') {
        engineRef.current?.rotateTurntable(-30);
      } else if (e.key === ']') {
        engineRef.current?.rotateTurntable(30);
      } else if (e.key === '1') {
        handleSelectTool('derreter');
      } else if (e.key === '2') {
        handleSelectTool('despejar');
      } else if (e.key === '3') {
        handleSelectTool('moldar');
      } else if (e.key === '4') {
        handleSelectTool('pintar');
      } else if (e.key === '5') {
        handleSelectTool('navegar');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleClosePause,
    handleEnterWorkshop,
    handleOpenPause,
    handleSelectTool,
    handleToggleCollapsed,
    settingsOpen,
    showTitle,
  ]);

  const handleImportJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const validation = validateSerializedState(parsed);
        if (!validation.ok) {
          pushFeedback({
            id: Date.now(),
            text: validation.error,
            tone: 'warning',
          });
          return;
        }
        engineRef.current?.importSerializedState(validation.data);
        setLightingPreset(validation.data.parameters.lightingPreset);
        handleClosePause();
      } catch {
        pushFeedback({
          id: Date.now(),
          text: 'Falha ao ler o arquivo JSON selecionado.',
          tone: 'warning',
        });
      }
    },
    [handleClosePause, pushFeedback],
  );

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#14110f] select-none">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Cena 3D interativa do laboratório de esculturas de cera"
      />

      {/* Loading Backdrop */}
      {lifecycle === 'loading' && !loadError && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#14110f] p-6 text-center">
          <div className="font-display text-2xl text-[#f7f1e7]">
            Preparando a bancada de cera…
          </div>
          <p className="mt-2 text-xs text-[#b8a794]">
            Aquecendo o cadinho e calibrando os moldes do ateliê
          </p>
        </div>
      )}

      {/* Initialization Error Recovery */}
      {loadError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110f] p-6">
          <div className="max-w-md rounded-xl bg-[#1e1916] border border-[#e07a52]/40 p-6 space-y-4">
            <h2 className="font-display text-xl text-[#f7f1e7]">
              Não foi possível iniciar a cena 3D
            </h2>
            <p className="text-xs text-[#d6c8b6] leading-relaxed">{loadError}</p>
            <button
              type="button"
              onClick={() => void initEngine()}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#e29b45] text-[#17120e] text-xs font-semibold cursor-pointer"
            >
              Tentar novamente em modo leve
            </button>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Recovery */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110f]/95 p-6">
          <div className="max-w-md rounded-xl bg-[#1e1916] border border-[#f5efe6]/20 p-6 space-y-4">
            <h2 className="font-display text-xl text-[#f7f1e7]">
              Contexto gráfico WebGL interrompido
            </h2>
            <p className="text-xs text-[#d6c8b6] leading-relaxed">
              O navegador liberou os recursos gráficos temporariamente. Você pode
              reduzir para o perfil Econômico ou recarregar a cena.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setQualitySetting('economico');
                  engineRef.current?.setQualitySetting('economico');
                  void initEngine();
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#e29b45] text-[#17120e] text-xs font-semibold cursor-pointer"
              >
                Usar perfil Econômico
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {showTitle && lifecycle !== 'loading' && !loadError && (
        <TitleScreen onEnter={handleEnterWorkshop} />
      )}

      {/* Active Studio HUD */}
      {!showTitle && !loadError && (
        <StudioHUD
          sim={sim}
          activeTool={activeTool}
          activeStation={activeStation}
          sculptMode={sculptMode}
          brushRadiusM={brushRadiusM}
          activeColorHex={activeColorHex}
          collapsed={collapsed}
          muted={audioSettings.muted}
          guidedMode={guidedMode}
          guidedStepIndex={guidedStepIndex}
          accessibility={accessibility}
          feedback={feedback}
          onSelectTool={handleSelectTool}
          onSelectStation={(s) => engineRef.current?.focusStation(s)}
          onTargetHeatChange={(t) => engineRef.current?.setTargetHeat(t)}
          onStartPour={() => engineRef.current?.startPour()}
          onStopPour={() => engineRef.current?.stopPour(true)}
          onPourStep={(ml) => engineRef.current?.pourDiscreteStep(ml)}
          onCancelAction={() => engineRef.current?.cancelActiveAction()}
          onRefillCrucible={() => engineRef.current?.refillCrucible()}
          onSelectMold={(id: MoldId) => engineRef.current?.setMoldId(id)}
          onToggleMoldClosed={() => engineRef.current?.toggleMoldClosed()}
          onToggleCooler={() =>
            engineRef.current?.setCoolerActive(!sim.coolerActive)
          }
          onCoolerPowerChange={(p) => engineRef.current?.setCoolerPower(p)}
          onSculptModeChange={(mode) => {
            setSculptMode(mode);
            engineRef.current?.setSculptBrush(mode, brushRadiusM);
          }}
          onBrushRadiusChange={(r) => {
            setBrushRadiusM(r);
            engineRef.current?.setSculptBrush(sculptMode, r);
          }}
          onSelectColor={(hex, name) => {
            setActiveColorHex(hex);
            engineRef.current?.setActiveColor(hex, name);
          }}
          onRotateTurntable={(deg) => engineRef.current?.rotateTurntable(deg)}
          onAccessibleSculpt={() => engineRef.current?.applyAccessibleSculptStep()}
          onAccessiblePaint={() => engineRef.current?.applyAccessiblePaintStep()}
          onUndo={() => engineRef.current?.undo()}
          onRecenter={() => engineRef.current?.focusStation('geral')}
          onToggleMute={() => {
            const next = { ...audioSettings, muted: !audioSettings.muted };
            setAudioSettings(next);
            engineRef.current?.setAudioSettings(next);
          }}
          onToggleCollapsed={handleToggleCollapsed}
          onOpenPause={handleOpenPause}
          onToggleGuided={() => setGuidedMode((g) => !g)}
          onGuidedStepChange={setGuidedStepIndex}
        />
      )}

      {/* Pause & Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        qualitySetting={qualitySetting}
        detectedTier={detectedTier}
        lightingPreset={lightingPreset}
        audio={audioSettings}
        accessibility={accessibility}
        telemetry={telemetry}
        onClose={handleClosePause}
        onQualityChange={(q) => {
          setQualitySetting(q);
          engineRef.current?.setQualitySetting(q);
        }}
        onLightingChange={(l) => {
          setLightingPreset(l);
          engineRef.current?.setLightingPreset(l);
        }}
        onAudioChange={(next) => {
          setAudioSettings(next);
          engineRef.current?.setAudioSettings(next);
        }}
        onAccessibilityChange={(acc) => {
          setAccessibility(acc);
          engineRef.current?.setAccessibilitySettings(acc);
        }}
        onExportJson={() => {
          const data = engineRef.current?.exportSerializedState();
          if (data) downloadStateJson(data);
        }}
        onImportJsonFile={handleImportJsonFile}
        onResetConfirm={() => {
          engineRef.current?.resetExperience();
          handleClosePause();
        }}
        onExitToTitle={handleExitToTitle}
      />
    </main>
  );
}
