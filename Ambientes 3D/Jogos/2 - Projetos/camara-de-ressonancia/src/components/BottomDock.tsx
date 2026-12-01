import React from 'react';
import {
  ChevronDown,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Undo2,
  Waves,
} from 'lucide-react';
import {
  MATERIAL_SPECS,
  type AcousticReadout,
  type CameraPreset,
  type InstrumentMode,
  type MaterialId,
} from '../types/resonance';

interface BottomDockProps {
  mode: InstrumentMode;
  material: MaterialId;
  onMaterialChange: (m: MaterialId) => void;
  playing: boolean;
  onTogglePlaying: () => void;
  frequency: number;
  onFrequencyChange: (f: number) => void;
  tension: number;
  onTensionChange: (t: number) => void;
  damping: number;
  onDampingChange: (d: number) => void;
  modeN: number;
  modeM: number;
  onModePairChange: (n: number, m: number) => void;
  chladniShape: 'square' | 'circle';
  onChladniShapeChange: (s: 'square' | 'circle') => void;
  bridgePosition: number;
  onBridgePositionChange: (b: number) => void;
  onPrimaryExcite: () => void;
  onScatterParticles: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onReset: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onOpenSculptureDrawer: () => void;
  onCollapseHud: () => void;
  readout: AcousticReadout;
}

const MATERIAL_ORDER: MaterialId[] = ['brass', 'steel', 'copper', 'parchment', 'spruce', 'crystal'];

const CHLADNI_MODES: { n: number; m: number; freqHint: number }[] = [
  { n: 2, m: 3, freqHint: 182 },
  { n: 3, m: 4, freqHint: 350 },
  { n: 3, m: 5, freqHint: 476 },
  { n: 4, m: 6, freqHint: 728 },
  { n: 5, m: 7, freqHint: 960 },
];

const CAMERA_VIEWS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Geral' },
  { id: 'grazing', label: 'Rasante' },
  { id: 'zenith', label: 'Zenital' },
  { id: 'detail', label: 'Detalhe' },
];

