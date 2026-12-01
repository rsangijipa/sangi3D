import {
  Eye,
  MessageCircle,
  Monitor,
  Sparkles,
  SunMedium,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import type { QualitySetting, QualityTier, SensorySettings } from '../scene/types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: SensorySettings;
  detectedQuality: QualityTier;
  onChange: (next: SensorySettings) => void;
}

const QUALITY_LABELS: Record<QualityTier, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export function SettingsDrawer({
  open,
  onClose,
  settings,
  detectedQuality,
  onChange,
}: SettingsDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof SensorySettings>(
    key: K,
    value: SensorySettings[K],
  ) => {
    onChange({ ...settings, [key]: value });
  };

  const qualityOptions: Array<{ value: QualitySetting; label: string }> = [
    { value: 'auto', label: `Auto (${QUALITY_LABELS[detectedQuality]})` },
    { value: 'cinema', label: 'Cinema' },
    { value: 'equilibrada', label: 'Equilibrada' },
    { value: 'leve', label: 'Leve' },
  ];

  return (
    <aside
      role="dialog"
      aria-label="Ajustes sensoriais e gráficos"
      className="fixed z-30 bottom-0 left-0 right-0 sm:bottom-auto sm:left-auto sm:top-[76px] sm:right-4 sm:w-[352px] max-h-[80dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#1a1613]/[0.94] border border-[#f5e9da]/15 shadow-2xl p-5 text-[#f7f2eb]"
    >
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#f5e9da]/10">
        <h2 className="font-display text-lg font-medium tracking-tight text-[#fdf8f1]">
          Ajustes e Conforto
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar ajustes"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#f5e9da]/8 hover:bg-[#f5e9da]/16 text-[#f7f2eb] transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Sensory Comfort & Audio */}
      <div className="pt-4 space-y-5">
        <section className="space-y-4">
          <h3 className="text-xs font-semibold text-[#c9baa8] tracking-wide">
            Som e Conforto Sensorial
          </h3>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-[#f0e6d8]">
                <Waves className="w-4 h-4 text-amber-300" />
                Som do ambiente
              </span>
              <span className="tabular-nums text-xs text-[#c9baa8]">
                {Math.round(settings.ambientVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambientVolume}
              onChange={(e) => update('ambientVolume', Number(e.target.value))}
              className="cozy-slider w-full"
              aria-label="Volume do som ambiente"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-[#f0e6d8]">
                <Volume2 className="w-4 h-4 text-amber-300" />
                Som dos toques
              </span>
              <span className="tabular-nums text-xs text-[#c9baa8]">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => update('sfxVolume', Number(e.target.value))}
              className="cozy-slider w-full"
              aria-label="Volume dos sons de toque"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-[#f0e6d8]">
                <SunMedium className="w-4 h-4 text-amber-300" />
                Brilho máximo da sala
              </span>
              <span className="tabular-nums text-xs text-[#c9baa8]">
                {Math.round(settings.brightnessCap * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1}
              step={0.05}
              value={settings.brightnessCap}
              onChange={(e) => update('brightnessCap', Number(e.target.value))}
              className="cozy-slider w-full"
              aria-label="Limite máximo de luminosidade"
            />
          </label>
        </section>

        {/* Toggles */}
        <section className="space-y-2.5 pt-3 border-t border-[#f5e9da]/10">
          <ToggleRow
            icon={<Sparkles className="w-4 h-4 text-amber-300" />}
            label="Reduzir partículas"
            checked={settings.reduceParticles}
            onToggle={() => update('reduceParticles', !settings.reduceParticles)}
          />
          <ToggleRow
            icon={<Eye className="w-4 h-4 text-amber-300" />}
            label="Reduzir movimento"
            checked={settings.reduceMotion}
            onToggle={() => update('reduceMotion', !settings.reduceMotion)}
          />
          <ToggleRow
            icon={<MessageCircle className="w-4 h-4 text-amber-300" />}
            label="Guia suave por voz"
            checked={settings.voiceGuidance}
            onToggle={() => update('voiceGuidance', !settings.voiceGuidance)}
          />
        </section>

        {/* Graphics Quality */}
        <section className="space-y-2.5 pt-3 border-t border-[#f5e9da]/10">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#c9baa8]">
            <Monitor className="w-4 h-4 text-amber-300" />
            <span>Qualidade visual</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {qualityOptions.map((opt) => {
              const active = settings.quality === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('quality', opt.value)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    active
                      ? 'bg-amber-300 text-[#1d1612]'
                      : 'bg-[#f5e9da]/8 text-[#e6dacb] hover:bg-[#f5e9da]/16'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
}

interface ToggleRowProps {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onToggle: () => void;
}

function ToggleRow({ icon, label, checked, onToggle }: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#f5e9da]/6 hover:bg-[#f5e9da]/12 flex items-center justify-between gap-3 text-sm text-[#f0e6d8] transition-colors focus-visible:outline-2 focus-visible:outline-amber-300"
    >
      <span className="flex items-center gap-2.5">
        {icon}
        <span>{label}</span>
      </span>
      <span
        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
          checked ? 'bg-amber-300 justify-end' : 'bg-[#f5e9da]/20 justify-start'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full transition-transform ${
            checked ? 'bg-[#1d1612]' : 'bg-[#f7f2eb]'
          }`}
        />
      </span>
    </button>
  );
}
