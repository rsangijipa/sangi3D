import {
  Camera,
  CloudRain,
  Compass,
  Flame,
  Lamp,
  LampCeiling,
  LampDesk,
  LampFloor,
  LampWallUp,
  Moon,
  Power,
  Sparkles,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import {
  ATMOSPHERE_PRESETS,
  CAMERA_VIEWPOINTS,
  LIGHT_COLORS,
  type AtmosphereId,
  type LampId,
  type LampState,
  type ViewpointId,
} from '../scene/types';

interface BottomDockProps {
  lamps: Record<LampId, LampState>;
  selectedLampId: LampId | null;
  atmosphere: AtmosphereId;
  activeViewpoint: ViewpointId | null;
  contemplativeMode: boolean;
  onSelectLamp: (id: LampId | null) => void;
  onToggleLamp: (id: LampId) => void;
  onIntensityChange: (id: LampId, value: number) => void;
  onIntensityCommit: () => void;
  onColorChange: (id: LampId, hex: string) => void;
  onFocusLamp: (id: LampId) => void;
  onSelectAtmosphere: (id: AtmosphereId) => void;
  onSelectViewpoint: (id: ViewpointId) => void;
  onToggleContemplative: () => void;
}

const LAMP_ORDER: LampId[] = [
  'pendant',
  'tableLamp',
  'floorLamp',
  'lantern',
  'sconce',
  'fairyLights',
];

const ATMOSPHERE_ORDER: AtmosphereId[] = [
  'sunset',
  'cozyNight',
  'softMorning',
  'calmRain',
];

const VIEWPOINT_ORDER: ViewpointId[] = [
  'overview',
  'reading',
  'window',
  'switches',
];

function LampIcon({ id, className }: { id: LampId; className?: string }) {
  switch (id) {
    case 'pendant':
      return <LampCeiling className={className} />;
    case 'tableLamp':
      return <LampDesk className={className} />;
    case 'floorLamp':
      return <LampFloor className={className} />;
    case 'lantern':
      return <Flame className={className} />;
    case 'sconce':
      return <LampWallUp className={className} />;
    case 'fairyLights':
      return <Sparkles className={className} />;
    default:
      return <Lamp className={className} />;
  }
}

function AtmosphereIcon({
  id,
  className,
}: {
  id: AtmosphereId;
  className?: string;
}) {
  switch (id) {
    case 'sunset':
      return <Sunset className={className} />;
    case 'cozyNight':
      return <Moon className={className} />;
    case 'softMorning':
      return <Sun className={className} />;
    case 'calmRain':
      return <CloudRain className={className} />;
  }
}

export function BottomDock({
  lamps,
  selectedLampId,
  atmosphere,
  activeViewpoint,
  contemplativeMode,
  onSelectLamp,
  onToggleLamp,
  onIntensityChange,
  onIntensityCommit,
  onColorChange,
  onFocusLamp,
  onSelectAtmosphere,
  onSelectViewpoint,
  onToggleContemplative,
}: BottomDockProps) {
  const selectedLamp = selectedLampId ? lamps[selectedLampId] : null;

  return (
    <div className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(980px,calc(100vw-20px))] flex flex-col items-center gap-2.5 pointer-events-none pb-[env(safe-area-inset-bottom)]">
      {/* Contextual Selected Lamp Bar (appears smoothly above main dock) */}
      {selectedLamp && (
        <div
          role="region"
          aria-label={`Controles de ${selectedLamp.name}`}
          className="pointer-events-auto w-full rounded-2xl bg-[#1a1613]/[0.92] border border-[#f5e9da]/16 shadow-2xl px-4 py-3 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: selectedLamp.on
                    ? `${selectedLamp.color}2b`
                    : 'rgba(245,233,218,0.08)',
                  color: selectedLamp.on ? selectedLamp.color : '#a69888',
                }}
              >
                <LampIcon id={selectedLamp.id} className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#fdf8f1] truncate">
                  {selectedLamp.name}
                </p>
                <p className="text-xs text-[#bfb09e] truncate hidden sm:block">
                  {selectedLamp.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleLamp(selectedLamp.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  selectedLamp.on
                    ? 'bg-amber-300 text-[#1d1612] hover:bg-amber-200'
                    : 'bg-[#f5e9da]/12 text-[#f7f2eb] hover:bg-[#f5e9da]/20'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>{selectedLamp.on ? 'Acesa' : 'Apagada'}</span>
              </button>

              <button
                type="button"
                onClick={() => onFocusLamp(selectedLamp.id)}
                aria-label={`Aproximar câmera de ${selectedLamp.name}`}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#f5e9da]/10 hover:bg-[#f5e9da]/18 text-[#f7f2eb] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline">Ver de perto</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectLamp(null)}
                aria-label="Fechar controles da luminária"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f5e9da]/8 hover:bg-[#f5e9da]/16 text-[#f7f2eb] flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6 pt-1 border-t border-[#f5e9da]/10">
            {/* Brightness Slider */}
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <Moon className="w-4 h-4 text-[#a69888] shrink-0" aria-hidden="true" />
              <input
                type="range"
                min={0.15}
                max={1.0}
                step={0.02}
                value={selectedLamp.intensity}
                onChange={(e) =>
                  onIntensityChange(selectedLamp.id, Number(e.target.value))
                }
                onPointerUp={onIntensityCommit}
                onKeyUp={onIntensityCommit}
                aria-label={`Intensidade de ${selectedLamp.name}`}
                className="cozy-slider flex-1"
              />
              <Sun className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="tabular-nums text-xs font-medium text-[#e6dacb] w-9 text-right">
                {Math.round(selectedLamp.intensity * 100)}%
              </span>
            </div>

            {/* Tactile Color Swatches */}
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
              role="radiogroup"
              aria-label="Cor da luz"
            >
              {LIGHT_COLORS.map((c) => {
                const active =
                  selectedLamp.color.toLowerCase() === c.hex.toLowerCase();
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={c.label}
                    title={c.label}
                    onClick={() => onColorChange(selectedLamp.id, c.hex)}
                    className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-transform focus-visible:outline-2 focus-visible:outline-white ${
                      active ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#1a1613]' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    <span className="sr-only">{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Unified Bottom Control Bar */}
      <nav
        aria-label="Controles principais do ateliê"
        className="pointer-events-auto w-full rounded-2xl bg-[#181411]/[0.90] border border-[#f5e9da]/14 shadow-2xl px-2.5 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        {/* 6 Manipulable Lamps */}
        <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Luminárias">
          {LAMP_ORDER.map((id) => {
            const lamp = lamps[id];
            const isSelected = selectedLampId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (isSelected) onToggleLamp(id);
                  else onSelectLamp(id);
                }}
                title={`${lamp.name} (${lamp.on ? 'acesa' : 'apagada'})`}
                className={`min-h-[44px] px-3 py-1.5 rounded-xl flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  isSelected
                    ? 'bg-[#f5e9da]/22 text-[#fffaf2] ring-1 ring-amber-300/70'
                    : lamp.on
                      ? 'bg-[#f5e9da]/10 text-[#f5ece0] hover:bg-[#f5e9da]/16'
                      : 'bg-transparent text-[#9d8f80] hover:bg-[#f5e9da]/8 hover:text-[#dfd3c4]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/25"
                  style={{
                    backgroundColor: lamp.on ? lamp.color : 'rgba(255,255,255,0.16)',
                  }}
                />
                <LampIcon id={id} className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">{lamp.shortName}</span>
              </button>
            );
          })}
        </div>

        <div className="w-px h-7 bg-[#f5e9da]/14 shrink-0" aria-hidden="true" />

        {/* 4 Smooth Atmosphere Presets */}
        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Climas da sala">
          {ATMOSPHERE_ORDER.map((id) => {
            const preset = ATMOSPHERE_PRESETS[id];
            const active = atmosphere === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectAtmosphere(id)}
                title={preset.label}
                className={`min-h-[44px] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  active
                    ? 'bg-amber-300 text-[#1d1612]'
                    : 'text-[#d9cbb9] hover:bg-[#f5e9da]/10 hover:text-white'
                }`}
              >
                <AtmosphereIcon id={id} className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">{preset.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="w-px h-7 bg-[#f5e9da]/14 shrink-0" aria-hidden="true" />

        {/* Camera Viewpoints + Contemplative Mode */}
        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Pontos de vista">
          {VIEWPOINT_ORDER.map((id) => {
            const vp = CAMERA_VIEWPOINTS[id];
            const active = activeViewpoint === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectViewpoint(id)}
                className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  active
                    ? 'bg-[#f5e9da]/20 text-white'
                    : 'text-[#bfb09e] hover:bg-[#f5e9da]/10 hover:text-white'
                }`}
              >
                {vp.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onToggleContemplative}
            title="Modo contemplativo"
            aria-pressed={contemplativeMode}
            className={`min-h-[44px] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
              contemplativeMode
                ? 'bg-[#e6c89c]/25 text-amber-200 ring-1 ring-amber-300/50'
                : 'text-[#bfb09e] hover:bg-[#f5e9da]/10 hover:text-white'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="hidden xl:inline">Contemplar</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
