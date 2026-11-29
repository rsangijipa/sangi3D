import { RotateCcw, Volume2 } from 'lucide-react';

interface OpeningOverlayProps {
  visible: boolean;
  loading: boolean;
  progress: number;
  phrase: string;
  loadError: string | null;
  onEnter: () => void;
  onRetry: () => void;
}

export function OpeningOverlay({
  visible,
  loading,
  progress,
  phrase,
  loadError,
  onEnter,
  onRetry,
}: OpeningOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12100e]/94 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opening-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#1a1714] p-7 shadow-2xl sm:p-9">
        <div className="mb-3 flex items-center gap-2 text-xs text-[#b8afa6]">
          <span>Laboratório sensorial 3D</span>
          <span aria-hidden="true">·</span>
          <span>Madeira, metal, pedra, vidro e tecido</span>
        </div>

        <h1
          id="opening-title"
          className="font-display text-3xl font-medium tracking-tight text-[#f4efea] sm:text-4xl"
          style={{ textWrap: 'balance' }}
        >
          Sala de superfícies sonoras
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-[#cfc6bd] sm:text-base">
          Experimente cinco superfícies físicas em tempo real. Bata, raspe,
          toque e compare timbres lado a lado modulados por força, tensão e
          amortecimento.
        </p>

        <div className="mt-5 grid grid-cols-5 gap-2 border-y border-white/10 py-3.5 text-center text-xs text-[#b8afa6]">
          <div>
            <div className="mx-auto mb-1.5 h-2.5 w-6 rounded-sm bg-[#b87a46]" />
            <span>Madeira</span>
          </div>
          <div>
            <div className="mx-auto mb-1.5 h-2.5 w-6 rounded-sm bg-[#d49b54]" />
            <span>Metal</span>
          </div>
          <div>
            <div className="mx-auto mb-1.5 h-2.5 w-6 rounded-sm bg-[#8d9196]" />
            <span>Pedra</span>
          </div>
          <div>
            <div className="mx-auto mb-1.5 h-2.5 w-6 rounded-sm bg-[#9ac7d4]" />
            <span>Vidro</span>
          </div>
          <div>
            <div className="mx-auto mb-1.5 h-2.5 w-6 rounded-sm bg-[#c8bfb0]" />
            <span>Tecido</span>
          </div>
        </div>

        {loadError ? (
          <div
            className="mt-6 rounded-xl border border-red-400/30 bg-red-950/35 p-4 text-sm text-red-100"
            role="alert"
          >
            <p className="font-medium">Não foi possível iniciar a cena 3D</p>
            <p className="mt-1 text-xs text-red-200/80">{loadError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d49b54] px-4 py-2 text-sm font-medium text-[#141210] transition hover:bg-[#e1ab65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4efea]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : loading ? (
          <div className="mt-6" aria-live="polite">
            <div className="mb-2 flex items-center justify-between text-xs text-[#cfc6bd]">
              <span>{phrase}</span>
              <span className="font-mono-tabular">{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-[#d49b54] transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-[#b8afa6]">
              <Volume2 className="h-4 w-4 text-[#d49b54]" aria-hidden="true" />
              <span>Áudio sintetizado em tempo real ao entrar</span>
            </div>
            <button
              type="button"
              onClick={onEnter}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#d49b54] px-6 py-2.5 text-sm font-semibold text-[#141210] transition hover:bg-[#e1ab65] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4efea] whitespace-nowrap shrink-0"
            >
              Entrar no laboratório
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
