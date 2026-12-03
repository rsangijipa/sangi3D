import { useEffect, useRef, useState } from 'react';
import { ImmersiveHUD } from './components/ImmersiveHUD';
import { PassionFruitExperience } from './three/PassionFruitExperience';
import { SceneSnapshot } from './types/anatomy';

const INITIAL_SNAPSHOT: SceneSnapshot = {
  tool: 'abrir',
  openProgress: 0,
  leftHalfSpin: 0,
  rightHalfSpin: 0,
  separatedCount: 0,
  totalClusters: 6,
  seedIsolated: false,
  seedMucilageVisible: true,
  lightingPreset: 'estudio',
  cameraPreset: 'editorial',
  activeLayer: null,
  qualityPreference: 'auto',
  effectiveQuality: 'equilibrada',
  detectedQuality: 'equilibrada',
  isSoftwareGl: false,
  contemplativeMode: false,
  paused: false,
  reducedMotion: false,
  audioEnabled: false,
  audioVolume: 0.45,
  statusMessage: 'Preparando a bancada do laboratório…',
  contextLost: false,
  loadingProgress: 0,
  loadingPhrase: 'Preparando a bancada do laboratório…',
  ready: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const experienceRef = useRef<PassionFruitExperience | null>(null);
  const [sceneState, setSceneState] = useState<SceneSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const exp = new PassionFruitExperience(mountEl, (snapshot) => {
      setSceneState(snapshot);
    });
    experienceRef.current = exp;

    const onSangiDispose = () => {
      exp.dispose();
    };
    const onSangiMute = (ev: Event) => {
      const detail = (ev as CustomEvent<{ muted?: boolean }>).detail;
      if (detail && typeof detail.muted === 'boolean') {
        exp.setAudioEnabled(!detail.muted);
      }
    };
    window.addEventListener('sangi:dispose', onSangiDispose);
    window.addEventListener('sangi:mute', onSangiMute);

    return () => {
      window.removeEventListener('sangi:dispose', onSangiDispose);
      window.removeEventListener('sangi:mute', onSangiMute);
      exp.dispose();
      experienceRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#181613]">
      {/* Isolated WebGL canvas mount — never re-rendered by HUD state changes */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      <ImmersiveHUD
        state={sceneState}
        onSetTool={(tool) => experienceRef.current?.setTool(tool)}
        onSetOpen={(val) => experienceRef.current?.setOpenProgress(val)}
        onToggleOpen={() => experienceRef.current?.toggleOpen()}
        onRotateHalves={() => experienceRef.current?.rotateHalf('both')}
        onSeparateNext={() => experienceRef.current?.separateNextCluster()}
        onGatherPulp={() => experienceRef.current?.gatherAllPulp()}
        onToggleIsolateSeed={() => experienceRef.current?.toggleIsolateSeed()}
        onToggleSeedMucilage={() => experienceRef.current?.toggleSeedMucilage()}
        onSetLighting={(preset) => experienceRef.current?.setLightingPreset(preset)}
        onCycleLighting={() => experienceRef.current?.cycleLighting()}
        onFlyToPreset={(preset) => experienceRef.current?.flyToPreset(preset)}
        onInspectLayer={(layer) => experienceRef.current?.inspectLayer(layer)}
        onSetQuality={(pref) => experienceRef.current?.setQualityPreference(pref)}
        onToggleContemplative={() =>
          experienceRef.current?.setContemplativeMode(!sceneState.contemplativeMode)
        }
        onTogglePaused={() => experienceRef.current?.setPaused(!sceneState.paused)}
        onToggleReducedMotion={() =>
          experienceRef.current?.setReducedMotion(!sceneState.reducedMotion)
        }
        onToggleAudio={() => experienceRef.current?.setAudioEnabled(!sceneState.audioEnabled)}
        onSetVolume={(v) => experienceRef.current?.setAudioVolume(v)}
        onReset={() => experienceRef.current?.resetScene()}
        onRecoverLight={() => experienceRef.current?.recoverInLightMode()}
      />
    </main>
  );
}
