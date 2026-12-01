import React from 'react';
import { X } from 'lucide-react';
import {
  BOTANICAL_STRUCTURES,
  EPISTEMIC_LEGEND,
  FLOWER_STAGES,
  SCIENTIFIC_DISCLAIMER,
  SCIENTIFIC_SOURCES,
} from '../data/botanicalData';

interface ScientificDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const ScientificDrawer: React.FC<ScientificDrawerProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="real-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="botanical-scroll flex max-h-[92dvh] w-full max-w-xl flex-col overflow-y-auto rounded-xl border border-[#e0b36a]/25 bg-[#0c1612] p-5 text-[#f3efe6] shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs tracking-wide text-[#e0b36a]">
              Honestidade científica · Victoria amazonica
            </p>
            <h2 id="real-title" className="font-editorial mt-1 text-2xl font-semibold text-[#f7f4ec]">
              O que é real aqui
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel científico"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#f3efe6] transition-colors hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Disclaimer */}
        <div className="mt-4 rounded-lg border border-[#e0b36a]/30 bg-[#15241c] p-3.5 text-sm leading-relaxed text-[#ece5d5]">
          <strong className="font-semibold text-[#e0b36a]">Aviso importante: </strong>
          {SCIENTIFIC_DISCLAIMER}
        </div>

        {/* Epistemic legend */}
        <div className="mt-5">
          <h3 className="text-xs font-semibold tracking-wide text-[#b9c4bc]">
            Classificação dos elementos
          </h3>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
            {(['●', '◐', '✦'] as const).map((mark) => (
              <div
                key={mark}
                className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-relaxed"
              >
                <div className="flex items-center gap-2 font-semibold text-[#f3efe6]">
                  <span className="font-tabular text-base text-[#e0b36a]" aria-hidden="true">
                    {mark}
                  </span>
                  <span>{EPISTEMIC_LEGEND[mark].title}</span>
                </div>
                <p className="mt-1 text-[#b8c2ba]">{EPISTEMIC_LEGEND[mark].meaning}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Structures table */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold tracking-wide text-[#b9c4bc]">
            Estruturas modeladas e escala
          </h3>
          <p className="mt-1 text-xs text-[#9eaba2]">
            Barra de escala ativa com base nas dimensões publicadas para folhas adultas (1,5–3,0 m) e flores (30–40 cm). No modelo, a lâmina possui Ø 1,80 m, borda de 12 cm e flor aberta de Ø 34 cm.
          </p>
          <ul className="mt-3 divide-y divide-white/10 border-t border-b border-white/10">
            {BOTANICAL_STRUCTURES.map((st) => (
              <li key={st.id} className="py-3 text-xs leading-relaxed">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#f3efe6]">
                    <span className="mr-2 text-[#e0b36a]">{st.epistemic}</span>
                    {st.name}
                  </span>
                  <span className="shrink-0 italic text-[#9eaba2]">{st.latinTerm}</span>
                </div>
                <p className="mt-1 text-[#c9d2cb]">{st.epistemicNote}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Floral cycle verification */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold tracking-wide text-[#b9c4bc]">
            Ciclo floral protogínico (Prance & Arias, 1975)
          </h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#c9d2cb]">
            {FLOWER_STAGES.map((stage) => (
              <li key={stage.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
                <div className="flex items-center justify-between gap-2 font-semibold text-[#f3efe6]">
                  <span>
                    <span className="mr-1.5 text-[#e0b36a]">{stage.epistemic}</span>
                    {stage.title}
                  </span>
                  <span className="font-tabular text-[#b8c2ba]">{stage.hourLabel}</span>
                </div>
                <p className="mt-1 text-[#b8c2ba]">{stage.description}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Ambient scene note */}
        <div className="mt-5 rounded-lg border border-white/10 bg-white/[0.02] p-3 text-xs leading-relaxed text-[#b8c2ba]">
          <strong className="text-[#f3efe6]">✦ Cenário de fundo e partículas: </strong>
          As silhuetas distantes de mata de igapó e as partículas em suspensão na água e no ar são recursos cênicos ilustrativos para dar noção de profundidade e escala, sem representar um levantamento florístico específico.
        </div>

        {/* Verified References */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold tracking-wide text-[#b9c4bc]">
            Fontes consultadas
          </h3>
          <ol className="mt-2.5 list-decimal space-y-2.5 pl-4 text-xs leading-relaxed text-[#c9d2cb]">
            {SCIENTIFIC_SOURCES.map((src) => (
              <li key={src.id}>
                <p className="font-medium text-[#f3efe6]">{src.citation}</p>
                <p className="mt-0.5 text-[#9eaba2]">{src.scope}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};
