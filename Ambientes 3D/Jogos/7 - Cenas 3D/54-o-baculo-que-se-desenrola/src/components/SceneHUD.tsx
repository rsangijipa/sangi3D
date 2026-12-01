import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Focus,
  Layers,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SCALE_NOTE, STRUCTURE_ORDER, STRUCTURES } from '../data/anatomy';
import type {
  CameraViewId,
  LightingPresetId,
  MoistureStateId,
  QualityPresetId,
  ResolvedQualityTier,
  StructureId,
} from '../types/botany';

interface SceneHUDProps {
  contemplateMode: boolean;
  onToggleContemplate: () => void;
  dockExpanded: boolean;
  onToggleDock: () => void;
  activeView: CameraViewId;
  onSelectView: (view: CameraViewId) => void;
  onReset: () => void;
  development: number;
  onDevelopmentChange: (val: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  slowMotion: boolean;
  onToggleSlowMotion: () => void;
  activeMoisture: MoistureStateId;
  onSelectMoisture: (m: MoistureStateId) => void;
  activeLight: LightingPresetId;
  onSelectLight: (l: LightingPresetId) => void;
  selectedStructure: StructureId | null;
  hoveredStructure: StructureId | null;
  isolatedStructure: StructureId | null;
  onSelectStructure: (id: StructureId | null) => void;
  onToggleIsolate: (id: StructureId) => void;
  onFocusStructure: (id: StructureId) => void;
  qualityPreset: QualityPresetId;
  resolvedQuality: ResolvedQualityTier;
  onSelectQuality: (q: QualityPresetId) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  soundVolume: number;
  onSoundVolumeChange: (v: number) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  onOpenScientific: () => void;
}

const VIEW_ITEMS: { id: CameraViewId; label: string }[] = [
  { id: 'barranco', label: 'Barranco' },
  { id: 'fronde', label: 'Fronde' },
  { id: 'macro', label: 'Macro' },
  { id: 'verso', label: 'Verso' },
];

const MOISTURE_ITEMS: { id: MoistureStateId; label: string }[] = [
  { id: 'seco', label: 'Seco' },
  { id: 'umido', label: 'Úmido' },
  { id: 'apos_chuva', label: 'Após chuva' },
];

const LIGHT_ITEMS: { id: LightingPresetId; label: string }[] = [
  { id: 'manha', label: 'Manhã' },
  { id: 'estudio', label: 'Estúdio' },
  { id: 'contraluz', label: 'Contraluz' },
  { id: 'rasante', label: 'Rasante' },
];

const QUALITY_LABELS: Record<ResolvedQualityTier, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
};

