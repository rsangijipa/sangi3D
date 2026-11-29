import React from 'react';
import { Minus, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { TOY_CATALOG, type ToyKind } from '../types/bath';

interface ToysPopoverProps {
  open: boolean;
  isNight: boolean;
  counts: Record<ToyKind, number>;
  onAddToy: (kind: ToyKind) => void;
  onRemoveToy: (kind: ToyKind) => void;
  onPumpSoap: () => void;
  onClearFoam: () => void;
  onClose: () => void;
}

export const ToysPopover: React.FC<ToysPopoverProps> = ({
  open,
  isNight,
  counts,
  onAddToy,
  onRemoveToy,
  onPumpSoap,
  onClearFoam,
  onClose,
}) => {
  if (!open) return null;

  const surface = isNight
    ? 'bg-[#1b2938]/96 text-[#f0f6fa] border-white/15'
    : 'bg-[#fffdf9]/96 text-[#1e323d] border-[#1e323d]/12';

  const rowBg = isNight ? 'bg-white/6 border-white/10' : 'bg-[#f2f8f8] border-[#1e323d]/8';

  return (
    <div
      className="fixed inset-x-3 bottom-24 sm:bottom-28 z-20 flex justify-center pointer-events-none"
      role="dialog"
      aria-label="Cestinho de brinquedos"
    >
      <div
        className={`pointer-events-auto w-full max-w-[540px] rounded-3xl border shadow-2xl p-4 flex flex-col gap-3 ${surface}`}
      >
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-base font-semibold">Cestinho de Brinquedos</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar cestinho"
            className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-black/8 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[42dvh] overflow-y-auto pr-0.5">
          {TOY_CATALOG.map((item) => {
            const count = counts[item.kind] ?? 0;
            return (
              <div
                key={item.kind}
                className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 ${rowBg}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: item.accent }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold truncate">{item.label}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={count <= 0}
                    onClick={() => onRemoveToy(item.kind)}
                    aria-label={`Guardar ${item.label}`}
                    className="w-9 h-9 rounded-xl bg-black/8 hover:bg-black/14 disabled:opacity-35 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold tabular-nums">{count}</span>
                  <button
                    type="button"
                    disabled={count >= item.maxCount}
                    onClick={() => onAddToy(item.kind)}
                    aria-label={`Colocar ${item.label}`}
                    className="w-9 h-9 rounded-xl bg-[#0d9488] text-white hover:bg-[#0f766e] disabled:opacity-35 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pt-1 border-t border-black/8">
          <button
            type="button"
            onClick={onPumpSoap}
            className="flex-1 min-h-[44px] px-3 py-2 rounded-2xl bg-[#0d9488] text-white hover:bg-[#0f766e] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Mais Espuma</span>
          </button>
          <button
            type="button"
            onClick={onClearFoam}
            className={`min-h-[44px] px-3.5 py-2 rounded-2xl border text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${rowBg}`}
          >
            <Trash2 className="w-4 h-4" />
            <span>Enxaguar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
