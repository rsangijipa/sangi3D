import React, { useEffect } from 'react';
import {
  Activity,
  Camera,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eye,
  Hand,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  LIGHTING_PRESETS,
  type ActivePanel,
  type CameraPresetId,
  type ExperienceStateSnapshot,
  type InteractionMode,
  type LightingPresetId,
  type QualitySetting,
  type QualityTier,
} from '../scene/types';

interface ImmersiveHUDProps {
  state: ExperienceStateSnapshot;
  collapsed: boolean;
  activePanel: ActivePanel;
  isFullscreen: boolean;
  onToggleCollapse: () => void;
  onSelectPanel: (panel: ActivePanel) => void;
  onSetWind: (value: number) => void;
  onSetMode: (mode: InteractionMode) => void;
  onPulseVibration: () => void;
  onSimulateRupture: () => void;
  onRepair: () => void;
  onReset: () => void;
  onToggleTension: () => void;
  onToggleDew: () => void;
  onSelectLighting: (preset: LightingPresetId) => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  onTogglePause: () => void;
  onToggleReducedMotion: () => void;
  onToggleContemplative: () => void;
  onSelectQuality: (setting: QualitySetting) => void;
  onToggleAudio: () => void;
  onSetAudioVolume: (v: number) => void;
  onToggleFullscreen: () => void;
}

