import { useState } from 'react';
import {
  Anchor,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Plus,
  RotateCcw,
  RotateCw,
  Sliders,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { STONE_ARCHETYPES } from '../engine/config.ts';
import type {
  ActionState,
  PrecisionMode,
  StabilityFeedback,
  StoneArchetypeId,
  StoneSelectionInfo,
} from '../engine/types.ts';

interface BottomDockProps {
  controlsCollapsed: boolean;
  actionState: ActionState;
  selection: StoneSelectionInfo | null;
  stability: StabilityFeedback;
  assistEnabled: boolean;
  onToggleAssist: () => void;
  precision: PrecisionMode;
  onTogglePrecision: () => void;
  undoCount: number;
  onUndo: () => void;
  onCancelManipulation: () => void;
  onRotate: (axis: 'x' | 'y' | 'z', dir: 1 | -1) => void;
  onAdjustHeight: (dir: 1 | -1) => void;
  onMoveToPlinth: () => void;
  onSpawnStone: (archetypeId: StoneArchetypeId) => void;
  onSaveToGallery: () => void;
  onReset: () => void;
}

const ARCHETYPE_LIST: StoneArchetypeId[] = [
  'base_arenito',
  'laje_rio',
  'seixo_basalto',
  'cunha_granito',
  'disco_xisto',
  'pedra_quartzo',
];

export function BottomDock({
  controlsCollapsed,
  actionState,
  selection,
  stability,
  assistEnabled,
  onToggleAssist,
  precision,
  onTogglePrecision,
  undoCount,
  onUndo,
  onCancelManipulation,
  onRotate,
  onAdjustHeight,
  onMoveToPlinth,
  onSpawnStone,
  onSaveToGallery,
  onReset,
}: BottomDockProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showStonePicker, setShowStonePicker] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  if (controlsCollapsed) return null;

  const isManipulating = actionState === 'manipulating';
  const hasSelection = selection !== null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-safe pb-safe">
      {/* Optional Stone Picker Popover above dock */}
      {showStonePicker && (
        <div
          role="region"
          aria-label="Escolher pedra para adicionar na margem"
          className="pointer-events-auto w-full max-w-[740px] rounded-xl border border-[#f4f1ea]/14 bg-[#161817]/95 p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[#e7e2d8]">
              Adicionar seixo na margem
            </span>
            <button
              type="button"
              onClick={() => setShowStonePicker(false)}
              aria-label="Fechar seleção de pedras"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-[#b7b2a6] hover:bg-[#2b2f2c] hover:text-[#f4f1ea]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6">
            {ARCHETYPE_LIST.map((id) => {
              const arch = STONE_ARCHETYPES[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSpawnStone(id);
                    setShowStonePicker(false);
                  }}
                  className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-2 text-left transition-colors hover:border-[#d4b98c]/50 hover:bg-[#2b2f2c]"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-sm border border-white/20 shrink-0"
                    style={{ backgroundColor: arch.baseColorHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate text-xs font-medium text-[#f4f1ea]">
                    {arch.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selection + Stability Readout Strip (clean unboxed text) */}
      {(hasSelection || isManipulating) && (
        <div className="pointer-events-auto flex max-w-[94vw] flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-[#f4f1ea]/12 bg-[#161817]/90 px-3.5 py-1.5 text-xs text-[#cfcac0]">
          {selection && (
            <>
              <span className="font-medium text-[#f4f1ea]">{selection.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{selection.massKg.toFixed(2)} kg</span>
              <span aria-hidden="true">·</span>
              <span>
                {selection.localState === 'equilibrada'
                  ? 'Equilibrada'
                  : selection.localState === 'tombada'
                    ? 'Inclinada'
                    : 'Em repouso'}
              </span>
            </>
          )}
          {stability.active && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={
                  stability.withinSupport
                    ? 'font-medium text-[#9ed097]'
                    : 'font-medium text-[#ecc07c]'
                }
              >
                {stability.withinSupport
                  ? `Centro apoiado (${stability.supportLabel})`
                  : `Fora do centro · ${stability.tiltDegrees}°`}
              </span>
            </>
          )}
        </div>
      )}

      {/* Mobile compact toggle bar (closed by default per specification) */}
      <div className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-xl border border-[#f4f1ea]/12 bg-[#161817]/92 px-3 py-1.5 shadow-xl sm:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[#f4f1ea]"
        >
          <Sliders className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
          <span>Controles de equilíbrio</span>
          {mobileOpen ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={undoCount === 0}
            aria-label="Desfazer"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#f4f1ea] disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleAssist}
            aria-pressed={assistEnabled}
            className={`min-h-[44px] rounded-lg border px-2.5 text-xs font-medium ${
              assistEnabled
                ? 'border-[#d4b98c] bg-[#d4b98c]/20 text-[#f4f1ea]'
                : 'border-[#f4f1ea]/10 bg-[#202321] text-[#b7b2a6]'
            }`}
          >
            Assist.
          </button>
        </div>
      </div>

      {/* Main Unified Bottom Dock */}
      <div
        className={`pointer-events-auto no-scrollbar w-full max-w-[960px] overflow-x-auto rounded-xl border border-[#f4f1ea]/12 bg-[#161817]/92 px-3 py-2 shadow-2xl ${
          mobileOpen ? 'block' : 'hidden sm:block'
        }`}
      >
        <div className="flex min-w-max items-center justify-between gap-2 sm:gap-3">
          {/* Group 1: Add Stone & Move to Plinth */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowStonePicker((v) => !v)}
              aria-expanded={showStonePicker}
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-[#d4b98c]/40 bg-[#d4b98c]/15 px-3 py-1.5 text-xs font-medium text-[#f4f1ea] transition-colors hover:bg-[#d4b98c]/25 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
              <span>Pedras</span>
            </button>

            <button
              type="button"
              onClick={onMoveToPlinth}
              disabled={!hasSelection}
              title="Levar pedra selecionada à plataforma (Espaço)"
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-1.5 text-xs font-medium text-[#e7e2d8] transition-colors hover:bg-[#2b2f2c] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Anchor className="h-3.5 w-3.5 text-[#d4b98c]" aria-hidden="true" />
              <span>Plataforma</span>
            </button>
          </div>

          <div className="h-6 w-px bg-[#f4f1ea]/10 shrink-0" aria-hidden="true" />

          {/* Group 2: Rotação (Yaw, Pitch, Roll) & Elevation */}
          <div
            role="group"
            aria-label="Rotação da pedra selecionada"
            className="flex items-center gap-1"
          >
            <span className="mr-1 text-[11px] font-medium text-[#b7b2a6] whitespace-nowrap">
              Rotação
            </span>
            <button
              type="button"
              onClick={() => onRotate('y', 1)}
              disabled={!hasSelection}
              title="Girar à esquerda (Q)"
              aria-label="Girar à esquerda"
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRotate('y', -1)}
              disabled={!hasSelection}
              title="Girar à direita (E)"
              aria-label="Girar à direita"
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c] disabled:opacity-40"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRotate('x', 1)}
              disabled={!hasSelection}
              title="Inclinar frente/trás (R)"
              aria-label="Inclinar eixo X positivo"
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2 text-xs font-mono-tabular text-[#e7e2d8] hover:bg-[#2b2f2c] disabled:opacity-40 whitespace-nowrap"
            >
              X+
            </button>
            <button
              type="button"
              onClick={() => onRotate('z', 1)}
              disabled={!hasSelection}
              title="Inclinar lateralmente (Z)"
              aria-label="Inclinar eixo Z positivo"
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2 text-xs font-mono-tabular text-[#e7e2d8] hover:bg-[#2b2f2c] disabled:opacity-40 whitespace-nowrap"
            >
              Z+
            </button>
            {isManipulating && (
              <>
                <button
                  type="button"
                  onClick={() => onAdjustHeight(1)}
                  aria-label="Subir pedra"
                  title="Subir altura"
                  className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c]"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustHeight(-1)}
                  aria-label="Descer pedra"
                  title="Descer altura"
                  className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-[#f4f1ea]/10 bg-[#202321] text-[#e7e2d8] hover:bg-[#2b2f2c]"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          <div className="h-6 w-px bg-[#f4f1ea]/10 shrink-0" aria-hidden="true" />

          {/* Group 3: Precisão & Assistência */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePrecision}
              aria-pressed={precision === 'fina'}
              title="Alternar precisão de movimento e rotação (Normal 15° / Fina 4°)"
              className={`inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                precision === 'fina'
                  ? 'border-[#d4b98c] bg-[#d4b98c]/20 text-[#f4f1ea]'
                  : 'border-[#f4f1ea]/10 bg-[#202321] text-[#cfcac0] hover:bg-[#2b2f2c]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5 text-[#d4b98c]" aria-hidden="true" />
              <span>Precisão: {precision === 'fina' ? 'Fina' : 'Normal'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleAssist}
              aria-pressed={assistEnabled}
              title="Assistente de encaixe (prumo de centro de massa e apoio suave)"
              className={`inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                assistEnabled
                  ? 'border-[#88b882]/60 bg-[#5a6f56]/35 text-[#f4f1ea]'
                  : 'border-[#f4f1ea]/10 bg-[#202321] text-[#b7b2a6] hover:bg-[#2b2f2c]'
              }`}
            >
              <span>Assistência: {assistEnabled ? 'Ativa' : 'Desligada'}</span>
            </button>
          </div>

          <div className="h-6 w-px bg-[#f4f1ea]/10 shrink-0" aria-hidden="true" />

          {/* Group 4: Desfazer, Cancelar, Galeria, Reiniciar */}
          <div className="flex items-center gap-1.5">
            {isManipulating && (
              <button
                type="button"
                onClick={onCancelManipulation}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1 rounded-lg border border-[#e5a95c]/50 bg-[#2a2117] px-2.5 py-1.5 text-xs font-medium text-[#f7d8a8] hover:bg-[#3a2d1f] whitespace-nowrap shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancelar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onUndo}
              disabled={undoCount === 0}
              title="Desfazer última ação (Ctrl+Z)"
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-1.5 text-xs font-medium text-[#e7e2d8] transition-colors hover:bg-[#2b2f2c] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Desfazer</span>
            </button>

            <button
              type="button"
              onClick={onSaveToGallery}
              title="Guardar composição atual nos pedestais da Galeria"
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-1.5 text-xs font-medium text-[#e7e2d8] transition-colors hover:bg-[#2b2f2c] whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#d4b98c]" aria-hidden="true" />
              <span className="hidden md:inline">Guardar</span>
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                title="Reiniciar disposição das pedras"
                aria-label="Reiniciar pedras"
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1 rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-2.5 py-1.5 text-xs font-medium text-[#cfcac0] transition-colors hover:bg-[#2b2f2c] hover:text-[#f4f1ea] whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">Reiniciar</span>
              </button>
            ) : (
              <div className="flex items-center gap-1 rounded-lg border border-[#e5a95c]/45 bg-[#2a2117] px-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setConfirmReset(false);
                  }}
                  className="min-h-[34px] rounded px-2 text-xs font-semibold text-[#f7d8a8] hover:bg-[#3a2d1f] whitespace-nowrap"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[34px] rounded px-2 text-xs text-[#cfcac0] hover:bg-[#2b2f2c] whitespace-nowrap"
                >
                  Não
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
