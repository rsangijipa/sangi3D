import React, { useEffect } from 'react';
import { X, BookOpen, AlertTriangle, CheckCircle2, CircleDot, Sparkles } from 'lucide-react';
import {
  REALITY_ITEMS,
  REFERENCE_SOURCES,
  ScientificStatus,
  THREE_PINNED_VERSION,
} from '../data/nestData';
import { TelemetrySnapshot } from '../scene/NestSceneController';

interface RealityModalProps {
  open: boolean;
  onClose: () => void;
  telemetry: TelemetrySnapshot | null;
}

function StatusGlyph({ status }: { status: ScientificStatus }) {
  if (status === 'fonte') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d7e5b8] shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#9bc46c]" aria-hidden="true" />
        <span>● Com base em fonte</span>
      </span>
    );
  }
  if (status === 'aprox') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f0cf8b] shrink-0">
        <CircleDot className="w-3.5 h-3.5 text-[#e0a63b]" aria-hidden="true" />
        <span>◐ Aproximação / escala</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c5d0dc] shrink-0">
      <Sparkles className="w-3.5 h-3.5 text-[#8eb1d6]" aria-hidden="true" />
      <span>✦ Recurso visual</span>
    </span>
  );
}

export const RealityModal: React.FC<RealityModalProps> = ({ open, onClose, telemetry }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/72"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reality-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-xl border border-[#e7d4a8]/20 bg-[#151813] text-[#f3ece0] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#e7d4a8]/12">
          <div>
            <h2 id="reality-modal-title" className="font-display text-xl sm:text-2xl font-semibold text-[#f7ebd1]">
              O que é real aqui
            </h2>
            <p className="text-xs sm:text-sm text-[#c2b9a5] mt-0.5">
              Transparência científica sobre o modelo 3D de <em>Tetragonisca angustula</em> (Jataí)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[#e7d4a8]/15 bg-[#1e221b] text-[#efe7d6] hover:bg-[#2a2f26] focus-visible:outline-2 focus-visible:outline-[#f0bc58]"
            aria-label="Fechar janela O que é real aqui"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto drawer-scroll p-5 space-y-6 text-sm leading-relaxed">
          {/* Disclaimer box */}
          <div className="flex items-start gap-3 p-4 rounded-lg border border-[#e0a63b]/35 bg-[#261f12] text-[#f6e6c4]">
            <AlertTriangle className="w-5 h-5 text-[#e6ad42] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-[#fbe9c2]">Finalidade educativa — limites de uso</p>
              <p className="text-xs sm:text-sm text-[#e5d5b3]">
                Este modelo é uma reconstituição anatômica didática e <strong>não serve para identificação taxonômica de espécies</strong>, nem para orientar decisões sobre manejo, resgate ou consumo de mel e pólen.
              </p>
            </div>
          </div>

          {/* Apis vs Jatai comparison */}
          <section className="space-y-2.5">
            <h3 className="text-base font-semibold text-[#f5dfb0]">
              Por que não há favos hexagonais verticais? (Jataí × <em>Apis mellifera</em>)
            </h3>
            <p className="text-[#d6cebc]">
              Um equívoco visual comum é representar abelhas sem ferrão com os favos verticais pendurados típicos de <em>Apis mellifera</em>. Na jataí (<em>Tetragonisca angustula</em>), os <strong>favos de cria são discos horizontais empilhados</strong> com células voltadas para cima, envolvidos por lâminas de cerume (invólucro). Já o mel e o pólen nunca ficam nos favos de cria: são armazenados à parte em <strong>potes ovoides</strong> periféricos.
            </p>
          </section>

          {/* Classification list */}
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-[#f5dfb0]">
              Classificação de cada elemento na cena
            </h3>
            <div className="divide-y divide-[#e7d4a8]/10 border border-[#e7d4a8]/12 rounded-lg bg-[#1a1e18]">
              {REALITY_ITEMS.map((item) => (
                <div key={item.label} className="p-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[#f4ecdc]">{item.label}</span>
                    <StatusGlyph status={item.status} />
                  </div>
                  <p className="text-xs sm:text-sm text-[#bfb7a4]">{item.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Sources */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-base font-semibold text-[#f5dfb0]">
              <BookOpen className="w-4 h-4 text-[#e0a63b]" aria-hidden="true" />
              <h3>Fontes consultadas</h3>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[#d0c8b6]">
              {REFERENCE_SOURCES.map((src) => (
                <li key={src.citation} className="p-3 rounded-lg bg-[#1a1e18] border border-[#e7d4a8]/10">
                  <p className="text-[#f1e9d8]">{src.citation}</p>
                  <p className="text-xs text-[#a9a290] mt-1">{src.focus}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Technical spec footer */}
          <section className="pt-3 border-t border-[#e7d4a8]/12 flex flex-wrap items-center justify-between gap-2 text-xs text-[#a9a290] font-mono-tabular">
            <span>Motor 3D: Three.js v{THREE_PINNED_VERSION} (offline, geração procedural)</span>
            {telemetry && (
              <span>
                Qualidade: {telemetry.resolvedQuality.toUpperCase()} · {telemetry.triangles.toLocaleString('pt-BR')} triângulos · {telemetry.drawCalls} draw calls
              </span>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
