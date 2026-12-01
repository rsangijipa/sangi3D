/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Eye,
  EyeOff,
  Lightbulb,
  Maximize2,
  MessageCircle,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { SettingsDrawer } from './components/SettingsDrawer';
import type { RoomEngine } from './scene/RoomEngine';
import {
  INITIAL_LAMPS,
  type AtmosphereId,
  type EnginePublicState,
  type LampId,
  type SensorySettings,
  type ViewpointId,
} from './scene/types';

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

function getInitialReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getInitialCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RoomEngine | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadPct, setLoadPct] = useState(8);
  const [loadText, setLoadText] = useState('Acendendo o Ateliê das Luzes…');

  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(
    getInitialCollapsed,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [settings, setSettings] = useState<SensorySettings>(() => ({
    ambientVolume: 0.45,
    sfxVolume: 0.6,
    muted: false,
    brightnessCap: 0.92,
    reduceParticles: false,
    reduceMotion: getInitialReducedMotion(),
    voiceGuidance: false,
    contemplativeMode: false,
    quality: 'auto',
  }));

  const [sceneState, setSceneState] = useState<EnginePublicState>({
    atmosphere: 'sunset',
    lamps: INITIAL_LAMPS,
    selectedLampId: null,
    hoveredLabel: null,
    activeViewpoint: 'overview',
    canUndo: false,
    detectedQuality: 'equilibrada',
    effectiveQuality: 'equilibrada',
    contextLost: false,
    statusMessage: 'Toque em uma luminária ou interruptor para experimentar a luz.',
  });

  const initialSettingsRef = useRef(settings);

  // Mount Three.js engine once via dynamic chunk import
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    let cancelled = false;
    let instance: RoomEngine | null = null;

    (async () => {
      try {
        const mod = await import('./scene/RoomEngine');
        if (cancelled) return;
        instance = new mod.RoomEngine(
          host,
          initialSettingsRef.current,
          (nextState) => {
            if (!cancelled) setSceneState(nextState);
          },
          (pct, msg) => {
            if (!cancelled) {
              setLoadPct(pct);
              setLoadText(msg);
              if (pct >= 100) {
                window.setTimeout(() => {
                  if (!cancelled) setLoading(false);
                }, 180);
              }
            }
          },
        );
        engineRef.current = instance;
        await instance.init();
      } catch {
        // Recover once if a dynamic chunk vanished after a fresh build
        if (!cancelled) {
          setLoadText('Não foi possível iniciar o gráfico 3D neste dispositivo.');
        }
      }
    })();

    return () => {
      cancelled = true;
      engineRef.current = null;
      instance?.dispose();
    };
  }, []);

  // Sync settings to running engine without re-mounting WebGL
  const handleSettingsChange = useCallback((next: SensorySettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const toggleControlsCollapsed = useCallback(() => {
    setControlsCollapsed((prev) => {
      const next = !prev;
      if (next) setSettingsOpen(false);
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Storage unavailable
      }
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard accessibility shortcuts (H = hide/show UI, Esc = close panels, 1-6 = lamps, Ctrl+Z = undo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        toggleControlsCollapsed();
        return;
      }

      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else if (sceneState.selectedLampId) {
          engineRef.current?.selectLamp(null);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        engineRef.current?.undo();
        return;
      }

      const lampKeys: Record<string, LampId> = {
        '1': 'pendant',
        '2': 'tableLamp',
        '3': 'floorLamp',
        '4': 'lantern',
        '5': 'sconce',
        '6': 'fairyLights',
      };
      if (lampKeys[e.key]) {
        engineRef.current?.selectLamp(lampKeys[e.key]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, sceneState.selectedLampId, toggleControlsCollapsed]);

  const anyLampOn = (Object.keys(sceneState.lamps) as LampId[]).some(
    (k) => sceneState.lamps[k].on,
  );

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#14110f] select-none">
      {/* Dedicated Isolated WebGL Viewport */}
      <div
        ref={canvasHostRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Sala tridimensional interativa com luminárias e interruptores"
      />

      {/* Loading Curtain with Atmospheric Cozy Phrases */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-[#171310] flex flex-col items-center justify-center px-6 text-center transition-opacity duration-300"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-300/15 border border-amber-300/30 flex items-center justify-center mb-5 text-amber-200">
            <Lightbulb className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium text-[#fdf8f1] tracking-tight">
            Ateliê das Luzes
          </h1>
          <p className="mt-2 text-sm text-[#c7b8a6] max-w-sm">{loadText}</p>
          <div className="mt-6 w-56 h-1.5 rounded-full bg-[#f5e9da]/12 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-300 transition-all duration-300"
              style={{ width: `${Math.min(100, loadPct)}%` }}
            />
          </div>
        </div>
      )}

      {/* WebGL Context Lost Recovery Overlay (never black screen) */}
      {sceneState.contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-40 bg-[#181411]/95 flex flex-col items-center justify-center p-6 text-center"
        >
          <h2 className="font-display text-2xl text-[#fdf8f1]">
            O gráfico 3D pausou por um instante
          </h2>
          <p className="mt-2 text-sm text-[#c9baa8] max-w-md">
            O navegador liberou a memória gráfica. Você pode alternar para o modo
            Leve para manter a sala fluida.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                handleSettingsChange({ ...settings, quality: 'leve' });
                engineRef.current?.switchToLightQuality();
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-300 text-[#1d1612] font-semibold text-sm hover:bg-amber-200 transition-colors"
            >
              Usar modo Leve
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#f5e9da]/12 text-[#fdf8f1] font-medium text-sm hover:bg-[#f5e9da]/20 transition-colors"
            >
              Recarregar sala
            </button>
          </div>
        </div>
      )}

      {/* Immersive Top Bar (Barra Imersiva) */}
      {!controlsCollapsed && !loading && (
        <>
          <header className="fixed top-3 sm:top-4 left-3 right-3 sm:left-4 sm:right-4 z-20 flex items-center justify-between gap-3 pointer-events-none">
            {/* Brand Title */}
            <div className="pointer-events-auto min-h-[46px] px-4 py-2 rounded-2xl bg-[#181411]/[0.88] border border-[#f5e9da]/14 shadow-xl flex items-center gap-3">
              <h1 className="font-display text-base sm:text-lg font-medium tracking-tight text-[#fdf8f1] whitespace-nowrap">
                Ateliê das Luzes
              </h1>
            </div>

            {/* Compact Scene & Accessibility Actions */}
            <div className="pointer-events-auto min-h-[46px] px-1.5 py-1 rounded-2xl bg-[#181411]/[0.88] border border-[#f5e9da]/14 shadow-xl flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[calc(100vw-180px)]">
              <button
                type="button"
                onClick={() => engineRef.current?.triggerWallSwitch('master')}
                title={anyLampOn ? 'Apagar todas as luzes' : 'Acender todas as luzes'}
                className={`min-h-[40px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  anyLampOn
                    ? 'bg-amber-300/20 text-amber-200 hover:bg-amber-300/30'
                    : 'text-[#d9cbb9] hover:bg-[#f5e9da]/10'
                }`}
              >
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">
                  {anyLampOn ? 'Todas' : 'Acender'}
                </span>
              </button>

              <button
                type="button"
                disabled={!sceneState.canUndo}
                onClick={() => engineRef.current?.undo()}
                title="Desfazer (Ctrl+Z)"
                aria-label="Desfazer última ação"
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-[#e6dacb] hover:bg-[#f5e9da]/12 disabled:opacity-35 disabled:pointer-events-none whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <Undo2 className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Desfazer</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.resetRoom()}
                title="Reiniciar sala"
                aria-label="Reiniciar sala"
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-[#e6dacb] hover:bg-[#f5e9da]/12 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Reiniciar</span>
              </button>

              <div className="w-px h-5 bg-[#f5e9da]/14 shrink-0" aria-hidden="true" />

              <button
                type="button"
                onClick={() =>
                  handleSettingsChange({
                    ...settings,
                    voiceGuidance: !settings.voiceGuidance,
                  })
                }
                title="Guia suave por voz"
                aria-pressed={settings.voiceGuidance}
                aria-label="Alternar guia por voz"
                className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  settings.voiceGuidance
                    ? 'bg-amber-300 text-[#1d1612]'
                    : 'text-[#e6dacb] hover:bg-[#f5e9da]/12'
                }`}
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline">Voz</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleSettingsChange({ ...settings, muted: !settings.muted })
                }
                title={settings.muted ? 'Ativar som' : 'Silenciar som'}
                aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center text-[#e6dacb] hover:bg-[#f5e9da]/12 shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {settings.muted ? (
                  <VolumeX className="w-4 h-4 text-[#a69888]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-200" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-expanded={settingsOpen}
                title="Ajustes de conforto e qualidade"
                className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  settingsOpen
                    ? 'bg-amber-300 text-[#1d1612]'
                    : 'text-[#e6dacb] hover:bg-[#f5e9da]/12'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Ajustes</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="hidden sm:flex min-w-[40px] min-h-[40px] rounded-xl items-center justify-center text-[#e6dacb] hover:bg-[#f5e9da]/12 shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleControlsCollapsed}
                title="Recolher controles (tecla H)"
                aria-label="Recolher controles"
                className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-[#e6dacb] hover:bg-[#f5e9da]/12 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <EyeOff className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Recolher</span>
              </button>
            </div>
          </header>

          {/* Subtle Inviting Status Message below Top Bar */}
          <div
            aria-live="polite"
            className="fixed top-[72px] left-1/2 -translate-x-1/2 z-10 pointer-events-none max-w-[min(560px,calc(100vw-32px))]"
          >
            <p className="px-4 py-1.5 rounded-xl bg-[#181411]/[0.78] border border-[#f5e9da]/10 text-xs sm:text-[13px] text-[#e8dccb] text-center truncate">
              {sceneState.hoveredLabel
                ? `Toque para usar: ${sceneState.hoveredLabel}`
                : sceneState.statusMessage}
            </p>
          </div>

          {/* Unified Collapsible Bottom Control Dock */}
          <BottomDock
            lamps={sceneState.lamps}
            selectedLampId={sceneState.selectedLampId}
            atmosphere={sceneState.atmosphere}
            activeViewpoint={sceneState.activeViewpoint}
            contemplativeMode={settings.contemplativeMode}
            onSelectLamp={(id) => engineRef.current?.selectLamp(id)}
            onToggleLamp={(id) => engineRef.current?.toggleLamp(id)}
            onIntensityChange={(id, val) =>
              engineRef.current?.setLampIntensity(id, val)
            }
            onIntensityCommit={() => engineRef.current?.commitLampAdjustment()}
            onColorChange={(id, hex) => engineRef.current?.setLampColor(id, hex)}
            onFocusLamp={(id) => engineRef.current?.focusLamp(id)}
            onSelectAtmosphere={(id: AtmosphereId) =>
              engineRef.current?.setAtmosphere(id)
            }
            onSelectViewpoint={(id: ViewpointId) =>
              engineRef.current?.goToViewpoint(id)
            }
            onToggleContemplative={() =>
              handleSettingsChange({
                ...settings,
                contemplativeMode: !settings.contemplativeMode,
              })
            }
          />

          {/* On-Demand Settings Panel */}
          <SettingsDrawer
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            settings={settings}
            detectedQuality={sceneState.detectedQuality}
            onChange={handleSettingsChange}
          />
        </>
      )}

      {/* Discreet Restore Button when controls are collapsed (H shortcut) */}
      {controlsCollapsed && !loading && (
        <button
          type="button"
          onClick={toggleControlsCollapsed}
          aria-label="Mostrar controles (tecla H)"
          className="fixed bottom-4 right-4 z-20 min-h-[44px] px-4 py-2 rounded-2xl bg-[#181411]/[0.86] border border-[#f5e9da]/16 text-xs font-medium text-[#f5ece0] hover:bg-[#241e19] shadow-xl flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <Eye className="w-4 h-4 text-amber-200" />
          <span>Mostrar controles</span>
        </button>
      )}
    </main>
  );
}
