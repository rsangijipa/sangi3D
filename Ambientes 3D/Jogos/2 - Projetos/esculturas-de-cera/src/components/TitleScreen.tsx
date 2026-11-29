import { ArrowRight, BookOpen } from 'lucide-react';

interface TitleScreenProps {
  onEnter: (guided: boolean) => void;
}

export function TitleScreen({ onEnter }: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10 md:p-14"
      style={{
        background:
          'linear-gradient(95deg, rgba(16, 13, 11, 0.90) 0%, rgba(16, 13, 11, 0.68) 44%, rgba(16, 13, 11, 0.12) 100%)',
      }}
    >
      <div className="flex items-center gap-3 text-xs tracking-wide text-[#d4c4b0]">
        <svg
          width="28"
          height="28"
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M16 3C16 3 11 9.5 11 13.5C11 16.26 13.24 18.5 16 18.5C18.76 18.5 21 16.26 21 13.5C21 9.5 16 3 16 3Z"
            fill="#E29B45"
          />
          <path
            d="M9 20H23L21.5 28H10.5L9 20Z"
            stroke="#F5EFE6"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M7 28H25"
            stroke="#C9A35B"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        <span>Laboratório sensorial 3D</span>
        <span aria-hidden="true">·</span>
        <span>Ateliê de cera</span>
      </div>

      <div className="max-w-xl my-auto">
        <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-normal tracking-tight text-[#f7f1e7] leading-[1.08] [text-wrap:balance]">
          Esculturas de cera
        </h1>
        <p className="mt-4 text-base sm:text-lg text-[#d8cab8] leading-relaxed max-w-md">
          Aqueça a cera no cadinho de cobre, despeje nos moldes do ateliê,
          solidifique no resfriador e entalhe ou pinte cada detalhe à mão.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onEnter(false)}
            className="min-h-[46px] px-6 py-3 rounded-lg bg-[#e29b45] hover:bg-[#ebaa59] text-[#17120e] font-semibold text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5efe6] cursor-pointer whitespace-nowrap"
          >
            <span>Entrar na oficina</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onEnter(true)}
            className="min-h-[46px] px-5 py-3 rounded-lg bg-[#231d19] hover:bg-[#2f2721] border border-[#f5efe6]/20 text-[#f5efe6] font-medium text-sm inline-flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e29b45] cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#e29b45]" aria-hidden="true" />
            <span>Entrar com guia</span>
          </button>
        </div>
      </div>

      <p className="text-xs sm:text-sm text-[#c4b4a0] tracking-wide">
        Arraste para girar · Scroll para aproximar · Enter para entrar · H para ocultar controles
      </p>
    </div>
  );
}
