import React from 'react';
import {
  Eye,
  Moon,
  Sliders,
  Sparkles,
  Sun,
  Sunset,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import type { LightingMood, QualitySelection, QualityTier, SensorySettings } from '../types/bath';

interface SettingsDrawerProps {
  open: boolean;
  isNight: boolean;
  settings: SensorySettings;
  detectedQuality: QualityTier;
  onClose: () => void;
  onChange: (patch: Partial<SensorySettings>) => void;
}

const QUALITY_LABELS: Record<QualityTier, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  isNight,
  settings,
  detectedQuality,
  onClose,
  onChange,
}) => {
  if (!open) return null;

  const surface = isNight
    ? 'bg-[#1b2938]/95 text-[#f0f6fa] border-white/15'
    : 'bg-[#fffdf9]/96 text-[#1e323d] border-[#1e323d]/12';

  const mutedText = isNight ? 'text-[#a8bfcf]' : 'text-[#516876]';
  const cardBg = isNight ? 'bg-white/6 border-white/10' : 'bg-[#f1f7f7] border-[#1e323d]/8';

  const moods: Array<{ id: LightingMood; label: string; icon: React.ReactNode }> = [
    { id: 'manha', label: 'Manhã', icon: <Sun className="w-4 h-4" /> },
    { id: 'tarde', label: 'Tarde', icon: <Sunset className="w-4 h-4" /> },
    { id: 'noite', label: 'Noite', icon: <Moon className="w-4 h-4" /> },
  ];

  const qualityOptions: Array<{ id: QualitySelection; label: string }> = [
    { id: 'auto', label: `Automática (${QUALITY_LABELS[detectedQuality]})` },
    { id: 'cinema', label: 'Cinema' },
    { id: 'equilibrada', label: 'Equilibrada' },
    { id: 'leve', label: 'Leve' },
  ];

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-end p-3 sm:p-5 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Configurações e Acessibilidade"
    >
      {/* Subtle click-away scrim */}
      <div
        className="fixed inset-0 bg-black/20"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`relative z-10 w-full sm:w-[380px] max-h-[82dvh] overflow-y-auto rounded-3xl border shadow-2xl p-5 flex flex-col gap-5 ${surface}`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#0d9488]" />
            <h2 className="font-display text-lg font-semibold">Ajustes e Conforto</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ajustes"
            className="w-11 h-11 rounded-2xl flex items-center justify-center hover:bg-black/8 focus-visible:outline-2 focus-visible:outline-[#0d9488] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lighting Mood */}
        <section className="flex flex-col gap-2.5">
          <h3 className={`text-sm font-semibold ${mutedText}`}>Luz do Banheiro</h3>
          <div className="grid grid-cols-3 gap-2">
            {moods.map((m) => {
              const active = settings.lightingMood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChange({ lightingMood: m.id })}
                  className={`min-h-[44px] px-3 py-2 rounded-2xl border text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0d9488] text-white border-[#0d9488]'
                      : `${cardBg} hover:border-[#0d9488]/50`
                  }`}
                >
                  {m.icon}
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <label className="flex flex-col gap-1.5 mt-1">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className={mutedText}>Intensidade da luz</span>
              <span className="tabular-nums font-semibold">
                {Math.round(settings.lightIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.55}
              max={1.25}
              step={0.05}
              value={settings.lightIntensity}
              onChange={(e) => onChange({ lightIntensity: parseFloat(e.target.value) })}
              className="bath-slider w-full"
            />
          </label>
        </section>

        {/* Independent Audio Volumes */}
        <section className={`rounded-2xl border p-4 flex flex-col gap-3.5 ${cardBg}`}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Volume2 className="w-4 h-4 text-[#0d9488]" />
            <span>Sons Suaves</span>
          </div>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs font-medium">
              <span className={mutedText}>Volume geral</span>
              <span className="tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onChange({ masterVolume: parseFloat(e.target.value), muted: false })}
              className="bath-slider w-full"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs font-medium">
              <span className={mutedText}>Som da água e torneira</span>
              <span className="tabular-nums">{Math.round(settings.waterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.waterVolume}
              onChange={(e) => onChange({ waterVolume: parseFloat(e.target.value) })}
              className="bath-slider w-full"
            />
          </label>

          <label className="flex flex-col gap-1">
            <div className="flex justify-between text-xs font-medium">
              <span className={mutedText}>Som dos patinhos e bolhas</span>
              <span className="tabular-nums">{Math.round(settings.toysVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.toysVolume}
              onChange={(e) => onChange({ toysVolume: parseFloat(e.target.value) })}
              className="bath-slider w-full"
            />
          </label>
        </section>

        {/* Sensory Accessibility Toggles */}
        <section className="flex flex-col gap-2">
          <h3 className={`text-sm font-semibold ${mutedText}`}>Acessibilidade Sensorial</h3>

          <ToggleRow
            label="Modo contemplativo"
            description="Movimentos calmos e tela limpa para relaxar"
            checked={settings.contemplativeMode}
            onToggle={() => onChange({ contemplativeMode: !settings.contemplativeMode })}
            icon={<Eye className="w-4 h-4 text-[#0d9488]" />}
            cardClass={cardBg}
            mutedClass={mutedText}
          />
          <ToggleRow
            label="Instruções por voz"
            description="Fala curta em português ao brincar"
            checked={settings.voiceGuidance}
            onToggle={() => onChange({ voiceGuidance: !settings.voiceGuidance })}
            icon={<Volume2 className="w-4 h-4 text-[#0d9488]" />}
            cardClass={cardBg}
            mutedClass={mutedText}
          />
          <ToggleRow
            label="Reduzir movimento"
            description="Ondas e flutuação mais suaves"
            checked={settings.reducedMotion}
            onToggle={() => onChange({ reducedMotion: !settings.reducedMotion })}
            icon={<Waves className="w-4 h-4 text-[#0d9488]" />}
            cardClass={cardBg}
            mutedClass={mutedText}
          />
          <ToggleRow
            label="Reduzir partículas"
            description="Menos bolhas no ar e menos vapor"
            checked={settings.reducedParticles}
            onToggle={() => onChange({ reducedParticles: !settings.reducedParticles })}
            icon={<Sparkles className="w-4 h-4 text-[#0d9488]" />}
            cardClass={cardBg}
            mutedClass={mutedText}
          />
        </section>

        {/* Graphics Quality */}
        <section className="flex flex-col gap-2">
          <h3 className={`text-sm font-semibold ${mutedText}`}>Qualidade Gráfica</h3>
          <div className="grid grid-cols-2 gap-2">
            {qualityOptions.map((opt) => {
              const active = settings.qualitySelection === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ qualitySelection: opt.id })}
                  className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0d9488] text-white border-[#0d9488]'
                      : `${cardBg} hover:border-[#0d9488]/50`
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>
      </aside>
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  cardClass: string;
  mutedClass: string;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onToggle,
  icon,
  cardClass,
  mutedClass,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${cardClass}`}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="shrink-0">{icon}</div>
      <div className="min-w-0">
        <div className="text-sm font-semibold leading-tight">{label}</div>
        <div className={`text-xs leading-snug ${mutedClass}`}>{description}</div>
      </div>
    </div>
    <span
      className={`w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors flex items-center ${
        checked ? 'bg-[#0d9488] justify-end' : 'bg-black/20 justify-start'
      }`}
    >
      <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
    </span>
  </button>
);
