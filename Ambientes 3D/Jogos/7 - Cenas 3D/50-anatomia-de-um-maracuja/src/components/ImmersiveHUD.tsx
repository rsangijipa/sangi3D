import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  Focus,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ANATOMICAL_LAYERS,
  AnatomicalLayerId,
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  PanelId,
  QualityPreference,
  SceneSnapshot,
  ToolMode,
} from '../types/anatomy';

interface ImmersiveHUDProps {
  state: SceneSnapshot;
  onSetTool: (tool: ToolMode) => void;
  onSetOpen: (value: number) => void;
  onToggleOpen: () => void;
  onRotateHalves: () => void;
  onSeparateNext: () => void;
  onGatherPulp: () => void;
  onToggleIsolateSeed: () => void;
  onToggleSeedMucilage: () => void;
  onSetLighting: (preset: LightingPresetId) => void;
  onCycleLighting: () => void;
  onFlyToPreset: (preset: CameraPresetId) => void;
  onInspectLayer: (layer: AnatomicalLayerId) => void;
  onSetQuality: (pref: QualityPreference) => void;
  onToggleContemplative: () => void;
  onTogglePaused: () => void;
  onToggleReducedMotion: () => void;
  onToggleAudio: () => void;
  onSetVolume: (volume: number) => void;
  onReset: () => void;
  onRecoverLight: () => void;
}

const COLLAPSE_STORAGE_KEY = 'ambientes:controles-recolhidos';

