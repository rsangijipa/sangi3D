import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  Wind,
  X,
  Pin,
  ShoppingBasket,
  MessageCircle,
  Camera,
} from 'lucide-react';
import {
  CLOTHESPIN_COLORS,
  type CameraPreset,
  type EngineSnapshot,
  type LightPreset,
  type PanelId,
  type QualityLevel,
  type QualitySetting,
  type SensorySettings,
  type ToolMode,
  type WindLevel,
} from '../types';

interface ImmersiveHUDProps {
  snapshot: EngineSnapshot;
  sensory: SensorySettings;
  activePanel: PanelId;
  collapsed: boolean;
  isFullscreen: boolean;
  onToggleCollapse: () => void;
  onSetPanel: (panel: PanelId) => void;
  onSetTool: (tool: ToolMode) => void;
  onSelectGarment: (id: string) => void;
  onHangNextSlot: () => void;
  onSelectPinColor: (colorId: string) => void;
  onTogglePinOnGarment: (garmentId: string) => void;
  onCollectGarment: (garmentId: string) => void;
  onTriggerGust: () => void;
  onSetLightPreset: (preset: LightPreset) => void;
  onSetWindLevel: (level: WindLevel) => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onUndo: () => void;
  onReset: () => void;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onUpdateSensory: (next: SensorySettings) => void;
  onSetQuality: (q: QualitySetting) => void;
}

const QUALITY_LABELS: Record<QualityLevel, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

const CAMERA_LABELS: { id: CameraPreset; label: string }[] = [
  { id: 'geral', label: 'Geral' },
  { id: 'varal', label: 'Varal' },
  { id: 'cestos', label: 'Cestos' },
  { id: 'detalhe', label: 'Perto' },
];

