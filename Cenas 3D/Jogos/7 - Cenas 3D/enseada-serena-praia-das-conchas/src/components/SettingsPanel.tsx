import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  LightPresetId,
  QualityLevel,
  QualityPreference,
  SensorySettings,
} from '../beach/types';

interface SettingsPanelProps {
  settings: SensorySettings;
  detectedQuality: QualityLevel;
  activeQuality: QualityLevel;
  lightPreset: LightPresetId;
  onChangeSettings: (next: SensorySettings) => void;
  onResetBeach: () => void;
  onClose: () => void;
}

const QUALITY_LABELS: Record<QualityLevel, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  detectedQuality,
  activeQuality,
  lightPreset,
  onChangeSettings,
  onResetBeach,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const isNight = lightPreset === 'luar';

  const panelBg = isNight
    ? 'bg-[#122030]/94 text-[#eef4fa] border-white/14'
    : 'bg-[#fcf8f1]/94 text-[#1d2c35] border-[#26353d]/14';
  const mutedText = isNight ? 'text-[#9bb3cb]' : 'text-[#54656e]';
  const dividerClass = isNight ? 'border-white/10' : 'border-[#1d2c35]/10';
  const segBg = isNight ? 'bg-white/8' : 'bg-[#1d2c35]/6';

  const update = (patch: Partial<SensorySettings>) => {
    onChangeSettings({ ...settings, ...patch });
  };

  return (
    <aside
      role="dialog"
      aria-label="Ajustes e Acessibilidade Sensorial"
      className={`pointer-events-auto fixed right-3 bottom-24 left-3 z-30 flex max-h-[68dvh] flex-col rounded-2xl border shadow-[0_14px_40px_rgba(15,26,36,0.22)] sm:left-auto sm:top-20 sm:bottom-24 sm:max-h-none sm:w-[360px] ${panelBg}`}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Ajustes &amp; Conforto</h2>
          <p className={`mt-0.5 text-xs ${mutedText}`}>
            Som, luz, acessibilidade sensorial e desempenho
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar ajustes"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-black/8 transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="beach-scroll flex-1 space-y-5 overflow-y-auto px-5 pb-5">
        {/* Independent Audio & Luminosity Sliders */}
        <section className="space-y-3.5">
          <h3 className={`text-xs font-semibold ${mutedText}`}>Som e luminosidade</h3>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-sm font-medium">
              <span>Som do mar e brisa</span>
              <span className={`tabular-nums text-xs ${mutedText}`}>
                {Math.round(settings.ambientVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambientVolume}
              onChange={(e) => update({ ambientVolume: parseFloat(e.target.value), muted: false })}
              className="beach-slider w-full"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-sm font-medium">
              <span>Sons de toque e conchas</span>
              <span className={`tabular-nums text-xs ${mutedText}`}>
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => update({ sfxVolume: parseFloat(e.target.value), muted: false })}
              className="beach-slider w-full"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-sm font-medium">
              <span>Intensidade luminosa</span>
              <span className={`tabular-nums text-xs ${mutedText}`}>
                {Math.round(settings.brightness * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.2}
              step={0.05}
              value={settings.brightness}
              onChange={(e) => update({ brightness: parseFloat(e.target.value) })}
              className="beach-slider w-full"
            />
          </label>
        </section>

        {/* Sensory Comfort Toggles */}
        <section className={`space-y-2.5 border-t pt-4 ${dividerClass}`}>
          <h3 className={`text-xs font-semibold ${mutedText}`}>Acessibilidade sensorial</h3>

          {(
            [
              {
                key: 'voiceGuide',
                label: 'Instruções suaves por voz',
                desc: 'Narra dicas curtas ao tocar nas ferramentas',
              },
              {
                key: 'reduceParticles',
                label: 'Reduzir partículas',
                desc: 'Oculta brilhos da brisa e vaga-lumes',
              },
              {
                key: 'reduceMotion',
                label: 'Reduzir movimento',
                desc: 'Ondas, nuvens e câmera bem mais calmas',
              },
              {
                key: 'contemplativeMode',
                label: 'Modo contemplativo',
                desc: 'Observação tranquila da enseada sem pressa',
              },
            ] as const
          ).map((item) => {
            const checked = settings[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => update({ [item.key]: !checked })}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-1 py-1 text-left transition-colors hover:bg-black/4"
              >
                <div>
                  <div className="text-sm font-medium">{item.label}</div>
                  <div className={`text-xs ${mutedText}`}>{item.desc}</div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    checked ? 'bg-[#0d7c85]' : 'bg-black/20'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      checked ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </section>

        {/* Adaptive Quality Selector */}
        <section className={`space-y-2.5 border-t pt-4 ${dividerClass}`}>
          <div className="flex items-baseline justify-between">
            <h3 className={`text-xs font-semibold ${mutedText}`}>Qualidade gráfica</h3>
            <span className={`text-xs ${mutedText}`}>
              Em uso: {QUALITY_LABELS[activeQuality]}
            </span>
          </div>
          <div className={`grid grid-cols-2 gap-1.5 rounded-xl p-1 ${segBg}`}>
            {(
              [
                {
                  id: 'auto',
                  label: `Automática (${QUALITY_LABELS[detectedQuality]})`,
                },
                { id: 'cinema', label: 'Cinema' },
                { id: 'equilibrada', label: 'Equilibrada' },
                { id: 'leve', label: 'Leve' },
              ] as Array<{ id: QualityPreference; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ qualityPref: opt.id })}
                aria-pressed={settings.qualityPref === opt.id}
                className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                  settings.qualityPref === opt.id
                    ? 'bg-[#0d7c85] text-white'
                    : mutedText
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Friendly Beach Reset (keeps your saved collection!) */}
        <section className={`border-t pt-4 ${dividerClass}`}>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#c96f3e]/35 px-4 text-sm font-semibold text-[#b85a2b] transition-colors hover:bg-[#c96f3e]/10"
            >
              <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" />
              Alisar areia e renovar praia
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-[#c96f3e]/30 p-3">
              <p className="text-xs font-medium">
                As ondas vão alisar os desenhos na areia e trazer novas conchas. Sua coleção continua
                salva!
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetBeach();
                    setConfirmReset(false);
                    onClose();
                  }}
                  className="min-h-[42px] flex-1 rounded-lg bg-[#c96f3e] text-xs font-semibold text-white hover:bg-[#b55f31]"
                >
                  Renovar agora
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[42px] flex-1 rounded-lg bg-black/8 text-xs font-semibold"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
