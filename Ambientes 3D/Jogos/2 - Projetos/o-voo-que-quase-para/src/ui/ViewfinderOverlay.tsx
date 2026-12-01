import React from 'react';
import { X } from 'lucide-react';
import { BIRD_FOCUS_PARTS, type BirdFocusPartId } from '../scene/hummingbird';
import type { BirdTelemetry, FeederNode } from '../simulation/flightSim';
import type { ProjectedFocusPoint } from '../scene/SceneController';

interface ViewfinderOverlayProps {
  telemetry: BirdTelemetry;
  feeders: FeederNode[];
  projectedFocus: ProjectedFocusPoint[];
  showFocusPoints: boolean;
  activeFocusPart: BirdFocusPartId | null;
  timeScale: 1 | 0.25;
  collapsed: boolean;
  onSelectFocusPart: (part: BirdFocusPartId | null) => void;
}

export const ViewfinderOverlay: React.FC<ViewfinderOverlayProps> = ({
  telemetry,
  projectedFocus,
  showFocusPoints,
  activeFocusPart,
  timeScale,
  collapsed,
  onSelectFocusPart,
}) => {
  if (collapsed) return null;

  const activeInfo = activeFocusPart ? BIRD_FOCUS_PARTS[activeFocusPart] : null;
  const shutterText = timeScale < 0.5 ? '1/4000s · 0,25×' : '1/1000s · 1×';
  const wingHz = Math.round(telemetry.wingFreqHz);
  const energyPct = Math.round(telemetry.energy);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Discreet photographic viewfinder corner brackets (100% unobtrusive center) */}
      <div className="absolute inset-x-4 top-16 bottom-24 sm:inset-x-8 sm:top-20 sm:bottom-24">
        <div className="absolute top-0 left-0 h-5 w-5 border-t border-l border-[#f0ddb8]/30" />
        <div className="absolute top-0 right-0 h-5 w-5 border-t border-r border-[#f0ddb8]/30" />
        <div className="absolute bottom-0 left-0 h-5 w-5 border-b border-l border-[#f0ddb8]/30" />
        <div className="absolute bottom-0 right-0 h-5 w-5 border-b border-r border-[#f0ddb8]/30" />

        {/* Quiet unboxed viewfinder optical readout (bottom-left of frame) */}
        <div className="absolute bottom-2 left-3 hidden sm:flex items-center gap-3 text-[11px] text-[#e7dec8]/80 font-mono-tabular">
          <span>MACRO 90mm f/2.8</span>
          <span aria-hidden="true">·</span>
          <span>{shutterText}</span>
          <span aria-hidden="true">·</span>
          <span>{wingHz > 0 ? `${wingHz} Hz` : 'Poleiro'}</span>
          <span aria-hidden="true">·</span>
          <span>Reserva {energyPct}%</span>
        </div>

        {/* Quiet unboxed behavioral state line (bottom-right of frame) */}
        <div className="absolute bottom-2 right-3 hidden md:flex items-center gap-2 text-[11px] text-[#e7dec8]/80">
          <span className="text-[#f3ca78] font-medium">{telemetry.stateLabel}</span>
          {telemetry.targetFeederId && (
            <>
              <span aria-hidden="true">·</span>
              <span>Alvo Flor {telemetry.targetFeederId}</span>
            </>
          )}
        </div>
      </div>

      {/* Interactive 3D-projected macro focus points over the hummingbird */}
      {showFocusPoints &&
        projectedFocus.map((pt) => {
          if (!pt.visible) return null;
          const info = BIRD_FOCUS_PARTS[pt.id];
          const isSelected = activeFocusPart === pt.id;
          return (
            <button
              key={pt.id}
              type="button"
              onClick={() => onSelectFocusPart(isSelected ? null : pt.id)}
              aria-label={`Focar em ${info.label}: ${info.shortNote}`}
              aria-pressed={isSelected}
              style={{
                transform: `translate3d(${pt.x}px, ${pt.y}px, 0) translate(-50%, -50%)`,
              }}
              className={`pointer-events-auto absolute top-0 left-0 flex items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                isSelected
                  ? 'h-11 w-11 border border-amber-300 bg-amber-400/20 text-amber-100'
                  : 'h-11 w-11 text-[#f3efe6]/85 hover:text-amber-200'
              }`}
            >
              {/* Crisp static camera AF reticle brackets (zero pulsing animation) */}
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                  isSelected
                    ? 'border-amber-300 bg-amber-300/25'
                    : 'border-[#f3e6ca]/70 bg-[#121613]/45'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-200" />
              </span>
              <span className="sr-only">{info.label}</span>
            </button>
          );
        })}

      {/* Focused anatomy note card (appears cleanly at bottom-left above dock only when a focus point is active) */}
      {activeInfo && (
        <div
          role="region"
          aria-label={`Observação de foco: ${activeInfo.label}`}
          className="pointer-events-auto hud-surface absolute bottom-24 left-4 right-4 sm:left-8 sm:right-auto sm:max-w-sm rounded-xl px-4 py-3 text-left"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-amber-300/90">
                Ponto de foco macro · {telemetry.stateLabel}
              </p>
              <h3 className="mt-0.5 text-sm font-semibold text-[#f8f3e8]">{activeInfo.label}</h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectFocusPart(null)}
              aria-label="Fechar foco macro"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#d8d0be] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#dfd8c7]/90">{activeInfo.detail}</p>
        </div>
      )}
    </div>
  );
};
