import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Droplets,
  Hand,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  ToyBrick,
  Undo2,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { BathEngineState, InteractionTool, SensorySettings } from '../types/bath';

interface BathHUDProps {
  state: BathEngineState;
  settings: SensorySettings;
  collapsed: boolean;
  isFullscreen: boolean;
  toysOpen: boolean;
  onToggleCollapse: () => void;
  onSelectTool: (tool: InteractionTool) => void;
  onToggleFaucet: () => void;
  onAdjustWater: (delta: number) => void;
  onSetWaterLevel: (level: number) => void;
  onToggleToys: () => void;
  onCycleCamera: () => void;
  onUndo: () => void;
  onReset: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenSettings: () => void;
  onToggleFullscreen: () => void;
}

const CAMERA_LABELS: Record<BathEngineState['cameraPreset'], string> = {
  geral: 'Geral',
  agua: 'Perto',
  patinhos: 'Patinhos',
  cima: 'De Cima',
};

export const BathHUD: React.FC<BathHUDProps> = ({
  state,
  settings,
  collapsed,
  isFullscreen,
  toysOpen,
  onToggleCollapse,
  onSelectTool,
  onToggleFaucet,
  onAdjustWater,
  onSetWaterLevel,
  onToggleToys,
  onCycleCamera,
  onUndo,
  onReset,
  onToggleMute,
  onTogglePause,
  onOpenSettings,
  onToggleFullscreen,
}) => {
  const isNight = settings.lightingMood === 'noite';

  // Solid translucent surfaces (no backdrop-filter over WebGL to preserve silky FPS)
  const barSurface = isNight
    ? 'bg-[#192736]/92 text-[#f1f6fa] border-white/14 shadow-[0_8px_28px_rgba(0,0,0,0.35)]'
    : 'bg-[#fffdf9]/94 text-[#1e323d] border-[#1e323d]/10 shadow-[0_8px_28px_rgba(25,52,65,0.12)]';

  const subtleBtn = isNight
    ? 'bg-white/8 hover:bg-white/14 text-[#f1f6fa]'
    : 'bg-[#eef5f5] hover:bg-[#e1eeee] text-[#1e323d]';

  if (collapsed) {
    return (
      <div className="fixed bottom-4 right-4 z-20 safe-bottom pointer-events-auto">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Mostrar controles"
          className={`min-h-[46px] px-4 py-2.5 rounded-full border font-semibold text-sm flex items-center gap-2 cursor-pointer transition-transform active:scale-95 ${barSurface}`}
        >
          <ChevronUp className="w-4 h-4 text-[#0d9488]" />
          <span>Mostrar controles</span>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* TOP COMPACT IMMERSIVE BAR */}
      <header className="fixed top-0 inset-x-0 z-20 safe-top px-3 sm:px-5 pointer-events-none">
        <div className="max-w-[1160px] mx-auto flex flex-col items-center gap-2">
          <div
            className={`pointer-events-auto w-full rounded-2xl border px-3 sm:px-4 py-2 flex items-center justify-between gap-2 ${barSurface}`}
          >
            {/* Brand Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#0d9488] text-white flex items-center justify-center shrink-0">
                <Droplets className="w-5 h-5" />
              </div>
              <span className="font-display text-base sm:text-lg font-bold tracking-tight truncate">
                Banho de Espuma
              </span>
            </div>

            {/* Compact Accessible Utility Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <IconBtn
                label="Desfazer"
                onClick={onUndo}
                disabled={!state.canUndo}
                className={subtleBtn}
                icon={<Undo2 className="w-4 h-4" />}
              />
              <IconBtn
                label="Reiniciar"
                onClick={onReset}
                className={subtleBtn}
                icon={<RotateCcw className="w-4 h-4" />}
              />
              <IconBtn
                label={state.isPaused ? 'Continuar' : 'Pausar'}
                onClick={onTogglePause}
                className={subtleBtn}
                icon={state.isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              />
              <IconBtn
                label={settings.muted ? 'Ativar som' : 'Silenciar'}
                onClick={onToggleMute}
                className={subtleBtn}
                icon={settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              />
              <IconBtn
                label="Ajustes"
                onClick={onOpenSettings}
                className={subtleBtn}
                icon={<Sliders className="w-4 h-4" />}
              />
              <IconBtn
                label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                onClick={onToggleFullscreen}
                className={`hidden sm:inline-flex ${subtleBtn}`}
                icon={isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              />
              <IconBtn
                label="Recolher controles (H)"
                onClick={onToggleCollapse}
                className={subtleBtn}
                icon={<ChevronDown className="w-4 h-4" />}
              />
            </div>
          </div>

          {/* Gentle Accessible Invitation Status Line */}
          <p
            role="status"
            aria-live="polite"
            className={`px-3.5 py-1 rounded-full text-xs sm:text-sm font-medium border max-w-[92vw] truncate ${barSurface}`}
          >
            {state.isPaused ? 'Banho em pausa. Toque em Continuar para voltar.' : state.statusMessage}
          </p>
        </div>
      </header>

      {/* UNIFIED BOTTOM INTERACTIVE DOCK */}
      <nav
        aria-label="Ferramentas do banho"
        className="fixed bottom-0 inset-x-0 z-20 safe-bottom px-2.5 sm:px-5 pointer-events-none flex justify-center"
      >
        <div
          className={`pointer-events-auto max-w-[960px] w-full sm:w-auto rounded-3xl border p-2 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar ${barSurface}`}
        >
          {/* 1. Primary Play / Move Tool */}
          <DockToolButton
            active={state.tool === 'play'}
            label="Brincar"
            onClick={() => onSelectTool('play')}
            subtleClass={subtleBtn}
            icon={<Hand className="w-5 h-5" />}
          />

          {/* 2. Waves Brush Tool */}
          <DockToolButton
            active={state.tool === 'waves'}
            label="Ondas"
            onClick={() => onSelectTool('waves')}
            subtleClass={subtleBtn}
            icon={<Waves className="w-5 h-5" />}
          />

          {/* 3. Foam Brush Tool */}
          <DockToolButton
            active={state.tool === 'foam'}
            label="Espuma"
            onClick={() => onSelectTool('foam')}
            subtleClass={subtleBtn}
            icon={<Sparkles className="w-5 h-5" />}
          />

          <div className="w-px h-9 bg-current opacity-12 shrink-0 mx-0.5" aria-hidden="true" />

          {/* 4. Faucet On/Off Big Button */}
          <button
            type="button"
            onClick={onToggleFaucet}
            aria-pressed={state.faucetOn}
            className={`min-h-[48px] px-3.5 py-2 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
              state.faucetOn
                ? 'bg-[#0284c7] text-white'
                : subtleBtn
            }`}
          >
            <Droplets className="w-5 h-5 shrink-0" />
            <span>{state.faucetOn ? 'Torneira Ligada' : 'Torneira'}</span>
          </button>

          {/* 5. Intuitive Water Level Controls (- / bar / +) */}
          <div
            className={`min-h-[48px] px-2.5 py-1.5 rounded-2xl flex items-center gap-2 shrink-0 ${
              isNight ? 'bg-white/6' : 'bg-[#eef5f5]'
            }`}
          >
            <button
              type="button"
              onClick={() => onAdjustWater(-0.14)}
              aria-label="Diminuir nível da água"
              className="w-9 h-9 rounded-xl bg-black/8 hover:bg-black/14 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="flex flex-col items-center gap-0.5 w-20 sm:w-24">
              <span className="text-[11px] font-semibold leading-none opacity-80 tabular-nums">
                Água {Math.round(state.waterLevel * 100)}%
              </span>
              <input
                type="range"
                aria-label="Nível da água"
                min={0.14}
                max={0.94}
                step={0.02}
                value={state.waterLevel}
                onChange={(e) => onSetWaterLevel(parseFloat(e.target.value))}
                className="bath-slider w-full"
              />
            </div>
            <button
              type="button"
              onClick={() => onAdjustWater(0.14)}
              aria-label="Aumentar nível da água"
              className="w-9 h-9 rounded-xl bg-black/8 hover:bg-black/14 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="w-px h-9 bg-current opacity-12 shrink-0 mx-0.5" aria-hidden="true" />

          {/* 6. Toys Basket Popover */}
          <DockToolButton
            active={toysOpen}
            label="Brinquedos"
            onClick={onToggleToys}
            subtleClass={subtleBtn}
            icon={<ToyBrick className="w-5 h-5" />}
          />

          {/* 7. Smooth Camera Viewpoint Switcher */}
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label="Mudar ângulo da câmera"
            className={`min-h-[48px] px-3.5 py-2 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${subtleBtn}`}
          >
            <Camera className="w-5 h-5 shrink-0 text-[#0d9488]" />
            <span>{CAMERA_LABELS[state.cameraPreset]}</span>
          </button>
        </div>
      </nav>
    </>
  );
};

interface IconBtnProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className: string;
  icon: React.ReactNode;
}

const IconBtn: React.FC<IconBtnProps> = ({ label, onClick, disabled, className, icon }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#0d9488] ${className}`}
  >
    {icon}
  </button>
);

interface DockToolButtonProps {
  active: boolean;
  label: string;
  onClick: () => void;
  subtleClass: string;
  icon: React.ReactNode;
}

const DockToolButton: React.FC<DockToolButtonProps> = ({
  active,
  label,
  onClick,
  subtleClass,
  icon,
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`min-h-[48px] px-3.5 py-2 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
      active ? 'bg-[#0d9488] text-white' : subtleClass
    }`}
  >
    <span className="shrink-0">{icon}</span>
    <span>{label}</span>
  </button>
);