const QUALITY_LABELS: Record<'cinema' | 'equilibrada' | 'leve', string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const ImmersiveHUD: React.FC<ImmersiveHUDProps> = ({
  state,
  onSetTool,
  onSetOpen,
  onToggleOpen,
  onRotateHalves,
  onSeparateNext,
  onGatherPulp,
  onToggleIsolateSeed,
  onToggleSeedMucilage,
  onSetLighting,
  onCycleLighting,
  onFlyToPreset,
  onInspectLayer,
  onSetQuality,
  onToggleContemplative,
  onTogglePaused,
  onToggleReducedMotion,
  onToggleAudio,
  onSetVolume,
  onReset,
  onRecoverLight,
}) => {
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [activePanel, setActivePanel] = useState<PanelId>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, controlsCollapsed ? '1' : '0');
    } catch {
      // Ignore storage failures in private browsing
    }
  }, [controlsCollapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'Escape' && activePanel) {
        setActivePanel(null);
      } else if (e.key.toLowerCase() === 'h') {
        setControlsCollapsed((prev) => !prev);
      }
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [activePanel]);

  const togglePanel = (panel: Exclude<PanelId, null>) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const activeLightingInfo = LIGHTING_PRESETS.find((l) => l.id === state.lightingPreset);
  const activeLayerInfo = ANATOMICAL_LAYERS.find((l) => l.id === state.activeLayer);
  const openPercent = Math.round(state.openProgress * 100);

  // Loading veil
  if (!state.ready) {
    return (
      <div
        className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-[#181613] px-6 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="w-full max-w-sm space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs tracking-wide text-[#c8b99f]">
              Botânica e estruturas orgânicas · Passiflora edulis
            </p>
            <h1 className="font-display text-2xl font-medium text-[#f6f1e8]">
              Anatomia de um maracujá
            </h1>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#e8a735] transition-transform duration-200 origin-left"
              style={{ transform: `scaleX(${Math.max(0.06, state.loadingProgress / 100)})` }}
            />
          </div>
          <p className="text-sm text-[#cfc7b8]">{state.loadingPhrase}</p>
        </div>
      </div>
    );
  }

  // WebGL context loss recovery overlay
  if (state.contextLost) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181613]/95 p-6">
        <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#211e1a] p-6 space-y-4">
          <h2 className="font-display text-xl font-medium text-[#f6f1e8]">
            Contexto gráfico interrompido
          </h2>
          <p className="text-sm leading-relaxed text-[#cfc7b8]">
            O navegador liberou a memória WebGL desta aba. Você pode retomar a bancada em modo Leve
            para reduzir o uso de GPU.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onRecoverLight}
              className="min-h-[44px] rounded-lg bg-[#e8a735] px-4 py-2 text-sm font-medium text-[#1a1611] hover:bg-[#f0b954] transition-colors cursor-pointer"
            >
              Retomar em modo Leve
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] rounded-lg border border-white/15 px-4 py-2 text-sm text-[#f6f1e8] hover:bg-white/10 transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* === TOP COMPACT IMMERSIVE BAR === */}
      <div className="flex flex-col items-center gap-2">
        {!controlsCollapsed ? (
          <header className="pointer-events-auto flex w-full max-w-6xl items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#161411]/90 px-3 py-1.5 sm:px-4">
            {/* Title & specimen species */}
            <div className="min-w-0 flex items-baseline gap-2.5">
              <h1 className="font-display truncate text-base sm:text-lg font-medium tracking-tight text-[#f7f2e8] whitespace-nowrap">
                Anatomia de um maracujá
              </h1>
              <span className="hidden md:inline text-xs italic text-[#bfb5a3] whitespace-nowrap shrink-0">
                Passiflora edulis
              </span>
            </div>

            {/* Compact right-side lab actions */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => togglePanel('iluminacao')}
                aria-expanded={activePanel === 'iluminacao'}
                aria-label="Painel de iluminação"
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePanel === 'iluminacao'
                    ? 'bg-[#e8a735] text-[#1a1611]'
                    : 'text-[#e9e3d7] hover:bg-white/10'
                }`}
              >
                <Sun className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{activeLightingInfo?.shortLabel ?? 'Luz'}</span>
              </button>

              <button
                type="button"
                onClick={() => togglePanel('anatomia')}
                aria-expanded={activePanel === 'anatomia'}
                aria-label="Guia anatômico e notas científicas"
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePanel === 'anatomia'
                    ? 'bg-[#e8a735] text-[#1a1611]'
                    : 'text-[#e9e3d7] hover:bg-white/10'
                }`}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Anatomia</span>
              </button>

              <button
                type="button"
                onClick={() => togglePanel('ajustes')}
                aria-expanded={activePanel === 'ajustes'}
                aria-label="Ajustes de qualidade, áudio e controles"
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePanel === 'ajustes'
                    ? 'bg-[#e8a735] text-[#1a1611]'
                    : 'text-[#e9e3d7] hover:bg-white/10'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Ajustes</span>
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                aria-pressed={state.audioEnabled}
                aria-label={state.audioEnabled ? 'Silenciar áudio ambiental' : 'Ativar áudio ambiental'}
                className="min-h-[44px] min-w-[44px] hidden sm:inline-flex items-center justify-center rounded-lg text-[#e9e3d7] hover:bg-white/10 transition-colors cursor-pointer"
              >
                {state.audioEnabled ? (
                  <Volume2 className="h-4 w-4 text-[#e8a735]" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#a9a091]" />
                )}
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="min-h-[44px] min-w-[44px] hidden md:inline-flex items-center justify-center rounded-lg text-[#e9e3d7] hover:bg-white/10 transition-colors cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActivePanel(null);
                  setControlsCollapsed(true);
                }}
                aria-label="Recolher controles (atalho H)"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#d5cdc0] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronUp className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">Recolher</span>
              </button>
            </div>
          </header>
        ) : (
          <div className="flex w-full justify-end">
            <button
              type="button"
              onClick={() => setControlsCollapsed(false)}
              className="pointer-events-auto min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#161411]/90 px-4 text-xs font-medium text-[#f5f1ea] hover:bg-[#221f1a] transition-colors cursor-pointer"
            >
              <ChevronDown className="h-4 w-4 text-[#e8a735]" />
              <span>Mostrar controles</span>
            </button>
          </div>
        )}

        {/* Quiet status invitation line below top bar */}
        {!controlsCollapsed && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none max-w-xl rounded-lg bg-[#161411]/82 px-3.5 py-1.5 text-center text-xs text-[#e6dfd2] border border-white/10"
          >
            {state.statusMessage}
          </div>
        )}
      </div>

      {/* === ON-DEMAND PANEL (SINGLE PANEL AT A TIME; BOTTOM SHEET ON MOBILE, SIDE CARD ON DESKTOP) === */}
      {!controlsCollapsed && activePanel && (
        <aside
          aria-label="Painel do laboratório"
          className="pointer-events-auto fixed inset-x-3 bottom-[84px] sm:inset-x-auto sm:right-4 sm:top-[76px] sm:bottom-auto z-20 max-h-[58dvh] sm:max-h-[calc(100dvh-176px)] w-auto sm:w-[356px] overflow-y-auto rounded-xl border border-white/14 bg-[#181613]/95 p-4 text-[#f4efe6]"
        >
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
            <h2 className="font-display text-base font-medium text-[#f8f3ea]">
              {activePanel === 'iluminacao' && 'Iluminação de bancada'}
              {activePanel === 'anatomia' && 'Anatomia e limites do modelo'}
              {activePanel === 'ajustes' && 'Ajustes do laboratório'}
            </h2>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Fechar painel"
              className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-[#c7bfb0] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* PANEL: ILUMINAÇÃO */}
          {activePanel === 'iluminacao' && (
            <div className="space-y-2.5">
              <p className="text-xs leading-relaxed text-[#c6bdb0]">
                Alterne a direção e o espectro da luz para observar a translucidez da mucilagem, a
                porosidade da casca e a textura úmida das sementes.
              </p>
              <div className="space-y-2 pt-1">
                {LIGHTING_PRESETS.map((preset) => {
                  const selected = state.lightingPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSetLighting(preset.id)}
                      className={`w-full min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#e8a735] bg-[#e8a735]/14 text-[#fff8ec]'
                          : 'border-white/10 bg-white/[0.03] text-[#e5ded2] hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{preset.label}</span>
                        {selected && (
                          <span className="text-xs font-medium text-[#f2b749]">Ativo</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#c7bfb0]">
                        {preset.purpose}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PANEL: ANATOMIA & LIMITES */}
          {activePanel === 'anatomia' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#c6bdb0]">
                Selecione uma camada estrutural de <em className="text-[#eee7db]">Passiflora edulis</em>{' '}
                f. <em className="text-[#eee7db]">flavicarpa</em> para aproximar a câmera e examinar o
                tecido.
              </p>

              <div className="space-y-2">
                {ANATOMICAL_LAYERS.map((layer) => {
                  const active = state.activeLayer === layer.id;
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => onInspectLayer(layer.id)}
                      className={`w-full min-h-[44px] rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#e8a735] bg-[#e8a735]/14'
                          : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-[#f7f2e8]">{layer.name}</span>
                        <span className="font-mono-tabular text-[11px] text-[#c8bda9]">
                          {layer.thicknessOrSize}
                        </span>
                      </div>
                      <p className="text-xs text-[#d6b984]">{layer.botanicalTerm}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#cbc2b4]">
                        {layer.description}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#a9a091]">
                        {layer.opticalNote}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-white/10 pt-3.5 space-y-2 text-xs leading-relaxed text-[#bfb6a7]">
                <h3 className="text-xs font-semibold text-[#ede6d9]">
                  Limites científicos, técnicos e dependências
                </h3>
                <p>
                  <strong className="text-[#e4dccf]">Limites científicos:</strong> Geometria e
                  contagem de arilos (~100 bolsas e sementes) são representações botânicas
                  sintéticas; um fruto real pode conter de 150 a 250 sementes. A refração na
                  mucilagem usa espalhamento subsuperficial aproximado e Fresnel em shader PBR, sem
                  traçado de raios óptico (ray tracing).
                </p>
                <p>
                  <strong className="text-[#e4dccf]">Limites técnicos:</strong> Todas as texturas
                  PBR, relevos e áudio são procedurais em tempo real (sem assets externos). As metas
                  de 60 fps em desktop e 30 fps em celular dependem da GPU do dispositivo e devem ser
                  aferidas em hardware real.
                </p>
                <p>
                  <strong className="text-[#e4dccf]">Dependências:</strong> Three.js (MIT), React
                  (MIT), Lucide Icons (ISC) e fontes Google Fonts (Fraunces, DM Sans, IBM Plex
                  Mono).
                </p>
              </div>
            </div>
          )}

          {/* PANEL: AJUSTES */}
          {activePanel === 'ajustes' && (
            <div className="space-y-4">
              {/* Quality selector */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-[#ebe4d7]">Qualidade gráfica</span>
                  <span className="text-[11px] text-[#bdb4a4]">
                    Ativa: {QUALITY_LABELS[state.effectiveQuality]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: `Automática (${QUALITY_LABELS[state.detectedQuality]})` },
                      { id: 'cinema', label: 'Cinema' },
                      { id: 'equilibrada', label: 'Equilibrada' },
                      { id: 'leve', label: 'Leve' },
                    ] as { id: QualityPreference; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetQuality(opt.id)}
                      className={`min-h-[44px] rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        state.qualityPreference === opt.id
                          ? 'border-[#e8a735] bg-[#e8a735]/16 text-[#fff7e8]'
                          : 'border-white/10 bg-white/[0.03] text-[#d9d2c5] hover:bg-white/[0.08]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#ebe4d7]">Áudio discreto</span>
                  <button
                    type="button"
                    onClick={onToggleAudio}
                    className={`min-h-[44px] rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                      state.audioEnabled
                        ? 'border-[#e8a735] bg-[#e8a735]/16 text-[#fff7e8]'
                        : 'border-white/10 bg-white/[0.03] text-[#d0c8ba]'
                    }`}
                  >
                    {state.audioEnabled ? 'Ligado' : 'Desligado'}
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <label htmlFor="lab-volume" className="text-xs text-[#bfb6a7]">
                    Volume
                  </label>
                  <input
                    id="lab-volume"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(state.audioVolume * 100)}
                    onChange={(e) => onSetVolume(Number(e.target.value) / 100)}
                    className="lab-slider flex-1"
                  />
                  <span className="font-mono-tabular w-9 text-right text-xs text-[#d6cec0]">
                    {Math.round(state.audioVolume * 100)}%
                  </span>
                </div>
              </div>

              {/* Playback & accessibility toggles */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={onToggleContemplative}
                  className="flex w-full min-h-[44px] items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-[#ece5d9] hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Eye className="h-4 w-4 text-[#e8a735]" />
                    Modo contemplativo
                  </span>
                  <span className={state.contemplativeMode ? 'text-[#f2b749]' : 'text-[#a89f90]'}>
                    {state.contemplativeMode ? 'Ativo' : 'Desligado'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePaused}
                  className="flex w-full min-h-[44px] items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-[#ece5d9] hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    {state.paused ? (
                      <Play className="h-4 w-4 text-[#e8a735]" />
                    ) : (
                      <Pause className="h-4 w-4 text-[#e8a735]" />
                    )}
                    Renderização
                  </span>
                  <span className={state.paused ? 'text-[#f2b749]' : 'text-[#a89f90]'}>
                    {state.paused ? 'Pausada' : 'Ativa'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleReducedMotion}
                  className="flex w-full min-h-[44px] items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-[#ece5d9] hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <span>Redução de movimento</span>
                  <span className={state.reducedMotion ? 'text-[#f2b749]' : 'text-[#a89f90]'}>
                    {state.reducedMotion ? 'Ativa' : 'Desligada'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onReset}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-[#f5efe4] hover:bg-white/12 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reiniciar bancada (R)
                </button>
              </div>

              {/* Keyboard reference */}
              <div className="border-t border-white/10 pt-3 text-[11px] text-[#b4ab9c] space-y-1">
                <p className="font-medium text-[#ddd5c7]">Atalhos de teclado</p>
                <p>1 / 2 / 3 · Ferramentas Abrir, Separar, Macro</p>
                <p>Espaço / O · Abrir ou fechar · [ / ] · Girar metades</p>
                <p>S · Separar polpa · I · Isolar semente · L · Alternar luz</p>
                <p>Setas e + / − · Orbitar e zoom · H · Recolher · Esc · Fechar</p>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* === COMPACT ACTIVE LAYER NOTE IN MACRO MODE (NON-INTRUSIVE BOTTOM-LEFT ABOVE DOCK) === */}
      {!controlsCollapsed && state.tool === 'macro' && activeLayerInfo && !activePanel && (
        <div className="pointer-events-auto mx-auto mb-2 w-full max-w-xl rounded-xl border border-white/12 bg-[#161411]/90 px-4 py-2.5 text-left">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-[#f7f2e8]">
              {activeLayerInfo.name}{' '}
              <span className="font-normal text-xs text-[#d6b984]">
                · {activeLayerInfo.botanicalTerm}
              </span>
            </span>
            <span className="font-mono-tabular text-xs text-[#c7bda9] whitespace-nowrap">
              {activeLayerInfo.thicknessOrSize}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#cfc7b8]">
            {activeLayerInfo.description}
          </p>
        </div>
      )}

      {/* === UNIFIED COLLAPSIBLE BOTTOM LABORATORY DOCK === */}
      {!controlsCollapsed && (
        <div className="pointer-events-none flex w-full justify-center pb-[env(safe-area-inset-bottom)]">
          <nav
            aria-label="Ferramentas de laboratório"
            className="pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto no-scrollbar rounded-xl border border-white/14 bg-[#161411]/92 p-1.5"
          >
            {/* Primary tool selector: Abrir / Separar / Macro */}
            <div
              role="tablist"
              aria-label="Modo de ferramenta"
              className="flex items-center gap-1 rounded-lg bg-white/[0.06] p-1 shrink-0"
            >
              {(
                [
                  { id: 'abrir', label: 'Abrir', icon: Scissors },
                  { id: 'separar', label: 'Separar', icon: Sparkles },
                  { id: 'macro', label: 'Macro', icon: Focus },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = state.tool === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => onSetTool(id)}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#e8a735] text-[#1a1611]'
                        : 'text-[#e5ded1] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="h-7 w-px bg-white/12 shrink-0" aria-hidden="true" />

            {/* Contextual controls for active tool */}
            {state.tool === 'abrir' && (
              <div className="flex items-center gap-2 pr-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleOpen}
                  className="min-h-[44px] rounded-lg border border-white/14 bg-white/[0.06] px-3.5 text-xs font-medium text-[#f5efe4] hover:bg-white/14 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {state.openProgress < 0.5 ? 'Abrir corte' : 'Fechar fruto'}
                </button>

                <div className="flex items-center gap-2.5 px-1.5">
                  <label htmlFor="open-slider" className="text-xs text-[#c7bfb0] whitespace-nowrap">
                    Abertura
                  </label>
                  <input
                    id="open-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={openPercent}
                    onChange={(e) => onSetOpen(Number(e.target.value) / 100)}
                    className="lab-slider w-24 sm:w-32"
                  />
                  <span className="font-mono-tabular w-9 text-right text-xs text-[#ece5d8]">
                    {openPercent}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onRotateHalves}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-[#e9e2d6] hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Girar metades</span>
                </button>

                <button
                  type="button"
                  onClick={onCycleLighting}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-[#e9e2d6] hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sun className="h-3.5 w-3.5 text-[#e8a735]" />
                  <span>Luz: {activeLightingInfo?.shortLabel}</span>
                </button>
              </div>
            )}

            {state.tool === 'separar' && (
              <div className="flex items-center gap-2 pr-1 shrink-0">
                <button
                  type="button"
                  onClick={onSeparateNext}
                  className="min-h-[44px] rounded-lg border border-white/14 bg-white/[0.06] px-3.5 text-xs font-medium text-[#f5efe4] hover:bg-white/14 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Separar polpa ({state.separatedCount}/{state.totalClusters})
                </button>

                <button
                  type="button"
                  onClick={onToggleIsolateSeed}
                  className={`min-h-[44px] rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    state.seedIsolated
                      ? 'border-[#e8a735] bg-[#e8a735]/18 text-[#fff6e5]'
                      : 'border-white/14 bg-white/[0.06] text-[#f5efe4] hover:bg-white/14'
                  }`}
                >
                  {state.seedIsolated ? 'Devolver semente' : 'Isolar semente'}
                </button>

                {state.seedIsolated && (
                  <button
                    type="button"
                    onClick={onToggleSeedMucilage}
                    className="min-h-[44px] rounded-lg border border-white/14 bg-white/[0.05] px-3 text-xs font-medium text-[#eee6d8] hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {state.seedMucilageVisible ? 'Expor testa nua' : 'Mostrar mucilagem'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onCycleLighting}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-[#e9e2d6] hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sun className="h-3.5 w-3.5 text-[#e8a735]" />
                  <span>{activeLightingInfo?.shortLabel}</span>
                </button>

                {(state.separatedCount > 0 || state.seedIsolated) && (
                  <button
                    type="button"
                    onClick={onGatherPulp}
                    className="min-h-[44px] rounded-lg border border-white/12 px-3 text-xs font-medium text-[#d6cec0] hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Reunir tudo
                  </button>
                )}
              </div>
            )}

            {state.tool === 'macro' && (
              <div className="flex items-center gap-1.5 pr-1 shrink-0">
                {CAMERA_PRESETS.map((view) => {
                  const active = state.cameraPreset === view.id;
                  return (
                    <button
                      key={view.id}
                      type="button"
                      onClick={() => onFlyToPreset(view.id)}
                      className={`min-h-[44px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-[#e8a735] bg-[#e8a735]/18 text-[#fff7e6]'
                          : 'border-white/12 bg-white/[0.04] text-[#e5ded2] hover:bg-white/12'
                      }`}
                    >
                      {view.shortLabel}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={onCycleLighting}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-[#e9e2d6] hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sun className="h-3.5 w-3.5 text-[#e8a735]" />
                  <span>{activeLightingInfo?.shortLabel}</span>
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </div>
  );
};
