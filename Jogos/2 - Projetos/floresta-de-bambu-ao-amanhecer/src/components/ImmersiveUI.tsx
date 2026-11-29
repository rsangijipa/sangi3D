import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Compass,
  Eye,
  Footprints,
  Hammer,
  Maximize2,
  Minimize2,
  Orbit,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  CLIMATE_PRESETS,
  CRAFT_CATALOG,
  VIEWPOINTS,
  type CameraMode,
  type ClimatePresetId,
  type CraftType,
  type PanelId,
  type QualityLevel,
  type QualitySetting,
  type SceneSnapshot,
  type ToolMode,
  type ViewpointId,
} from '../types';

const COLLAPSED_STORAGE_KEY = 'ambientes:controles-recolhidos';

const QUALITY_LABELS: Record<QualityLevel, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

interface ImmersiveUIProps {
  snapshot: SceneSnapshot;
  onSetClimate: (id: ClimatePresetId) => void;
  onSetWind: (v: number) => void;
  onSetMist: (v: number) => void;
  onSetSunElevation: (deg: number) => void;
  onTriggerGust: () => void;
  onSetTool: (m: ToolMode) => void;
  onSetCameraMode: (m: CameraMode) => void;
  onSetCraft: (t: CraftType) => void;
  onRotatePreview: () => void;
  onRotateSelected: () => void;
  onTriggerSelected: () => void;
  onViewFromSelected: () => void;
  onExitViewFromSelected: () => void;
  onRemoveSelected: () => void;
  onClearAllCrafted: () => void;
  onGoViewpoint: (id: ViewpointId) => void;
  onSetQuality: (q: QualitySetting) => void;
  onToggleAudio: () => void;
  onSetAudioVolume: (v: number) => void;
  onToggleReducedMotion: () => void;
  onTouchMove: (x: number, y: number) => void;
}