export const SceneHUD: React.FC<SceneHUDProps> = ({
  contemplateMode,
  onToggleContemplate,
  dockExpanded,
  onToggleDock,
  activeView,
  onSelectView,
  onReset,
  development,
  onDevelopmentChange,
  isPlaying,
  onTogglePlay,
  slowMotion,
  onToggleSlowMotion,
  activeMoisture,
  onSelectMoisture,
  activeLight,
  onSelectLight,
  selectedStructure,
  hoveredStructure,
  isolatedStructure,
  onSelectStructure,
  onToggleIsolate,
  onFocusStructure,
  qualityPreset,
  resolvedQuality,
  onSelectQuality,
  soundEnabled,
  onToggleSound,
  soundVolume,
  onSoundVolumeChange,
  reducedMotion,
  onToggleReducedMotion,
  onOpenScientific,
}) => {
  const [openDrawer, setOpenDrawer] = useState<'none' | 'estruturas' | 'ajustes'>('none');

  if (contemplateMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-end p-4">
        <button
          type="button"
          onClick={onToggleContemplate}
          className="pointer-events-auto min-h-[44px] px-4 rounded-lg bg-[#111712]/90 border border-white/15 text-[#eef2ec] text-xs font-medium flex items-center gap-2 hover:bg-[#19221b] transition-colors"
          aria-label="Mostrar controles (tecla H)"
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
          <span>Mostrar controles (H)</span>
        </button>
      </div>
    );
  }

  const activeStructureInfo = selectedStructure ? STRUCTURES[selectedStructure] : null;
  const hoverLabel = hoveredStructure ? STRUCTURES[hoveredStructure].name : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar */}
      <header className="flex items-start justify-between gap-2 sm:gap-3 w-full">
        <div className="pointer-events-auto min-w-0 flex-1 max-w-md rounded-xl bg-[#101611]/90 border border-white/12 px-3 py-2 sm:px-3.5 sm:py-2.5">
          <h1 className="font-display text-sm sm:text-lg font-semibold text-[#f3f6ef] leading-tight truncate">
            O Báculo que se Desenrola
          </h1>
          <p className="text-[11px] sm:text-xs text-[#b5c2b2] mt-0.5 truncate">
            Samambaia genérica · vernação circinada · {SCALE_NOTE.split('(')[0].trim()}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenScientific}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-lg bg-[#101611]/90 border border-white/14 text-xs font-medium text-[#e9efe7] hover:bg-[#1a231c] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            aria-label="O que é real aqui"
          >
            <BookOpen className="w-4 h-4 text-[#a3cf7a] shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">O que é real aqui</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenDrawer(openDrawer === 'estruturas' ? 'none' : 'estruturas')}
            className={`min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
              openDrawer === 'estruturas'
                ? 'bg-[#2a3b2c] border-[#9bc972]/60 text-white'
                : 'bg-[#101611]/90 border-white/14 text-[#e9efe7] hover:bg-[#1a231c]'
            }`}
            aria-expanded={openDrawer === 'estruturas'}
            aria-label="Lista de estruturas anatômicas"
          >
            <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Estruturas</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenDrawer(openDrawer === 'ajustes' ? 'none' : 'ajustes')}
            className={`min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
              openDrawer === 'ajustes'
                ? 'bg-[#2a3b2c] border-[#9bc972]/60 text-white'
                : 'bg-[#101611]/90 border-white/14 text-[#e9efe7] hover:bg-[#1a231c]'
            }`}
            aria-expanded={openDrawer === 'ajustes'}
            aria-label="Ajustes de qualidade, áudio e acessibilidade"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Ajustes</span>
          </button>

          <button
            type="button"
            onClick={onToggleContemplate}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-lg bg-[#101611]/90 border border-white/14 text-xs font-medium text-[#e9efe7] hover:bg-[#1a231c] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            aria-label="Modo contemplar (esconder painel, tecla H)"
            title="Modo Contemplar (H)"
          >
            <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">Contemplar</span>
          </button>
        </div>
      </header>

      {/* Subtle hover status line (no pulsing dots) */}
      <div className="pointer-events-none flex justify-center my-1" aria-live="polite">
        {hoverLabel && !activeStructureInfo && (
          <div className="rounded-lg bg-[#101611]/88 border border-white/14 px-3 py-1 text-xs text-[#e5eee2]">
            Toque para inspecionar: <strong>{hoverLabel}</strong>
          </div>
        )}
      </div>

      {/* On-demand Drawer (Estruturas or Ajustes) + Selected Structure Card */}
      <div className="flex flex-col items-center gap-2 w-full">
        {/* Selected Structure Inspector Card */}
        {activeStructureInfo && (
          <div className="pointer-events-auto w-full max-w-xl rounded-xl bg-[#111812]/94 border border-[#9ac873]/35 p-3.5 text-sm shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#a9d482]">
                  <span>{activeStructureInfo.basis}</span>
                  <span>{activeStructureInfo.subtitle}</span>
                </div>
                <h2 className="font-display text-base font-semibold text-[#f3f6ef] mt-0.5">
                  {activeStructureInfo.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isolatedStructure) onToggleIsolate(activeStructureInfo.id);
                  onSelectStructure(null);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-[#dce5d9]"
                aria-label="Fechar ficha da estrutura"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-[#d6e0d3] mt-1.5 leading-relaxed">
              {activeStructureInfo.role}
            </p>
            <p className="text-xs text-[#a9b7a6] mt-1 leading-relaxed">
              {activeStructureInfo.observation}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => onToggleIsolate(activeStructureInfo.id)}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium border transition-colors ${
                  isolatedStructure === activeStructureInfo.id
                    ? 'bg-[#8ec164] text-[#0d120e] border-transparent'
                    : 'bg-white/5 text-[#eef2ec] border-white/15 hover:bg-white/10'
                }`}
              >
                {isolatedStructure === activeStructureInfo.id ? 'Mostrar tudo' : 'Isolar estrutura'}
              </button>
              <button
                type="button"
                onClick={() => onFocusStructure(activeStructureInfo.id)}
                className="min-h-[44px] px-3.5 rounded-lg text-xs font-medium bg-white/5 text-[#eef2ec] border border-white/15 hover:bg-white/10 transition-colors flex items-center gap-1.5"
              >
                <Focus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Aproximar</span>
              </button>
            </div>
          </div>
        )}

        {/* Keyboard-accessible Structures Drawer */}
        {openDrawer === 'estruturas' && (
          <div
            className="pointer-events-auto w-full max-w-2xl rounded-xl bg-[#111812]/95 border border-white/15 p-3.5 shadow-xl"
            role="region"
            aria-label="Estruturas anatômicas"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#cad6c6]">
                Selecionar estrutura anatômica (toque no modelo 3D ou escolha abaixo)
              </span>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10"
                aria-label="Fechar lista de estruturas"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {STRUCTURE_ORDER.map((id) => {
                const st = STRUCTURES[id];
                const isSel = selectedStructure === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onSelectStructure(id);
                      onFocusStructure(id);
                    }}
                    className={`min-h-[44px] px-3 py-1.5 rounded-lg text-left text-xs border transition-colors ${
                      isSel
                        ? 'bg-[#8ec164]/20 border-[#9bc972] text-white'
                        : 'bg-white/5 border-white/10 text-[#dce5d9] hover:bg-white/10'
                    }`}
                  >
                    <div className="font-medium truncate">{st.name}</div>
                    <div className="text-[11px] text-[#9fb09c] truncate">{st.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Settings / Quality / Sound / Accessibility Drawer */}
        {openDrawer === 'ajustes' && (
          <div
            className="pointer-events-auto w-full max-w-xl rounded-xl bg-[#111812]/95 border border-white/15 p-4 shadow-xl space-y-3.5"
            role="region"
            aria-label="Ajustes de renderização, som e acessibilidade"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#f2f6ee]">Ajustes da cena</span>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-white/10"
                aria-label="Fechar ajustes"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <div className="text-xs text-[#b8c6b5] mb-1.5">
                Qualidade gráfica (ativa: {QUALITY_LABELS[resolvedQuality]})
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Automática' },
                    { id: 'baixa', label: 'Baixa' },
                    { id: 'media', label: 'Média' },
                    { id: 'alta', label: 'Alta' },
                  ] as { id: QualityPresetId; label: string }[]
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onSelectQuality(q.id)}
                    className={`min-h-[44px] rounded-lg text-xs font-medium border transition-colors ${
                      qualityPreset === q.id
                        ? 'bg-[#8ec164] text-[#0d120e] border-transparent'
                        : 'bg-white/5 text-[#e4ece1] border-white/12 hover:bg-white/10'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleSound}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium border flex items-center gap-2 transition-colors ${
                    soundEnabled
                      ? 'bg-[#2a3b2c] border-[#9bc972]/60 text-white'
                      : 'bg-white/5 border-white/14 text-[#dce5d9] hover:bg-white/10'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#a3cf7a]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{soundEnabled ? 'Som ligado' : 'Som desligado'}</span>
                </button>
                {soundEnabled && (
                  <label className="flex items-center gap-2 text-xs text-[#c5d1c2]">
                    <span>Vol.</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={soundVolume}
                      onChange={(e) => onSoundVolumeChange(Number(e.target.value))}
                      className="botanical-range w-24 h-11"
                      aria-label="Volume do áudio ambiental"
                    />
                  </label>
                )}
              </div>

              <button
                type="button"
                onClick={onToggleReducedMotion}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium border transition-colors ${
                  reducedMotion
                    ? 'bg-[#8ec164] text-[#0d120e] border-transparent'
                    : 'bg-white/5 text-[#dce5d9] border-white/14 hover:bg-white/10'
                }`}
              >
                {reducedMotion ? 'Movimento reduzido: Sim' : 'Reduzir movimento'}
              </button>
            </div>

            <p className="text-[11px] text-[#97a794] border-t border-white/10 pt-2">
              Teclado: Setas ou WASD orbitam · + / − aproximam · 1 a 4 vistas · Espaço reproduz · H contempla · R reinicia.
            </p>
          </div>
        )}

        {/* Collapsible Bottom Control Dock */}
        <div className="pointer-events-auto w-full max-w-[920px] flex flex-col items-center">
          <button
            type="button"
            onClick={onToggleDock}
            className="min-h-[44px] px-4 rounded-t-xl bg-[#101611]/92 border border-b-0 border-white/14 text-xs font-medium text-[#e4ece1] hover:bg-[#19221b] transition-colors flex items-center gap-1.5"
            aria-expanded={dockExpanded}
          >
            {dockExpanded ? (
              <>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
                <span>Recolher controles</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
                <span>Abrir controles</span>
              </>
            )}
          </button>

          {dockExpanded && (
            <div className="w-full rounded-xl bg-[#101611]/94 border border-white/15 px-3.5 py-3 shadow-2xl space-y-2.5">
              {/* Row 1: Camera Views + Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Vistas da câmera">
                  {VIEW_ITEMS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectView(v.id)}
                      className={`min-h-[44px] px-3.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        activeView === v.id
                          ? 'bg-[#8ec164] text-[#0d120e] border-transparent'
                          : 'bg-white/5 text-[#e5eee2] border-white/12 hover:bg-white/10'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onReset}
                  className="min-h-[44px] px-3.5 rounded-lg text-xs font-medium bg-white/5 text-[#e5eee2] border border-white/12 hover:bg-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reiniciar</span>
                </button>
              </div>

              {/* Row 2: Continuous Development Scrubber + Play/Pause + Slow Motion */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-[#253526] border border-[#9bc972]/45 text-xs font-medium text-white hover:bg-[#2f4431] transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  aria-label={isPlaying ? 'Pausar desenrolamento' : 'Reproduzir desenrolamento'}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Desenrolar</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleSlowMotion}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    slowMotion
                      ? 'bg-[#8ec164] text-[#0d120e] border-transparent'
                      : 'bg-white/5 text-[#dce5d9] border-white/12 hover:bg-white/10'
                  }`}
                  aria-pressed={slowMotion}
                >
                  Câmera lenta
                </button>

                <div className="flex-1 min-w-[200px] flex flex-col">
                  <div className="flex items-center justify-between text-[11px] text-[#c7d3c4]">
                    <label htmlFor="dev-slider" className="font-medium">
                      Desenvolvimento (reversível apenas para visualização)
                    </label>
                    <span className="font-mono-tabular text-[#a5d678]">
                      {Math.round(development * 100)}%
                    </span>
                  </div>
                  <input
                    id="dev-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.005}
                    value={development}
                    onChange={(e) => onDevelopmentChange(Number(e.target.value))}
                    className="botanical-range w-full h-11"
                  />
                </div>
              </div>

              {/* Row 3: Moisture & Lighting Presets */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Estado de umidade">
                  <span className="text-[11px] text-[#9fb09c] mr-1">Umidade:</span>
                  {MOISTURE_ITEMS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMoisture(m.id)}
                      className={`min-h-[44px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        activeMoisture === m.id
                          ? 'bg-[#364d3e] border-[#95c9a4] text-white'
                          : 'bg-white/5 border-white/12 text-[#dce5d9] hover:bg-white/10'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Predefinições de luz">
                  <span className="text-[11px] text-[#9fb09c] mr-1">Luz:</span>
                  {LIGHT_ITEMS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onSelectLight(l.id)}
                      className={`min-h-[44px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        activeLight === l.id
                          ? 'bg-[#463f2a] border-[#e4c37b] text-white'
                          : 'bg-white/5 border-white/12 text-[#dce5d9] hover:bg-white/10'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
