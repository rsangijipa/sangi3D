import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface GuidedStep {
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}

interface GuidedTourHintProps {
  showFirstHint: boolean;
  onDismissFirstHint: () => void;
  guidedActive: boolean;
  stepIndex: number;
  steps: GuidedStep[];
  onStepChange: (nextIndex: number) => void;
  onCloseGuided: () => void;
}

export function GuidedTourHint({
  showFirstHint,
  onDismissFirstHint,
  guidedActive,
  stepIndex,
  steps,
  onStepChange,
  onCloseGuided,
}: GuidedTourHintProps) {
  if (!showFirstHint && !guidedActive) return null;

  if (guidedActive && steps[stepIndex]) {
    const step = steps[stepIndex];
    return (
      <aside
        className="pointer-events-auto fixed left-1/2 top-24 z-30 w-[min(420px,calc(100vw-24px))] -translate-x-1/2 rounded-xl border border-white/14 bg-[#171411]/95 p-4 shadow-xl"
        aria-label="Modo guiado opcional"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs text-[#d49b54]">
              Guia sensorial · Passo {stepIndex + 1} de {steps.length}
            </div>
            <h2 className="mt-0.5 text-sm font-semibold text-[#f4efea]">
              {step.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCloseGuided}
            aria-label="Fechar guia"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#b8afa6] hover:bg-white/10 hover:text-[#f4efea] focus-visible:outline-2 focus-visible:outline-[#f4efea]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[#cfc6bd]">
          {step.body}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={step.onAction}
            className="inline-flex min-h-[38px] items-center rounded-lg bg-[#d49b54] px-3.5 py-1.5 text-xs font-semibold text-[#141210] transition hover:bg-[#e1ab65] focus-visible:outline-2 focus-visible:outline-[#f4efea]"
          >
            {step.actionLabel}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => onStepChange(stepIndex - 1)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/12 px-2.5 text-xs text-[#cfc6bd] transition hover:bg-white/10 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Anterior</span>
            </button>
            {stepIndex < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => onStepChange(stepIndex + 1)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-white/12 px-2.5 text-xs text-[#f4efea] transition hover:bg-white/10"
              >
                <span>Próximo</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onCloseGuided}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-white/12 px-3 text-xs text-[#f4efea] transition hover:bg-white/10"
              >
                Concluir
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  if (showFirstHint) {
    return (
      <div
        className="pointer-events-auto fixed bottom-24 left-1/2 z-20 flex w-[min(460px,calc(100vw-24px))] -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-[#d49b54]/35 bg-[#171411]/95 px-4 py-2.5 shadow-lg"
        role="status"
      >
        <p className="text-xs leading-snug text-[#efe8e0]">
          Clique em qualquer superfície da bancada para ouvir e ver a resposta
          acústica, ou arraste no vazio para girar a câmera.
        </p>
        <button
          type="button"
          onClick={onDismissFirstHint}
          className="min-h-[36px] shrink-0 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#d49b54] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f4efea] whitespace-nowrap"
        >
          Pular guia
        </button>
      </div>
    );
  }

  return null;
}