export const ImmersiveUI: React.FC<ImmersiveUIProps> = ({
  snapshot,
  onSetClimate,
  onSetWind,
  onSetMist,
  onSetSunElevation,
  onTriggerGust,
  onSetTool,
  onSetCameraMode,
  onSetCraft,
  onRotatePreview,
  onRotateSelected,
  onTriggerSelected,
  onViewFromSelected,
  onExitViewFromSelected,
  onRemoveSelected,
  onClearAllCrafted,
  onGoViewpoint,
  onSetQuality,
  onToggleAudio,
  onSetAudioVolume,
  onToggleReducedMotion,
  onTouchMove,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [openPanel, setOpenPanel] = useState<PanelId>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    setIsTouchDevice(
      window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window
    );
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (next) setOpenPanel(null);
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') {
        toggleCollapsed();
      } else if (e.key === 'Escape') {
        if (snapshot.viewingFromStructure) {
          onExitViewFromSelected();
        } else if (openPanel !== null) {
          setOpenPanel(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPanel, snapshot.viewingFromStructure, onExitViewFromSelected]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const togglePanel = (id: PanelId) => {
    setOpenPanel((cur) => (cur === id ? null : id));
  };

  if (snapshot.loading || snapshot.contextLost) return null;

  // Collapsed zen mode: discreet bottom-right "Mostrar controles" trigger
  if (collapsed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex justify-end">
          {snapshot.viewingFromStructure && (
            <button
              type="button"
              onClick={onExitViewFromSelected}
              className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#0d1712]/88 px-4 py-2 text-sm font-medium text-[#f2efe6] shadow-lg transition-colors hover:bg-[#17261e] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </button>
          )}
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Mostrar controles (tecla H)"
            className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#0d1712]/82 px-4 py-2 text-xs font-medium text-[#e6ede8] shadow-lg transition-colors hover:bg-[#16251d] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            <ChevronUp className="h-4 w-4 text-[#d8c28a]" />
            Mostrar controles
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* TOP BAR (Barra Imersiva Superior) */}
      <header className="pointer-events-auto flex items-center justify-between gap-3 border-b border-white/10 bg-[#0d1712]/84 px-3.5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-5">
        <div className="min-w-0 flex items-baseline gap-2.5">
          <h1 className="font-display truncate text-lg font-semibold tracking-tight text-[#f4f0e4] sm:text-xl">
            Floresta de Bambu ao Amanhecer
          </h1>
          <span className="hidden text-xs text-[#9cb0a3] lg:inline whitespace-nowrap">
            · {CLIMATE_PRESETS.find((c) => c.id === snapshot.climate)?.label}
          </span>
        </div>

        <nav
          aria-label="Controles do ambiente"
          className="flex items-center gap-1.5 sm:gap-2 shrink-0"
        >
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={snapshot.audioEnabled ? 'Silenciar som' : 'Ativar som'}
            aria-pressed={snapshot.audioEnabled}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-[#e4ece7] transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            {snapshot.audioEnabled ? (
              <Volume2 className="h-4 w-4 text-[#d8c28a]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#8ea095]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => togglePanel('clima')}
            aria-expanded={openPanel === 'clima'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
              openPanel === 'clima'
                ? 'border-[#d8c28a]/60 bg-[#d8c28a]/18 text-[#f6efd8]'
                : 'border-white/10 bg-white/[0.04] text-[#e4ece7] hover:bg-white/[0.1]'
            }`}
          >
            <CloudSun className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Clima</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('vistas')}
            aria-expanded={openPanel === 'vistas'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
              openPanel === 'vistas'
                ? 'border-[#d8c28a]/60 bg-[#d8c28a]/18 text-[#f6efd8]'
                : 'border-white/10 bg-white/[0.04] text-[#e4ece7] hover:bg-white/[0.1]'
            }`}
          >
            <Compass className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Vistas</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('ajustes')}
            aria-expanded={openPanel === 'ajustes'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
              openPanel === 'ajustes'
                ? 'border-[#d8c28a]/60 bg-[#d8c28a]/18 text-[#f6efd8]'
                : 'border-white/10 bg-white/[0.04] text-[#e4ece7] hover:bg-white/[0.1]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Ajustes</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className="hidden sm:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-[#e4ece7] transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Recolher controles (tecla H)"
            title="Recolher controles (H)"
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-[#d4dfd8] transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            <ChevronDown className="h-4 w-4" />
            <span className="hidden md:inline">Recolher</span>
          </button>
        </nav>
      </header>

      {/* STATUS MESSAGE & "VER DO LUGAR" EXIT BANNER */}
      <div className="pointer-events-none flex flex-col items-center gap-2 px-4 pt-2.5">
        {snapshot.viewingFromStructure && (
          <button
            type="button"
            onClick={onExitViewFromSelected}
            className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#d8c28a]/45 bg-[#0d1712]/90 px-4 py-2 text-sm font-medium text-[#f5eed8] shadow-lg transition-colors hover:bg-[#192920] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            <ArrowLeft className="h-4 w-4 text-[#d8c28a]" />
            Voltar para a trilha
          </button>
        )}

        <div
          aria-live="polite"
          className={`transition-opacity duration-300 ${
            snapshot.statusMessage ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {snapshot.statusMessage && (
            <p className="rounded-lg border border-white/10 bg-[#0d1712]/80 px-3.5 py-1.5 text-center text-xs font-medium text-[#e4ece6] shadow-md">
              {snapshot.statusMessage}
            </p>
          )}
        </div>
      </div>

      {/* ON-DEMAND PANEL (one at a time, closes on Esc, bottom sheet on mobile) */}
      {openPanel && (
        <aside
          aria-label={
            openPanel === 'clima'
              ? 'Painel de Clima'
              : openPanel === 'vistas'
              ? 'Painel de Vistas'
              : 'Painel de Ajustes'
          }
          className="pointer-events-auto fixed inset-x-3 bottom-24 z-30 max-h-[62dvh] overflow-y-auto rounded-2xl border border-white/12 bg-[#0d1712]/92 p-5 shadow-2xl sm:inset-x-auto sm:top-16 sm:right-4 sm:bottom-auto sm:w-84 sm:max-h-[calc(100dvh-11rem)]"
        >
          <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-xl font-semibold text-[#f3efe3]">
              {openPanel === 'clima' && 'Clima e Atmosfera'}
              {openPanel === 'vistas' && 'Pontos de Vista'}
              {openPanel === 'ajustes' && 'Ajustes'}
            </h2>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Fechar painel"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#a4b5aa] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {openPanel === 'clima' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-1.5">
                {CLIMATE_PRESETS.map((preset) => {
                  const active = snapshot.climate === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSetClimate(preset.id)}
                      className={`flex min-h-[44px] flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
                        active
                          ? 'border-[#d8c28a]/65 bg-[#d8c28a]/15 text-[#f6efd8]'
                          : 'border-white/8 bg-white/[0.03] text-[#dce6df] hover:bg-white/[0.08]'
                      }`}
                    >
                      <span className="text-sm font-medium">{preset.label}</span>
                      <span className="text-xs text-[#9cb0a3]">{preset.subtitle}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 border-t border-white/10 pt-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="wind-slider" className="font-medium text-[#d6e2da]">
                      Intensidade do vento
                    </label>
                    <span className="font-mono-tabular text-[#b4c4b9]">
                      {Math.round(snapshot.windStrength * 100)}%
                    </span>
                  </div>
                  <input
                    id="wind-slider"
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.02}
                    value={snapshot.windStrength}
                    onChange={(e) => onSetWind(parseFloat(e.target.value))}
                    className="bamboo-slider"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="mist-slider" className="font-medium text-[#d6e2da]">
                      Densidade da neblina
                    </label>
                    <span className="font-mono-tabular text-[#b4c4b9]">
                      {Math.round(snapshot.mistDensity * 100)}%
                    </span>
                  </div>
                  <input
                    id="mist-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={snapshot.mistDensity}
                    onChange={(e) => onSetMist(parseFloat(e.target.value))}
                    className="bamboo-slider"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="sun-slider" className="font-medium text-[#d6e2da]">
                      Altura do sol
                    </label>
                    <span className="font-mono-tabular text-[#b4c4b9]">
                      {Math.round(snapshot.sunElevation)}°
                    </span>
                  </div>
                  <input
                    id="sun-slider"
                    type="range"
                    min={5}
                    max={52}
                    step={1}
                    value={snapshot.sunElevation}
                    onChange={(e) => onSetSunElevation(parseFloat(e.target.value))}
                    className="bamboo-slider"
                  />
                </div>
              </div>
            </div>
          )}

          {openPanel === 'vistas' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSetCameraMode('caminhar')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
                    snapshot.cameraMode === 'caminhar'
                      ? 'border-[#d8c28a]/65 bg-[#d8c28a]/16 text-[#f6efd8]'
                      : 'border-white/10 bg-white/[0.03] text-[#d6e2da] hover:bg-white/[0.08]'
                  }`}
                >
                  <Footprints className="h-4 w-4" />
                  Caminhar
                </button>
                <button
                  type="button"
                  onClick={() => onSetCameraMode('orbita')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
                    snapshot.cameraMode === 'orbita'
                      ? 'border-[#d8c28a]/65 bg-[#d8c28a]/16 text-[#f6efd8]'
                      : 'border-white/10 bg-white/[0.03] text-[#d6e2da] hover:bg-white/[0.08]'
                  }`}
                >
                  <Orbit className="h-4 w-4" />
                  Órbita
                </button>
              </div>

              <div className="space-y-1.5">
                {VIEWPOINTS.map((vp) => (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => {
                      onGoViewpoint(vp.id);
                      setOpenPanel(null);
                    }}
                    className="flex min-h-[44px] w-full flex-col items-start rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
                  >
                    <span className="text-sm font-medium text-[#edf3ee]">{vp.label}</span>
                    <span className="text-xs text-[#9cb0a3]">{vp.subtitle}</span>
                  </button>
                ))}
              </div>

              <p className="border-t border-white/10 pt-3 text-xs leading-relaxed text-[#9cb0a3]">
                Teclado: WASD ou setas para caminhar, G para rajada de vento, R para girar peças, H
                para recolher a barra.
              </p>
            </div>
          )}

          {openPanel === 'ajustes' && (
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-xs font-medium text-[#d6e2da]">Qualidade gráfica</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: `Automática (${QUALITY_LABELS[snapshot.detectedQuality]})` },
                      { id: 'cinema', label: 'Cinema' },
                      { id: 'equilibrada', label: 'Equilibrada' },
                      { id: 'leve', label: 'Leve' },
                    ] as Array<{ id: QualitySetting; label: string }>
                  ).map((opt) => {
                    const active = snapshot.qualitySetting === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSetQuality(opt.id)}
                        className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
                          active
                            ? 'border-[#d8c28a]/65 bg-[#d8c28a]/16 text-[#f6efd8]'
                            : 'border-white/10 bg-white/[0.03] text-[#d6e2da] hover:bg-white/[0.08]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-white/10 pt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="vol-slider" className="font-medium text-[#d6e2da]">
                    Volume dos sons da floresta
                  </label>
                  <span className="font-mono-tabular text-[#b4c4b9]">
                    {Math.round(snapshot.audioVolume * 100)}%
                  </span>
                </div>
                <input
                  id="vol-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={snapshot.audioVolume}
                  onChange={(e) => onSetAudioVolume(parseFloat(e.target.value))}
                  className="bamboo-slider"
                />
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-4">
                <div>
                  <p className="text-xs font-medium text-[#d6e2da]">Movimento reduzido</p>
                  <p className="text-[11px] text-[#9cb0a3]">Suaviza vento e deslocamento</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={snapshot.reducedMotion}
                  onClick={onToggleReducedMotion}
                  className={`min-h-[36px] min-w-[60px] rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
                    snapshot.reducedMotion
                      ? 'border-[#d8c28a]/70 bg-[#d8c28a]/20 text-[#f5eed8]'
                      : 'border-white/12 bg-white/[0.04] text-[#a7b8ad]'
                  }`}
                >
                  {snapshot.reducedMotion ? 'Ativo' : 'Padrão'}
                </button>
              </div>

              {snapshot.placedCount > 0 && (
                <div className="border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={onClearAllCrafted}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-red-300/20 bg-red-950/35 px-3 text-xs font-medium text-red-200 transition-colors hover:bg-red-950/55 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
                  >
                    <Trash2 className="h-4 w-4" />
                    Remover {snapshot.placedCount} estrutura{snapshot.placedCount > 1 ? 's' : ''} construída{snapshot.placedCount > 1 ? 's' : ''}
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>
      )}

      {/* TOUCH MOVEMENT PAD (mobile Walk mode only) */}
      {isTouchDevice && snapshot.cameraMode === 'caminhar' && snapshot.toolMode === 'explorar' && !snapshot.viewingFromStructure && (
        <div className="pointer-events-auto fixed bottom-24 left-3.5 z-20 grid grid-cols-3 gap-1">
          <div />
          <button
            type="button"
            aria-label="Caminhar para frente"
            onPointerDown={() => onTouchMove(0, 1)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            onPointerCancel={() => onTouchMove(0, 0)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0d1712]/80 text-[#e8f0ea] active:bg-[#d8c28a]/30"
          >
            <ChevronUp className="h-5 w-5" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Passo à esquerda"
            onPointerDown={() => onTouchMove(-1, 0)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            onPointerCancel={() => onTouchMove(0, 0)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0d1712]/80 text-[#e8f0ea] active:bg-[#d8c28a]/30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Caminhar para trás"
            onPointerDown={() => onTouchMove(0, -1)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            onPointerCancel={() => onTouchMove(0, 0)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0d1712]/80 text-[#e8f0ea] active:bg-[#d8c28a]/30"
          >
            <ChevronDown className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Passo à direita"
            onPointerDown={() => onTouchMove(1, 0)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            onPointerCancel={() => onTouchMove(0, 0)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0d1712]/80 text-[#e8f0ea] active:bg-[#d8c28a]/30"
          >
            <ArrowLeft className="h-4 w-4 rotate-180" />
          </button>
        </div>
      )}

      {/* BOTTOM IMMERSIVE DOCK (Unified Controls + Contextual Selection + Craft Picker) */}
      <div className="pointer-events-none flex flex-col items-center gap-2 px-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
        {/* Contextual Bar for Selected Placed Structure */}
        {snapshot.selectedStructure && !snapshot.viewingFromStructure && (
          <div className="pointer-events-auto flex max-w-[94vw] items-center gap-1.5 overflow-x-auto no-scrollbar rounded-xl border border-[#d8c28a]/30 bg-[#0d1712]/88 px-2.5 py-1.5 shadow-xl">
            <span className="px-2 text-xs font-medium text-[#f2ebd6] whitespace-nowrap">
              {snapshot.selectedStructure.label}
            </span>
            <span className="h-4 w-px bg-white/12 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={onRotateSelected}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#e4ece7] whitespace-nowrap transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Girar
            </button>
            <button
              type="button"
              onClick={onViewFromSelected}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#e4ece7] whitespace-nowrap transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <Eye className="h-3.5 w-3.5" />
              Ver do lugar
            </button>
            <button
              type="button"
              onClick={onTriggerSelected}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#e4ece7] whitespace-nowrap transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#d8c28a]" />
              Acionar
            </button>
            <button
              type="button"
              onClick={onRemoveSelected}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-red-200 whitespace-nowrap transition-colors hover:bg-red-950/60 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Retirar
            </button>
          </div>
        )}

        {/* Craft Catalog Shelf (shown when Construir mode is active) */}
        {snapshot.toolMode === 'construir' && (
          <div className="pointer-events-auto flex max-w-[94vw] items-center gap-1.5 overflow-x-auto no-scrollbar rounded-xl border border-white/12 bg-[#0d1712]/88 p-1.5 shadow-xl">
            {CRAFT_CATALOG.map((item) => {
              const active = snapshot.activeCraft === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSetCraft(item.id)}
                  title={item.hint}
                  className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
                    active
                      ? 'bg-[#d8c28a] text-[#111c16]'
                      : 'text-[#d8e3dc] hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <span className="h-5 w-px bg-white/12 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={onRotatePreview}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-[#e4ece7] whitespace-nowrap transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Girar (R)
            </button>
          </div>
        )}

        {/* Primary Bottom Gesture Dock */}
        <div
          role="toolbar"
          aria-label="Ferramentas da floresta"
          className="pointer-events-auto flex max-w-[94vw] items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-white/12 bg-[#0d1712]/86 p-1.5 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => onSetTool('explorar')}
            aria-pressed={snapshot.toolMode === 'explorar'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
              snapshot.toolMode === 'explorar'
                ? 'bg-[#d8c28a] text-[#111c16]'
                : 'text-[#e2ebe5] hover:bg-white/10'
            }`}
          >
            <Footprints className="h-4 w-4 shrink-0" />
            Explorar
          </button>

          <button
            type="button"
            onClick={() => onSetTool('brisa')}
            aria-pressed={snapshot.toolMode === 'brisa'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
              snapshot.toolMode === 'brisa'
                ? 'bg-[#d8c28a] text-[#111c16]'
                : 'text-[#e2ebe5] hover:bg-white/10'
            }`}
          >
            <Wind className="h-4 w-4 shrink-0" />
            Soprar Brisa
          </button>

          <button
            type="button"
            onClick={() => onSetTool('construir')}
            aria-pressed={snapshot.toolMode === 'construir'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d8c28a] ${
              snapshot.toolMode === 'construir'
                ? 'bg-[#d8c28a] text-[#111c16]'
                : 'text-[#e2ebe5] hover:bg-white/10'
            }`}
          >
            <Hammer className="h-4 w-4 shrink-0" />
            Construir
          </button>

          <span className="mx-0.5 h-6 w-px bg-white/12 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onTriggerGust}
            title="Enviar rajada de vento pela floresta (G)"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-[#e6eee9] whitespace-nowrap transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            <Wind className="h-3.5 w-3.5 text-[#d8c28a]" />
            Rajada
          </button>

          <button
            type="button"
            onClick={() =>
              onSetCameraMode(snapshot.cameraMode === 'caminhar' ? 'orbita' : 'caminhar')
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-[#e6eee9] whitespace-nowrap transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-[#d8c28a]"
          >
            {snapshot.cameraMode === 'caminhar' ? (
              <>
                <Orbit className="h-3.5 w-3.5 text-[#b5c9bc]" />
                Órbita
              </>
            ) : (
              <>
                <Footprints className="h-3.5 w-3.5 text-[#b5c9bc]" />
                Caminhar
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
