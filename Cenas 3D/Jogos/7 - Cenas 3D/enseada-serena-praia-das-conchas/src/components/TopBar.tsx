import React from 'react';
import {
  Camera,
  EyeOff,
  Maximize2,
  Minimize2,
  MessageSquare,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CameraPresetId, LightPresetId } from '../beach/types';

interface TopBarProps {
  discoveredCount: number;
  totalSpecies: number;
  totalCollected: number;
  lightPreset: LightPresetId;
  cameraPreset: CameraPresetId;
  muted: boolean;
  voiceGuide: boolean;
  isFullscreen: boolean;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onCycleCamera: () => void;
  onToggleFullscreen: () => void;
  onCollapseHUD: () => void;
}

const CAMERA_LABELS: Record<CameraPresetId, string> = {
  geral: 'Vista Geral',
  beira: 'Beira d’Água',
  perto: 'De Perto',
  cima: 'De Cima',
};

export const TopBar: React.FC<TopBarProps> = ({
  discoveredCount,
  totalSpecies,
  totalCollected,
  lightPreset,
  cameraPreset,
  muted,
  voiceGuide,
  isFullscreen,
  onToggleMute,
  onToggleVoice,
  onCycleCamera,
  onToggleFullscreen,
  onCollapseHUD,
}) => {
  const isNight = lightPreset === 'luar';
  const surfaceClass = isNight
    ? 'bg-[#132233]/90 text-[#eef4fa] border-white/14'
    : 'bg-[#fcf8f1]/90 text-[#1d2c35] border-[#26353d]/12';
  const subtleText = isNight ? 'text-[#a6bdd4]' : 'text-[#54656e]';
  const btnClass = isNight
    ? 'hover:bg-white/12 text-[#e8f0f8]'
    : 'hover:bg-[#1d2c35]/8 text-[#22333d]';
  const activeVoiceClass = isNight
    ? 'bg-[#2a7f8a]/35 text-[#8ce6ec]'
    : 'bg-[#0d7c85]/14 text-[#0a636b]';

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-center px-3 safe-top">
      <div
        className={`pointer-events-auto flex w-full max-w-[1120px] items-center justify-between gap-3 rounded-2xl border px-4 py-2 shadow-[0_6px_24px_rgba(16,28,38,0.12)] transition-colors duration-300 ${surfaceClass}`}
      >
        {/* Zone 1: Brand Title & Unboxed Discovery Metadata */}
        <div className="flex min-w-0 items-baseline gap-3">
          <h1 className="font-display truncate text-lg font-semibold tracking-tight sm:text-xl">
            Enseada Serena
          </h1>
          <div className={`hidden items-center gap-2 text-xs font-medium sm:flex ${subtleText}`}>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">
              {discoveredCount}/{totalSpecies} espécies
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">{totalCollected} na cesta</span>
          </div>
        </div>

        {/* Zone 2: Accessible Quick Actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label={`Mudar ponto de vista. Atual: ${CAMERA_LABELS[cameraPreset]}`}
            title="Mudar ponto de vista"
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${btnClass}`}
          >
            <Camera className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="hidden md:inline">{CAMERA_LABELS[cameraPreset]}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Ativar som do mar' : 'Silenciar som'}
            aria-pressed={!muted}
            title={muted ? 'Ativar som' : 'Silenciar'}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${btnClass}`}
          >
            {muted ? (
              <VolumeX className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">{muted ? 'Sem Som' : 'Som'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={voiceGuide ? 'Desativar voz guia' : 'Ativar instruções por voz'}
            aria-pressed={voiceGuide}
            title="Instruções por voz"
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              voiceGuide ? activeVoiceClass : btnClass
            }`}
          >
            <MessageSquare className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="hidden lg:inline">Voz</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl px-2.5 text-sm font-medium transition-colors shrink-0 ${btnClass}`}
          >
            {isFullscreen ? (
              <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onCollapseHUD}
            aria-label="Recolher controles (tecla H)"
            title="Recolher controles (H)"
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${btnClass}`}
          >
            <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="hidden sm:inline">Recolher</span>
          </button>
        </div>
      </div>
    </header>
  );
};
