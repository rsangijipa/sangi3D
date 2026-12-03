import { useCallback, useEffect, useRef, useState } from 'react';
import { ImmersiveHUD } from './components/ImmersiveHUD';
import type { SpiderWebExperience } from './scene/SpiderWebExperience';
import type {
  ActivePanel,
  CameraPresetId,
  ExperienceStateSnapshot,
  InteractionMode,
  LightingPresetId,
  QualitySetting,
} from './scene/types';

const COLLAPSED_STORAGE_KEY = 'ambientes:controles-recolhidos';

const INITIAL_SNAPSHOT: ExperienceStateSnapshot = {
  windStrength: 0.24,
  mode: 'pluck',
  showTension: false,
  showDew: true,
  lightingPreset: 'amanhecer',
  cameraPreset: 'editorial',
  paused: false,
  reducedMotion: false,
  contemplative: false,
  qualitySetting: 'auto',
  activeQuality: 'equilibrada',
  detectedQuality: 'equilibrada',
  isSoftwareGl: false,
  audioEnabled: false,
  audioVolume: 0.45,
  metrics: {
    intactStrands: 0,
    totalStrands: 0,
    rupturedStrands: 0,
    peakTension: 1,
    avgVibration: 0,
  },
  statusMessage:
    'Toque ou arraste sobre um fio para observar a propagação amortecida da vibração.',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const experienceRef = useRef<SpiderWebExperience | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(8);
  const [loadPhrase, setLoadPhrase] = useState('Despertando o jardim ao amanhecer…');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [snapshot, setSnapshot] = useState<ExperienceStateSnapshot>(INITIAL_SNAPSHOT);
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let cancelled = false;
    let ready = false;
    let hostPaused = Boolean((window as Window & { __SANGI_PAUSED__?: boolean }).__SANGI_PAUSED__);
    let pendingReset = false;

    const boot = async () => {
      try {
        // Dynamic chunk import for scene module
        const mod = await import('./scene/SpiderWebExperience');
        if (cancelled || !canvasMountRef.current) return;

        const exp = new mod.SpiderWebExperience(canvasMountRef.current, {
          onProgress: (progress, phrase) => {
            if (cancelled) return;
            setLoadProgress(progress);
            setLoadPhrase(phrase);
          },
          onReady: () => {
            if (cancelled) return;
            ready = true;
            exp.setHostPaused(hostPaused);
            if (pendingReset) exp.resetExperience();
            setSnapshot(exp.getSnapshot());
            setLoading(false);
          },
          onError: (err) => {
            if (cancelled) return;
            setLoadError(err instanceof Error ? err.message : 'Falha ao inicializar a cena.');
            setLoading(false);
          },
          onStateChange: (snap) => {
            if (cancelled) return;
            setSnapshot(snap);
          },
          onContextLost: () => {
            if (cancelled) return;
            setContextLost(true);
          },
          onContextRestored: () => {
            if (cancelled) return;
            setContextLost(false);
          },
        });
        experienceRef.current = exp;
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Falha ao inicializar WebGL.';
        setLoadError(msg);
        setLoading(false);
      }
    };

    void boot();

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onSangiPause = () => {
      hostPaused = true;
      if (ready) experienceRef.current?.setHostPaused(true);
    };
    const onSangiResume = () => {
      hostPaused = false;
      if (ready) experienceRef.current?.setHostPaused(false);
    };
    const onSangiReset = () => {
      hostPaused = false;
      if (ready && experienceRef.current) {
        experienceRef.current.setHostPaused(false);
        experienceRef.current.resetExperience();
      } else {
        pendingReset = true;
      }
    };
    const onSangiDispose = () => {
      cancelled = true;
      experienceRef.current?.dispose();
    };
    const onSangiMute = (ev: Event) => {
      const detail = (ev as CustomEvent<{ muted?: boolean }>).detail;
      if (detail && typeof detail.muted === 'boolean') {
        experienceRef.current?.setAudioEnabled(!detail.muted);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('sangi:pause', onSangiPause);
    window.addEventListener('sangi:resume', onSangiResume);
    window.addEventListener('sangi:reset', onSangiReset);
    window.addEventListener('sangi:dispose', onSangiDispose);
    window.addEventListener('sangi:mute', onSangiMute);

    return () => {
      cancelled = true;
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('sangi:pause', onSangiPause);
      window.removeEventListener('sangi:resume', onSangiResume);
      window.removeEventListener('sangi:reset', onSangiReset);
      window.removeEventListener('sangi:dispose', onSangiDispose);
      window.removeEventListener('sangi:mute', onSangiMute);
      experienceRef.current?.dispose();
      experienceRef.current = null;
    };
  }, []);

  const handleToggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      if (next) setActivePanel(null);
      try {
        window.localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  const handleToggleContemplative = useCallback(() => {
    const exp = experienceRef.current;
    if (!exp) return;
    const next = !snapshot.contemplative;
    exp.setContemplative(next);
    setActivePanel(null);
    setCollapsed(next);
  }, [snapshot.contemplative]);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0e1411] select-none">
      {/* Dedicated isolated WebGL canvas container (never torn down by HUD updates) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full touch-none"
        aria-label="Cena 3D interativa de uma teia de aranha orbicular entre dois ramos de arbusto ao amanhecer"
      />

      {/* Atmospheric Loading Overlay */}
      {loading && !loadError && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-40 flex flex-col items-center justify-center px-6 bg-[radial-gradient(circle_at_35%_30%,#2a241d_0%,#141d17_55%,#0c120e_100%)] text-[#f2eee4]"
        >
          <div className="w-full max-w-sm space-y-5 text-center">
            <div className="space-y-1.5">
              <p className="text-xs tracking-[0.18em] text-[#d7b67c]">
                Microarquitetura biológica
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#f8f3e8]">
                A engenharia da teia de aranha
              </h1>
            </div>

            <div className="w-full h-1 rounded-full bg-[#ede6d6]/12 overflow-hidden">
              <div
                className="h-full bg-[#e6ba74] transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(8, loadProgress)}%` }}
              />
            </div>

            <p className="text-xs sm:text-sm text-[#cbc5b8]">{loadPhrase}</p>
          </div>
        </div>
      )}

      {/* Initialization Error Fallback */}
      {loadError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#0e1411] text-[#f2eee4]">
          <div className="max-w-md w-full rounded-xl bg-[#151e19] border border-[#ede6d6]/16 p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#f8f3e8]">
              Não foi possível iniciar a cena 3D
            </h2>
            <p className="text-sm text-[#cbc5b8] leading-relaxed">
              Seu navegador pode estar sem suporte ativo ao WebGL. Verifique se a aceleração de
              hardware está habilitada e tente recarregar a página.
            </p>
            <p className="font-mono-tabular text-xs text-[#a8a396] break-words">{loadError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#e6ba74] text-[#101713] text-sm font-medium hover:bg-[#f0c783] transition-colors"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Recovery Overlay (Never a silent black screen) */}
      {contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#0e1411]/92 text-[#f2eee4]"
        >
          <div className="max-w-md w-full rounded-xl bg-[#151e19] border border-[#ede6d6]/16 p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#f8f3e8]">
              Contexto gráfico interrompido
            </h2>
            <p className="text-sm text-[#cbc5b8] leading-relaxed">
              A GPU suspendeu temporariamente o contexto WebGL. A cena será retomada se o navegador
              restaurar o contexto; você também pode recarregar a experiência.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#ede6d6]/20 text-[#f2eee4] text-sm font-medium hover:bg-[#ede6d6]/10 transition-colors"
              >
                Recarregar cena
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Immersive Collapsible HUD */}
      {!loading && !loadError && (
        <ImmersiveHUD
          state={snapshot}
          collapsed={collapsed}
          activePanel={activePanel}
          isFullscreen={isFullscreen}
          onToggleCollapse={handleToggleCollapse}
          onSelectPanel={setActivePanel}
          onSetWind={(v) => experienceRef.current?.setWindStrength(v)}
          onSetMode={(m: InteractionMode) => experienceRef.current?.setInteractionMode(m)}
          onPulseVibration={() => experienceRef.current?.triggerVibrationPulse()}
          onSimulateRupture={() => experienceRef.current?.triggerRepresentativeRupture()}
          onRepair={() => experienceRef.current?.repairWeb()}
          onReset={() => experienceRef.current?.resetExperience()}
          onToggleTension={() => experienceRef.current?.setShowTension(!snapshot.showTension)}
          onToggleDew={() => experienceRef.current?.setShowDew(!snapshot.showDew)}
          onSelectLighting={(p: LightingPresetId) => experienceRef.current?.setLightingPreset(p)}
          onSelectCamera={(c: CameraPresetId) => experienceRef.current?.flyToCameraPreset(c)}
          onTogglePause={() => experienceRef.current?.setPaused(!snapshot.paused)}
          onToggleReducedMotion={() =>
            experienceRef.current?.setReducedMotion(!snapshot.reducedMotion)
          }
          onToggleContemplative={handleToggleContemplative}
          onSelectQuality={(q: QualitySetting) => experienceRef.current?.setQualitySetting(q)}
          onToggleAudio={() => experienceRef.current?.setAudioEnabled(!snapshot.audioEnabled)}
          onSetAudioVolume={(v) => experienceRef.current?.setAudioVolume(v)}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}
    </main>
  );
}
