import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Flame,
  Hammer,
  Layers,
  Lock,
  LockOpen,
  Paintbrush,
  Pause,
  RotateCcw,
  RotateCw,
  Snowflake,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  GUIDED_STEPS,
  MOLD_CATALOG,
  PIGMENT_CATALOG,
  SIM_PARAMS,
} from '../config/waxConfig';
import type {
  AccessibilitySettings,
  FeedbackMessage,
  MoldId,
  SculptBrushMode,
  StationId,
  ToolId,
  WaxSimulationSnapshot,
} from '../types/wax';

interface StudioHUDProps {
  sim: WaxSimulationSnapshot;
  activeTool: ToolId;
  activeStation: StationId;
  sculptMode: SculptBrushMode;
  brushRadiusM: number;
  activeColorHex: string;
  collapsed: boolean;
  muted: boolean;
  guidedMode: boolean;
  guidedStepIndex: number;
  accessibility: AccessibilitySettings;
  feedback: FeedbackMessage | null;
  onSelectTool: (tool: ToolId) => void;
  onSelectStation: (station: StationId) => void;
  onTargetHeatChange: (tempC: number) => void;
  onStartPour: () => void;
  onStopPour: () => void;
  onPourStep: (ml: number) => void;
  onCancelAction: () => void;
  onRefillCrucible: () => void;
  onSelectMold: (id: MoldId) => void;
  onToggleMoldClosed: () => void;
  onToggleCooler: () => void;
  onCoolerPowerChange: (p: number) => void;
  onSculptModeChange: (mode: SculptBrushMode) => void;
  onBrushRadiusChange: (r: number) => void;
  onSelectColor: (hex: string, name: string) => void;
  onRotateTurntable: (deg: number) => void;
  onAccessibleSculpt: () => void;
  onAccessiblePaint: () => void;
  onUndo: () => void;
  onRecenter: () => void;
  onToggleMute: () => void;
  onToggleCollapsed: () => void;
  onOpenPause: () => void;
  onToggleGuided: () => void;
  onGuidedStepChange: (idx: number) => void;
}

const TOOL_ITEMS: { id: ToolId; label: string; icon: typeof Flame }[] = [
  { id: 'derreter', label: 'Derreter', icon: Flame },
  { id: 'despejar', label: 'Despejar', icon: Droplets },
  { id: 'moldar', label: 'Moldar', icon: Hammer },
  { id: 'pintar', label: 'Pintar', icon: Paintbrush },
  { id: 'navegar', label: 'Observar', icon: Compass },
];

const SCULPT_MODES: { id: SculptBrushMode; label: string }[] = [
  { id: 'entalhar', label: 'Entalhar' },
  { id: 'acrescentar', label: 'Acrescentar' },
  { id: 'alisar', label: 'Alisar' },
  { id: 'pressionar', label: 'Pressionar' },
];

const STATE_LABEL: Record<WaxSimulationSnapshot['crucibleState'], string> = {
  solida: 'Sólida',
  amolecendo: 'Amolecendo',
  liquida: 'Líquida',
};

