/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ExperienceEngine } from './engine/ExperienceEngine.ts';
import {
  clearLocalSave,
  createDefaultSaveData,
  loadLocalSave,
  validateSaveData,
  writeLocalSave,
} from './engine/persistence.ts';
import { EXPERIENCE_ID, SCHEMA_VERSION } from './engine/config.ts';
import type {
  AccessibilitySettings,
  ActionState,
  AppPhase,
  AudioSettings,
  CameraStationId,
  ExperienceSaveData,
  GallerySnapshot,
  LightingPresetId,
  PerformanceStats,
  QualitySetting,
  SerializedStone,
  SimulationParams,
  StabilityFeedback,
  StoneArchetypeId,
  StoneSelectionInfo,
} from './engine/types.ts';
import { ImmersiveTopBar, type ActiveDrawerTab } from './components/ImmersiveTopBar.tsx';
import { BottomDock } from './components/BottomDock.tsx';
import { SidePanelDrawer } from './components/SidePanelDrawer.tsx';
import { OverlayModals } from './components/OverlayModals.tsx';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ExperienceEngine | null>(null);

  // Initial persisted state
  const [initialSave] = useState<ExperienceSaveData>(() => loadLocalSave());

  const [phase, setPhase] = useState<AppPhase>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [engineEpoch, setEngineEpoch] = useState(0);

  const [activeStation, setActiveStation] = useState<CameraStationId>('geral');
  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>(
    initialSave.lightingPreset,
  );
  const [simulation, setSimulation] = useState<SimulationParams>(initialSave.simulation);
  const [audio, setAudio] = useState<AudioSettings>(initialSave.settings.audio);
  const [qualitySetting, setQualitySetting] = useState<QualitySetting>(
    initialSave.settings.quality,
  );
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(
    initialSave.settings.accessibility,
  );
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(
    initialSave.settings.controlsCollapsed,
  );
  const [gallery, setGallery] = useState<GallerySnapshot[]>(initialSave.gallery);
  const [stonesData, setStonesData] = useState<SerializedStone[]>(initialSave.stones);

  // Live interaction & HUD states
  const [actionState, setActionState] = useState<ActionState>('idle');
  const [selection, setSelection] = useState<StoneSelectionInfo | null>(null);
  const [stability, setStability] = useState<StabilityFeedback>({
    active: false,
    comOffsetMeters: 0,
    withinSupport: false,
    tiltDegrees: 0,
    massKg: 0,
    supportLabel: 'Sem seleção',
  });
  const [undoCount, setUndoCount] = useState(0);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawerTab>(null);
  const [showFirstGestureHint, setShowFirstGestureHint] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState<'info' | 'warning'>('info');
  const statusTimerRef = useRef<number | null>(null);

  const [perfStats, setPerfStats] = useState<PerformanceStats>({
    fps: 60,
    p95FrameMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    activeProfile: 'equilibrado',
    detectedProfile: 'equilibrado',
    isSoftwareGl: false,
    resolutionScale: 1,
  });

  const showStatus = useCallback((msg: string, tone: 'info' | 'warning' = 'info') => {
    setStatusMessage(msg);
    setStatusTone(tone);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage('');
    }, 3600);
  }, []);

  // Persist structured state cleanly (never per-frame)
  useEffect(() => {
    const savePayload: ExperienceSaveData = {
      schemaVersion: SCHEMA_VERSION,
      experienceId: EXPERIENCE_ID,
      seed: initialSave.seed,
      lightingPreset,
      simulation,
      stones: stonesData,
      gallery,
      settings: {
        quality: qualitySetting,
        audio,
        accessibility,
        controlsCollapsed,
      },
    };
    writeLocalSave(savePayload);
  }, [
    initialSave.seed,
    lightingPreset,
    simulation,
    stonesData,
    gallery,
    qualitySetting,
    audio,
    accessibility,
    controlsCollapsed,
  ]);

  // Mount Three.js + Physics Engine once into isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    setPhase('loading');
    setErrorMessage(null);

    try {
      const engine = new ExperienceEngine({
        container: mount,
        initialStones: stonesData,
        initialGallery: gallery,
        initialLighting: lightingPreset,
        initialSim: simulation,
        initialAudio: audio,
        initialQuality: qualitySetting,
        initialAccessibility: accessibility,
        callbacks: {
          onStatusMessage: (msg, tone) => showStatus(msg, tone),
          onActionStateChange: (st) => setActionState(st),
          onSelectionChange: (info) => setSelection(info),
          onStabilityChange: (stab) => setStability(stab),
          onUndoCountChange: (count) => setUndoCount(count),
          onPerfUpdate: (stats) => setPerfStats(stats),
          onContextLost: (lost) => setContextLost(lost),
          onStonesCommitted: (committed) => setStonesData(committed),
        },
      });
      engineRef.current = engine;
      setPhase('opening');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Falha ao inicializar WebGL.',
      );
      setPhase('error');
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // Intentionally only re-mounts on explicit retry epoch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineEpoch]);

  // Global keyboard shortcuts for UI (H collapse, Esc close drawer/pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h' && phase === 'exploring') {
        setControlsCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (activeDrawer) {
          setActiveDrawer(null);
        } else if (phase === 'paused') {
          engineRef.current?.setPaused(false);
          setPhase('exploring');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, activeDrawer]);

  const handleEnter = (withHint: boolean) => {
    engineRef.current?.unlockAudio();
    engineRef.current?.setPaused(false);
    setShowFirstGestureHint(withHint);
    setPhase('exploring');
  };

  const handleSelectStation = (id: CameraStationId) => {
    setActiveStation(id);
    engineRef.current?.flyToStation(id);
  };

  const handleRecenter = () => {
    engineRef.current?.flyToStation(activeStation);
    showStatus('Câmera centralizada na estação atual.');
  };

  const handleToggleMuteAll = () => {
    engineRef.current?.unlockAudio();
    const currentlyMuted = !audio.ambientEnabled && !audio.effectsEnabled;
    const next: AudioSettings = {
      ...audio,
      ambientEnabled: currentlyMuted,
      effectsEnabled: currentlyMuted,
    };
    setAudio(next);
    engineRef.current?.updateAudioSettings(next);
  };

  const handleSelectLighting = (id: LightingPresetId) => {
    setLightingPreset(id);
    engineRef.current?.setLightingPreset(id);
  };

  const handleChangeSimulation = (next: SimulationParams) => {
    setSimulation(next);
    engineRef.current?.updateSimulationParams(next);
  };

  const handleChangeAudio = (next: AudioSettings) => {
    engineRef.current?.unlockAudio();
    setAudio(next);
    engineRef.current?.updateAudioSettings(next);
  };

  const handleChangeQuality = (q: QualitySetting) => {
    setQualitySetting(q);
    engineRef.current?.setQualitySetting(q);
  };

  const handleChangeAccessibility = (next: AccessibilitySettings) => {
    setAccessibility(next);
    engineRef.current?.updateAccessibility(next);
  };

  const handleSaveToGallery = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.serializeStones();
    const platformStones = current.filter((s) => s.zone === 'plataforma');
    if (platformStones.length < 2) {
      showStatus(
        'Equilibre ao menos 2 pedras na plataforma para guardar na galeria.',
        'warning',
      );
      return;
    }
    const snap: GallerySnapshot = {
      id: `snap-${Date.now().toString(36)}`,
      title: `Equilíbrio #${gallery.length + 1}`,
      createdAt: new Date().toISOString(),
      stones: current,
    };
    const nextGallery = [snap, ...gallery].slice(0, 2);
    setGallery(nextGallery);
    engine.syncGallery(nextGallery);
    showStatus('Composição guardada nos pedestais da Galeria.');
  };

  const handleLoadSnapshot = (snap: GallerySnapshot) => {
    setStonesData(snap.stones);
    engineRef.current?.loadSavedStones(snap.stones);
    setActiveDrawer(null);
    handleSelectStation('plataforma');
    showStatus(`Composição "${snap.title}" carregada na plataforma.`);
  };

  const handleResetStones = () => {
    const def = createDefaultSaveData();
    setStonesData(def.stones);
    engineRef.current?.resetStones(def.stones);
  };

  const handleExportJson = () => {
    const payload: ExperienceSaveData = {
      schemaVersion: SCHEMA_VERSION,
      experienceId: EXPERIENCE_ID,
      seed: initialSave.seed,
      lightingPreset,
      simulation,
      stones: engineRef.current?.serializeStones() ?? stonesData,
      gallery,
      settings: {
        quality: qualitySetting,
        audio,
        accessibility,
        controlsCollapsed,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `caminho-das-pedras-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showStatus('Estado exportado em JSON.');
  };

  const handleImportJson = (raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      const valid = validateSaveData(parsed);
      if (!valid) {
        showStatus('Arquivo JSON inválido para Caminho das pedras.', 'warning');
        return;
      }
      setLightingPreset(valid.lightingPreset);
      setSimulation(valid.simulation);
      setAudio(valid.settings.audio);
      setQualitySetting(valid.settings.quality);
      setAccessibility(valid.settings.accessibility);
      setGallery(valid.gallery);
      setStonesData(valid.stones);

      engineRef.current?.setLightingPreset(valid.lightingPreset);
      engineRef.current?.updateSimulationParams(valid.simulation);
      engineRef.current?.updateAudioSettings(valid.settings.audio);
      engineRef.current?.setQualitySetting(valid.settings.quality);
      engineRef.current?.updateAccessibility(valid.settings.accessibility);
      engineRef.current?.loadSavedStones(valid.stones);
      engineRef.current?.syncGallery(valid.gallery);
      showStatus('Composição importada com sucesso.');
    } catch {
      showStatus('Não foi possível ler o arquivo JSON selecionado.', 'warning');
    }
  };

  const handleClearLocalData = () => {
    clearLocalSave();
    const def = createDefaultSaveData();
    setLightingPreset(def.lightingPreset);
    setSimulation(def.simulation);
    setAudio(def.settings.audio);
    setQualitySetting(def.settings.quality);
    setAccessibility(def.settings.accessibility);
    setGallery([]);
    setStonesData(def.stones);
    engineRef.current?.setLightingPreset(def.lightingPreset);
    engineRef.current?.updateSimulationParams(def.simulation);
    engineRef.current?.updateAudioSettings(def.settings.audio);
    engineRef.current?.setQualitySetting(def.settings.quality);
    engineRef.current?.updateAccessibility(def.settings.accessibility);
    engineRef.current?.resetStones(def.stones);
    engineRef.current?.syncGallery([]);
    showStatus('Dados locais restaurados ao padrão.');
  };

  const audioMuted = !audio.ambientEnabled && !audio.effectsEnabled;

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#161817]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Cena interativa 3D Caminho das pedras"
      />

      {/* Semantic HUD Overlay (only when actively exploring) */}
      {phase === 'exploring' && (
        <>
          <ImmersiveTopBar
            controlsCollapsed={controlsCollapsed}
            onToggleCollapse={() => setControlsCollapsed((v) => !v)}
            activeStation={activeStation}
            onSelectStation={handleSelectStation}
            onRecenter={handleRecenter}
            audioMuted={audioMuted}
            onToggleMuteAll={handleToggleMuteAll}
            activeDrawer={activeDrawer}
            onToggleDrawer={(tab) =>
              setActiveDrawer((curr) => (curr === tab ? null : tab))
            }
            onOpenPause={() => {
              engineRef.current?.setPaused(true);
              setPhase('paused');
            }}
            statusMessage={statusMessage}
            statusTone={statusTone}
            showFirstGestureHint={showFirstGestureHint}
            onDismissHint={() => setShowFirstGestureHint(false)}
          />

          <SidePanelDrawer
            activeTab={activeDrawer}
            onClose={() => setActiveDrawer(null)}
            lightingPreset={lightingPreset}
            onSelectLighting={handleSelectLighting}
            simulation={simulation}
            onChangeSimulation={handleChangeSimulation}
            audio={audio}
            onChangeAudio={handleChangeAudio}
            qualitySetting={qualitySetting}
            onChangeQuality={handleChangeQuality}
            accessibility={accessibility}
            onChangeAccessibility={handleChangeAccessibility}
            perfStats={perfStats}
            gallery={gallery}
            onLoadSnapshot={handleLoadSnapshot}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onClearLocalData={handleClearLocalData}
          />

          <BottomDock
            controlsCollapsed={controlsCollapsed}
            actionState={actionState}
            selection={selection}
            stability={stability}
            assistEnabled={simulation.assistEnabled}
            onToggleAssist={() =>
              handleChangeSimulation({
                ...simulation,
                assistEnabled: !simulation.assistEnabled,
              })
            }
            precision={simulation.precision}
            onTogglePrecision={() =>
              handleChangeSimulation({
                ...simulation,
                precision: simulation.precision === 'normal' ? 'fina' : 'normal',
              })
            }
            undoCount={undoCount}
            onUndo={() => engineRef.current?.undo()}
            onCancelManipulation={() => engineRef.current?.cancelManipulation()}
            onRotate={(axis, dir) => engineRef.current?.rotateSelected(axis, dir)}
            onAdjustHeight={(dir) => engineRef.current?.adjustSelectedHeight(dir)}
            onMoveToPlinth={() => engineRef.current?.moveSelectedToPlinth()}
            onSpawnStone={(id: StoneArchetypeId) =>
              engineRef.current?.spawnStoneOnShore(id)
            }
            onSaveToGallery={handleSaveToGallery}
            onReset={handleResetStones}
          />
        </>
      )}

      {/* Modals for Opening, Loading, Pause, Error & Context Loss */}
      <OverlayModals
        phase={phase}
        errorMessage={errorMessage}
        contextLost={contextLost}
        onEnter={handleEnter}
        onResume={() => {
          engineRef.current?.setPaused(false);
          setPhase('exploring');
        }}
        onOpenSettings={() => {
          engineRef.current?.setPaused(false);
          setPhase('exploring');
          setActiveDrawer('ajustes');
        }}
        onResetAll={() => {
          handleResetStones();
          engineRef.current?.setPaused(false);
          setPhase('exploring');
        }}
        onExitToOpening={() => {
          setActiveDrawer(null);
          engineRef.current?.setPaused(false);
          setPhase('opening');
        }}
        onRetryInit={() => setEngineEpoch((e) => e + 1)}
        onSwitchEconomic={() => {
          handleChangeQuality('economico');
          setContextLost(false);
        }}
      />
    </main>
  );
}
