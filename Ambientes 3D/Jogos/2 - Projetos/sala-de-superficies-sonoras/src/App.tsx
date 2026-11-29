import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SoundEngine } from './audio/soundEngine';
import { GuidedTourHint, type GuidedStep } from './components/GuidedTourHint';
import { ImmersiveHUD } from './components/ImmersiveHUD';
import { OpeningOverlay } from './components/OpeningOverlay';
import {
  DEFAULT_PARAMS,
  MATERIAL_ORDER,
  MATERIAL_SPECS,
  TOOL_SPECS,
} from './config/materialsConfig';
import {
  createInitialState,
  loadCollapsedPreference,
  loadSavedState,
  saveCollapsedPreference,
  saveExperienceState,
  validateExperienceState,
} from './persistence/storage';
import { ExperienceEngine } from './scene/ExperienceEngine';
import type { GpuDetectionResult } from './scene/quality';
import type {
  ActionState,
  AppLifecycleState,
  CameraPresetId,
  ComparisonSlots,
  InteractionRecord,
  LightingMood,
  MaterialId,
  PanelId,
  PerformanceStats,
  QualitySelection,
  SerializableExperienceState,
  ToolId,
} from './types/experience';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ExperienceEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  if (!soundRef.current) {
    soundRef.current = new SoundEngine();
  }

  const [state, setState] = useState<SerializableExperienceState>(() =>
    loadSavedState()
  );
  const [lifecycle, setLifecycle] = useState<AppLifecycleState>('loading');
  const [showOpening, setShowOpening] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadPhrase, setLoadPhrase] = useState('Inicializando estúdio…');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(() =>
    loadCollapsedPreference()
  );
  const [openPanel, setOpenPanel] = useState<PanelId>(null);
  const [actionState, setActionState] = useState<ActionState>('idle');
  const [lastPeakHz, setLastPeakHz] = useState(0);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'warning';
  } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [showFirstHint, setShowFirstHint] = useState(true);
  const [guidedActive, setGuidedActive] = useState(false);
  const [guidedStep, setGuidedStep] = useState(0);

  const [contextLost, setContextLost] = useState(false);
  const [gpuInfo, setGpuInfo] = useState<GpuDetectionResult>({
    isSoftwareGl: false,
    detectedTier: 'equilibrado',
    gpuString: 'Detectando…',
  });
  const [stats, setStats] = useState<PerformanceStats>({
    fps: 60,
    frameTimeMs: 16.6,
    p95FrameTimeMs: 16.6,
    drawCalls: 0,
    resolutionScale: 1,
    effectiveTier: 'equilibrado',
    isSoftwareGl: false,
  });

  const showFeedback = useCallback(
    (message: string, tone: 'info' | 'warning' = 'info') => {
      setFeedback({ message, tone });
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 2800);
    },
    []
  );

  // Initialize Three.js engine once per mount / retry
  useEffect(() => {
    const container = mountRef.current;
    const sound = soundRef.current;
    if (!container || !sound) return;

    setLifecycle('loading');
    setLoadError(null);

    const engine = new ExperienceEngine(container, sound, {
      onLoadProgress: (progress, phrase) => {
        setLoadProgress(progress);
        setLoadPhrase(phrase);
      },
      onLoadError: (msg) => {
        setLoadError(msg);
      },
      onReady: (detected, profile) => {
        setGpuInfo(detected);
        setStats((prev) => ({
          ...prev,
          effectiveTier: profile.tier,
          isSoftwareGl: detected.isSoftwareGl,
        }));
        setLifecycle('ready');
      },
      onSelectMaterial: (id) => {
        setState((prev) => ({ ...prev, selectedMaterial: id }));
      },
      onInteractionResult: (ev) => {
        setShowFirstHint(false);
        setLastPeakHz(ev.peakHz);
        const rec: InteractionRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          material: ev.material,
          tool: ev.tool,
          force: ev.force,
          peakHz: ev.peakHz,
          note: ev.targetLabel,
        };
        setState((prev) => ({
          ...prev,
          history: [rec, ...prev.history].slice(0, 40),
        }));
      },
      onFeedback: (msg, tone) => {
        showFeedback(msg, tone);
      },
      onActionStateChange: (next) => {
        setActionState(next);
      },
      onStatsUpdate: (nextStats) => {
        setStats(nextStats);
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });

    engineRef.current = engine;
    void engine.init();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [retryToken, showFeedback]);

  // Sync React state -> Engine & SoundEngine & localStorage
  useEffect(() => {
    const engine = engineRef.current;
    const sound = soundRef.current;
    if (engine) {
      engine.setSelectedMaterial(state.selectedMaterial);
      engine.setActiveTool(state.activeTool);
      engine.setParams(state.params);
      engine.setAccessibility(state.accessibility);
      engine.setComparisonSlots(state.comparison);
      engine.setLightingMood(state.lightingMood);
      engine.setQualitySelection(state.qualitySelection);
    }
    if (sound) {
      sound.updateSettings(state.audio);
      sound.updateMood(state.lightingMood);
    }
    saveExperienceState(state);
  }, [state]);

  // Cleanup SoundEngine on full unmount
  useEffect(() => {
    const sound = soundRef.current;
    return () => {
      sound?.dispose();
    };
  }, []);

  const handleEnterLab = () => {
    soundRef.current?.ensureInitialized();
    soundRef.current?.updateSettings(state.audio);
    soundRef.current?.updateMood(state.lightingMood);
    setShowOpening(false);
    setLifecycle('exploring');
    engineRef.current?.setPaused(false);
    engineRef.current?.setCameraPreset(state.cameraPreset);
  };

  const handleToggleCollapse = useCallback(() => {
    setControlsCollapsed((prev) => {
      const next = !prev;
      saveCollapsedPreference(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    setLifecycle((prev) => {
      const nextPaused = prev !== 'paused';
      engineRef.current?.setPaused(nextPaused);
      return nextPaused ? 'paused' : 'resumed';
    });
  }, []);

  const handleRestartSession = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    setLastPeakHz(0);
    setActionState('idle');
    setLifecycle('exploring');
    engineRef.current?.setPaused(false);
    engineRef.current?.setCameraPreset('geral');
    showFeedback('Sessão reiniciada com parâmetros iniciais.', 'info');
  }, [showFeedback]);

  const handleExitToOpening = useCallback(() => {
    engineRef.current?.setPaused(true);
    setLifecycle('ready');
    setShowOpening(true);
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPresetId) => {
    setState((prev) => ({ ...prev, cameraPreset: preset }));
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleTriggerSelected = useCallback(() => {
    soundRef.current?.ensureInitialized();
    setShowFirstHint(false);
    engineRef.current?.triggerMaterialAction(
      state.selectedMaterial,
      state.activeTool
    );
  }, [state.selectedMaterial, state.activeTool]);

  const handleRunCompare = useCallback(() => {
    soundRef.current?.ensureInitialized();
    setShowFirstHint(false);
    engineRef.current?.runCompareSequence();
    showFeedback(
      `Comparando ${MATERIAL_SPECS[state.comparison.slotA].nome} (A) e ${MATERIAL_SPECS[state.comparison.slotB].nome} (B) com a mesma força.`,
      'info'
    );
  }, [state.comparison, showFeedback]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sala-superficies-sonoras-${state.seed}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showFeedback('Estado exportado em JSON.', 'info');
  }, [state, showFeedback]);

  const handleImportJson = useCallback(
    (rawText: string) => {
      try {
        const parsed = JSON.parse(rawText);
        const validated = validateExperienceState(parsed);
        if (!validated) {
          showFeedback(
            'Arquivo JSON inválido ou incompatível com sangi-072.',
            'warning'
          );
          return;
        }
        setState(validated);
        engineRef.current?.setCameraPreset(validated.cameraPreset);
        showFeedback('Estado importado e validado com sucesso.', 'info');
      } catch {
        showFeedback('Erro ao ler arquivo JSON.', 'warning');
      }
    },
    [showFeedback]
  );

  // Keyboard accessibility shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showOpening) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        if (e.key === 'Escape') {
          target.blur();
        }
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleToggleCollapse();
      } else if (e.key === 'Escape') {
        if (actionState === 'selected' || actionState === 'manipulating') {
          engineRef.current?.cancelOngoingAction();
        } else if (openPanel) {
          setOpenPanel(null);
        } else if (guidedActive) {
          setGuidedActive(false);
        }
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setState((prev) => ({
          ...prev,
          audio: { ...prev.audio, muted: !prev.audio.muted },
        }));
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        engineRef.current?.setCameraPreset(state.cameraPreset);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (state.activeTool === 'compare') handleRunCompare();
        else handleTriggerSelected();
      } else if (e.key === '1') {
        setState((prev) => ({ ...prev, activeTool: 'strike' }));
      } else if (e.key === '2') {
        setState((prev) => ({ ...prev, activeTool: 'scrape' }));
      } else if (e.key === '3') {
        setState((prev) => ({ ...prev, activeTool: 'touch' }));
      } else if (e.key === '4') {
        setState((prev) => ({ ...prev, activeTool: 'compare' }));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const idx = MATERIAL_ORDER.indexOf(state.selectedMaterial);
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const nextId =
          MATERIAL_ORDER[
            (idx + delta + MATERIAL_ORDER.length) % MATERIAL_ORDER.length
          ];
        setState((prev) => ({ ...prev, selectedMaterial: nextId }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showOpening,
    actionState,
    openPanel,
    guidedActive,
    state.cameraPreset,
    state.activeTool,
    state.selectedMaterial,
    handleToggleCollapse,
    handleTogglePause,
    handleRunCompare,
    handleTriggerSelected,
  ]);

  const guidedSteps = useMemo<GuidedStep[]>(
    () => [
      {
        title: 'Mesma força, timbres distintos',
        body: 'Bata na Madeira e depois no Metal mantendo a força fixa. Observe como o decaimento e os harmônicos diferem no espectro.',
        actionLabel: 'Bater na Madeira',
        onAction: () => {
          soundRef.current?.ensureInitialized();
          setState((p) => ({
            ...p,
            selectedMaterial: 'madeira',
            activeTool: 'strike',
          }));
          engineRef.current?.triggerMaterialAction('madeira', 'strike');
        },
      },
      {
        title: 'Atrito contínuo ao raspar',
        body: 'Selecione Raspar e arraste sobre o Basalto ou o Linho. A velocidade do gesto altera a filtragem e o brilho da fricção.',
        actionLabel: 'Raspar Pedra',
        onAction: () => {
          soundRef.current?.ensureInitialized();
          setState((p) => ({
            ...p,
            selectedMaterial: 'pedra',
            activeTool: 'scrape',
          }));
          engineRef.current?.triggerMaterialAction('pedra', 'scrape');
        },
      },
      {
        title: 'Modular tensão e amortecimento',
        body: 'Abra Parâmetros para alterar tensão e tempo de cauda, observando os marcadores de frequência no espectro.',
        actionLabel: 'Abrir Parâmetros',
        onAction: () => {
          setOpenPanel('parametros');
        },
      },
      {
        title: 'Comparar lado a lado na mesa A/B',
        body: 'Use os apoios A e B na frente da bancada para disparar duas superfícies em sequência com a mesma força.',
        actionLabel: 'Comparar A → B',
        onAction: () => {
          handleRunCompare();
        },
      },
    ],
    [handleRunCompare]
  );

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#12100e] select-none">
      {/* Isolated WebGL viewport container */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Cena 3D interativa da Sala de superfícies sonoras"
      />

      {!showOpening && (
        <>
          <GuidedTourHint
            showFirstHint={showFirstHint && !controlsCollapsed}
            onDismissFirstHint={() => setShowFirstHint(false)}
            guidedActive={guidedActive && !controlsCollapsed}
            stepIndex={guidedStep}
            steps={guidedSteps}
            onStepChange={setGuidedStep}
            onCloseGuided={() => setGuidedActive(false)}
          />

          <ImmersiveHUD
            soundEngine={soundRef.current}
            controlsCollapsed={controlsCollapsed}
            onToggleCollapse={handleToggleCollapse}
            openPanel={openPanel}
            onTogglePanel={(p) =>
              setOpenPanel((curr) => (curr === p ? null : p))
            }
            onClosePanel={() => setOpenPanel(null)}
            selectedMaterial={state.selectedMaterial}
            onSelectMaterial={(id: MaterialId) => {
              setState((prev) => ({ ...prev, selectedMaterial: id }));
              showFeedback(
                `Amostra selecionada: ${MATERIAL_SPECS[id].nome}.`,
                'info'
              );
            }}
            activeTool={state.activeTool}
            onSelectTool={(tool: ToolId) => {
              setState((prev) => ({ ...prev, activeTool: tool }));
              showFeedback(
                `Ferramenta: ${TOOL_SPECS[tool].nome}.`,
                'info'
              );
            }}
            cameraPreset={state.cameraPreset}
            onSelectCamera={handleSelectCamera}
            onRecenter={() => handleSelectCamera(state.cameraPreset)}
            onFocusMaterial={(id) => engineRef.current?.focusOnMaterial(id)}
            params={state.params}
            onChangeParams={(next) =>
              setState((prev) => ({ ...prev, params: next }))
            }
            onResetParams={() => {
              setState((prev) => ({
                ...prev,
                params: { ...DEFAULT_PARAMS },
              }));
              showFeedback('Parâmetros restaurados aos valores iniciais.', 'info');
            }}
            lightingMood={state.lightingMood}
            onChangeMood={(mood: LightingMood) =>
              setState((prev) => ({ ...prev, lightingMood: mood }))
            }
            audio={state.audio}
            onChangeAudio={(next) =>
              setState((prev) => ({ ...prev, audio: next }))
            }
            accessibility={state.accessibility}
            onChangeAccessibility={(next) =>
              setState((prev) => ({ ...prev, accessibility: next }))
            }
            qualitySelection={state.qualitySelection}
            onChangeQuality={(q: QualitySelection) =>
              setState((prev) => ({ ...prev, qualitySelection: q }))
            }
            gpuInfo={gpuInfo}
            stats={stats}
            comparison={state.comparison}
            onChangeComparison={(slots: ComparisonSlots) =>
              setState((prev) => ({ ...prev, comparison: slots }))
            }
            onTriggerSelected={handleTriggerSelected}
            onRunCompare={handleRunCompare}
            onCancelAction={() => engineRef.current?.cancelOngoingAction()}
            actionState={actionState}
            lastPeakHz={lastPeakHz}
            history={state.history}
            onClearHistory={() => {
              setState((prev) => ({ ...prev, history: [] }));
              showFeedback('Histórico limpo.', 'info');
            }}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            feedback={feedback}
            paused={lifecycle === 'paused'}
            onTogglePause={handleTogglePause}
            onRestartSession={handleRestartSession}
            onExitToOpening={handleExitToOpening}
            onStartGuided={() => {
              setShowFirstHint(false);
              setGuidedStep(0);
              setGuidedActive(true);
            }}
            contextLost={contextLost}
            onRecoverLowQuality={() => {
              setState((prev) => ({ ...prev, qualitySelection: 'economico' }));
              setContextLost(false);
            }}
          />
        </>
      )}

      <OpeningOverlay
        visible={showOpening}
        loading={lifecycle === 'loading'}
        progress={loadProgress}
        phrase={loadPhrase}
        loadError={loadError}
        onEnter={handleEnterLab}
        onRetry={() => setRetryToken((t) => t + 1)}
      />
    </main>
  );
}
