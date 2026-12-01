import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { BottomDock } from './components/BottomDock';
import { PhotoCaptureOverlay } from './components/PhotoCaptureOverlay';
import { SideDrawer } from './components/SideDrawer';
import { TopBar, type DrawerTab } from './components/TopBar';
import { detectQuality, ResonanceSceneController, type SceneParams } from './engine/sceneController';
import {
  INITIAL_SCULPTURE_NODES,
  type AcousticReadout,
  type CameraPreset,
  type InstrumentMode,
  type LabSnapshot,
  type MaterialId,
  type QualitySetting,
  type SculptureNodeConfig,
  type SculptureNodeKind,
  type StudioLightingMood,
} from './types/resonance';

const COLLAPSE_KEY = 'ambientes:controles-recolhidos';

const DEFAULT_SNAPSHOT: LabSnapshot = {
  mode: 'chladni',
  material: 'brass',
  frequency: 350,
  tension: 0.65,
  damping: 0.24,
  amplitude: 0.85,
  modeN: 3,
  modeM: 4,
  chladniShape: 'square',
  bridgePosition: 0.78,
  sculptureNodes: INITIAL_SCULPTURE_NODES,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ResonanceSceneController | null>(null);

  const [detected] = useState(() => detectQuality());

  // Core acoustic lab state
  const [mode, setMode] = useState<InstrumentMode>(DEFAULT_SNAPSHOT.mode);
  const [material, setMaterial] = useState<MaterialId>(DEFAULT_SNAPSHOT.material);
  const [playing, setPlaying] = useState<boolean>(true);
  const [frequency, setFrequency] = useState<number>(DEFAULT_SNAPSHOT.frequency);
  const [tension, setTension] = useState<number>(DEFAULT_SNAPSHOT.tension);
  const [damping, setDamping] = useState<number>(DEFAULT_SNAPSHOT.damping);
  const [amplitude, setAmplitude] = useState<number>(DEFAULT_SNAPSHOT.amplitude);
  const [modeN, setModeN] = useState<number>(DEFAULT_SNAPSHOT.modeN);
  const [modeM, setModeM] = useState<number>(DEFAULT_SNAPSHOT.modeM);
  const [chladniShape, setChladniShape] = useState<'square' | 'circle'>(DEFAULT_SNAPSHOT.chladniShape);
  const [bridgePosition, setBridgePosition] = useState<number>(DEFAULT_SNAPSHOT.bridgePosition);
  const [sculptureNodes, setSculptureNodes] = useState<SculptureNodeConfig[]>(
    DEFAULT_SNAPSHOT.sculptureNodes,
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    DEFAULT_SNAPSHOT.sculptureNodes[0].id,
  );

  // Studio display & audio preferences
  const [qualitySetting, setQualitySetting] = useState<QualitySetting>('auto');
  const [dynamicResolution, setDynamicResolution] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [showAcousticField, setShowAcousticField] = useState<boolean>(true);
  const [lightingMood, setLightingMood] = useState<StudioLightingMood>('warm-amber');
  const [dofBlur, setDofBlur] = useState<number>(0);

  const [muted, setMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.65);

  // UI overlays
  const [activeDrawer, setActiveDrawer] = useState<DrawerTab>(null);
  const [photoMode, setPhotoMode] = useState<boolean>(false);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [statusMessage, setStatusMessage] = useState<string>(
    'Clique ou arraste diretamente sobre a placa, cordas ou membrana para interagir.',
  );
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [undoStack, setUndoStack] = useState<LabSnapshot[]>([]);

  const [readout, setReadout] = useState<AcousticReadout>({
    resonantMatch: 0.72,
    nearestModeLabel: 'Modo (3, 4)',
    rmsEnergy: 0.25,
    activeParticles: 2600,
    fpsEstimate: 60,
    frameMs: 16.0,
    resolvedQuality: detected.tier,
    isSoftwareWebGL: detected.isSoftwareGl,
    dynamicScale: 1.0,
  });

  // Push snapshot before discrete changes
  const pushUndo = useCallback(() => {
    const snap: LabSnapshot = {
      mode,
      material,
      frequency,
      tension,
      damping,
      amplitude,
      modeN,
      modeM,
      chladniShape,
      bridgePosition,
      sculptureNodes,
    };
    setUndoStack((prev) => [...prev.slice(-19), snap]);
  }, [
    mode,
    material,
    frequency,
    tension,
    damping,
    amplitude,
    modeN,
    modeM,
    chladniShape,
    bridgePosition,
    sculptureNodes,
  ]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setMode(last.mode);
      setMaterial(last.material);
      setFrequency(last.frequency);
      setTension(last.tension);
      setDamping(last.damping);
      setAmplitude(last.amplitude);
      setModeN(last.modeN);
      setModeM(last.modeM);
      setChladniShape(last.chladniShape);
      setBridgePosition(last.bridgePosition);
      setSculptureNodes(last.sculptureNodes);
      setStatusMessage('Alteração anterior restaurada.');
      return prev.slice(0, -1);
    });
  }, []);

  const handleReset = useCallback(() => {
    pushUndo();
    setMode(DEFAULT_SNAPSHOT.mode);
    setMaterial(DEFAULT_SNAPSHOT.material);
    setFrequency(DEFAULT_SNAPSHOT.frequency);
    setTension(DEFAULT_SNAPSHOT.tension);
    setDamping(DEFAULT_SNAPSHOT.damping);
    setAmplitude(DEFAULT_SNAPSHOT.amplitude);
    setModeN(DEFAULT_SNAPSHOT.modeN);
    setModeM(DEFAULT_SNAPSHOT.modeM);
    setChladniShape(DEFAULT_SNAPSHOT.chladniShape);
    setBridgePosition(DEFAULT_SNAPSHOT.bridgePosition);
    setSculptureNodes(DEFAULT_SNAPSHOT.sculptureNodes);
    setPlaying(true);
    controllerRef.current?.scatterParticles();
    controllerRef.current?.setCameraPreset('overview');
    setStatusMessage('Laboratório restaurado ao estado inicial.');
  }, [pushUndo]);

  const handlePlaceNodeAt = useCallback((x: number, z: number) => {
    setSculptureNodes((prev) => {
      if (prev.length >= 10) {
        setStatusMessage('Limite de 10 ressonadores na bancada atingido.');
        return prev;
      }
      const kinds: SculptureNodeKind[] = ['bowl', 'plate', 'chime', 'string', 'crystal'];
      const freqs = [220, 293, 330, 440, 528, 660];
      const nextId = `node-${Date.now().toString(36)}`;
      const nextNode: SculptureNodeConfig = {
        id: nextId,
        kind: kinds[prev.length % kinds.length],
        material: prev.length % 2 === 0 ? 'brass' : 'crystal',
        x,
        z,
        rotationY: 0,
        frequency: freqs[prev.length % freqs.length],
        tension: 0.68,
        scale: 1.0,
      };
      setSelectedNodeId(nextId);
      setStatusMessage('Novo ressonador posicionado na bancada.');
      controllerRef.current?.audio.playNaturalStrike(nextNode.kind, nextNode.frequency, nextNode.material, 0.75);
      return [...prev, nextNode];
    });
  }, []);

  // Keep latest callbacks in refs so mount effect runs strictly once
  const placeRef = useRef(handlePlaceNodeAt);
  placeRef.current = handlePlaceNodeAt;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialParams: SceneParams = {
      mode,
      material,
      playing,
      frequency,
      tension,
      damping,
      amplitude,
      modeN,
      modeM,
      chladniShape,
      bridgePosition,
      qualitySetting,
      dynamicResolution,
      reducedMotion,
      showAcousticField,
      lightingMood,
      dofBlur,
      sculptureNodes,
      selectedNodeId,
    };

    const ctrl = new ResonanceSceneController(mount, initialParams, {
      onReadout: (r) => setReadout(r),
      onStatusMessage: (msg) => setStatusMessage(msg),
      onSelectSculptureNode: (id) => setSelectedNodeId(id),
      onPlaceSculptureNodeAt: (x, z) => placeRef.current(x, z),
      onContextLostChange: (lost) => setContextLost(lost),
    });
    controllerRef.current = ctrl;

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
    // Mount WebGL scene once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize React parameters into the Three.js controller without recreating canvas
  useEffect(() => {
    controllerRef.current?.updateParams({
      mode,
      material,
      playing,
      frequency,
      tension,
      damping,
      amplitude,
      modeN,
      modeM,
      chladniShape,
      bridgePosition,
      qualitySetting,
      dynamicResolution,
      reducedMotion,
      showAcousticField,
      lightingMood,
      dofBlur,
      sculptureNodes,
      selectedNodeId,
    });
  }, [
    mode,
    material,
    playing,
    frequency,
    tension,
    damping,
    amplitude,
    modeN,
    modeM,
    chladniShape,
    bridgePosition,
    qualitySetting,
    dynamicResolution,
    reducedMotion,
    showAcousticField,
    lightingMood,
    dofBlur,
    sculptureNodes,
    selectedNodeId,
  ]);

  // Persist HUD collapse preference
  const toggleHudCollapsed = useCallback(() => {
    setHudCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  // Global keyboard shortcuts (H, Space, Escape, 1..5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') (e.target as HTMLElement).blur();
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        toggleHudCollapsed();
      } else if (e.key === 'Escape') {
        if (photoMode) setPhotoMode(false);
        else if (activeDrawer) setActiveDrawer(null);
      } else if (e.code === 'Space') {
        e.preventDefault();
        controllerRef.current?.audio.unlock();
        setPlaying((p) => !p);
      } else if (e.key >= '1' && e.key <= '5') {
        const modes: InstrumentMode[] = ['chladni', 'membrane', 'strings', 'natural', 'sculpture'];
        const chosen = modes[Number(e.key) - 1];
        if (chosen) {
          setMode(chosen);
          if (chosen === 'sculpture') setActiveDrawer('sculpture');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDrawer, photoMode, toggleHudCollapsed]);

  const handleModeChange = (nextMode: InstrumentMode) => {
    pushUndo();
    controllerRef.current?.audio.unlock();
    setMode(nextMode);
    if (nextMode === 'membrane' && (material === 'steel' || material === 'crystal')) {
      setMaterial('parchment');
    } else if (nextMode === 'chladni' && material === 'parchment') {
      setMaterial('brass');
    }
    if (nextMode === 'sculpture') {
      setStatusMessage('Clique na bancada para adicionar nós ou clique em um ressonador para tocar.');
    } else if (nextMode === 'strings') {
      setStatusMessage('Clique ou deslize sobre as cordas e mova o cavalete para alterar a escala.');
    } else if (nextMode === 'membrane') {
      setStatusMessage('Percuta a membrana em diferentes raios para excitar modos radiais e angulares.');
    } else if (nextMode === 'natural') {
      setStatusMessage('Toque a tigela de bronze, as lâminas ou os cristais para ouvir batimentos.');
    } else {
      setStatusMessage('Varra a frequência ou arraste sobre a placa para perturbar os grãos de quartzo.');
    }
  };

  const handleMaterialChange = (m: MaterialId) => {
    pushUndo();
    controllerRef.current?.audio.unlock();
    controllerRef.current?.audio.playTactileTick(520);
    setMaterial(m);
  };

  const handleToggleMute = () => {
    const audio = controllerRef.current?.audio;
    if (!audio) return;
    audio.unlock();
    const nextMuted = !muted;
    audio.setMuted(nextMuted);
    setMuted(nextMuted);
  };

  const handleVolumeChange = (v: number) => {
    setVolume(v);
    controllerRef.current?.audio.unlock();
    controllerRef.current?.audio.setVolume(v);
  };

  const handleCameraPreset = (preset: CameraPreset) => {
    controllerRef.current?.setCameraPreset(preset);
  };

  const handleToggleDrawer = (tab: Exclude<DrawerTab, null>) => {
    setActiveDrawer((prev) => (prev === tab ? null : tab));
  };

  const handleAddNode = (kind: SculptureNodeKind, mat: MaterialId) => {
    pushUndo();
    const angle = sculptureNodes.length * 1.15;
    const rad = 0.42 + (sculptureNodes.length % 3) * 0.18;
    const x = Number((Math.cos(angle) * rad).toFixed(2));
    const z = Number((Math.sin(angle) * rad * 0.65).toFixed(2));
    const freqs: Record<SculptureNodeKind, number> = {
      bowl: 220,
      plate: 330,
      chime: 440,
      string: 293,
      crystal: 660,
    };
    const nextNode: SculptureNodeConfig = {
      id: `node-${Date.now().toString(36)}`,
      kind,
      material: mat,
      x,
      z,
      rotationY: 0,
      frequency: freqs[kind],
      tension: 0.68,
      scale: 1.0,
    };
    setSculptureNodes((prev) => [...prev, nextNode]);
    setSelectedNodeId(nextNode.id);
    controllerRef.current?.audio.unlock();
    controllerRef.current?.audio.playNaturalStrike(kind, nextNode.frequency, mat, 0.8);
  };

  const handleUpdateNode = (id: string, patch: Partial<SculptureNodeConfig>) => {
    setSculptureNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const handleRemoveNode = (id: string) => {
    pushUndo();
    setSculptureNodes((prev) => {
      const filtered = prev.filter((n) => n.id !== id);
      if (selectedNodeId === id) {
        setSelectedNodeId(filtered[0]?.id ?? null);
      }
      return filtered;
    });
  };

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b0c0e] select-none">
      {/* Dedicated isolated WebGL mount container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full"
        aria-label="Cena 3D interativa do laboratório acústico"
      />

      {/* WebGL Context Lost recovery banner */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0c0e]/92 p-6">
          <div className="max-w-md rounded-xl bg-[#14171d] border border-white/15 p-6 text-center space-y-4">
            <h2 className="font-display text-lg font-medium text-[#f2eee7]">
              Contexto Gráfico Interrompido
            </h2>
            <p className="text-xs text-[#b8b4ac] leading-relaxed">
              O driver WebGL suspendeu a renderização. Você pode reduzir o perfil para Leve e continuar a sessão.
            </p>
            <button
              type="button"
              onClick={() => {
                setQualitySetting('light');
                setContextLost(false);
              }}
              className="px-4 py-2 rounded-lg bg-[#e3a857] text-[#111215] text-xs font-medium"
            >
              Alternar para Qualidade Leve
            </button>
          </div>
        </div>
      )}

      {/* Photo Capture Mode */}
      {photoMode && (
        <PhotoCaptureOverlay
          dofBlur={dofBlur}
          onDofBlurChange={setDofBlur}
          onCapture={() => controllerRef.current?.capturePhotoDataUrl() ?? null}
          onExit={() => {
            setPhotoMode(false);
            setDofBlur(0);
          }}
        />
      )}

      {/* Collapsed Zen / Observation Mode */}
      {!photoMode && hudCollapsed && (
        <div className="fixed bottom-4 right-4 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={toggleHudCollapsed}
            className="px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0e1014]/88 border border-white/12 text-xs font-medium text-[#e8e4dc] hover:bg-[#161920] flex items-center gap-2 shadow-xl transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-amber-400" />
            <span>Mostrar controles</span>
          </button>
        </div>
      )}

      {/* Standard Studio HUD */}
      {!photoMode && !hudCollapsed && (
        <>
          <TopBar
            mode={mode}
            onModeChange={handleModeChange}
            muted={muted}
            onToggleMute={handleToggleMute}
            activeDrawer={activeDrawer}
            onToggleDrawer={handleToggleDrawer}
            onEnterPhotoMode={() => {
              setActiveDrawer(null);
              setPhotoMode(true);
            }}
            onCollapseHud={toggleHudCollapsed}
          />

          {/* Quiet unboxed status guidance below top bar */}
          <div
            aria-live="polite"
            className="fixed top-[66px] left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center px-4 max-w-[92vw]"
          >
            <p className="text-[11px] sm:text-xs text-[#c7c2b8]/85 tracking-wide truncate">
              {statusMessage}
            </p>
          </div>

          <SideDrawer
            activeTab={activeDrawer}
            onClose={() => setActiveDrawer(null)}
            qualitySetting={qualitySetting}
            detectedTier={detected.tier}
            onQualityChange={setQualitySetting}
            dynamicResolution={dynamicResolution}
            onToggleDynamicResolution={() => setDynamicResolution((d) => !d)}
            reducedMotion={reducedMotion}
            onToggleReducedMotion={() => setReducedMotion((r) => !r)}
            showAcousticField={showAcousticField}
            onToggleAcousticField={() => setShowAcousticField((s) => !s)}
            lightingMood={lightingMood}
            onLightingMoodChange={setLightingMood}
            volume={volume}
            onVolumeChange={handleVolumeChange}
            amplitude={amplitude}
            onAmplitudeChange={setAmplitude}
            readout={readout}
            sculptureNodes={sculptureNodes}
            selectedNodeId={selectedNodeId}
            onSelectNode={(id) => setSelectedNodeId(id)}
            onAddNode={handleAddNode}
            onUpdateNode={handleUpdateNode}
            onRemoveNode={handleRemoveNode}
          />

          <BottomDock
            mode={mode}
            material={material}
            onMaterialChange={handleMaterialChange}
            playing={playing}
            onTogglePlaying={() => {
              controllerRef.current?.audio.unlock();
              setPlaying((p) => !p);
            }}
            frequency={frequency}
            onFrequencyChange={(f) => {
              controllerRef.current?.audio.unlock();
              setFrequency(f);
            }}
            tension={tension}
            onTensionChange={setTension}
            damping={damping}
            onDampingChange={setDamping}
            modeN={modeN}
            modeM={modeM}
            onModePairChange={(n, m) => {
              pushUndo();
              controllerRef.current?.audio.unlock();
              setModeN(n);
              setModeM(m);
            }}
            chladniShape={chladniShape}
            onChladniShapeChange={(s) => {
              pushUndo();
              setChladniShape(s);
            }}
            bridgePosition={bridgePosition}
            onBridgePositionChange={setBridgePosition}
            onPrimaryExcite={() => controllerRef.current?.triggerPrimaryExcitation()}
            onScatterParticles={() => controllerRef.current?.scatterParticles()}
            onUndo={handleUndo}
            canUndo={undoStack.length > 0}
            onReset={handleReset}
            onCameraPreset={handleCameraPreset}
            onOpenSculptureDrawer={() =>
              setActiveDrawer((d) => (d === 'sculpture' ? null : 'sculpture'))
            }
            onCollapseHud={toggleHudCollapsed}
            readout={readout}
          />
        </>
      )}
    </main>
  );
}
