import {
  Activity,
  Compass,
  Download,
  Eye,
  EyeOff,
  FileText,
  Hand,
  Hammer,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import type { SoundEngine } from '../audio/soundEngine';
import {
  CAMERA_PRESETS,
  LIGHTING_MOODS,
  MATERIAL_ORDER,
  MATERIAL_SPECS,
  TOOL_SPECS,
} from '../config/materialsConfig';
import { ASSET_MANIFEST } from '../scene/assetManifest';
import type { GpuDetectionResult } from '../scene/quality';
import type {
  AccessibilitySettings,
  ActionState,
  AudioSettings,
  CameraPresetId,
  ComparisonSlots,
  InteractionRecord,
  LightingMood,
  MaterialId,
  PanelId,
  PerformanceStats,
  QualitySelection,
  SimulationParams,
  ToolId,
} from '../types/experience';
import { SpectrumCanvas } from './SpectrumCanvas';

interface ImmersiveHUDProps {
  soundEngine: SoundEngine;
  controlsCollapsed: boolean;
  onToggleCollapse: () => void;
  openPanel: PanelId;
  onTogglePanel: (panel: Exclude<PanelId, null>) => void;
  onClosePanel: () => void;
  selectedMaterial: MaterialId;
  onSelectMaterial: (id: MaterialId) => void;
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  cameraPreset: CameraPresetId;
  onSelectCamera: (preset: CameraPresetId) => void;
  onRecenter: () => void;
  onFocusMaterial: (id: MaterialId) => void;
  params: SimulationParams;
  onChangeParams: (next: SimulationParams) => void;
  onResetParams: () => void;
  lightingMood: LightingMood;
  onChangeMood: (mood: LightingMood) => void;
  audio: AudioSettings;
  onChangeAudio: (next: AudioSettings) => void;
  accessibility: AccessibilitySettings;
  onChangeAccessibility: (next: AccessibilitySettings) => void;
  qualitySelection: QualitySelection;
  onChangeQuality: (q: QualitySelection) => void;
  gpuInfo: GpuDetectionResult;
  stats: PerformanceStats;
  comparison: ComparisonSlots;
  onChangeComparison: (slots: ComparisonSlots) => void;
  onTriggerSelected: () => void;
  onRunCompare: () => void;
  onCancelAction: () => void;
  actionState: ActionState;
  lastPeakHz: number;
  history: InteractionRecord[];
  onClearHistory: () => void;
  onExportJson: () => void;
  onImportJson: (text: string) => void;
  feedback: { message: string; tone: 'info' | 'warning' } | null;
  paused: boolean;
  onTogglePause: () => void;
  onRestartSession: () => void;
  onExitToOpening: () => void;
  onStartGuided: () => void;
  contextLost: boolean;
  onRecoverLowQuality: () => void;
}

export function ImmersiveHUD(props: ImmersiveHUDProps) {
  const {
    soundEngine,
    controlsCollapsed,
    onToggleCollapse,
    openPanel,
    onTogglePanel,
    onClosePanel,
    selectedMaterial,
    onSelectMaterial,
    activeTool,
    onSelectTool,
    cameraPreset,
    onSelectCamera,
    onRecenter,
    onFocusMaterial,
    params,
    onChangeParams,
    onResetParams,
    lightingMood,
    onChangeMood,
    audio,
    onChangeAudio,
    accessibility,
    onChangeAccessibility,
    qualitySelection,
    onChangeQuality,
    gpuInfo,
    stats,
    comparison,
    onChangeComparison,
    onTriggerSelected,
    onRunCompare,
    onCancelAction,
    actionState,
    lastPeakHz,
    history,
    onClearHistory,
    onExportJson,
    onImportJson,
    feedback,
    paused,
    onTogglePause,
    onRestartSession,
    onExitToOpening,
    onStartGuided,
    contextLost,
    onRecoverLowQuality,
  } = props;

  const [confirmMode, setConfirmMode] = useState<'clear' | 'reset' | null>(null);
  const [showManifest, setShowManifest] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (contextLost) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#12100e]/95 p-4"
        role="alertdialog"
        aria-modal="true"
      >
        <div className="w-full max-w-md rounded-2xl border border-amber-400/30 bg-[#1a1714] p-6">
          <h2 className="font-display text-xl text-[#f4efea]">
            Contexto gráfico interrompido
          </h2>
          <p className="mt-2 text-sm text-[#cfc6bd]">
            A placa gráfica reiniciou ou perdeu o contexto WebGL. Você pode
            reduzir para o perfil Econômico e continuar sem perder seu estado.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onRecoverLowQuality}
              className="min-h-[44px] rounded-lg bg-[#d49b54] px-4 py-2 text-sm font-semibold text-[#141210] hover:bg-[#e1ab65]"
            >
              Usar perfil Econômico
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] rounded-lg border border-white/15 px-4 py-2 text-sm text-[#f4efea] hover:bg-white/10"
            >
              Recarregar página
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (controlsCollapsed && !paused) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 p-4">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="pointer-events-auto ml-auto flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#141210]/90 px-4 py-2 text-xs font-medium text-[#f4efea] shadow-lg transition hover:bg-[#1f1b18] focus-visible:outline-2 focus-visible:outline-[#f4efea] whitespace-nowrap"
          aria-label="Mostrar controles (H)"
        >
          <Eye className="h-4 w-4 text-[#d49b54]" aria-hidden="true" />
          <span>Mostrar controles (H)</span>
        </button>
      </div>
    );
  }

  const toolIcons: Record<ToolId, typeof Hammer> = {
    strike: Hammer,
    scrape: Waves,
    touch: Hand,
    compare: Scale,
  };

  const activeSpec = MATERIAL_SPECS[selectedMaterial];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR */}
      <header className="pointer-events-auto mx-auto flex w-full max-w-[1400px] items-center justify-between gap-2 rounded-xl border border-white/12 bg-[#141210]/92 px-3 py-1.5 shadow-lg">
        {/* Left: Title + Camera Views */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <h1 className="font-display truncate text-sm font-medium text-[#f4efea] sm:text-base">
              Sala de superfícies sonoras
            </h1>
          </div>

          <nav
            className="hidden items-center gap-1 border-l border-white/10 pl-3 lg:flex"
            aria-label="Enquadramentos de câmera"
          >
            {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => onSelectCamera(pid)}
                className={`min-h-[36px] rounded-lg px-2.5 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
                  cameraPreset === pid
                    ? 'bg-[#d49b54] text-[#141210]'
                    : 'text-[#cfc6bd] hover:bg-white/10 hover:text-[#f4efea]'
                }`}
              >
                {CAMERA_PRESETS[pid].nome}
              </button>
            ))}
            <button
              type="button"
              onClick={onRecenter}
              title="Recentralizar câmera"
              className="min-h-[36px] rounded-lg px-2 text-xs text-[#b8afa6] transition hover:bg-white/10 hover:text-[#f4efea] whitespace-nowrap shrink-0"
            >
              Recentralizar
            </button>
          </nav>
        </div>

        {/* Right: Panels, Mute, Guide, Pause, Collapse */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onTogglePanel('amostras')}
            aria-expanded={openPanel === 'amostras'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
              openPanel === 'amostras'
                ? 'bg-[#d49b54] text-[#141210]'
                : 'text-[#efe8e0] hover:bg-white/10'
            }`}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Amostras</span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePanel('parametros')}
            aria-expanded={openPanel === 'parametros'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
              openPanel === 'parametros'
                ? 'bg-[#d49b54] text-[#141210]'
                : 'text-[#efe8e0] hover:bg-white/10'
            }`}
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Parâmetros</span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePanel('registro')}
            aria-expanded={openPanel === 'registro'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
              openPanel === 'registro'
                ? 'bg-[#d49b54] text-[#141210]'
                : 'text-[#efe8e0] hover:bg-white/10'
            }`}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Registro</span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePanel('ajustes')}
            aria-expanded={openPanel === 'ajustes'}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
              openPanel === 'ajustes'
                ? 'bg-[#d49b54] text-[#141210]'
                : 'text-[#efe8e0] hover:bg-white/10'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Ajustes</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeAudio({ ...audio, muted: !audio.muted })
            }
            aria-label={audio.muted ? 'Ativar som (M)' : 'Silenciar som (M)'}
            title={audio.muted ? 'Ativar som (M)' : 'Silenciar (M)'}
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2 text-xs transition focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
              audio.muted
                ? 'bg-red-500/20 text-red-200 hover:bg-red-500/30'
                : 'text-[#efe8e0] hover:bg-white/10'
            }`}
          >
            {audio.muted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onStartGuided}
            title="Abrir modo guiado"
            aria-label="Modo guiado"
            className="hidden min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-xs text-[#cfc6bd] transition hover:bg-white/10 hover:text-[#f4efea] sm:inline-flex whitespace-nowrap shrink-0"
          >
            <Compass className="h-4 w-4 text-[#d49b54]" aria-hidden="true" />
            <span className="hidden xl:inline">Guia</span>
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Pausar (P)"
            title="Pausar (P)"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2 text-xs text-[#efe8e0] transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f4efea]"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Recolher controles (H)"
            title="Recolher controles (H)"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg px-2 text-xs text-[#b8afa6] transition hover:bg-white/10 hover:text-[#f4efea] focus-visible:outline-2 focus-visible:outline-[#f4efea]"
          >
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* FEEDBACK LIVE STRIP */}
      {feedback && (
        <div
          className={`pointer-events-none mx-auto mt-2 max-w-md rounded-lg border px-3.5 py-1.5 text-center text-xs shadow ${
            feedback.tone === 'warning'
              ? 'border-amber-400/35 bg-[#241c13]/95 text-amber-100'
              : 'border-white/12 bg-[#141210]/92 text-[#efe8e0]'
          }`}
          role="status"
          aria-live="polite"
        >
          {feedback.message}
        </div>
      )}

      {/* MIDDLE AREA: NON-OCCLUDING SIDE PANELS (DESKTOP) / BOTTOM SHEET (MOBILE) */}
      <div className="relative flex-1 overflow-hidden">
        {openPanel && (
          <section
            aria-label="Painel de controle"
            className={`pointer-events-auto atelier-scroll absolute bottom-2 max-h-[min(56dvh,540px)] w-[calc(100%-4px)] overflow-y-auto rounded-2xl border border-white/14 bg-[#141210]/94 p-4 shadow-2xl md:top-3 md:bottom-auto md:max-h-[calc(100dvh-165px)] md:w-[340px] ${
              openPanel === 'amostras' ? 'left-0' : 'right-0'
            }`}
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <h2 className="text-sm font-semibold text-[#f4efea]">
                {openPanel === 'amostras' && 'Amostras e Mesa A/B'}
                {openPanel === 'parametros' && 'Parâmetros e Espectro'}
                {openPanel === 'registro' && 'Registro e Estado JSON'}
                {openPanel === 'ajustes' && 'Ajustes e Desempenho'}
              </h2>
              <button
                type="button"
                onClick={onClosePanel}
                aria-label="Fechar painel (Esc)"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#b8afa6] hover:bg-white/10 hover:text-[#f4efea]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {openPanel === 'amostras' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-[#1a1714] p-3">
                  <div className="flex items-center justify-between text-xs text-[#b8afa6]">
                    <span>Mesa de comparação A/B</span>
                    <button
                      type="button"
                      onClick={onRunCompare}
                      className="font-medium text-[#d49b54] hover:underline"
                    >
                      Disparar A → B
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-white/10 bg-[#12100e] p-2">
                      <span className="text-[#b8afa6]">Apoio A</span>
                      <div className="mt-0.5 font-medium text-[#f4efea]">
                        {MATERIAL_SPECS[comparison.slotA].nome}
                      </div>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#12100e] p-2">
                      <span className="text-[#b8afa6]">Apoio B</span>
                      <div className="mt-0.5 font-medium text-[#f4efea]">
                        {MATERIAL_SPECS[comparison.slotB].nome}
                      </div>
                    </div>
                  </div>
                </div>

                {MATERIAL_ORDER.map((id) => {
                  const spec = MATERIAL_SPECS[id];
                  const isSel = selectedMaterial === id;
                  return (
                    <div
                      key={id}
                      className={`rounded-xl border p-3 transition ${
                        isSel
                          ? 'border-[#d49b54]/70 bg-[#1e1a15]'
                          : 'border-white/10 bg-[#181512]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectMaterial(id)}
                          className="flex min-h-[36px] items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-[#f4efea]"
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm"
                            style={{ backgroundColor: spec.accentHex }}
                          />
                          <div>
                            <div className="text-sm font-medium text-[#f4efea]">
                              {spec.nome}
                            </div>
                            <div className="text-xs text-[#b8afa6]">
                              {spec.subtitulo}
                            </div>
                          </div>
                        </button>
                        <span className="font-mono-tabular text-xs text-[#d49b54]">
                          {Math.round(spec.modalFrequenciesHz[0] * params.tension)} Hz
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-[#cfc6bd]">
                        {spec.descricaoTatil}
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectMaterial(id);
                            onFocusMaterial(id);
                          }}
                          className="min-h-[34px] rounded-md border border-white/12 px-2.5 text-xs text-[#efe8e0] hover:bg-white/10"
                        >
                          Focar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeComparison({ ...comparison, slotA: id })
                          }
                          className={`min-h-[34px] rounded-md border px-2.5 text-xs ${
                            comparison.slotA === id
                              ? 'border-[#d49b54] bg-[#d49b54]/20 text-[#f4efea]'
                              : 'border-white/12 text-[#cfc6bd] hover:bg-white/10'
                          }`}
                        >
                          Apoio A
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeComparison({ ...comparison, slotB: id })
                          }
                          className={`min-h-[34px] rounded-md border px-2.5 text-xs ${
                            comparison.slotB === id
                              ? 'border-[#d49b54] bg-[#d49b54]/20 text-[#f4efea]'
                              : 'border-white/12 text-[#cfc6bd] hover:bg-white/10'
                          }`}
                        >
                          Apoio B
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {openPanel === 'parametros' && (
              <div className="space-y-4">
                <SpectrumCanvas
                  soundEngine={soundEngine}
                  selectedMaterial={selectedMaterial}
                  tension={params.tension}
                  lastPeakHz={lastPeakHz}
                  muted={audio.muted}
                />

                <div className="space-y-3">
                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <label htmlFor="param-force" className="text-[#efe8e0]">
                        Força do gesto
                      </label>
                      <span className="font-mono-tabular text-[#d49b54]">
                        {params.force.toFixed(2)} N·s (ilustrativo)
                      </span>
                    </div>
                    <input
                      id="param-force"
                      type="range"
                      min={0.15}
                      max={1.0}
                      step={0.01}
                      value={params.force}
                      onChange={(e) =>
                        onChangeParams({
                          ...params,
                          force: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <label htmlFor="param-tension" className="text-[#efe8e0]">
                        Tensão / afinação
                      </label>
                      <span className="font-mono-tabular text-[#d49b54]">
                        {params.tension.toFixed(2)}×
                      </span>
                    </div>
                    <input
                      id="param-tension"
                      type="range"
                      min={0.5}
                      max={1.5}
                      step={0.02}
                      value={params.tension}
                      onChange={(e) =>
                        onChangeParams({
                          ...params,
                          tension: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <label htmlFor="param-damping" className="text-[#efe8e0]">
                        Amortecimento (cauda)
                      </label>
                      <span className="font-mono-tabular text-[#d49b54]">
                        {params.damping.toFixed(2)} s
                      </span>
                    </div>
                    <input
                      id="param-damping"
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.02}
                      value={params.damping}
                      onChange={(e) =>
                        onChangeParams({
                          ...params,
                          damping: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <label htmlFor="param-rough" className="text-[#efe8e0]">
                        Rugosidade de atrito
                      </label>
                      <span className="font-mono-tabular text-[#d49b54]">
                        {params.roughness.toFixed(2)} (ilustrativo)
                      </span>
                    </div>
                    <input
                      id="param-rough"
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.02}
                      value={params.roughness}
                      onChange={(e) =>
                        onChangeParams({
                          ...params,
                          roughness: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <label htmlFor="param-cooldown" className="text-[#efe8e0]">
                        Cooldown de disparo
                      </label>
                      <span className="font-mono-tabular text-[#d49b54]">
                        {params.cooldownMs} ms
                      </span>
                    </div>
                    <input
                      id="param-cooldown"
                      type="range"
                      min={60}
                      max={400}
                      step={10}
                      value={params.cooldownMs}
                      onChange={(e) =>
                        onChangeParams({
                          ...params,
                          cooldownMs: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>
                </div>

                <div className="border-t border-white/10 pt-3">
                  <div className="mb-2 text-xs text-[#b8afa6]">
                    Luz da sala (transição 3,5 s)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.keys(LIGHTING_MOODS) as LightingMood[]).map(
                      (mid) => (
                        <button
                          key={mid}
                          type="button"
                          onClick={() => onChangeMood(mid)}
                          className={`min-h-[38px] rounded-lg border px-2 text-xs transition ${
                            lightingMood === mid
                              ? 'border-[#d49b54] bg-[#d49b54]/20 text-[#f4efea]'
                              : 'border-white/10 text-[#cfc6bd] hover:bg-white/10'
                          }`}
                        >
                          {LIGHTING_MOODS[mid].nome.split(' ')[0]}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onResetParams}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/14 text-xs font-medium text-[#efe8e0] hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restaurar parâmetros iniciais</span>
                </button>
              </div>
            )}

            {openPanel === 'registro' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExportJson}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/14 px-3 text-xs font-medium text-[#f4efea] hover:bg-white/10"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Exportar JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/14 px-3 text-xs font-medium text-[#f4efea] hover:bg-white/10"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importar JSON</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileImport}
                    className="hidden"
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-[#b8afa6]">
                  <span>Histórico recente ({history.length})</span>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmMode('clear')}
                      className="inline-flex items-center gap-1 text-red-300 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Limpar</span>
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <p className="rounded-lg border border-white/10 bg-[#181512] p-3 text-xs text-[#b8afa6]">
                    Nenhuma interação registrada ainda. Clique em uma superfície
                    da bancada ou use o botão Executar gesto.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {history.slice(0, 14).map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between rounded-lg border border-white/8 bg-[#181512] px-2.5 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-[#f4efea]">
                            {MATERIAL_SPECS[item.material].nome}
                          </span>
                          <span className="text-[#b8afa6]">
                            {' '}
                            · {TOOL_SPECS[item.tool].nome} · {item.note}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[#d49b54]">
                          {item.peakHz} Hz
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmMode('reset')}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-red-400/30 bg-red-950/20 text-xs font-medium text-red-200 hover:bg-red-950/35"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reiniciar estado completo</span>
                </button>
              </div>
            )}

            {openPanel === 'ajustes' && (
              <div className="space-y-4">
                <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#181512] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#f4efea]">
                      Áudio espacial / síntese
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAudio({ ...audio, muted: !audio.muted })
                      }
                      className="rounded-md border border-white/15 px-2.5 py-1 text-xs text-[#efe8e0] hover:bg-white/10"
                    >
                      {audio.muted ? 'Desmutar' : 'Silenciar'}
                    </button>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs text-[#cfc6bd]">
                      <label htmlFor="vol-fx">Volume de efeitos</label>
                      <span className="font-mono-tabular">
                        {Math.round(audio.effectsVolume * 100)}%
                      </span>
                    </div>
                    <input
                      id="vol-fx"
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audio.effectsVolume}
                      onChange={(e) =>
                        onChangeAudio({
                          ...audio,
                          effectsVolume: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs text-[#cfc6bd]">
                      <label htmlFor="vol-amb">Volume ambiente</label>
                      <span className="font-mono-tabular">
                        {Math.round(audio.ambientVolume * 100)}%
                      </span>
                    </div>
                    <input
                      id="vol-amb"
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={audio.ambientVolume}
                      onChange={(e) =>
                        onChangeAudio({
                          ...audio,
                          ambientVolume: Number(e.target.value),
                        })
                      }
                      className="atelier-slider"
                    />
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-white/10 bg-[#181512] p-3">
                  <label
                    htmlFor="quality-select"
                    className="block text-xs font-medium text-[#f4efea]"
                  >
                    Qualidade gráfica
                  </label>
                  <select
                    id="quality-select"
                    value={qualitySelection}
                    onChange={(e) =>
                      onChangeQuality(e.target.value as QualitySelection)
                    }
                    className="min-h-[40px] w-full rounded-lg border border-white/15 bg-[#12100e] px-2.5 text-xs text-[#f4efea]"
                  >
                    <option value="auto">
                      Automática (detectado: {gpuInfo.detectedTier})
                    </option>
                    <option value="economico">Econômico</option>
                    <option value="equilibrado">Equilibrado</option>
                    <option value="alto">Alto</option>
                    <option value="cinematografico">Cinematográfico</option>
                  </select>

                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-[#b8afa6] font-mono-tabular">
                    <span>FPS est.: {stats.fps}</span>
                    <span>p95: {stats.p95FrameTimeMs} ms</span>
                    <span>Draw calls: {stats.drawCalls}</span>
                    <span>Escala: {Math.round(stats.resolutionScale * 100)}%</span>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-white/10 bg-[#181512] p-3 text-xs">
                  <div className="font-medium text-[#f4efea]">
                    Acessibilidade e conforto
                  </div>
                  <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 text-[#cfc6bd]">
                    <span>Movimento reduzido</span>
                    <input
                      type="checkbox"
                      checked={accessibility.reducedMotion}
                      onChange={(e) =>
                        onChangeAccessibility({
                          ...accessibility,
                          reducedMotion: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#d49b54]"
                    />
                  </label>
                  <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 text-[#cfc6bd]">
                    <span>Reduzir partículas / anéis</span>
                    <input
                      type="checkbox"
                      checked={accessibility.reducedParticles}
                      onChange={(e) =>
                        onChangeAccessibility({
                          ...accessibility,
                          reducedParticles: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#d49b54]"
                    />
                  </label>
                  <p className="text-[11px] leading-relaxed text-[#b8afa6]">
                    Atalhos: 1–4 trocam ferramenta · Espaço executa na amostra
                    ativa · Esc cancela/fecha · H recolhe HUD · M silencia · P
                    pausa.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#181512] p-3">
                  <button
                    type="button"
                    onClick={() => setShowManifest((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-medium text-[#f4efea]"
                  >
                    <span>Manifesto de assets ({ASSET_MANIFEST.length})</span>
                    <span className="text-[#d49b54]">
                      {showManifest ? 'Ocultar' : 'Ver'}
                    </span>
                  </button>
                  {showManifest && (
                    <ul className="mt-2.5 space-y-2 border-t border-white/10 pt-2 text-[11px] text-[#cfc6bd]">
                      {ASSET_MANIFEST.map((a) => (
                        <li key={a.id} className="leading-snug">
                          <div className="font-medium text-[#f4efea]">
                            {a.nome} ({a.categoria})
                          </div>
                          <div className="font-mono-tabular text-[#b8afa6]">
                            {a.id} · {a.dimensoesMetros.join('×')} m
                          </div>
                          <div className="text-[#b8afa6]">{a.materialPrincipal}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* BOTTOM TOOL & GESTURE BAR */}
      <footer className="pointer-events-auto mx-auto flex w-full max-w-[980px] items-center justify-between gap-2 overflow-x-auto rounded-xl border border-white/12 bg-[#141210]/92 px-2.5 py-2 shadow-lg">
        {/* Tool Selector */}
        <div
          className="flex items-center gap-1 shrink-0"
          role="radiogroup"
          aria-label="Seletor de ferramenta"
        >
          {(Object.keys(TOOL_SPECS) as ToolId[]).map((tid) => {
            const Icon = toolIcons[tid];
            const isActive = activeTool === tid;
            return (
              <button
                key={tid}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onSelectTool(tid)}
                title={`${TOOL_SPECS[tid].nome} (${TOOL_SPECS[tid].atalho}) — ${TOOL_SPECS[tid].descricao}`}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#f4efea] ${
                  isActive
                    ? 'bg-[#d49b54] text-[#141210]'
                    : 'text-[#efe8e0] hover:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{TOOL_SPECS[tid].nome}</span>
              </button>
            );
          })}
        </div>

        {/* Active Material & Accessible Trigger / Cancel */}
        <div className="flex items-center gap-2 border-l border-white/10 pl-2.5 shrink-0">
          <div className="hidden items-center gap-2 text-xs sm:flex">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: activeSpec.accentHex }}
            />
            <span className="font-medium text-[#f4efea] whitespace-nowrap">
              {activeSpec.nome}
            </span>
          </div>

          <button
            type="button"
            onClick={activeTool === 'compare' ? onRunCompare : onTriggerSelected}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#d49b54]/60 bg-[#d49b54]/18 px-3.5 text-xs font-semibold text-[#f4efea] transition hover:bg-[#d49b54]/30 focus-visible:outline-2 focus-visible:outline-[#f4efea] whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#d49b54]" aria-hidden="true" />
            <span>
              {activeTool === 'compare'
                ? 'Comparar A↔B'
                : `${TOOL_SPECS[activeTool].nome} (Espaço)`}
            </span>
          </button>

          {(actionState === 'selected' || actionState === 'manipulating') && (
            <button
              type="button"
              onClick={onCancelAction}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-white/15 px-3 text-xs text-[#cfc6bd] hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              Cancelar (Esc)
            </button>
          )}
        </div>
      </footer>

      {/* PAUSE OVERLAY */}
      {paused && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#12100e]/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#1a1714] p-6 shadow-2xl">
            <h2
              id="pause-title"
              className="font-display text-2xl font-medium text-[#f4efea]"
            >
              Sessão em pausa
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#cfc6bd]">
              A simulação e a síntese sonora estão suspensas. Seu estado atual
              permanece preservado.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#d49b54] px-4 text-sm font-semibold text-[#141210] hover:bg-[#e1ab65]"
              >
                <Play className="h-4 w-4" />
                <span>Retomar laboratório</span>
              </button>
              <button
                type="button"
                onClick={onRestartSession}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-sm text-[#f4efea] hover:bg-white/10"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reiniciar experiência</span>
              </button>
              <button
                type="button"
                onClick={onExitToOpening}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/10 px-4 text-sm text-[#cfc6bd] hover:bg-white/10"
              >
                Sair para abertura
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL ONLY FOR DESTRUCTIVE ACTIONS */}
      {confirmMode && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#1a1714] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-[#f4efea]">
              {confirmMode === 'clear'
                ? 'Limpar histórico de testes?'
                : 'Reiniciar estado completo?'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#cfc6bd]">
              {confirmMode === 'clear'
                ? 'Esta ação remove os registros da sessão atual.'
                : 'Esta ação restaura parâmetros, apoios A/B e limpa o histórico salvo.'}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                className="min-h-[40px] rounded-lg border border-white/14 px-3.5 text-xs text-[#cfc6bd] hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmMode === 'clear') onClearHistory();
                  else onRestartSession();
                  setConfirmMode(null);
                }}
                className="min-h-[40px] rounded-lg bg-red-500/85 px-3.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
