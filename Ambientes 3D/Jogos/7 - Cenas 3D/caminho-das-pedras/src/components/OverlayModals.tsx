import { AlertTriangle, Play, RotateCcw, SlidersHorizontal, LogOut } from 'lucide-react';
import type { AppPhase } from '../engine/types.ts';

interface OverlayModalsProps {
  phase: AppPhase;
  errorMessage: string | null;
  contextLost: boolean;
  onEnter: (withHint: boolean) => void;
  onResume: () => void;
  onOpenSettings: () => void;
  onResetAll: () => void;
  onExitToOpening: () => void;
  onRetryInit: () => void;
  onSwitchEconomic: () => void;
}

export function OverlayModals({
  phase,
  errorMessage,
  contextLost,
  onEnter,
  onResume,
  onOpenSettings,
  onResetAll,
  onExitToOpening,
  onRetryInit,
  onSwitchEconomic,
}: OverlayModalsProps) {
  if (contextLost) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Contexto gráfico perdido"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#141615]/88 p-4"
      >
        <div className="w-full max-w-md rounded-2xl border border-[#f4f1ea]/15 bg-[#1a1d1b] p-6 text-[#f4f1ea] shadow-2xl">
          <div className="mb-3 flex items-center gap-2.5 text-[#ecc07c]">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">
              Contexto gráfico interrompido
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-[#cfcac0]">
            O navegador suspendeu a renderização 3D temporariamente. Você pode alternar para o perfil Econômico ou recarregar a cena.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onSwitchEconomic}
              className="min-h-[44px] flex-1 rounded-lg bg-[#d4b98c] px-4 py-2 text-sm font-semibold text-[#161817] hover:bg-[#e1caa3]"
            >
              Usar perfil Econômico
            </button>
            <button
              type="button"
              onClick={onRetryInit}
              className="min-h-[44px] rounded-lg border border-[#f4f1ea]/15 bg-[#232624] px-4 py-2 text-sm font-medium text-[#f4f1ea] hover:bg-[#2d312e]"
            >
              Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Erro ao carregar ambiente"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#141615]/95 p-4"
      >
        <div className="w-full max-w-md rounded-2xl border border-[#f4f1ea]/15 bg-[#1a1d1b] p-6 text-[#f4f1ea] shadow-2xl">
          <div className="mb-3 flex items-center gap-2.5 text-[#ecc07c]">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold">
              Não foi possível iniciar a cena 3D
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-[#cfcac0]">
            {errorMessage ||
              'Verifique se o WebGL está habilitado no seu navegador e tente novamente.'}
          </p>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onRetryInit}
              className="min-h-[44px] rounded-lg bg-[#d4b98c] px-5 py-2 text-sm font-semibold text-[#161817] hover:bg-[#e1caa3]"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'loading') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#161817]/95 p-6 text-center text-[#f4f1ea]"
      >
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          Caminho das pedras
        </h2>
        <p className="mt-2 text-sm text-[#b7b2a6]">
          Preparando seixos, margem de areia e luz natural…
        </p>
      </div>
    );
  }

  if (phase === 'opening') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Abertura — Caminho das pedras"
        className="fixed inset-0 z-40 flex items-end justify-center bg-gradient-to-t from-[#121413]/85 via-[#121413]/35 to-transparent p-4 pb-10 sm:items-center sm:p-6"
      >
        <div className="w-full max-w-lg rounded-2xl border border-[#f4f1ea]/15 bg-[#161817]/92 p-6 text-[#f4f1ea] shadow-2xl sm:p-8">
          <p className="text-xs font-medium text-[#d4b98c]">
            Ambiente contemplativo · Sangi-123
          </p>
          <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#f4f1ea] sm:text-4xl [text-wrap:balance]">
            Caminho das pedras
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#cfcac0]">
            Escolha seixos na margem, sinta o peso e o atrito de cada forma convexa e construa seu próprio equilíbrio sobre a plataforma à beira d’água — sem pressa, sem pontuação.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => onEnter(true)}
              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#d4b98c] px-5 py-2.5 text-sm font-semibold text-[#161817] transition-colors hover:bg-[#e1caa3] whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Entrar no ambiente</span>
            </button>
            <button
              type="button"
              onClick={() => onEnter(false)}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl border border-[#f4f1ea]/16 bg-[#222523] px-4 py-2.5 text-sm font-medium text-[#e7e2d8] transition-colors hover:bg-[#2d312e] whitespace-nowrap"
            >
              Modo livre direto
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'paused') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Experiência pausada"
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#121413]/75 p-4"
      >
        <div className="w-full max-w-sm rounded-2xl border border-[#f4f1ea]/15 bg-[#161817]/96 p-6 text-[#f4f1ea] shadow-2xl">
          <h2 className="font-display text-xl font-semibold">Pausa</h2>
          <p className="mt-1 text-xs text-[#b7b2a6]">
            A simulação física está suspensa. O seu arranjo permanece preservado.
          </p>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={onResume}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#d4b98c] px-4 py-2 text-sm font-semibold text-[#161817] hover:bg-[#e1caa3]"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Retomar</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#f4f1ea]/12 bg-[#202321] px-4 py-2 text-sm font-medium text-[#e7e2d8] hover:bg-[#2b2f2c]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#d4b98c]" aria-hidden="true" />
              <span>Ajustes e qualidade</span>
            </button>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#f4f1ea]/12 bg-[#202321] px-4 py-2 text-sm font-medium text-[#e7e2d8] hover:bg-[#2b2f2c]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reiniciar pedras</span>
            </button>
            <button
              type="button"
              onClick={onExitToOpening}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#f4f1ea]/10 bg-transparent px-4 py-2 text-sm font-medium text-[#b7b2a6] hover:bg-[#202321] hover:text-[#f4f1ea]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Voltar à abertura</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
