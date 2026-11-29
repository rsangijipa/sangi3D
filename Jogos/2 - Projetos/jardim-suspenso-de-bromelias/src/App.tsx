import { useCallback, useEffect, useRef, useState } from 'react';
import { ImmersiveHUD } from './components/ImmersiveHUD';
import type { GardenEngine } from './scene/GardenEngine';
import {
  GardenTelemetry,
  InteractionTool,
  PanelId,
  QualitySetting,
  ViewpointId,
  WeatherPresetId,
} from './types/garden';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';
const CHUNK_RELOAD_KEY = 'ambientes:bromelias-chunk-reload';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GardenEngine | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadPercent, setLoadPercent] = useState(6);
  const [loadMessage, setLoadMessage] = useState('Despertando o jardim suspenso…');
  const [telemetry, setTelemetry] = useState<GardenTelemetry | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    'Toque em uma bromélia ou orquídea para observar em escala macro',
  );
  const [activePanel, setActivePanel] = useState<PanelId>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [tool, setTool] = useState<InteractionTool>('observar');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.65);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  const showTransientStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, 4800);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const mountScene = async () => {
      const container = canvasMountRef.current;
      if (!container) return;

      try {
        const mod = await import('./scene/GardenEngine');
        if (cancelled) return;
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);

        const engine = new mod.GardenEngine(container, {
          onProgress: (percent, msg) => {
            if (cancelled) return;
            setLoadPercent(percent);
            setLoadMessage(msg);
          },
          onReady: (snap) => {
            if (cancelled) return;
            setTelemetry(snap);
            setLoading(false);
            showTransientStatus(
              'Explore os estratos da floresta ou toque em uma bromélia para observar o tanque em macro',
            );
          },
          onTelemetry: (snap) => {
            if (!cancelled) setTelemetry(snap);
          },
          onStatusMessage: (msg) => {
            if (!cancelled) showTransientStatus(msg);
          },
        });

        engineRef.current = engine;
        await engine.init();
      } catch (err) {
        // Recover once automatically if a dynamic chunk disappeared after a fresh build
        const alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1';
        if (!alreadyReloaded) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
          window.location.reload();
          return;
        }
        if (!cancelled) {
          setLoadMessage(
            err instanceof Error
              ? `Não foi possível iniciar o WebGL: ${err.message}`
              : 'Não foi possível iniciar o ambiente 3D.',
          );
        }
      }
    };

    void mountScene();

    return () => {
      cancelled = true;
      if (statusTimerRef.current !== null) {
        clearTimeout(statusTimerRef.current);
      }
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [showTransientStatus]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      if (next) setActivePanel(null);
      return next;
    });
  }, []);

  const handleSelectViewpoint = useCallback((id: ViewpointId) => {
    engineRef.current?.goToViewpoint(id);
  }, []);

  const handleSelectWeather = useCallback((id: WeatherPresetId) => {
    engineRef.current?.setWeather(id);
  }, []);

  const handleToggleIrrigation = useCallback(() => {
    engineRef.current?.toggleIrrigation();
  }, []);

  const handleSelectTool = useCallback((nextTool: InteractionTool) => {
    setTool(nextTool);
    engineRef.current?.setTool(nextTool);
  }, []);

  const handleFocusSpecimen = useCallback((id: string) => {
    engineRef.current?.focusSpecimen(id);
  }, []);

  const handleMistSpecimen = useCallback((id: string) => {
    engineRef.current?.mistSpecimen(id);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setAudioEnabled(next);
      return next;
    });
  }, []);

  const handleChangeVolume = useCallback((vol: number) => {
    setAudioVolume(vol);
    engineRef.current?.setAudioVolume(vol);
    if (vol > 0 && !audioEnabled) {
      setAudioEnabled(true);
      engineRef.current?.setAudioEnabled(true);
    }
  }, [audioEnabled]);

  const handleChangeQuality = useCallback((setting: QualitySetting) => {
    engineRef.current?.setQualitySetting(setting);
  }, []);

  const handleToggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => {
      const next = !prev;
      engineRef.current?.setReducedMotion(next);
      return next;
    });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#09120d]">
      {/* Isolated WebGL canvas container (never re-rendered or torn down by React HUD state) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full touch-none"
        aria-label="Ambiente 3D interativo do Jardim Suspenso de Bromélias"
      />

      <ImmersiveHUD
        loading={loading}
        loadPercent={loadPercent}
        loadMessage={loadMessage}
        telemetry={telemetry}
        statusMessage={statusMessage}
        activePanel={activePanel}
        collapsed={collapsed}
        tool={tool}
        audioEnabled={audioEnabled}
        audioVolume={audioVolume}
        reducedMotion={reducedMotion}
        isFullscreen={isFullscreen}
        onToggleCollapsed={handleToggleCollapsed}
        onSelectPanel={setActivePanel}
        onSelectViewpoint={handleSelectViewpoint}
        onSelectWeather={handleSelectWeather}
        onToggleIrrigation={handleToggleIrrigation}
        onSelectTool={handleSelectTool}
        onFocusSpecimen={handleFocusSpecimen}
        onMistSpecimen={handleMistSpecimen}
        onToggleAudio={handleToggleAudio}
        onChangeVolume={handleChangeVolume}
        onChangeQuality={handleChangeQuality}
        onToggleReducedMotion={handleToggleReducedMotion}
        onToggleFullscreen={handleToggleFullscreen}
      />
    </main>
  );
}
