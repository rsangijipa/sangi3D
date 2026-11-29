import React from 'react';
import { RefreshCw } from 'lucide-react';

interface LoadingOverlayProps {
  loading: boolean;
  progress: number;
  phrase: string;
  contextLost: boolean;
  onRecoverLight: () => void;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  loading,
  progress,
  phrase,
  contextLost,
  onRecoverLight,
}) => {
  if (contextLost) {
    return (
      <div
        role="alert"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b130f]/95 p-6"
      >
        <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121e18] p-7 text-center shadow-2xl">
          <h2 className="font-display text-2xl font-semibold text-[#f2efe6]">
            A renderização foi interrompida
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#c6d2ca]">
            O contexto gráfico do navegador foi perdido ou pausado pelo dispositivo. Você pode
            retomar a floresta no modo Leve para manter o movimento fluido.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRecoverLight}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#c9b37a] px-5 py-2.5 text-sm font-semibold text-[#111c16] transition-colors hover:bg-[#d8c48d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d8c48d]"
            >
              <RefreshCw className="h-4 w-4" />
              Usar modo Leve
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!loading) return null;

  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0c1510] px-6 transition-opacity duration-500"
    >
      <div className="w-full max-w-sm text-center">
        <p className="text-xs font-medium tracking-[0.18em] text-[#b4c4b9]">
          Ambiente 29
        </p>
        <h1 className="font-display mt-2 text-3xl font-medium tracking-tight text-[#f4f0e4] sm:text-4xl">
          Floresta de Bambu ao Amanhecer
        </h1>
        <p className="mt-4 min-h-[24px] text-sm text-[#c4d2c7]">{phrase}</p>

        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-[#c9b37a] transition-all duration-300 ease-out"
            style={{ width: `${Math.max(8, Math.min(100, progress))}%` }}
          />
        </div>
        <p className="font-mono-tabular mt-2.5 text-xs text-[#91a397]">
          {Math.round(progress)}%
        </p>
      </div>
    </div>
  );
};
