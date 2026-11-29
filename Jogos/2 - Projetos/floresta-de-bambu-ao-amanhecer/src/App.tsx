import { useCallback, useEffect, useRef, useState } from 'react';
import { BambooForestEngine } from './scene/BambooForestEngine';
import { ImmersiveUI } from './components/ImmersiveUI';
import { LoadingOverlay } from './components/LoadingOverlay';
import type { SceneSnapshot } from './types';

const INITIAL_SNAPSHOT: SceneSnapshot = {
  loading: true,
  loadingProgress: 0,
  loadingPhrase: 'Despertando a floresta de bambus…',
  contextLost: false,
  qualitySetting: 'auto',
  detectedQuality: 'equilibrada',
  activeQuality: 'equilibrada',
  climate: 'amanhecer',
  windStrength: 0.38,
  mistDensity: 0.55,
  sunElevation: 16,
  toolMode: 'explorar',
  cameraMode: 'caminhar',
  activeCraft: 'torii',
  selectedStructure: null,
  viewingFromStructure: false,
  placedCount: 0,
  audioEnabled: true,
  audioVolume: 0.65,
  reducedMotion: false,
  statusMessage: '',
  isOnBridge: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BambooForestEngine | null>(null);
  const [snapshot, setSnapshot] = useState<SceneSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new BambooForestEngine(container, (nextSnap) => {
      setSnapshot(nextSnap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleRecoverLight = useCallback(() => {
    if (!mountRef.current) return;
    engineRef.current?.dispose();
    const engine = new BambooForestEngine(mountRef.current, (nextSnap) => {
      setSnapshot(nextSnap);
    });
    engine.setQualitySetting('leve');
    engineRef.current = engine;
  }, []);

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#0b120e] select-none">
      {/* Dedicated isolated WebGL canvas container (never re-mounted on React HUD state updates) */}
      <div
        ref={mountRef}
        aria-label="Cena 3D interativa da Floresta de Bambu ao Amanhecer"
        className="h-full w-full"
      />

      <LoadingOverlay
        loading={snapshot.loading}
        progress={snapshot.loadingProgress}
        phrase={snapshot.loadingPhrase}
        contextLost={snapshot.contextLost}
        onRecoverLight={handleRecoverLight}
      />

      <ImmersiveUI
        snapshot={snapshot}
        onSetClimate={(id) => engineRef.current?.setClimate(id)}
        onSetWind={(v) => engineRef.current?.setWindStrength(v)}
        onSetMist={(v) => engineRef.current?.setMistDensity(v)}
        onSetSunElevation={(deg) => engineRef.current?.setSunElevation(deg)}
        onTriggerGust={() => engineRef.current?.triggerWindGust()}
        onSetTool={(m) => engineRef.current?.setToolMode(m)}
        onSetCameraMode={(m) => engineRef.current?.setCameraMode(m)}
        onSetCraft={(t) => engineRef.current?.setActiveCraft(t)}
        onRotatePreview={() => engineRef.current?.rotatePreview()}
        onRotateSelected={() => engineRef.current?.rotateSelectedStructure()}
        onTriggerSelected={() => engineRef.current?.triggerSelectedStructure()}
        onViewFromSelected={() => engineRef.current?.viewFromSelectedStructure()}
        onExitViewFromSelected={() => engineRef.current?.cancelViewFromStructure()}
        onRemoveSelected={() => engineRef.current?.removeSelectedStructure()}
        onClearAllCrafted={() => engineRef.current?.clearAllStructures()}
        onGoViewpoint={(id) => engineRef.current?.goToViewpoint(id)}
        onSetQuality={(q) => engineRef.current?.setQualitySetting(q)}
        onToggleAudio={() => engineRef.current?.setAudioEnabled(!snapshot.audioEnabled)}
        onSetAudioVolume={(v) => engineRef.current?.setAudioVolume(v)}
        onToggleReducedMotion={() => engineRef.current?.setReducedMotion(!snapshot.reducedMotion)}
        onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
      />
    </main>
  );
}