const QUALITY_LABELS: Record<QualityTier, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const ImmersiveHUD: React.FC<ImmersiveHUDProps> = ({
  state,
  collapsed,
  activePanel,
  isFullscreen,
  onToggleCollapse,
  onSelectPanel,
  onSetWind,
  onSetMode,
  onPulseVibration,
  onSimulateRupture,
  onRepair,
  onReset,
  onToggleTension,
  onToggleDew,
  onSelectLighting,
  onSelectCamera,
  onTogglePause,
  onToggleReducedMotion,
  onToggleContemplative,
  onSelectQuality,
  onToggleAudio,
  onSetAudioVolume,
  onToggleFullscreen,
}) => {
  // Keyboard accessibility shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Preserve browser and assistive-technology shortcuts and native controls.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        if (e.key === 'Escape') {
          target.blur();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (activePanel) {
          onSelectPanel(null);
        } else if (state.contemplative) {
          onToggleContemplative();
        } else if (collapsed) {
          onToggleCollapse();
        }
        return;
      }

      if (target?.closest('button, a, [role="button"]')) return;

      const k = e.key.toLowerCase();
      if (k === 'h') {
        e.preventDefault();
        onToggleCollapse();
      } else if (k === ' ') {
        e.preventDefault();
        onTogglePause();
      } else if (k === 'v') {
        e.preventDefault();
        onPulseVibration();
      } else if (k === 'r') {
        e.preventDefault();
        onRepair();
      } else if (k === 't') {
        e.preventDefault();
        onToggleTension();
      } else if (k === '1') {
        onSelectCamera('editorial');
      } else if (k === '2') {
        onSelectCamera('nucleo');
      } else if (k === '3') {
        onSelectCamera('ancoragem');
      } else if (k === '4') {
        onSelectCamera('contraluz');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activePanel,
    collapsed,
    state.contemplative,
    onSelectPanel,
    onToggleCollapse,
    onToggleContemplative,
    onTogglePause,
    onPulseVibration,
    onRepair,
    onToggleTension,
    onSelectCamera,
  ]);

  const windPercent = Math.round(state.windStrength * 100);
  const tensionPercent = Math.round(state.metrics.peakTension * 100);

  if (collapsed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end items-end p-4 safe-bottom">
        <button
          type="button"
          onClick={state.contemplative ? onToggleContemplative : onToggleCollapse}
          aria-label="Mostrar controles"
          className="pointer-events-auto min-h-[44px] px-4 py-2 rounded-lg bg-[#101713]/88 border border-[#ede6d6]/16 text-[#f2eee4] text-sm font-medium tracking-wide flex items-center gap-2 hover:bg-[#19231d] focus-visible:outline-2 focus-visible:outline-[#e6ba74] transition-colors whitespace-nowrap"
        >
          <ChevronUp className="w-4 h-4 text-[#e6ba74]" aria-hidden="true" />
          <span>{state.contemplative ? 'Sair do modo contemplativo' : 'Mostrar controles'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* TOP BAR (Barra Imersiva Superior) */}
      <header className="safe-top px-3 sm:px-5 flex flex-col items-center gap-2">
        <div className="pointer-events-auto w-full max-w-[1360px] flex items-center justify-between gap-3 px-3.5 sm:px-4 py-2 rounded-xl bg-[#101713]/86 border border-[#ede6d6]/14 text-[#f2eee4]">
          {/* Title & Clean Unboxed Subtitle */}
          <div className="min-w-0 flex items-baseline gap-2.5">
            <h1 className="font-display text-lg sm:text-[22px] font-semibold tracking-tight text-[#f6f1e6] truncate">
              A engenharia da teia de aranha
            </h1>
            <span className="hidden lg:inline text-xs text-[#c7c2b6] whitespace-nowrap">
              · Microarquitetura ao amanhecer
            </span>
          </div>

          {/* Right Functional Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <TopActionButton
              active={activePanel === 'cameras'}
              onClick={() => onSelectPanel(activePanel === 'cameras' ? null : 'cameras')}
              label="Câmeras"
              icon={<Camera className="w-4 h-4" aria-hidden="true" />}
              hideLabelOnMobile
            />
            <TopActionButton
              active={activePanel === 'ajustes'}
              onClick={() => onSelectPanel(activePanel === 'ajustes' ? null : 'ajustes')}
              label="Ajustes"
              icon={<SlidersHorizontal className="w-4 h-4" aria-hidden="true" />}
              hideLabelOnMobile
            />
            <TopActionButton
              active={activePanel === 'notas'}
              onClick={() => onSelectPanel(activePanel === 'notas' ? null : 'notas')}
              label="Notas"
              icon={<Info className="w-4 h-4" aria-hidden="true" />}
              hideLabelOnMobile
            />

            <div className="hidden sm:block w-px h-5 bg-[#ede6d6]/14 mx-0.5" aria-hidden="true" />

            <TopActionButton
              active={state.audioEnabled}
              onClick={onToggleAudio}
              label={state.audioEnabled ? 'Silenciar áudio' : 'Ativar áudio ambiental'}
              icon={
                state.audioEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#e6ba74]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )
              }
              iconOnly
            />
            <TopActionButton
              active={state.paused}
              onClick={onTogglePause}
              label={state.paused ? 'Retomar simulação (Espaço)' : 'Pausar simulação (Espaço)'}
              icon={
                state.paused ? (
                  <Play className="w-4 h-4 text-[#e6ba74]" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )
              }
              iconOnly
            />
            <TopActionButton
              active={false}
              onClick={onToggleFullscreen}
              label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              icon={
                isFullscreen ? (
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-4 h-4" aria-hidden="true" />
                )
              }
              iconOnly
              className="hidden sm:inline-flex"
            />
            <TopActionButton
              active={false}
              onClick={onToggleCollapse}
              label="Recolher interface (H)"
              icon={<ChevronDown className="w-4 h-4" aria-hidden="true" />}
              iconOnly
            />
          </div>
        </div>

        {/* Quiet Inviting Status Line (accessible aria-live, zero pulsing dots) */}
        <p
          aria-live="polite"
          className="pointer-events-none px-3.5 py-1.5 rounded-lg bg-[#101713]/72 border border-[#ede6d6]/10 text-[12px] sm:text-[13px] text-[#e6e0d2] text-center max-w-[92vw] sm:max-w-xl leading-snug"
        >
          {state.statusMessage}
        </p>
      </header>

      {/* ON-DEMAND DRAWER (One at a time: side card on desktop, bottom sheet on mobile) */}
      {activePanel && (
        <aside
          role="dialog"
          aria-label={
            activePanel === 'cameras'
              ? 'Pontos de vista'
              : activePanel === 'ajustes'
                ? 'Ajustes da cena'
                : 'Notas científicas e limites técnicos'
          }
          className="pointer-events-auto fixed z-30 right-3 left-3 bottom-[84px] sm:left-auto sm:right-5 sm:top-[84px] sm:bottom-auto sm:w-[348px] max-h-[62dvh] sm:max-h-[calc(100dvh-180px)] overflow-y-auto thin-scroll rounded-xl bg-[#101713]/94 border border-[#ede6d6]/16 text-[#f2eee4] p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#ede6d6]/12">
            <h2 className="font-display text-xl font-semibold text-[#f7f2e7]">
              {activePanel === 'cameras' && 'Pontos de vista'}
              {activePanel === 'ajustes' && 'Ajustes de cena'}
              {activePanel === 'notas' && 'Notas e limites'}
            </h2>
            <button
              type="button"
              onClick={() => onSelectPanel(null)}
              aria-label="Fechar painel"
              className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-[#c7c2b6] hover:text-[#f6f1e6] hover:bg-[#ede6d6]/8 focus-visible:outline-2 focus-visible:outline-[#e6ba74]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {activePanel === 'cameras' && (
            <div className="space-y-4">
              <div className="space-y-2">
                {CAMERA_PRESETS.map((cam) => {
                  const selected = state.cameraPreset === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSelectCamera(cam.id)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
                        selected
                          ? 'bg-[#e6ba74]/14 border-[#e6ba74]/50 text-[#f9f4e9]'
                          : 'bg-[#17201b]/70 border-[#ede6d6]/10 text-[#dcd6c8] hover:border-[#ede6d6]/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{cam.label}</span>
                        <span className="font-mono-tabular text-[11px] text-[#c7c2b6]">
                          Tecla {cam.shortcut}
                        </span>
                      </div>
                      <p className="text-xs text-[#b8b3a6] mt-1 leading-relaxed">
                        {cam.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#ede6d6]/12 text-xs text-[#b8b3a6] space-y-1.5">
                <p className="font-medium text-[#e6e0d2]">Atalhos de teclado</p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono-tabular text-[11px]">
                  <span>1–4 · Câmeras</span>
                  <span>Espaço · Pausar</span>
                  <span>V · Pulsar vibração</span>
                  <span>R · Reparar teia</span>
                  <span>T · Mapa de tensão</span>
                  <span>H · Ocultar HUD</span>
                </div>
              </div>
            </div>
          )}

          {activePanel === 'ajustes' && (
            <div className="space-y-4 text-sm">
              {/* Lighting Presets */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#c7c2b6]">
                  Iluminação natural (transição suave)
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {LIGHTING_PRESETS.map((preset) => {
                    const active = state.lightingPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectLighting(preset.id)}
                        className={`min-h-[44px] px-2 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
                          active
                            ? 'bg-[#e6ba74]/18 border-[#e6ba74]/55 text-[#f9f4e9]'
                            : 'bg-[#17201b]/70 border-[#ede6d6]/10 text-[#cbc5b8] hover:border-[#ede6d6]/25'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-[#b8b3a6] leading-relaxed">
                  {LIGHTING_PRESETS.find((p) => p.id === state.lightingPreset)?.description}
                </p>
              </div>

              {/* Quality Tier */}
              <div className="space-y-2 pt-3 border-t border-[#ede6d6]/12">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#c7c2b6]">Qualidade gráfica</span>
                  <span className="text-[#a8a396]">
                    Ativa: {QUALITY_LABELS[state.activeQuality]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        id: 'auto' as QualitySetting,
                        label: `Automática (${QUALITY_LABELS[state.detectedQuality]})`,
                      },
                      { id: 'cinema' as QualitySetting, label: 'Cinema' },
                      { id: 'equilibrada' as QualitySetting, label: 'Equilibrada' },
                      { id: 'leve' as QualitySetting, label: 'Leve' },
                    ]
                  ).map((opt) => {
                    const active = state.qualitySetting === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSelectQuality(opt.id)}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors truncate focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
                          active
                            ? 'bg-[#e6ba74]/18 border-[#e6ba74]/55 text-[#f9f4e9]'
                            : 'bg-[#17201b]/70 border-[#ede6d6]/10 text-[#cbc5b8] hover:border-[#ede6d6]/25'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scene Toggles */}
              <div className="space-y-2 pt-3 border-t border-[#ede6d6]/12">
                <ToggleRow
                  label="Gotas de orvalho"
                  description="Microgotas refrativas sobre a espiral e raios."
                  checked={state.showDew}
                  onToggle={onToggleDew}
                  icon={<Droplets className="w-4 h-4 text-[#9cc6d8]" aria-hidden="true" />}
                />
                <ToggleRow
                  label="Mapa de tensão relativa"
                  description="Evidencia sobrecarga nos fios após rupturas."
                  checked={state.showTension}
                  onToggle={onToggleTension}
                  icon={<Activity className="w-4 h-4 text-[#e6ba74]" aria-hidden="true" />}
                />
                <ToggleRow
                  label="Reduzir movimento"
                  description="Atenua rajadas, deriva de partículas e câmera."
                  checked={state.reducedMotion}
                  onToggle={onToggleReducedMotion}
                  icon={<Eye className="w-4 h-4 text-[#c7c2b6]" aria-hidden="true" />}
                />
              </div>

              {/* Audio Volume */}
              <div className="space-y-1.5 pt-3 border-t border-[#ede6d6]/12">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="dawn-audio-volume" className="font-medium text-[#c7c2b6]">
                    Volume do som ambiental
                  </label>
                  <span className="font-mono-tabular text-[#e6e0d2]">
                    {Math.round(state.audioVolume * 100)}%
                  </span>
                </div>
                <input
                  id="dawn-audio-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={state.audioVolume}
                  onChange={(e) => onSetAudioVolume(parseFloat(e.target.value))}
                  className="dawn-slider w-full"
                />
              </div>
            </div>
          )}

          {activePanel === 'notas' && (
            <div className="space-y-4 text-xs text-[#cbc5b8] leading-relaxed">
              {/* Live Structural Summary (Clean inline typography, zero stat boxes) */}
              <div className="pb-3 border-b border-[#ede6d6]/12 space-y-1">
                <p className="text-[#f2eee4] font-medium text-sm">Estado atual da malha</p>
                <p className="font-mono-tabular text-[#d9d3c5]">
                  Fios íntegros: {state.metrics.intactStrands}/{state.metrics.totalStrands} ·
                  Rompidos: {state.metrics.rupturedStrands} · Pico relativo: {tensionPercent}%
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[#f2eee4] font-medium text-sm">
                  Limites científicos e escopo
                </h3>
                <p>
                  A teia é modelada como uma rede massa-mola em tração pura com rigidez diferenciada
                  entre fios estruturais (ancoragem, moldura e raios) e espiral de captura mais
                  extensível.
                </p>
                <p>
                  Trata-se de uma aproximação interativa para observar propagação amortecida de
                  vibrações e redistribuição qualitativa de tensão — não constitui cálculo
                  estrutural por elementos finitos da viscoelastoplasticidade real da fibroína.
                  Nenhum animal é representado ou perturbado.
                </p>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-[#ede6d6]/12">
                <h3 className="text-[#f2eee4] font-medium text-sm">
                  Arquitetura técnica e verificação
                </h3>
                <p>
                  Geometria procedural 3D, texturas PBR geradas em memória (base color sRGB;
                  normais e rugosidade lineares), reflexão anisotrópica dependente do ângulo
                  (Kajiya-Kay), ambiente PMREM procedural e áudio sintetizado via Web Audio API, sem
                  arquivos externos de textura ou áudio.
                </p>
                <p>
                  Qualidade adaptativa com resolução dinâmica por orçamento de pixels e pausa
                  automática fora de foco. Metas de 60 fps em desktop e 30 fps em celular
                  intermediário dependem de aferição em hardware físico real.
                </p>
              </div>

              <div className="space-y-1 pt-3 border-t border-[#ede6d6]/12 text-[11px] text-[#a8a396]">
                <p className="text-[#d9d3c5] font-medium">Dependências e licenças</p>
                <p>
                  Three.js (MIT), React (MIT), Lucide Icons (ISC). Tipografia Cormorant Garamond,
                  Plus Jakarta Sans e IBM Plex Mono via Google Fonts (SIL OFL), com fallback local.
                </p>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* BOTTOM UNIFIED IMMERSIVE DOCK (Vento / Vibração / Tocar / Romper / Reparar) */}
      <footer className="safe-bottom px-3 sm:px-5 flex justify-center">
        <div
          role="toolbar"
          aria-label="Controles da teia de aranha"
          className="pointer-events-auto max-w-[min(980px,96vw)] overflow-x-auto thin-scroll flex items-center gap-2 px-3 py-2 rounded-xl bg-[#101713]/88 border border-[#ede6d6]/14 text-[#f2eee4]"
        >
          {/* Mode Segmented Control: Pluck vs Rupture */}
          <div
            role="group"
            aria-label="Ferramenta de interação direta"
            className="flex items-center p-1 rounded-lg bg-[#0b100d]/90 border border-[#ede6d6]/10 shrink-0"
          >
            <button
              type="button"
              onClick={() => onSetMode('pluck')}
              aria-pressed={state.mode === 'pluck'}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
                state.mode === 'pluck'
                  ? 'bg-[#e6ba74] text-[#111814]'
                  : 'text-[#d4cec0] hover:text-[#f8f4ea]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tocar fio</span>
            </button>
            <button
              type="button"
              onClick={() => onSetMode('rupture')}
              aria-pressed={state.mode === 'rupture'}
              className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
                state.mode === 'rupture'
                  ? 'bg-[#d96b52] text-[#111814]'
                  : 'text-[#d4cec0] hover:text-[#f8f4ea]'
              }`}
            >
              <Scissors className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Romper fio</span>
            </button>
          </div>

          <div className="w-px h-6 bg-[#ede6d6]/14 shrink-0" aria-hidden="true" />

          {/* Wind Slider */}
          <div className="flex items-center gap-2.5 px-1 shrink-0">
            <Wind className="w-4 h-4 text-[#9cc6d8] shrink-0" aria-hidden="true" />
            <label
              htmlFor="web-wind-slider"
              className="text-xs font-medium text-[#dcd6c8] whitespace-nowrap"
            >
              Vento
            </label>
            <input
              id="web-wind-slider"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={state.windStrength}
              onChange={(e) => onSetWind(parseFloat(e.target.value))}
              aria-label="Intensidade do vento"
              className="dawn-slider w-20 sm:w-28"
            />
            <span className="font-mono-tabular text-xs text-[#e6e0d2] w-8 text-right">
              {windPercent}%
            </span>
          </div>

          <div className="w-px h-6 bg-[#ede6d6]/14 shrink-0" aria-hidden="true" />

          {/* Vibration & Tension Controls */}
          <DockButton
            onClick={onPulseVibration}
            icon={<Activity className="w-4 h-4 text-[#e6ba74]" aria-hidden="true" />}
            label="Vibração"
            title="Aplicar pulso de vibração (Tecla V)"
          />
          <DockButton
            onClick={onToggleTension}
            active={state.showTension}
            icon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
            label="Tensões"
            title="Visualizar distribuição relativa de tensões (Tecla T)"
          />

          <div className="w-px h-6 bg-[#ede6d6]/14 shrink-0" aria-hidden="true" />

          {/* Rupture Demo, Repair & Reset */}
          <DockButton
            onClick={onSimulateRupture}
            icon={<Scissors className="w-4 h-4 text-[#e0856d]" aria-hidden="true" />}
            label="Ruptura"
            title="Simular ruptura de raio estrutural"
          />
          <DockButton
            onClick={onRepair}
            active={state.metrics.rupturedStrands > 0}
            icon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
            label={
              state.metrics.rupturedStrands > 0
                ? `Reparar (${state.metrics.rupturedStrands})`
                : 'Reparar'
            }
            title="Reconstruir fios rompidos (Tecla R)"
          />

          <div className="w-px h-6 bg-[#ede6d6]/14 shrink-0" aria-hidden="true" />

          {/* Contemplative & Full Reset */}
          <DockButton
            onClick={onToggleContemplative}
            icon={<Eye className="w-4 h-4 text-[#b7c7bc]" aria-hidden="true" />}
            label="Contemplar"
            title="Modo contemplativo sem interface"
          />
          <DockButton
            onClick={onReset}
            icon={<RotateCcw className="w-3.5 h-3.5 text-[#b8b3a6]" aria-hidden="true" />}
            label="Reiniciar"
            title="Restaurar cena e câmera iniciais"
          />
        </div>
      </footer>
    </div>
  );
};

interface TopActionButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
  iconOnly?: boolean;
  hideLabelOnMobile?: boolean;
  className?: string;
}

const TopActionButton: React.FC<TopActionButtonProps> = ({
  active,
  onClick,
  label,
  icon,
  iconOnly = false,
  hideLabelOnMobile = false,
  className = '',
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    aria-pressed={active || undefined}
    title={label}
    className={`min-h-[44px] ${
      iconOnly ? 'min-w-[44px] px-2.5' : 'px-3'
    } py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
      active
        ? 'bg-[#e6ba74]/18 text-[#f8f3e8] border border-[#e6ba74]/45'
        : 'text-[#d9d3c5] hover:text-[#f8f4ea] hover:bg-[#ede6d6]/8 border border-transparent'
    } ${className}`}
  >
    {icon}
    {!iconOnly && (
      <span className={hideLabelOnMobile ? 'hidden md:inline' : ''}>{label}</span>
    )}
  </button>
);

interface DockButtonProps {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  title: string;
  active?: boolean;
}

const DockButton: React.FC<DockButtonProps> = ({
  onClick,
  icon,
  label,
  title,
  active = false,
}) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    aria-pressed={active || undefined}
    className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e6ba74] ${
      active
        ? 'bg-[#e6ba74]/22 border border-[#e6ba74]/55 text-[#f9f4e9]'
        : 'bg-[#17201b]/75 border border-[#ede6d6]/12 text-[#e2dcd0] hover:bg-[#202d26] hover:border-[#ede6d6]/24'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onToggle,
  icon,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="w-full min-h-[48px] flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#17201b]/65 border border-[#ede6d6]/10 hover:border-[#ede6d6]/24 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#e6ba74]"
  >
    <div className="flex items-start gap-2.5 min-w-0">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-[#f2eee4]">{label}</div>
        <div className="text-[11px] text-[#a8a396] leading-snug">{description}</div>
      </div>
    </div>
    <span
      aria-hidden="true"
      className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
        checked ? 'bg-[#e6ba74] justify-end' : 'bg-[#ede6d6]/20 justify-start'
      }`}
    >
      <span className="w-4 h-4 rounded-full bg-[#101713] block" />
    </span>
  </button>
);