export const ImmersiveHUD: React.FC<ImmersiveHUDProps> = ({
  snapshot,
  sensory,
  activePanel,
  collapsed,
  isFullscreen,
  onToggleCollapse,
  onSetPanel,
  onSetTool,
  onSelectGarment,
  onHangNextSlot,
  onSelectPinColor,
  onTogglePinOnGarment,
  onCollectGarment,
  onTriggerGust,
  onSetLightPreset,
  onSetWindLevel,
  onSetCameraPreset,
  onUndo,
  onReset,
  onTogglePause,
  onToggleFullscreen,
  onUpdateSensory,
  onSetQuality,
}) => {
  const wetGarments = snapshot.garments.filter((g) => g.location === 'wet_basket');
  const lineGarments = snapshot.garments.filter((g) => g.location === 'line');
  const cleanGarments = snapshot.garments.filter((g) => g.location === 'clean_basket');
  const dryOnLineCount = lineGarments.filter((g) => g.wetness <= 0.08).length;

  const surfaceClass =
    'bg-[#fcf8f1]/[0.92] text-[#241c15] border border-[#3a2b1e]/15 shadow-[0_6px_24px_rgba(36,28,21,0.14)]';
  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2b6b8a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fcf8f1]';

  if (collapsed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-end pb-[max(16px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Mostrar controles"
          className={`pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-transform active:scale-95 ${surfaceClass} ${focusRing}`}
        >
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
          <span>Mostrar controles</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-[max(10px,env(safe-area-inset-top))]">
      {/* TOP IMMERSIVE BAR */}
      <div className="flex flex-col items-center gap-2">
        <header
          className={`pointer-events-auto flex w-full max-w-[1160px] items-center justify-between gap-2 rounded-2xl px-3 py-1.5 sm:px-4 sm:py-2 ${surfaceClass}`}
        >
          {/* Brand + Quiet Unboxed Progress Counter */}
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 className="font-display whitespace-nowrap text-base font-bold tracking-tight text-[#2a1f16] sm:text-xl">
              Quintal ao Sol
            </h1>
            {!sensory.contemplativeMode && (
              <div className="hidden items-center gap-1.5 text-xs font-medium text-[#5c4a3a] tabular-nums md:flex">
                <span>{lineGarments.length} no varal</span>
                <span aria-hidden="true">·</span>
                <span>{cleanGarments.length} dobradas</span>
                {dryOnLineCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#2e7049]">
                      {dryOnLineCount} {dryOnLineCount === 1 ? 'seca' : 'secas'}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Primary Top Actions */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!snapshot.canUndo}
              title="Desfazer última ação"
              aria-label="Desfazer"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors hover:bg-[#3a2b1e]/8 disabled:opacity-35 ${focusRing}`}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap">Desfazer</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              title="Recomeçar o quintal"
              aria-label="Reiniciar"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors hover:bg-[#3a2b1e]/8 ${focusRing}`}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span className="hidden xl:inline whitespace-nowrap">Reiniciar</span>
            </button>

            <div className="mx-0.5 hidden h-6 w-px bg-[#3a2b1e]/15 sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => onSetPanel(activePanel === 'clima' ? null : 'clima')}
              aria-expanded={activePanel === 'clima'}
              title="Luz e vento"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                activePanel === 'clima'
                  ? 'bg-[#c76b30] text-[#fffdf9]'
                  : 'hover:bg-[#3a2b1e]/8 text-[#2a1f16]'
              } ${focusRing}`}
            >
              <Sun className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Clima</span>
            </button>

            <button
              type="button"
              onClick={() => onSetPanel(activePanel === 'cesto' ? null : 'cesto')}
              aria-expanded={activePanel === 'cesto'}
              title="Ver todas as roupas"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                activePanel === 'cesto'
                  ? 'bg-[#c76b30] text-[#fffdf9]'
                  : 'hover:bg-[#3a2b1e]/8 text-[#2a1f16]'
              } ${focusRing}`}
            >
              <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Roupas</span>
            </button>

            <button
              type="button"
              onClick={() => onSetPanel(activePanel === 'ajustes' ? null : 'ajustes')}
              aria-expanded={activePanel === 'ajustes'}
              title="Ajustes de som, acessibilidade e qualidade"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                activePanel === 'ajustes'
                  ? 'bg-[#c76b30] text-[#fffdf9]'
                  : 'hover:bg-[#3a2b1e]/8 text-[#2a1f16]'
              } ${focusRing}`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">Ajustes</span>
            </button>

            <div className="mx-0.5 hidden h-6 w-px bg-[#3a2b1e]/15 sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={() =>
                onUpdateSensory({ ...sensory, muted: !sensory.muted })
              }
              title={sensory.muted ? 'Ativar som' : 'Silenciar som'}
              aria-label={sensory.muted ? 'Ativar som' : 'Silenciar som'}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:bg-[#3a2b1e]/8 ${focusRing}`}
            >
              {sensory.muted ? (
                <VolumeX className="h-4 w-4 text-[#8c4c3a]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#2a1f16]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              title={snapshot.isPaused ? 'Continuar' : 'Pausar'}
              aria-label={snapshot.isPaused ? 'Continuar' : 'Pausar'}
              className={`hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:bg-[#3a2b1e]/8 sm:flex ${focusRing}`}
            >
              {snapshot.isPaused ? (
                <Play className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pause className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className={`hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:bg-[#3a2b1e]/8 md:flex ${focusRing}`}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleCollapse}
              title="Recolher barra (tecla H)"
              aria-label="Recolher controles"
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl px-2 text-sm font-medium transition-colors hover:bg-[#3a2b1e]/8 ${focusRing}`}
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap">Recolher</span>
            </button>
          </div>
        </header>

        {/* INVITATION STATUS MESSAGE */}
        {!sensory.contemplativeMode && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto max-w-[92vw] rounded-full bg-[#2b2118]/[0.82] px-4 py-1.5 text-center text-xs font-medium text-[#fcf8f1] shadow-sm sm:text-sm"
          >
            {snapshot.isPaused ? 'Cena pausada — toque em Continuar para voltar à brisa.' : snapshot.statusMessage}
          </div>
        )}
      </div>

      {/* ON-DEMAND PANEL (One at a time; desktop floating card, mobile bottom sheet) */}
      {activePanel && (
        <div className="pointer-events-none relative flex flex-1 items-end justify-center py-2 sm:items-start sm:justify-end">
          <aside
            aria-label={
              activePanel === 'clima'
                ? 'Clima e Luz'
                : activePanel === 'cesto'
                  ? 'Roupas no Quintal'
                  : 'Ajustes'
            }
            className={`pointer-events-auto max-h-[58dvh] w-full max-w-[380px] overflow-y-auto rounded-2xl p-4 sm:max-h-[64dvh] ${surfaceClass}`}
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#3a2b1e]/12 pb-2.5">
              <h2 className="font-display text-lg font-bold text-[#2a1f16]">
                {activePanel === 'clima' && 'Sol e Vento'}
                {activePanel === 'cesto' && 'Roupas do Quintal'}
                {activePanel === 'ajustes' && 'Ajustes e Conforto'}
              </h2>
              <button
                type="button"
                onClick={() => onSetPanel(null)}
                aria-label="Fechar painel"
                className={`flex h-10 w-10 items-center justify-center rounded-xl hover:bg-[#3a2b1e]/10 ${focusRing}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* CLIMA PANEL */}
            {activePanel === 'clima' && (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#5c4a3a]">Hora do dia</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'manha', label: 'Manhã' },
                        { id: 'sol_pleno', label: 'Sol Pleno' },
                        { id: 'fim_de_tarde', label: 'Tarde' },
                      ] as { id: LightPreset; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSetLightPreset(opt.id)}
                        className={`min-h-[44px] rounded-xl px-2 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                          snapshot.lightPreset === opt.id
                            ? 'bg-[#c76b30] text-[#fffdf9]'
                            : 'bg-[#3a2b1e]/7 text-[#2a1f16] hover:bg-[#3a2b1e]/14'
                        } ${focusRing}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-[#5c4a3a]">Força do vento</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'brisa', label: 'Brisa' },
                        { id: 'vento_suave', label: 'Suave' },
                        { id: 'rajada', label: 'Alegre' },
                      ] as { id: WindLevel; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSetWindLevel(opt.id)}
                        className={`min-h-[44px] rounded-xl px-2 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                          snapshot.windLevel === opt.id
                            ? 'bg-[#2b6b8a] text-[#fffdf9]'
                            : 'bg-[#3a2b1e]/7 text-[#2a1f16] hover:bg-[#3a2b1e]/14'
                        } ${focusRing}`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onTriggerGust}
                  className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2e7049] px-4 py-2.5 text-sm font-semibold text-[#fffdf9] transition-transform hover:bg-[#255d3c] active:scale-[0.98] ${focusRing}`}
                >
                  <Wind className="h-4 w-4" aria-hidden="true" />
                  <span>Mandar uma brisa agora</span>
                </button>
              </div>
            )}

            {/* CESTO / ROUPAS PANEL (Full keyboard & accessible parity) */}
            {activePanel === 'cesto' && (
              <div className="space-y-4">
                {/* Hanging on Line */}
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#5c4a3a]">
                    No varal ({lineGarments.length})
                  </p>
                  {lineGarments.length === 0 ? (
                    <p className="text-sm text-[#6b5a4a]">
                      O varal está livre. Escolha uma peça abaixo para pendurar!
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {lineGarments.map((g) => {
                        const dryPct = Math.round((1 - g.wetness) * 100);
                        const isDry = dryPct >= 95;
                        return (
                          <div
                            key={g.id}
                            className="flex flex-col gap-2 rounded-xl border border-[#3a2b1e]/12 bg-[#fffdf8] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="h-5 w-5 shrink-0 rounded-md border border-black/15"
                                  style={{ backgroundColor: g.primaryColor }}
                                  aria-hidden="true"
                                />
                                <span className="truncate text-sm font-semibold text-[#241c15]">
                                  {g.name}
                                </span>
                              </div>
                              <span
                                className={`shrink-0 text-xs font-semibold tabular-nums ${
                                  isDry ? 'text-[#2e7049]' : 'text-[#2b6b8a]'
                                }`}
                              >
                                {isDry ? 'Sequinha' : `${dryPct}% seca`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#3a2b1e]/12">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${dryPct}%`,
                                  backgroundColor: isDry ? '#2e7049' : '#4f90b8',
                                }}
                              />
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onTogglePinOnGarment(g.id)}
                                className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#3a2b1e]/8 px-2.5 text-xs font-semibold text-[#2a1f16] hover:bg-[#3a2b1e]/15 ${focusRing}`}
                              >
                                <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Pregadores ({g.pins.length}/2)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onCollectGarment(g.id)}
                                className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                                  isDry
                                    ? 'bg-[#2e7049] text-[#fffdf9] hover:bg-[#255d3c]'
                                    : 'bg-[#3a2b1e]/8 text-[#2a1f16] hover:bg-[#3a2b1e]/15'
                                } ${focusRing}`}
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Recolher</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Wet Basket */}
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#5c4a3a]">
                    No cesto úmido ({wetGarments.length})
                  </p>
                  {wetGarments.length === 0 ? (
                    <p className="text-sm text-[#6b5a4a]">Todas as roupas já saíram do cesto!</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {wetGarments.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            onSelectGarment(g.id);
                            onHangNextSlot();
                          }}
                          className={`flex min-h-[44px] items-center gap-2 rounded-xl border border-[#3a2b1e]/12 bg-[#fffdf8] px-2.5 py-2 text-left text-xs font-semibold text-[#241c15] hover:border-[#c76b30] ${focusRing}`}
                        >
                          <span
                            className="h-4 w-4 shrink-0 rounded border border-black/15"
                            style={{ backgroundColor: g.primaryColor }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{g.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Clean Folded Basket */}
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-[#5c4a3a]">
                    Dobradas no cesto limpo ({cleanGarments.length})
                  </p>
                  {cleanGarments.length === 0 ? (
                    <p className="text-xs text-[#6b5a4a]">
                      Quando secar no varal, recolha as peças para empilhar aqui.
                    </p>
                  ) : (
                    <p className="text-xs leading-relaxed text-[#3a2b1e]">
                      {cleanGarments.map((g) => g.name).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* AJUSTES / SENSORY ACCESSIBILITY PANEL */}
            {activePanel === 'ajustes' && (
              <div className="space-y-4">
                {/* Quality Selector */}
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#5c4a3a]">Qualidade gráfica</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onSetQuality('auto')}
                      className={`min-h-[44px] rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                        snapshot.qualitySetting === 'auto'
                          ? 'bg-[#c76b30] text-[#fffdf9]'
                          : 'bg-[#3a2b1e]/8 text-[#241c15] hover:bg-[#3a2b1e]/14'
                      } ${focusRing}`}
                    >
                      Automática ({QUALITY_LABELS[snapshot.detectedQuality]})
                    </button>
                    {(['cinema', 'equilibrada', 'leve'] as QualityLevel[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onSetQuality(q)}
                        className={`min-h-[44px] rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                          snapshot.qualitySetting === q
                            ? 'bg-[#c76b30] text-[#fffdf9]'
                            : 'bg-[#3a2b1e]/8 text-[#241c15] hover:bg-[#3a2b1e]/14'
                        } ${focusRing}`}
                      >
                        {QUALITY_LABELS[q]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Audio Volumes */}
                <div className="space-y-2.5 border-t border-[#3a2b1e]/12 pt-3">
                  <p className="text-xs font-semibold text-[#5c4a3a]">Volume independente</p>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[#2a1f16]">
                    <span className="flex justify-between tabular-nums">
                      <span>Som geral</span>
                      <span>{Math.round(sensory.masterVolume * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={sensory.masterVolume}
                      onChange={(e) =>
                        onUpdateSensory({
                          ...sensory,
                          muted: false,
                          masterVolume: Number(e.target.value),
                        })
                      }
                      className="cozy-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[#2a1f16]">
                    <span className="flex justify-between tabular-nums">
                      <span>Brisa e passarinhos</span>
                      <span>{Math.round(sensory.ambienceVolume * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={sensory.ambienceVolume}
                      onChange={(e) =>
                        onUpdateSensory({
                          ...sensory,
                          ambienceVolume: Number(e.target.value),
                        })
                      }
                      className="cozy-slider w-full"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[#2a1f16]">
                    <span className="flex justify-between tabular-nums">
                      <span>Tecidos e pregadores</span>
                      <span>{Math.round(sensory.sfxVolume * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={sensory.sfxVolume}
                      onChange={(e) =>
                        onUpdateSensory({
                          ...sensory,
                          sfxVolume: Number(e.target.value),
                        })
                      }
                      className="cozy-slider w-full"
                    />
                  </label>
                </div>

                {/* Sensory Accessibility */}
                <div className="space-y-2.5 border-t border-[#3a2b1e]/12 pt-3">
                  <p className="text-xs font-semibold text-[#5c4a3a]">Acessibilidade sensorial</p>

                  <label className="flex flex-col gap-1 text-xs font-medium text-[#2a1f16]">
                    <span className="flex justify-between tabular-nums">
                      <span>Intensidade luminosa</span>
                      <span>{Math.round(sensory.lightIntensity * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0.65}
                      max={1.25}
                      step={0.05}
                      value={sensory.lightIntensity}
                      onChange={(e) =>
                        onUpdateSensory({
                          ...sensory,
                          lightIntensity: Number(e.target.value),
                        })
                      }
                      className="cozy-slider w-full"
                    />
                  </label>

                  {(
                    [
                      {
                        key: 'voiceGuidance',
                        label: 'Instruções suaves por voz',
                        icon: <MessageCircle className="h-4 w-4" aria-hidden="true" />,
                      },
                      {
                        key: 'reducedParticles',
                        label: 'Reduzir partículas e gotas',
                        icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
                      },
                      {
                        key: 'reducedMotion',
                        label: 'Reduzir movimento',
                        icon: <Wind className="h-4 w-4" aria-hidden="true" />,
                      },
                      {
                        key: 'contemplativeMode',
                        label: 'Modo contemplativo',
                        icon: <Eye className="h-4 w-4" aria-hidden="true" />,
                      },
                    ] as const
                  ).map((item) => {
                    const active = sensory[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="switch"
                        aria-checked={active}
                        onClick={() =>
                          onUpdateSensory({ ...sensory, [item.key]: !active })
                        }
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#2b6b8a] text-[#fffdf9]'
                            : 'bg-[#3a2b1e]/7 text-[#241c15] hover:bg-[#3a2b1e]/14'
                        } ${focusRing}`}
                      >
                        <span className="flex items-center gap-2">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        <span>{active ? 'Ativo' : 'Desligado'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* BOTTOM UNIFIED CONTROL DOCK (Barra Inferior) */}
      <div className="flex flex-col items-center gap-2">
        {/* Contextual Swatch / Garment Strip right above main gestures */}
        {!sensory.contemplativeMode && snapshot.activeTool === 'pendurar' && wetGarments.length > 0 && (
          <div
            className={`pointer-events-auto no-scrollbar flex max-w-[96vw] items-center gap-1.5 overflow-x-auto rounded-2xl px-2.5 py-1.5 ${surfaceClass}`}
          >
            {wetGarments.map((g) => {
              const isSelected = snapshot.selectedGarmentId === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSelectGarment(g.id)}
                  className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#c76b30] text-[#fffdf9]'
                      : 'bg-[#3a2b1e]/7 text-[#241c15] hover:bg-[#3a2b1e]/14'
                  } ${focusRing}`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: g.primaryColor }}
                    aria-hidden="true"
                  />
                  <span>{g.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onHangNextSlot}
              className={`min-h-[44px] shrink-0 rounded-xl bg-[#2e7049] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#255d3c] whitespace-nowrap ${focusRing}`}
            >
              Pendurar agora
            </button>
          </div>
        )}

        {!sensory.contemplativeMode && snapshot.activeTool === 'pregador' && (
          <div
            className={`pointer-events-auto no-scrollbar flex max-w-[96vw] items-center gap-2 overflow-x-auto rounded-2xl px-3 py-1.5 ${surfaceClass}`}
          >
            <span className="shrink-0 text-xs font-semibold text-[#5c4a3a]">Cor do pregador:</span>
            {CLOTHESPIN_COLORS.map((c) => {
              const selected = snapshot.selectedPinColorId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectPinColor(c.id)}
                  aria-label={`Pregador ${c.name}`}
                  title={c.name}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform active:scale-95 ${
                    selected
                      ? 'ring-2 ring-[#241c15] ring-offset-2 ring-offset-[#fcf8f1]'
                      : 'hover:scale-105'
                  } ${focusRing}`}
                  style={{ backgroundColor: c.hex }}
                >
                  {selected && <Check className="h-5 w-5 text-white drop-shadow" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Main Tool & Camera Dock */}
        <nav
          aria-label="Ferramentas do quintal"
          className={`pointer-events-auto no-scrollbar flex max-w-[96vw] items-center gap-1.5 overflow-x-auto rounded-2xl p-1.5 sm:gap-2 sm:p-2 ${surfaceClass}`}
        >
          {(
            [
              {
                id: 'pendurar',
                label: 'Pendurar',
                icon: <Shirt className="h-5 w-5" aria-hidden="true" />,
              },
              {
                id: 'pregador',
                label: 'Pregador',
                icon: <Pin className="h-5 w-5" aria-hidden="true" />,
              },
              {
                id: 'recolher',
                label: 'Recolher',
                icon: <ShoppingBasket className="h-5 w-5" aria-hidden="true" />,
              },
              {
                id: 'observar',
                label: 'Observar',
                icon: <Eye className="h-5 w-5" aria-hidden="true" />,
              },
            ] as { id: ToolMode; label: string; icon: React.ReactNode }[]
          ).map((tool) => {
            const active = snapshot.activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSetTool(tool.id)}
                className={`flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap sm:px-4 ${
                  active
                    ? 'bg-[#c76b30] text-[#fffdf9] shadow-sm'
                    : 'text-[#2a1f16] hover:bg-[#3a2b1e]/8'
                } ${focusRing}`}
              >
                {tool.icon}
                <span>{tool.label}</span>
              </button>
            );
          })}

          <div className="mx-0.5 h-7 w-px shrink-0 bg-[#3a2b1e]/15" aria-hidden="true" />

          <button
            type="button"
            onClick={onTriggerGust}
            title="Sopro de vento suave"
            className={`flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-[#2e7049]/12 px-3.5 py-2 text-sm font-semibold text-[#235a39] transition-colors hover:bg-[#2e7049]/20 whitespace-nowrap ${focusRing}`}
          >
            <Wind className="h-5 w-5" aria-hidden="true" />
            <span className="hidden sm:inline">Brisa</span>
          </button>

          <div className="mx-0.5 hidden h-7 w-px shrink-0 bg-[#3a2b1e]/15 md:block" aria-hidden="true" />

          {/* Camera viewpoints */}
          <div className="hidden shrink-0 items-center gap-1 md:flex" aria-label="Pontos de vista">
            <Camera className="mr-1 h-4 w-4 text-[#6b5a4a]" aria-hidden="true" />
            {CAMERA_LABELS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSetCameraPreset(cam.id)}
                className={`min-h-[44px] rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  snapshot.cameraPreset === cam.id
                    ? 'bg-[#2b6b8a] text-[#fffdf9]'
                    : 'text-[#4a3a2c] hover:bg-[#3a2b1e]/8'
                } ${focusRing}`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
};