export const BottomDock: React.FC<BottomDockProps> = ({
  mode,
  material,
  onMaterialChange,
  playing,
  onTogglePlaying,
  frequency,
  onFrequencyChange,
  tension,
  onTensionChange,
  damping,
  onDampingChange,
  modeN,
  modeM,
  onModePairChange,
  chladniShape,
  onChladniShapeChange,
  bridgePosition,
  onBridgePositionChange,
  onPrimaryExcite,
  onScatterParticles,
  onUndo,
  canUndo,
  onReset,
  onCameraPreset,
  onOpenSculptureDrawer,
  onCollapseHud,
  readout,
}) => {
  const resonancePct = Math.round(readout.resonantMatch * 100);

  return (
    <section
      aria-label="Controles acústicos do estúdio"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(1060px,96vw)] pointer-events-auto"
    >
      {/* Subtle collapse handle attached to top edge of dock */}
      <div className="flex justify-center mb-1">
        <button
          type="button"
          onClick={onCollapseHud}
          title="Recolher controles (Tecla H)"
          className="px-3 py-0.5 rounded-t-lg bg-[#0e1014]/88 border border-b-0 border-white/10 text-[11px] text-[#a5a096] hover:text-[#f2eee7] flex items-center gap-1 transition-colors"
        >
          <ChevronDown className="w-3 h-3" />
          <span>Recolher</span>
        </button>
      </div>

      <div className="rounded-xl bg-[#0e1014]/90 border border-white/10 shadow-2xl px-3.5 py-2.5 flex flex-col gap-2">
        {/* Row 1: Primary Excitation, Frequency, Mode/Bridge, Readout */}
        <div className="flex items-center gap-3 overflow-x-auto studio-scroll pb-0.5">
          {/* Play / Pause continuous wave */}
          <button
            type="button"
            onClick={onTogglePlaying}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
              playing
                ? 'bg-[#e3a857] text-[#111215]'
                : 'bg-white/10 text-[#edeae4] hover:bg-white/16'
            }`}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Pausar' : 'Excitar'}</span>
          </button>

          {/* Direct impulse / scatter */}
          <button
            type="button"
            onClick={mode === 'chladni' || mode === 'membrane' ? onScatterParticles : onPrimaryExcite}
            className="px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium bg-white/8 hover:bg-white/14 text-[#e5e1d8] flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap"
          >
            {mode === 'chladni' || mode === 'membrane' ? (
              <>
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Espalhar Grãos</span>
              </>
            ) : (
              <>
                <Waves className="w-3.5 h-3.5 text-amber-400" />
                <span>Tocar Tudo</span>
              </>
            )}
          </button>

          {/* Frequency slider */}
          <div className="flex items-center gap-2 min-w-[200px] flex-1">
            <label htmlFor="freq-slider" className="text-[11px] text-[#9f9a90] whitespace-nowrap">
              Freq.
            </label>
            <input
              id="freq-slider"
              type="range"
              min={45}
              max={1100}
              step={1}
              value={frequency}
              onChange={(e) => onFrequencyChange(Number(e.target.value))}
              className="studio-slider flex-1 min-w-[90px]"
            />
            <span className="font-mono-tabular text-xs text-[#f2eee7] w-[62px] text-right shrink-0">
              {frequency} Hz
            </span>
          </div>

          {/* Mode-specific secondary control */}
          {(mode === 'chladni' || mode === 'membrane') && (
            <div className="flex items-center gap-1.5 shrink-0">
              {mode === 'chladni' && (
                <div className="flex items-center bg-white/6 rounded-lg p-0.5 mr-1">
                  <button
                    type="button"
                    onClick={() => onChladniShapeChange('square')}
                    className={`px-2 py-1 text-[11px] rounded-md transition-colors ${
                      chladniShape === 'square' ? 'bg-white/16 text-[#f2eee7]' : 'text-[#9e998e]'
                    }`}
                  >
                    Quadrada
                  </button>
                  <button
                    type="button"
                    onClick={() => onChladniShapeChange('circle')}
                    className={`px-2 py-1 text-[11px] rounded-md transition-colors ${
                      chladniShape === 'circle' ? 'bg-white/16 text-[#f2eee7]' : 'text-[#9e998e]'
                    }`}
                  >
                    Circular
                  </button>
                </div>
              )}
              {CHLADNI_MODES.map((m) => {
                const isSel = modeN === m.n && modeM === m.m;
                return (
                  <button
                    key={`${m.n}-${m.m}`}
                    type="button"
                    onClick={() => {
                      onModePairChange(m.n, m.m);
                      onFrequencyChange(m.freqHint);
                    }}
                    className={`px-2 py-1 min-h-[30px] rounded-md text-[11px] font-mono-tabular transition-colors shrink-0 ${
                      isSel
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                        : 'bg-white/6 text-[#b3aea4] hover:text-[#f2eee7]'
                    }`}
                  >
                    ({m.n},{m.m})
                  </button>
                );
              })}
            </div>
          )}

          {mode === 'strings' && (
            <div className="flex items-center gap-2 min-w-[170px] shrink-0">
              <label htmlFor="bridge-slider" className="text-[11px] text-[#9f9a90] whitespace-nowrap">
                Cavalete
              </label>
              <input
                id="bridge-slider"
                type="range"
                min={0.38}
                max={0.92}
                step={0.01}
                value={bridgePosition}
                onChange={(e) => onBridgePositionChange(Number(e.target.value))}
                className="studio-slider w-24"
              />
              <span className="font-mono-tabular text-[11px] text-[#d5d0c7] w-10 text-right">
                {Math.round(bridgePosition * 100)}%
              </span>
            </div>
          )}

          {mode === 'sculpture' && (
            <button
              type="button"
              onClick={onOpenSculptureDrawer}
              className="px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium bg-amber-500/18 text-amber-200 border border-amber-400/30 hover:bg-amber-500/28 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Editar Escultura</span>
            </button>
          )}

          {/* Clean unboxed tabular acoustic readout */}
          <div className="hidden lg:flex items-center gap-2 text-[11px] text-[#a6a197] shrink-0 pl-2 border-l border-white/10">
            <span className="font-mono-tabular text-[#e3a857]">{resonancePct}%</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{readout.nearestModeLabel}</span>
          </div>
        </div>

        {/* Row 2: Material Swatches, Tension, Damping, Undo/Reset, Camera Presets */}
        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/8 overflow-x-auto studio-scroll">
          {/* Material finish swatches */}
          <div className="flex items-center gap-1.5 shrink-0" role="radiogroup" aria-label="Material acústico">
            <span className="text-[11px] text-[#948f85] mr-1 hidden sm:inline">Material</span>
            {MATERIAL_ORDER.map((id) => {
              const spec = MATERIAL_SPECS[id];
              const active = material === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onMaterialChange(id)}
                  title={`${spec.label} — ${spec.shortDesc}`}
                  className={`flex items-center gap-1.5 px-2 py-1 min-h-[30px] rounded-md text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white/14 text-[#f4f0e8] border border-white/25'
                      : 'text-[#a39e94] hover:text-[#edeae4] hover:bg-white/6 border border-transparent'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                    style={{ backgroundColor: spec.swatchHex }}
                  />
                  <span className="hidden md:inline">{spec.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Physical Tension & Damping */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <label htmlFor="tension-slider" className="text-[11px] text-[#948f85] whitespace-nowrap">
                Tensão
              </label>
              <input
                id="tension-slider"
                type="range"
                min={0.15}
                max={1.0}
                step={0.01}
                value={tension}
                onChange={(e) => onTensionChange(Number(e.target.value))}
                className="studio-slider w-16 sm:w-20"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="damping-slider" className="text-[11px] text-[#948f85] whitespace-nowrap">
                Amort.
              </label>
              <input
                id="damping-slider"
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={damping}
                onChange={(e) => onDampingChange(Number(e.target.value))}
                className="studio-slider w-16 sm:w-20"
              />
            </div>
          </div>

          {/* Undo / Reset + Camera Viewpoints */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Desfazer última alteração"
              className="p-1.5 min-w-[30px] min-h-[30px] rounded-md text-[#b6b1a7] hover:text-[#f2eee7] hover:bg-white/8 disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onReset}
              title="Reiniciar laboratório"
              className="p-1.5 min-w-[30px] min-h-[30px] rounded-md text-[#b6b1a7] hover:text-[#f2eee7] hover:bg-white/8 transition-colors mr-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="hidden sm:flex items-center gap-0.5 pl-2 border-l border-white/10">
              {CAMERA_VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onCameraPreset(v.id)}
                  className="px-2 py-1 min-h-[30px] rounded-md text-[11px] text-[#a5a096] hover:text-[#f2eee7] hover:bg-white/8 transition-colors whitespace-nowrap"
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