export function StudioHUD({
  sim,
  activeTool,
  activeStation,
  sculptMode,
  brushRadiusM,
  activeColorHex,
  collapsed,
  muted,
  guidedMode,
  guidedStepIndex,
  accessibility,
  feedback,
  onSelectTool,
  onSelectStation,
  onTargetHeatChange,
  onStartPour,
  onStopPour,
  onPourStep,
  onCancelAction,
  onRefillCrucible,
  onSelectMold,
  onToggleMoldClosed,
  onToggleCooler,
  onCoolerPowerChange,
  onSculptModeChange,
  onBrushRadiusChange,
  onSelectColor,
  onRotateTurntable,
  onAccessibleSculpt,
  onAccessiblePaint,
  onUndo,
  onRecenter,
  onToggleMute,
  onToggleCollapsed,
  onOpenPause,
  onToggleGuided,
  onGuidedStepChange,
}: StudioHUDProps) {
  const moldFillPct = Math.round(
    (sim.moldVolumeMl / Math.max(1, sim.moldCapacityMl)) * 100,
  );
  const currentStep = GUIDED_STEPS[guidedStepIndex] ?? GUIDED_STEPS[0];

  if (collapsed) {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="pointer-events-auto min-h-[44px] px-4 py-2 rounded-lg bg-[#191512]/90 hover:bg-[#251f1b] border border-[#f5efe6]/15 text-[#f5efe6] text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ChevronUp className="w-4 h-4 text-[#e29b45]" aria-hidden="true" />
            <span>Mostrar controles (H)</span>
          </button>
        </div>
        <div className="sr-only" aria-live="polite">
          {feedback?.text}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {/* Top Bar */}
      <div className="flex flex-col gap-2">
        <header className="pointer-events-auto w-full max-w-6xl mx-auto rounded-xl bg-[#181411]/92 border border-[#f5efe6]/12 px-3 sm:px-4 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-base sm:text-lg text-[#f7f1e7] whitespace-nowrap shrink-0">
              Esculturas de cera
            </span>
            <span
              className="hidden md:inline text-xs text-[#9c8c79]"
              aria-hidden="true"
            >
              |
            </span>
            <nav
              aria-label="Estações da oficina"
              className="hidden lg:flex items-center gap-1"
            >
              {(Object.keys(CAMERA_PRESETS) as StationId[]).map((stationId) => {
                const preset = CAMERA_PRESETS[stationId];
                const isActive = activeStation === stationId;
                return (
                  <button
                    key={stationId}
                    type="button"
                    onClick={() => onSelectStation(stationId)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#e29b45]/20 text-[#f7c886]'
                        : 'text-[#c9b9a6] hover:text-[#f5efe6] hover:bg-[#f5efe6]/5'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!sim.canUndo}
              title="Desfazer (Z)"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed text-[#ebe1d3] hover:bg-[#f5efe6]/10"
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline whitespace-nowrap">
                Desfazer
              </span>
            </button>

            <button
              type="button"
              onClick={onRecenter}
              title="Recentralizar câmera (R)"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 text-[#ebe1d3] hover:bg-[#f5efe6]/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xl:inline whitespace-nowrap">
                Recentralizar
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleGuided}
              aria-pressed={guidedMode}
              title="Alternar guia passo a passo"
              className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                guidedMode
                  ? 'bg-[#e29b45]/20 text-[#f7c886]'
                  : 'text-[#ebe1d3] hover:bg-[#f5efe6]/10'
              }`}
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span className="hidden md:inline whitespace-nowrap">Guia</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={muted}
              title={muted ? 'Ativar som' : 'Silenciar som'}
              className="min-h-[40px] min-w-[40px] px-2 rounded-lg text-[#ebe1d3] hover:bg-[#f5efe6]/10 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#d67a5c]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenPause}
              title="Pausar e ajustes (Espaço)"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium text-[#ebe1d3] hover:bg-[#f5efe6]/10 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline whitespace-nowrap">
                Ajustes
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleCollapsed}
              title="Recolher controles (H)"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-medium text-[#c9b9a6] hover:text-[#f5efe6] hover:bg-[#f5efe6]/10 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
              <span className="hidden md:inline whitespace-nowrap">
                Recolher
              </span>
            </button>
          </div>
        </header>

        {/* Localized live feedback & optional guided step */}
        <div className="w-full max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-1">
          {guidedMode ? (
            <div className="pointer-events-auto rounded-lg bg-[#181411]/92 border border-[#e29b45]/35 px-3.5 py-2 max-w-md">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-[#f7c886]">
                  {currentStep.title}
                </span>
                <div className="flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    disabled={guidedStepIndex === 0}
                    onClick={() => onGuidedStepChange(guidedStepIndex - 1)}
                    className="px-2 py-0.5 rounded text-[#d4c4b0] hover:bg-[#f5efe6]/10 disabled:opacity-35 cursor-pointer"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      guidedStepIndex < GUIDED_STEPS.length - 1
                        ? onGuidedStepChange(guidedStepIndex + 1)
                        : onToggleGuided()
                    }
                    className="px-2 py-0.5 rounded bg-[#e29b45]/20 text-[#f7c886] hover:bg-[#e29b45]/30 cursor-pointer"
                  >
                    {guidedStepIndex < GUIDED_STEPS.length - 1
                      ? 'Próximo'
                      : 'Concluir'}
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs text-[#d6c8b6] leading-snug">
                {currentStep.description}
              </p>
            </div>
          ) : (
            <div />
          )}

          <div
            aria-live="polite"
            className={`pointer-events-none transition-opacity duration-200 ${
              feedback ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {feedback && (
              <div
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium border ${
                  feedback.tone === 'warning'
                    ? 'bg-[#362018]/95 border-[#e07a52]/45 text-[#ffd5c2]'
                    : feedback.tone === 'success'
                      ? 'bg-[#1c2b20]/95 border-[#7fb685]/45 text-[#d4f2d7]'
                      : 'bg-[#181411]/92 border-[#f5efe6]/15 text-[#efe5d7]'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-auto w-full max-w-4xl mx-auto rounded-xl bg-[#181411]/94 border border-[#f5efe6]/14 p-2.5 sm:p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-2 border-b border-[#f5efe6]/10">
          {activeTool === 'derreter' && (
            <>
              <div className="flex items-center gap-3 flex-1 min-w-[210px]">
                <label
                  htmlFor="heat-slider"
                  className="text-xs font-medium text-[#e4d7c5] whitespace-nowrap"
                >
                  Calor virtual (ilustrativo)
                </label>
                <input
                  id="heat-slider"
                  type="range"
                  min={SIM_PARAMS.minTempC}
                  max={SIM_PARAMS.maxTempC}
                  value={Math.round(sim.targetHeatC)}
                  onChange={(e) => onTargetHeatChange(Number(e.target.value))}
                  className="wax-slider flex-1 max-w-[180px]"
                />
                <span className="font-mono-tabular text-xs text-[#f7c886] whitespace-nowrap">
                  {Math.round(sim.crucibleTempC)} °C · {STATE_LABEL[sim.crucibleState]}
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs text-[#cbbba8]">
                <span className="font-mono-tabular whitespace-nowrap">
                  Cadinho: {Math.round(sim.crucibleVolumeMl)} ml
                </span>
                <button
                  type="button"
                  onClick={onRefillCrucible}
                  className="min-h-[36px] px-3 rounded-lg bg-[#27211c] hover:bg-[#332b24] border border-[#f5efe6]/15 text-[#f5efe6] text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Reabastecer cera
                </button>
              </div>
            </>
          )}

          {activeTool === 'despejar' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto wax-scroll">
                {(Object.keys(MOLD_CATALOG) as MoldId[]).map((mId) => {
                  const m = MOLD_CATALOG[mId];
                  const selected = sim.moldId === mId;
                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => onSelectMold(mId)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#e29b45] text-[#17120e]'
                          : 'bg-[#251f1a] text-[#dcd0c0] hover:bg-[#312923]'
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono-tabular text-xs text-[#d8cab8] whitespace-nowrap">
                  Molde: {Math.round(sim.moldVolumeMl)}/{sim.moldCapacityMl} ml (
                  {moldFillPct}%)
                </span>

                {accessibility.noDragAssist ? (
                  <button
                    type="button"
                    onClick={() => onPourStep(25)}
                    className="min-h-[40px] px-3.5 rounded-lg bg-[#e29b45] hover:bg-[#ecaa58] text-[#17120e] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Despejar +25 ml
                  </button>
                ) : (
                  <button
                    type="button"
                    onPointerDown={onStartPour}
                    onPointerUp={onStopPour}
                    onPointerLeave={onStopPour}
                    onPointerCancel={onStopPour}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPourStep(25);
                      }
                    }}
                    className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      sim.isPouring
                        ? 'bg-[#f4b86a] text-[#17120e]'
                        : 'bg-[#e29b45] hover:bg-[#ecaa58] text-[#17120e]'
                    }`}
                  >
                    {sim.isPouring ? 'Despejando…' : 'Segurar para despejar'}
                  </button>
                )}

                {sim.isPouring && (
                  <button
                    type="button"
                    onClick={onCancelAction}
                    className="min-h-[36px] px-2.5 rounded-lg bg-[#3b231b] text-[#ffd5c2] text-xs font-medium cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleCooler}
                  aria-pressed={sim.coolerActive}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    sim.coolerActive
                      ? 'bg-[#356373] text-[#e6f7fc]'
                      : 'bg-[#251f1a] text-[#d6c8b6] hover:bg-[#312923]'
                  }`}
                >
                  <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{sim.coolerActive ? 'Resfriando' : 'Resfriar'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleMoldClosed}
                  className="min-h-[36px] px-3 rounded-lg bg-[#251f1a] hover:bg-[#312923] text-[#e8dccb] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {sim.moldClosed ? (
                    <>
                      <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Abrir molde</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Fechar molde</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}

          {activeTool === 'moldar' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto wax-scroll">
                {SCULPT_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSculptModeChange(m.id)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      sculptMode === m.id
                        ? 'bg-[#e29b45] text-[#17120e]'
                        : 'bg-[#251f1a] text-[#dcd0c0] hover:bg-[#312923]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="brush-size"
                    className="text-xs text-[#cbbba8] whitespace-nowrap"
                  >
                    Ponta
                  </label>
                  <input
                    id="brush-size"
                    type="range"
                    min={16}
                    max={55}
                    value={Math.round(brushRadiusM * 1000)}
                    onChange={(e) =>
                      onBrushRadiusChange(Number(e.target.value) / 1000)
                    }
                    className="wax-slider w-20"
                  />
                </div>

                <span className="font-mono-tabular text-xs text-[#d6c8b6] whitespace-nowrap">
                  Peça: {Math.round(sim.sculptureTempC)} °C ·{' '}
                  {STATE_LABEL[sim.sculptureState]}
                </span>

                <button
                  type="button"
                  onClick={onToggleCooler}
                  aria-pressed={sim.coolerActive}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    sim.coolerActive
                      ? 'bg-[#356373] text-[#e6f7fc]'
                      : 'bg-[#251f1a] text-[#d6c8b6] hover:bg-[#312923]'
                  }`}
                >
                  <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resfriar</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleMoldClosed}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#251f1a] hover:bg-[#312923] text-[#e8dccb] text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{sim.moldClosed ? 'Abrir molde' : 'Fechar molde'}</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onRotateTurntable(-45)}
                    title="Girar prato -45° ([)"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-[#251f1a] hover:bg-[#312923] text-[#e8dccb] inline-flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRotateTurntable(45)}
                    title="Girar prato +45° (])"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-[#251f1a] hover:bg-[#312923] text-[#e8dccb] inline-flex items-center justify-center cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                {accessibility.noDragAssist && (
                  <button
                    type="button"
                    onClick={onAccessibleSculpt}
                    className="min-h-[36px] px-3 rounded-lg bg-[#e29b45] text-[#17120e] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Aplicar na frente
                  </button>
                )}
              </div>
            </>
          )}

          {activeTool === 'pintar' && (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-[#cbbba8] mr-1">Pigmento</span>
                {PIGMENT_CATALOG.map((p) => {
                  const selected =
                    activeColorHex.toLowerCase() === p.hex.toLowerCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={`${p.name} — ${p.description}`}
                      aria-label={p.name}
                      aria-pressed={selected}
                      onClick={() => onSelectColor(p.hex, p.name)}
                      className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                        selected
                          ? 'border-[#f7f1e7] scale-110'
                          : 'border-[#181411] hover:scale-105'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={onToggleMoldClosed}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#251f1a] hover:bg-[#312923] text-[#e8dccb] text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  {sim.moldClosed ? 'Abrir molde' : 'Fechar molde'}
                </button>
                <button
                  type="button"
                  onClick={() => onRotateTurntable(45)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#251f1a] hover:bg-[#312923] text-[#e8dccb] text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Girar peça</span>
                </button>
                {accessibility.noDragAssist && (
                  <button
                    type="button"
                    onClick={onAccessiblePaint}
                    className="min-h-[36px] px-3 rounded-lg bg-[#e29b45] text-[#17120e] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Pintar face frontal
                  </button>
                )}
              </div>
            </>
          )}

          {activeTool === 'navegar' && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto wax-scroll">
                {(Object.keys(CAMERA_PRESETS) as StationId[]).map((sId) => (
                  <button
                    key={sId}
                    type="button"
                    onClick={() => onSelectStation(sId)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                      activeStation === sId
                        ? 'bg-[#e29b45] text-[#17120e]'
                        : 'bg-[#251f1a] text-[#dcd0c0] hover:bg-[#312923]'
                    }`}
                  >
                    {CAMERA_PRESETS[sId].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={onToggleCooler}
                  aria-pressed={sim.coolerActive}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    sim.coolerActive
                      ? 'bg-[#356373] text-[#e6f7fc]'
                      : 'bg-[#251f1a] text-[#d6c8b6] hover:bg-[#312923]'
                  }`}
                >
                  <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {sim.coolerActive
                      ? 'Resfriador ligado'
                      : 'Ligar resfriador'}
                  </span>
                </button>
                <input
                  aria-label="Potência do resfriador"
                  type="range"
                  min={25}
                  max={100}
                  value={Math.round(sim.coolerPower * 100)}
                  onChange={(e) =>
                    onCoolerPowerChange(Number(e.target.value) / 100)
                  }
                  className="wax-slider w-24"
                />
              </div>
            </>
          )}
        </div>

        {/* Main Tool Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto wax-scroll flex-1">
            {TOOL_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = activeTool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTool(item.id)}
                  title={`${item.label} (${idx + 1})`}
                  className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#e29b45] text-[#17120e] font-semibold'
                      : 'bg-[#241e19] text-[#e8dccb] hover:bg-[#302822]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-[#b8a794] font-mono-tabular shrink-0 pl-2">
            <span>Cadinho {Math.round(sim.crucibleTempC)}°C</span>
            <span aria-hidden="true">·</span>
            <span>
              Peça {Math.round(sim.sculptureTempC)}°C ({STATE_LABEL[sim.sculptureState]})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
