import React from 'react';
import {
  Camera,
  EyeOff,
  FlaskConical,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { InstrumentMode } from '../types/resonance';

export type DrawerTab = 'physics' | 'settings' | 'sculpture' | null;

interface TopBarProps {
  mode: InstrumentMode;
  onModeChange: (mode: InstrumentMode) => void;
  muted: boolean;
  onToggleMute: () => void;
  activeDrawer: DrawerTab;
  onToggleDrawer: (tab: Exclude<DrawerTab, null>) => void;
  onEnterPhotoMode: () => void;
  onCollapseHud: () => void;
}

const INSTRUMENT_TABS: { id: InstrumentMode; label: string }[] = [
  { id: 'chladni', label: 'Placa Chladni' },
  { id: 'membrane', label: 'Membrana' },
  { id: 'strings', label: 'Cordas' },
  { id: 'natural', label: 'Naturais' },
  { id: 'sculpture', label: 'Escultura' },
];

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  onModeChange,
  muted,
  onToggleMute,
  activeDrawer,
  onToggleDrawer,
  onEnterPhotoMode,
  onCollapseHud,
}) => {
  return (
    <header className="fixed top-3 left-1/2 -translate-x-1/2 z-20 w-[min(1180px,96vw)] pointer-events-auto">
      <div className="flex items-center justify-between gap-4 px-4 py-2 rounded-xl bg-[#0e1014]/88 border border-white/10 shadow-2xl">
        {/* Zone 1: Single-line title wordmark */}
        <div className="flex items-center shrink-0">
          <h1 className="font-display text-sm sm:text-base font-medium tracking-tight text-[#f2eee7] whitespace-nowrap">
            Câmara de Ressonância
          </h1>
        </div>

        {/* Zone 2: Instrument mode selector */}
        <nav
          aria-label="Instrumentos acústicos"
          className="flex items-center gap-1 overflow-x-auto studio-scroll py-0.5"
        >
          {INSTRUMENT_TABS.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onModeChange(tab.id)}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  active
                    ? 'bg-[#e3a857] text-[#111215]'
                    : 'text-[#b8b4ac] hover:text-[#f2eee7] hover:bg-white/6'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Studio utility actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Ativar áudio' : 'Silenciar áudio'}
            title={muted ? 'Ativar áudio' : 'Silenciar áudio'}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#c9c4ba] hover:text-[#f2eee7] hover:bg-white/8 transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {muted ? <VolumeX className="w-4 h-4 text-amber-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onEnterPhotoMode}
            aria-label="Modo de captura fotográfica"
            title="Captura fotográfica"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium text-[#c9c4ba] hover:text-[#f2eee7] hover:bg-white/8 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Foto</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawer('physics')}
            aria-label="Física e escala"
            title="Física e fidelidade científica"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
              activeDrawer === 'physics'
                ? 'bg-white/14 text-[#f2eee7]'
                : 'text-[#c9c4ba] hover:text-[#f2eee7] hover:bg-white/8'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Física</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawer('settings')}
            aria-label="Ajustes do estúdio"
            title="Ajustes (Qualidade, Luz, Volume)"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400 ${
              activeDrawer === 'settings'
                ? 'bg-white/14 text-[#f2eee7]'
                : 'text-[#c9c4ba] hover:text-[#f2eee7] hover:bg-white/8'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Ajustes</span>
          </button>

          <button
            type="button"
            onClick={onCollapseHud}
            aria-label="Modo de observação sem interface (Tecla H)"
            title="Recolher interface (H)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg text-xs font-medium text-[#c9c4ba] hover:text-[#f2eee7] hover:bg-white/8 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Observar</span>
          </button>
        </div>
      </div>
    </header>
  );
};
