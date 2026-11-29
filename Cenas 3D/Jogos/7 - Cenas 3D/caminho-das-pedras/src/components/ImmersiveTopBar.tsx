import {
  Compass,
  Eye,
  EyeOff,
  HelpCircle,
  Pause,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CAMERA_STATIONS } from '../engine/config.ts';
import type { CameraStationId } from '../engine/types.ts';

export type ActiveDrawerTab = 'ambiente' | 'ajustes' | 'ajuda' | null;

interface ImmersiveTopBarProps {
  controlsCollapsed: boolean;
  onToggleCollapse: () => void;
  activeStation: CameraStationId;
  onSelectStation: (id: CameraStationId) => void;
  onRecenter: () => void;
  audioMuted: boolean;
  onToggleMuteAll: () => void;
  activeDrawer: ActiveDrawerTab;
  onToggleDrawer: (tab: Exclude<ActiveDrawerTab, null>) => void;
  onOpenPause: () => void;
  statusMessage: string;
  statusTone: 'info' | 'warning';
  showFirstGestureHint: boolean;
  onDismissHint: () => void;
}

const STATION_ORDER: CameraStationId[] = [
  'geral',
  'margem',
  'plataforma',
  'agua',
  'galeria',
];

export function ImmersiveTopBar({
  controlsCollapsed,
  onToggleCollapse,
  activeStation,
  onSelectStation,
  onRecenter,
  audioMuted,
  onToggleMuteAll,
  activeDrawer,
  onToggleDrawer,
  onOpenPause,
  statusMessage,
  statusTone,
  showFirstGestureHint,
  onDismissHint,
}: ImmersiveTopBarProps) {
  if (controlsCollapsed) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-end px-safe pt-safe">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Mostrar controles (atalho H)"
          className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#f4f1ea]/15 bg-[#161817]/90 px-4 py-2 text-xs font-medium text-[#f4f1ea] shadow-lg transition-colors hover:bg-[#222523] whitespace-nowrap shrink-0"
        >
          <Eye className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
          <span>Mostrar controles (H)</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col items-center gap-2 px-safe pt-safe">
      {/* Compact single-row bar */}
      <header className="pointer-events-auto flex w-full max-w-[1180px] items-center justify-between gap-3 rounded-xl border border-[#f4f1ea]/12 bg-[#161817]/90 px-3 py-1.5 shadow-xl sm:px-4">
        {/* Title */}
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-base font-semibold tracking-tight text-[#f4f1ea] whitespace-nowrap shrink-0 sm:text-lg">
            Caminho das pedras
          </h1>
          <span className="hidden text-xs text-[#b7b2a6] lg:inline whitespace-nowrap">
            Margem · Plataforma · Galeria
          </span>
        </div>

        {/* Camera stations (scrollable on narrow viewports) */}
        <nav
          aria-label="Pontos de observação"
          className="no-scrollbar hidden md:flex items-center gap-1 overflow-x-auto rounded-lg bg-[#202321] p-1"
        >
          {STATION_ORDER.map((id) => {
            const st = CAMERA_STATIONS[id];
            const active = activeStation === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectStation(id)}
                title={st.description}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#d4b98c] text-[#161817]'
                    : 'text-[#cfcac0] hover:bg-[#2b2f2c] hover:text-[#f4f1ea]'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRecenter}
            title="Recentralizar câmera na estação atual"
            aria-label="Recentralizar câmera"
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-1.5 text-xs font-medium text-[#e7e2d8] transition-colors hover:bg-[#2b2f2c] whitespace-nowrap shrink-0"
          >
            <Compass className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
            <span className="hidden sm:inline">Recentralizar</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawer('ambiente')}
            aria-expanded={activeDrawer === 'ambiente'}
            title="Luz, clima, atrito e som"
            className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeDrawer === 'ambiente'
                ? 'border-[#d4b98c] bg-[#d4b98c]/18 text-[#f4f1ea]'
                : 'border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c]'
            }`}
          >
            <Sun className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
            <span className="hidden sm:inline">Ambiente</span>
          </button>

          <button
            type="button"
            onClick={onToggleMuteAll}
            aria-label={audioMuted ? 'Ativar som' : 'Silenciar som'}
            title={audioMuted ? 'Ativar som' : 'Silenciar som'}
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] transition-colors hover:bg-[#2b2f2c] shrink-0"
          >
            {audioMuted ? (
              <VolumeX className="h-4 w-4 text-[#b7b2a6]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawer('ajustes')}
            aria-expanded={activeDrawer === 'ajustes'}
            aria-label="Ajustes e qualidade"
            title="Ajustes, qualidade e acessibilidade"
            className={`inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border transition-colors shrink-0 ${
              activeDrawer === 'ajustes'
                ? 'border-[#d4b98c] bg-[#d4b98c]/18 text-[#f4f1ea]'
                : 'border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onToggleDrawer('ajuda')}
            aria-expanded={activeDrawer === 'ajuda'}
            aria-label="Ajuda e manifesto"
            title="Ajuda, atalhos e manifesto de assets"
            className={`hidden sm:inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border transition-colors shrink-0 ${
              activeDrawer === 'ajuda'
                ? 'border-[#d4b98c] bg-[#d4b98c]/18 text-[#f4f1ea]'
                : 'border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c]'
            }`}
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Pausar experiência"
            title="Pausar"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] transition-colors hover:bg-[#2b2f2c] shrink-0"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Recolher controles (H)"
            title="Recolher controles (H)"
            className="hidden sm:inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-1.5 text-xs font-medium text-[#cfcac0] transition-colors hover:bg-[#2b2f2c] hover:text-[#f4f1ea] whitespace-nowrap shrink-0"
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Recolher</span>
          </button>
        </div>
      </header>

      {/* Mobile camera station switcher */}
      <div className="pointer-events-auto no-scrollbar flex w-full max-w-[1180px] items-center gap-1.5 overflow-x-auto md:hidden">
        {STATION_ORDER.map((id) => {
          const st = CAMERA_STATIONS[id];
          const active = activeStation === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectStation(id)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#d4b98c] bg-[#d4b98c] text-[#161817]'
                  : 'border-[#f4f1ea]/12 bg-[#161817]/88 text-[#e7e2d8]'
              }`}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* Live status feedback line */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none rounded-lg border px-3.5 py-1.5 text-xs font-medium shadow-md ${
            statusTone === 'warning'
              ? 'border-[#e5a95c]/45 bg-[#2a2117]/95 text-[#f7d8a8]'
              : 'border-[#f4f1ea]/12 bg-[#161817]/88 text-[#e7e2d8]'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* First-gesture contextual tip (skippable, non-blocking) */}
      {showFirstGestureHint && (
        <aside
          aria-label="Primeiros passos"
          className="pointer-events-auto flex max-w-md items-start justify-between gap-3 rounded-xl border border-[#d4b98c]/35 bg-[#1b1e1c]/95 px-4 py-3 text-xs text-[#e7e2d8] shadow-xl"
        >
          <div className="space-y-1 leading-relaxed">
            <p className="font-semibold text-[#f4f1ea]">Como equilibrar</p>
            <p className="text-[#cfcac0]">
              1. Pegue um seixo na margem ou toque na bancada · 2. Arraste para a plataforma e gire · 3. Solte para testar gravidade e atrito.
            </p>
          </div>
          <button
            type="button"
            onClick={onDismissHint}
            aria-label="Pular dica inicial"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-[#b7b2a6] hover:bg-[#2b2f2c] hover:text-[#f4f1ea] shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </aside>
      )}
    </div>
  );
}
