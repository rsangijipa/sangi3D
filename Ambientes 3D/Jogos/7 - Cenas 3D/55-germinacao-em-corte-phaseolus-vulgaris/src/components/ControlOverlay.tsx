import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Eye,
  EyeOff,
  BookOpen,
  Layers,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  Focus,
  X,
} from 'lucide-react';
import {
  CAMERA_VIEWS,
  CameraViewId,
  LIGHTING_PRESETS,
  LightingPresetId,
  QualitySetting,
  SimulationParams,
  STRUCTURES,
  StructureId,
  TIMELINE_MILESTONES,
} from '../types/botany';

interface ControlOverlayProps {
  params: SimulationParams;
  activeView: CameraViewId;
  hoveredStructure: StructureId | null;
  contemplarMode: boolean;
  dockCollapsed: boolean;
  audioEnabled: boolean;
  audioVolume: number;
  onToggleContemplar: () => void;
  onToggleDock: () => void;
  onSelectView: (view: CameraViewId) => void;
  onReset: () => void;
  onOpenScience: () => void;
  onUpdateParams: (next: Partial<SimulationParams>) => void;
  onToggleAudio: () => void;
  onAudioVolumeChange: (v: number) => void;
}

const SPEED_OPTIONS = [0.25, 1, 4, 12];
const TILT_PRESETS = [-90, 0, 90, 180];

