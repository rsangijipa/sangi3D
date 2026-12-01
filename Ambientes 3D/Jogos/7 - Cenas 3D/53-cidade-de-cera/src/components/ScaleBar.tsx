import React from 'react';

interface ScaleBarProps {
  pixelsPerCm: number;
  visible: boolean;
}

const NICE_STEPS_CM = [0.2, 0.5, 1, 2, 5, 10, 20];

export const ScaleBar: React.FC<ScaleBarProps> = ({ pixelsPerCm, visible }) => {
  if (!visible || !Number.isFinite(pixelsPerCm) || pixelsPerCm <= 0) {
    return null;
  }

  // Pick a clean scale bar width between 56px and 136px
  let chosenCm = 2;
  for (const candidate of NICE_STEPS_CM) {
    const px = candidate * pixelsPerCm;
    if (px >= 56 && px <= 136) {
      chosenCm = candidate;
      break;
    }
    if (px < 56) {
      chosenCm = candidate;
    }
  }

  const widthPx = Math.max(44, Math.min(160, Math.round(chosenCm * pixelsPerCm)));
  const label = chosenCm < 1 ? `${Math.round(chosenCm * 10)} mm` : `${chosenCm} cm`;

  return (
    <div
      className="pointer-events-none select-none flex flex-col gap-1 px-3 py-2 rounded-lg border border-[#e7d4a8]/15 bg-[#121510]/88 text-[#efe7d6]"
      aria-label={`Barra de escala métrica: ${label}`}
    >
      <div className="flex items-center gap-2.5">
        <div
          className="relative h-2 border-x border-b border-[#e5b34f]"
          style={{ width: `${widthPx}px` }}
        >
          <div className="absolute left-1/2 bottom-0 w-px h-1 bg-[#e5b34f]/70" />
        </div>
        <span className="font-mono-tabular text-xs font-semibold tracking-tight text-[#f3dfb0] whitespace-nowrap">
          {label}
        </span>
      </div>
      <span className="text-[11px] leading-tight text-[#c4bca8]">
        Escala anatômica no plano focal · cavidade ilustrativa
      </span>
    </div>
  );
};
