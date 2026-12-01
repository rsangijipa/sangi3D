import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  CollectionState,
  LightPresetId,
  SPECIMEN_LIST,
  SpecimenCategory,
  SpecimenTypeId,
} from '../beach/types';

interface CollectionPanelProps {
  collection: CollectionState;
  thumbnails: Partial<Record<SpecimenTypeId, string>>;
  activePlaceType: SpecimenTypeId;
  isPlacing: boolean;
  lightPreset: LightPresetId;
  onPlaceSpecimen: (typeId: SpecimenTypeId) => void;
  onArrangeSpiral: () => void;
  onClose: () => void;
}

type FilterTab = 'todas' | SpecimenCategory;

export const CollectionPanel: React.FC<CollectionPanelProps> = ({
  collection,
  thumbnails,
  activePlaceType,
  isPlacing,
  lightPreset,
  onPlaceSpecimen,
  onArrangeSpiral,
  onClose,
}) => {
  const [filter, setFilter] = useState<FilterTab>('todas');
  const isNight = lightPreset === 'luar';

  const panelBg = isNight
    ? 'bg-[#122030]/94 text-[#eef4fa] border-white/14'
    : 'bg-[#fcf8f1]/94 text-[#1d2c35] border-[#26353d]/14';
  const mutedText = isNight ? 'text-[#9bb3cb]' : 'text-[#54656e]';
  const tabBg = isNight ? 'bg-white/8' : 'bg-[#1d2c35]/6';
  const tabActive = isNight
    ? 'bg-[#2a9ba3] text-white'
    : 'bg-[#0d7c85] text-white';
  const itemSurface = isNight
    ? 'bg-white/6 border-white/10 hover:bg-white/10'
    : 'bg-white/85 border-[#26353d]/10 hover:bg-white';

  const filtered = SPECIMEN_LIST.filter((s) =>
    filter === 'todas' ? true : s.category === filter
  );

  const discoveredTotal = SPECIMEN_LIST.filter((s) => collection.discovered[s.id]).length;

  return (
    <aside
      role="dialog"
      aria-label="Coleção da Praia"
      className={`pointer-events-auto fixed right-3 bottom-24 left-3 z-30 flex max-h-[62dvh] flex-col rounded-2xl border shadow-[0_14px_40px_rgba(15,26,36,0.22)] sm:left-auto sm:top-20 sm:bottom-24 sm:max-h-none sm:w-[370px] ${panelBg}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Minha Coleção</h2>
          <p className={`mt-0.5 text-xs ${mutedText}`}>
            {discoveredTotal} de {SPECIMEN_LIST.length} descobertas · Toque em uma peça para colocar
            na areia
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar coleção"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-black/8 transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="px-5 pb-3">
        <div className={`grid grid-cols-4 gap-1 rounded-xl p-1 ${tabBg}`}>
          {(
            [
              { id: 'todas', label: 'Todas' },
              { id: 'conchas', label: 'Conchas' },
              { id: 'estrelas', label: 'Estrelas' },
              { id: 'pedras', label: 'Pedras' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === t.id ? tabActive : mutedText
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Specimen Grid with Real 3D Rendered Thumbnails */}
      <div className="beach-scroll flex-1 overflow-y-auto px-5 pb-3">
        <div className="grid grid-cols-2 gap-2.5">
          {filtered.map((spec) => {
            const count = collection.counts[spec.id] || 0;
            const discovered = collection.discovered[spec.id];
            const thumb = thumbnails[spec.id];
            const isSelected = isPlacing && activePlaceType === spec.id;

            return (
              <button
                key={spec.id}
                type="button"
                disabled={count <= 0}
                onClick={() => {
                  onPlaceSpecimen(spec.id);
                  if (window.innerWidth < 640) onClose();
                }}
                className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition-all ${itemSurface} ${
                  isSelected ? 'ring-2 ring-[#0d7c85]' : ''
                } ${count <= 0 ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="relative mb-2 flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-[#efe7d8]">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={spec.name}
                      className={`h-full w-full object-contain ${
                        !discovered ? 'brightness-75 grayscale opacity-55' : ''
                      }`}
                    />
                  ) : (
                    <div
                      className="h-10 w-10 rounded-full"
                      style={{ backgroundColor: spec.primaryColor }}
                    />
                  )}
                </div>

                <div className="flex w-full items-baseline justify-between gap-1">
                  <span className="truncate text-xs font-semibold">{spec.name}</span>
                  <span className={`tabular-nums text-xs font-semibold shrink-0 ${mutedText}`}>
                    ×{count}
                  </span>
                </div>
                <span className={`mt-0.5 line-clamp-2 text-[11px] leading-snug ${mutedText}`}>
                  {discovered ? spec.shortDesc : 'Encontre na praia para descobrir'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Spiral Composition Quick Action */}
      <div className="border-t border-black/8 px-5 py-3">
        <button
          type="button"
          onClick={() => {
            onArrangeSpiral();
            onClose();
          }}
          disabled={collection.totalCollected === 0}
          className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
            collection.totalCollected > 0
              ? 'bg-[#c96f3e] text-white hover:bg-[#b86132]'
              : 'cursor-not-allowed bg-black/10 opacity-45'
          }`}
        >
          <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          Criar espiral na areia
        </button>
      </div>
    </aside>
  );
};
