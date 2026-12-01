import React from 'react';
import { Focus, EyeOff, X } from 'lucide-react';
import { STRUCTURES, StructureId } from '../data/nestData';

interface InspectionCardProps {
  structureId: StructureId | null;
  isolated: boolean;
  onToggleIsolate: () => void;
  onClose: () => void;
}

export const InspectionCard: React.FC<InspectionCardProps> = ({
  structureId,
  isolated,
  onToggleIsolate,
  onClose,
}) => {
  if (!structureId) return null;
  const spec = STRUCTURES.find((s) => s.id === structureId);
  if (!spec) return null;

  return (
    <aside
      className="pointer-events-auto w-full max-w-sm rounded-xl border border-[#e7d4a8]/20 bg-[#141712]/94 text-[#f4ecdc] shadow-2xl p-4 space-y-3"
      aria-live="polite"
      aria-label={`Detalhes da estrutura: ${spec.name}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-[#e0b25b] font-medium">{spec.statusLabel}</p>
          <h3 className="font-display text-lg font-semibold text-[#faf0da] leading-snug mt-0.5">
            {spec.name}
          </h3>
          <p className="text-xs text-[#b5ae9b]">{spec.latinOrTechnical}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] -mt-1 -mr-1 inline-flex items-center justify-center rounded-lg text-[#cfc7b4] hover:text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f0bc58]"
          aria-label="Fechar detalhes da estrutura"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs font-mono-tabular text-[#d9cba7] bg-[#1e221b] px-2.5 py-1.5 rounded-md border border-[#e7d4a8]/10">
        {spec.dimensions}
      </p>

      <div className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed text-[#ddd5c4]">
        <p>{spec.summary}</p>
        <p className="text-[#c0b8a4]">
          <strong className="text-[#f0dfb9] font-medium">Função: </strong>
          {spec.functionText}
        </p>
      </div>

      <div className="pt-1 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleIsolate}
          className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
            isolated
              ? 'bg-[#e0a63b] text-[#141712] hover:bg-[#eab653]'
              : 'bg-[#22271f] text-[#f2e9d6] border border-[#e7d4a8]/15 hover:bg-[#2c3328]'
          }`}
        >
          {isolated ? <EyeOff className="w-4 h-4" /> : <Focus className="w-4 h-4" />}
          <span>{isolated ? 'Mostrar todas as camadas' : 'Isolar estrutura'}</span>
        </button>
      </div>
    </aside>
  );
};
