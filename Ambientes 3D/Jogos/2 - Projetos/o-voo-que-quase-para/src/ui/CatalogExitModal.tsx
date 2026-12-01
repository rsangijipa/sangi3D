import React from 'react';
import { ArrowLeft, Play, RotateCcw } from 'lucide-react';
import type { ScenarioId } from '../persistence/storage';

interface CatalogExitModalProps {
  open: boolean;
  onResume: () => void;
  onStartScenario: (scenario: ScenarioId) => void;
  onRestart: () => void;
}

export const CatalogExitModal: React.FC<CatalogExitModalProps> = ({
  open,
  onResume,
  onStartScenario,
  onRestart,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="catalog-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d110e]/85 p-4"
    >
      <div className="hud-surface w-full max-w-lg rounded-2xl p-6 text-[#f2ece0]">
        <p className="text-xs text-amber-300/90">Macro e Fauna · Experiência Educativa 8+</p>
        <h2 id="catalog-modal-title" className="font-display mt-1 text-2xl font-medium text-[#fbf6eb]">
          O Voo que Quase Para
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#d7d0bf]">
          Uma cena macro interativa sobre a coordenação entre postura, batimento alar em oito,
          seleção de rotas por splines e recuperação energética no poleiro.
        </p>

        <div className="mt-5 space-y-2 border-t border-white/10 pt-4">
          <p className="text-xs font-medium text-[#c5beae]">Escolher ponto de entrada</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                { id: 'primeira-rota', title: 'Primeira Rota', note: '3 flores em corredor aberto' },
                { id: 'obstaculos', title: 'Obstáculos', note: 'Desvios e custo extra' },
                { id: 'livre', title: 'Modo Livre', note: 'Exploração sem metas' },
              ] as Array<{ id: ScenarioId; title: string; note: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onStartScenario(item.id)}
                className="min-h-[56px] rounded-xl border border-white/12 bg-white/6 px-3 py-2.5 text-left transition-colors hover:border-amber-300/45 hover:bg-amber-400/15 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                <div className="text-xs font-semibold text-[#f8f2e4]">{item.title}</div>
                <div className="mt-0.5 text-[11px] text-[#bdb6a5]">{item.note}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-[44px] items-center gap-2 rounded-xl bg-white/8 px-4 py-2 text-xs font-medium text-[#ebe4d4] hover:bg-white/14 focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <RotateCcw className="h-4 w-4" />
            Reiniciar cena
          </button>

          <button
            type="button"
            onClick={onResume}
            className="flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-xs font-semibold text-[#18150f] hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-amber-200"
          >
            <Play className="h-4 w-4" />
            Voltar à varanda
          </button>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-[#9e988a]">
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          Experiência autônoma sem cadastro. Preferências são salvas apenas no navegador.
        </p>
      </div>
    </div>
  );
};