export const ControlOverlay: React.FC<ControlOverlayProps> = ({
  params,
  activeView,
  hoveredStructure,
  contemplarMode,
  dockCollapsed,
  audioEnabled,
  audioVolume,
  onToggleContemplar,
  onToggleDock,
  onSelectView,
  onReset,
  onOpenScience,
  onUpdateParams,
  onToggleAudio,
  onAudioVolumeChange,
}) => {
  const [dockTab, setDockTab] = useState<'tropismo' | 'luz'>('tropismo');
  const [structuresOpen, setStructuresOpen] = useState(false);

  const currentMilestone = [...TIMELINE_MILESTONES]
    .reverse()
    .find((m) => params.day >= m.dia - 0.35) ?? TIMELINE_MILESTONES[0];

  const selectedInfo = params.selectedStructure
    ? STRUCTURES[params.selectedStructure]
    : null;

  const hoveredInfo = hoveredStructure ? STRUCTURES[hoveredStructure] : null;
  const structureList = Object.values(STRUCTURES) as (typeof STRUCTURES)[StructureId][];

  if (contemplarMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onToggleContemplar}
            className="pointer-events-auto min-h-[44px] px-4 py-2 rounded-lg border border-stone-600/70 bg-[#141813]/92 text-xs font-medium text-stone-100 hover:bg-[#1f251d] focus-visible:outline-2 focus-visible:outline-amber-400 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            Mostrar painel (H)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* TOP BAR */}
      <header className="pointer-events-auto w-full border-b border-stone-700/60 bg-[#141813]/92 px-3 py-2 sm:px-4">
        <div className="mx-auto max-w-[1440px] flex flex-wrap items-center justify-between gap-2">
          {/* Brand / Subject */}
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="text-sm sm:text-base font-semibold tracking-tight text-stone-50 whitespace-nowrap">
              Germinação em Corte
            </h1>
            <span className="hidden sm:inline text-xs text-stone-400 italic whitespace-nowrap">
              Phaseolus vulgaris
            </span>
          </div>

          {/* Camera Views & Reset */}
          <nav
            aria-label="Vistas da câmera"
            className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5"
          >
            {CAMERA_VIEWS.map((v) => {
              const active = activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelectView(v.id)}
                  title={`${v.descricao} (${v.atalho})`}
                  className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
                      : 'text-stone-300 hover:bg-stone-800/80 hover:text-stone-50 border border-transparent'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onReset}
              title="Voltar ao quadro inicial (Dia 0)"
              className="min-h-[40px] px-2.5 py-1.5 rounded-md text-xs font-medium text-stone-300 hover:bg-stone-800/80 hover:text-stone-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Reiniciar</span>
            </button>
          </nav>

          {/* Utility Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setStructuresOpen((prev) => !prev)}
              aria-expanded={structuresOpen}
              className={`min-h-[40px] px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
                structuresOpen || selectedInfo
                  ? 'bg-stone-800 text-amber-200 border border-stone-600'
                  : 'text-stone-200 hover:bg-stone-800/80 border border-stone-700/70'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Estruturas</span>
            </button>

            <button
              type="button"
              onClick={onOpenScience}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium border border-stone-700/80 bg-stone-800/70 text-stone-100 hover:bg-stone-700/80 inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              <span>O que é real aqui</span>
            </button>

            <button
              type="button"
              onClick={onToggleContemplar}
              title="Modo Contemplar: oculta todo o painel (tecla H)"
              className="min-h-[40px] px-2.5 py-1.5 rounded-md text-xs font-medium text-stone-300 hover:bg-stone-800/80 hover:text-stone-50 inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Contemplar</span>
            </button>
          </div>
        </div>
      </header>

      {/* MIDDLE LAYER: Hover Readout & On-Demand Structure Inspector (never blocks center!) */}
      <div className="relative flex-1 min-h-0">
        {/* Subtle hover label at top-left when pointing at 3D anatomy */}
        {hoveredInfo && !selectedInfo && (
          <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-stone-700/70 bg-[#141813]/90 px-3 py-1.5 text-xs text-stone-100">
            <span className="font-medium">{hoveredInfo.nome}</span>
            <span className="text-stone-400 ml-2">Clique para inspecionar</span>
          </div>
        )}

        {/* Structure Picker List + Active Inspection Card */}
        {(structuresOpen || selectedInfo) && (
          <aside
            aria-label="Inspeção de estruturas anatômicas"
            className="pointer-events-auto absolute top-3 right-3 w-[min(330px,calc(100vw-24px))] max-h-[calc(100%-16px)] overflow-y-auto rounded-lg border border-stone-700/80 bg-[#151914]/94 p-3.5 text-xs text-stone-200 shadow-xl space-y-3"
          >
            {selectedInfo && (
              <div className="space-y-2 pb-2 border-b border-stone-800">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-stone-400">
                      {selectedInfo.nivelEpistemico === 'fonte'
                        ? '● Baseado em fonte'
                        : '◐ Aproximação morfológica'}
                      {' · '}
                      <span className="italic">{selectedInfo.nomeCientifico}</span>
                    </div>
                    <h2 className="text-sm font-semibold text-stone-50 mt-0.5">
                      {selectedInfo.nome}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Fechar inspeção"
                    onClick={() =>
                      onUpdateParams({ selectedStructure: null, isolateSelected: false })
                    }
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded border border-stone-700/70 text-stone-400 hover:text-white hover:bg-stone-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-stone-200 leading-relaxed">{selectedInfo.funcao}</p>
                <p className="text-stone-400 leading-relaxed">{selectedInfo.detalheMecanismo}</p>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateParams({ isolateSelected: !params.isolateSelected })
                    }
                    className={`min-h-[40px] flex-1 px-3 py-1.5 rounded-md font-medium inline-flex items-center justify-center gap-1.5 border focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      params.isolateSelected
                        ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                        : 'bg-stone-800/80 border-stone-700 text-stone-200 hover:bg-stone-700'
                    }`}
                  >
                    <Focus className="w-3.5 h-3.5" />
                    {params.isolateSelected ? 'Mostrar tudo' : 'Isolar estrutura'}
                  </button>
                </div>
              </div>
            )}

            {/* Keyboard-accessible full structure list */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-stone-400">
                <span>Lista de estruturas (teclas 1–8)</span>
                {structuresOpen && (
                  <button
                    type="button"
                    onClick={() => setStructuresOpen(false)}
                    className="text-stone-400 hover:text-stone-200 underline"
                  >
                    Ocultar lista
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-1">
                {structureList.map((st) => {
                  const isSel = params.selectedStructure === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        onUpdateParams({
                          selectedStructure: isSel ? null : st.id,
                          isolateSelected: isSel ? false : params.isolateSelected,
                        })
                      }
                      className={`min-h-[38px] px-2.5 py-1.5 rounded text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        isSel
                          ? 'bg-amber-400/15 text-amber-200 border border-amber-400/40'
                          : 'hover:bg-stone-800/80 text-stone-300 border border-transparent'
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono text-[11px] text-stone-400 mr-1.5">
                          {st.shortcut}.
                        </span>
                        {st.nome}
                      </span>
                      <span className="text-[11px] text-stone-400 shrink-0">
                        {st.nivelEpistemico === 'fonte' ? '●' : '◐'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* Scale Bar & Stage Context (bottom-left above dock) */}
        {!dockCollapsed && (
          <div className="pointer-events-none hidden md:flex absolute bottom-2 left-3 items-center gap-3 rounded-md border border-stone-700/60 bg-[#141813]/88 px-3 py-1.5 text-[11px] text-stone-300">
            <div className="flex items-center gap-1.5">
              <span className="inline-block w-8 h-1 border-x border-b border-amber-300/90" />
              <span className="font-mono tabular-nums text-stone-100">10 mm</span>
              <span className="text-stone-400">· semente ~14 mm ● · recipiente aprox. ◐</span>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM COLLAPSIBLE CONTROL DOCK */}
      <section
        aria-label="Controles de germinação e ambiente"
        className="pointer-events-auto w-full flex flex-col items-center px-2 pb-2 sm:pb-3"
      >
        {/* Collapse / Expand tab handle */}
        <button
          type="button"
          onClick={onToggleDock}
          aria-expanded={!dockCollapsed}
          className="min-h-[36px] px-4 py-1 rounded-t-lg border border-b-0 border-stone-700/80 bg-[#141813]/94 text-xs font-medium text-stone-200 hover:text-white inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-amber-300" />
              <span>Abrir controles · Dia {params.day.toFixed(1)}</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
              <span>Recolher painel</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="w-full max-w-[980px] rounded-xl border border-stone-700/80 bg-[#141813]/94 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xl space-y-2.5">
            {/* ROW 1: Playback, Speed & Timeline with Milestones */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateParams({ playing: !params.playing })}
                  aria-label={params.playing ? 'Pausar linha do tempo' : 'Reproduzir linha do tempo'}
                  className="min-w-[44px] min-h-[40px] px-3 rounded-lg bg-amber-400 text-stone-950 font-semibold text-xs hover:bg-amber-300 inline-flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {params.playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{params.playing ? 'Pausar' : 'Avançar'}</span>
                </button>

                <div className="flex items-center rounded-md border border-stone-700/80 bg-stone-900/70 p-0.5">
                  {SPEED_OPTIONS.map((spd) => {
                    const active = params.speedMultiplier === spd;
                    return (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateParams({ speedMultiplier: spd })}
                        title={spd < 1 ? 'Câmera lenta' : spd > 1 ? 'Tempo acelerado' : 'Velocidade padrão'}
                        className={`min-h-[34px] px-2 rounded text-[11px] font-mono tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          active
                            ? 'bg-stone-700 text-amber-200 font-semibold'
                            : 'text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {spd}×
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrubber & Milestones */}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-stone-100 truncate">
                    {currentMilestone.titulo}
                    {currentMilestone.ciatStage ? (
                      <span className="text-stone-400 font-normal ml-1.5">
                        ({currentMilestone.ciatStage})
                      </span>
                    ) : null}
                  </span>
                  <span className="font-mono tabular-nums text-amber-300 shrink-0 ml-2">
                    Dia {params.day.toFixed(1)} / 12,0
                  </span>
                </div>

                <input
                  type="range"
                  aria-label="Linha do tempo da germinação em dias"
                  min={0}
                  max={12}
                  step={0.05}
                  value={params.day}
                  onChange={(e) =>
                    onUpdateParams({ day: parseFloat(e.target.value), playing: false })
                  }
                  className="sci-range w-full"
                />

                <div className="flex items-center justify-between gap-1 overflow-x-auto">
                  {TIMELINE_MILESTONES.map((m) => {
                    const passed = params.day >= m.dia - 0.15;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateParams({ day: m.dia, playing: false })}
                        className={`min-h-[28px] px-1.5 py-0.5 rounded text-[11px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          passed ? 'text-amber-200 hover:bg-stone-800' : 'text-stone-400 hover:bg-stone-800'
                        }`}
                      >
                        {m.titulo}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ROW 2: Tabbed Vessel Rotation / Illustrative Variables / Lighting & Quality */}
            <div className="border-t border-stone-800 pt-2 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-md bg-stone-900/70 p-0.5 border border-stone-800">
                  <button
                    type="button"
                    onClick={() => setDockTab('tropismo')}
                    className={`min-h-[34px] px-3 rounded text-xs font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      dockTab === 'tropismo'
                        ? 'bg-stone-700 text-stone-50'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    Girar recipiente e fatores ilustrativos
                  </button>
                  <button
                    type="button"
                    onClick={() => setDockTab('luz')}
                    className={`min-h-[34px] px-3 rounded text-xs font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      dockTab === 'luz'
                        ? 'bg-stone-700 text-stone-50'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    Luz, qualidade e acessibilidade
                  </button>
                </div>

                {/* Audio toggle (off by default) */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleAudio}
                    aria-pressed={audioEnabled}
                    className="min-h-[34px] px-2.5 rounded border border-stone-700/80 text-xs text-stone-300 hover:bg-stone-800 inline-flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
                  >
                    {audioEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-stone-400" />
                    )}
                    <span>{audioEnabled ? 'Som ativo' : 'Som desligado'}</span>
                  </button>
                  {audioEnabled && (
                    <input
                      type="range"
                      aria-label="Volume do áudio"
                      min={0}
                      max={1}
                      step={0.05}
                      value={audioVolume}
                      onChange={(e) => onAudioVolumeChange(parseFloat(e.target.value))}
                      className="sci-range w-20"
                    />
                  )}
                </div>
              </div>

              {dockTab === 'tropismo' ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {/* Vessel Tilt for Gravitropism */}
                  <div className="rounded-lg border border-stone-800 bg-stone-900/50 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-stone-200">
                        Inclinação do recipiente
                      </span>
                      <span className="font-mono tabular-nums text-amber-300">
                        {params.vesselTiltDeg}°
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Ângulo de rotação do recipiente"
                      min={-135}
                      max={135}
                      step={5}
                      value={params.vesselTiltDeg}
                      onChange={(e) =>
                        onUpdateParams({ vesselTiltDeg: parseInt(e.target.value, 10) })
                      }
                      className="sci-range w-full"
                    />
                    <div className="flex items-center gap-1">
                      {TILT_PRESETS.map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => onUpdateParams({ vesselTiltDeg: deg })}
                          className={`min-h-[30px] flex-1 rounded font-mono text-[11px] border focus-visible:outline-2 focus-visible:outline-amber-400 ${
                            params.vesselTiltDeg === deg
                              ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                              : 'border-stone-700/60 text-stone-300 hover:bg-stone-800'
                          }`}
                        >
                          {deg > 0 ? `+${deg}°` : `${deg}°`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Illustrative Moisture */}
                  <div className="rounded-lg border border-stone-800 bg-stone-900/50 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-stone-200">
                        Água <span className="text-stone-400 font-normal">(ilustrativa ◐)</span>
                      </span>
                      <span className="font-mono tabular-nums text-stone-200">
                        {Math.round(params.moisture * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Umidade ilustrativa do solo"
                      min={0}
                      max={1}
                      step={0.02}
                      value={params.moisture}
                      onChange={(e) =>
                        onUpdateParams({ moisture: parseFloat(e.target.value) })
                      }
                      className="sci-range w-full"
                    />
                    <p className="text-[11px] text-stone-400 leading-tight">
                      Escurece grãos do substrato e modula o ritmo ilustrativo (não é modelo de cultivo).
                    </p>
                  </div>

                  {/* Illustrative Light */}
                  <div className="rounded-lg border border-stone-800 bg-stone-900/50 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-stone-200">
                        Luz da janela <span className="text-stone-400 font-normal">(ilustrativa ◐)</span>
                      </span>
                      <span className="font-mono tabular-nums text-stone-200">
                        {Math.round(params.lightIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Intensidade ilustrativa da luz"
                      min={0}
                      max={1}
                      step={0.02}
                      value={params.lightIntensity}
                      onChange={(e) =>
                        onUpdateParams({ lightIntensity: parseFloat(e.target.value) })
                      }
                      className="sci-range w-full"
                    />
                    <p className="text-[11px] text-stone-400 leading-tight">
                      Orienta o fototropismo caulinar e a abertura/esverdeamento ilustrativo.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {/* Lighting Presets */}
                  <div className="rounded-lg border border-stone-800 bg-stone-900/50 p-2.5 space-y-1.5">
                    <div className="font-medium text-stone-200">Preset de iluminação</div>
                    <div className="grid grid-cols-2 gap-1">
                      {LIGHTING_PRESETS.map((lp) => (
                        <button
                          key={lp.id}
                          type="button"
                          onClick={() =>
                            onUpdateParams({ lightingPreset: lp.id as LightingPresetId })
                          }
                          className={`min-h-[34px] px-2 rounded text-[11px] font-medium border whitespace-nowrap truncate focus-visible:outline-2 focus-visible:outline-amber-400 ${
                            params.lightingPreset === lp.id
                              ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                              : 'border-stone-700/60 text-stone-300 hover:bg-stone-800'
                          }`}
                        >
                          {lp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quality Tier */}
                  <div className="rounded-lg border border-stone-800 bg-stone-900/50 p-2.5 space-y-1.5">
                    <div className="font-medium text-stone-200">Qualidade gráfica</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'baixa', label: 'Baixa' },
                          { id: 'media', label: 'Média' },
                          { id: 'alta', label: 'Alta' },
                        ] as { id: QualitySetting; label: string }[]
                      ).map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onUpdateParams({ quality: q.id })}
                          className={`min-h-[34px] px-1.5 rounded text-[11px] font-medium border focus-visible:outline-2 focus-visible:outline-amber-400 ${
                            params.quality === q.id
                              ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                              : 'border-stone-700/60 text-stone-300 hover:bg-stone-800'
                          }`}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reduced Motion */}
                  <div className="rounded-lg border border-stone-800 bg-stone-900/50 p-2.5 flex flex-col justify-between gap-2">
                    <div className="font-medium text-stone-200">Conforto e movimento</div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={params.reducedMotion}
                      onClick={() =>
                        onUpdateParams({ reducedMotion: !params.reducedMotion })
                      }
                      className={`min-h-[38px] px-3 rounded border text-left flex items-center justify-between focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        params.reducedMotion
                          ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                          : 'border-stone-700/70 text-stone-300 hover:bg-stone-800'
                      }`}
                    >
                      <span>Reduzir movimento</span>
                      <span className="font-mono text-[11px]">
                        {params.reducedMotion ? 'Ativo' : 'Desligado'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
