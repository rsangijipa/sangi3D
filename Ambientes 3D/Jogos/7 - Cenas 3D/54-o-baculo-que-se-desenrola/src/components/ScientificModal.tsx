import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { BOTANICAL_DISCLAIMER, SCALE_NOTE, SCIENTIFIC_CLAIMS } from '../data/anatomy';

interface ScientificModalProps {
  open: boolean;
  onClose: () => void;
}

export const ScientificModal: React.FC<ScientificModalProps> = ({ open, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scientific-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-xl bg-[#131914] border border-white/15 text-[#eef2ec] shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <h2 id="scientific-modal-title" className="font-display text-xl font-semibold text-[#f3f6ef]">
              O que é real aqui
            </h2>
            <p className="text-xs text-[#b5c2b2] mt-0.5">
              Transparência botânica, fontes verificadas e limites do modelo
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-[#eef2ec] transition-colors"
            aria-label="Fechar janela O que é real aqui"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="botanical-scroll overflow-y-auto px-5 py-4 space-y-5 text-sm leading-relaxed">
          {/* Disclaimer & Scale Note */}
          <div className="rounded-lg bg-[#1c251d] border border-[#84b362]/30 p-3.5 space-y-1.5">
            <p className="text-[#e7f0e2] font-medium">{BOTANICAL_DISCLAIMER}</p>
            <p className="text-xs text-[#b8c7b4]">{SCALE_NOTE}</p>
          </div>

          {/* Classification Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#cad6c6] border-b border-white/10 pb-3">
            <span>
              <strong className="text-[#a5d678]">●</strong> Com base em fonte científica
            </span>
            <span>
              <strong className="text-[#e4bf6b]">◐</strong> Aproximação ou escala alterada
            </span>
            <span>
              <strong className="text-[#9ec5d8]">✦</strong> Recurso cênico / sensorial
            </span>
          </div>

          {/* Claims list */}
          <ul className="space-y-4">
            {SCIENTIFIC_CLAIMS.map((claim, idx) => (
              <li key={idx} className="border-b border-white/8 pb-3.5 last:border-b-0 last:pb-0">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 text-sm font-semibold shrink-0 ${
                      claim.symbol === '●'
                        ? 'text-[#a5d678]'
                        : claim.symbol === '◐'
                          ? 'text-[#e4bf6b]'
                          : 'text-[#9ec5d8]'
                    }`}
                    aria-label={
                      claim.symbol === '●'
                        ? 'Baseado em fonte'
                        : claim.symbol === '◐'
                          ? 'Aproximação'
                          : 'Recurso cênico'
                    }
                  >
                    {claim.symbol}
                  </span>
                  <div className="space-y-1">
                    <h3 className="font-medium text-[#f1f5ee]">{claim.title}</h3>
                    <p className="text-[#c2cec0] text-[13px]">{claim.detail}</p>
                    {claim.source && (
                      <p className="text-[12px] text-[#95a693]">Fonte: {claim.source}</p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-lg bg-[#90be68] text-[#0d120e] font-medium text-sm hover:bg-[#a4cf7c] transition-colors"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
