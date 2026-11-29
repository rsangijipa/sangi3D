import React, { useState } from 'react';
import { RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { QualityTier, ResolvedQuality, SensorySettings } from '../types/meadow';

interface SettingsPanelProps {
  settings: SensorySettings;
  detectedQuality: ResolvedQuality;
  activeQuality: ResolvedQuality;
  onUpdate: (patch: Partial<SensorySettings>) => void;
  onResetMeadow: () => void;
  onClose: () => void;
}

const QUALITY_LABELS: Record<ResolvedQuality, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  detectedQuality,
  activeQuality,
  onUpdate,
  onResetMeadow,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <aside
      aria-label="Ajustes e acessibilidade sensorial"
      className="fixed z-30 right-4 top-20 bottom-24 sm:bottom-auto sm:max-h-[calc(100dvh-10rem)] w-[min(360px,calc(100vw-2rem))] overflow-y-auto bg-[#fbf9f4]/96 border border-[#1f2e24]/15 rounded-2xl shadow-xl p-5 text-[#1b2920]"
    >
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#1f2e24]/10">
        <h2 className="font-display text-lg font-semibold tracking-tight">Ajustes do Prado</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar ajustes"
          className="w-11 h-11 rounded-xl flex items-center justify-center text-[#45594b] hover:bg-[#1f2e24]/8 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Audio & Sensory Soundscape */}
      <section className="py-4 border-b border-[#1f2e24]/10 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#233529]">Som e Calma</h3>
          <button
            type="button"
            onClick={() => onUpdate({ muted: !settings.muted })}
            className="flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-[#eef3e8] hover:bg-[#e1ead8] text-xs font-semibold text-[#1b2920] transition-colors cursor-pointer"
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{settings.muted ? 'Ativar som' : 'Silenciar'}</span>
          </button>
        </div>

        <label className="block">
          <div className="flex justify-between text-xs text-[#4b5f51] mb-1">
            <span>Volume geral</span>
            <span className="tabular-nums font-medium">{Math.round(settings.masterVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.masterVolume}
            onChange={(e) => onUpdate({ masterVolume: Number(e.target.value), muted: false })}
            className="meadow-range w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs text-[#4b5f51] mb-1">
            <span>Som da brisa</span>
            <span className="tabular-nums font-medium">{Math.round(settings.windVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.windVolume}
            onChange={(e) => onUpdate({ windVolume: Number(e.target.value) })}
            className="meadow-range w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs text-[#4b5f51] mb-1">
            <span>Sinos e toques</span>
            <span className="tabular-nums font-medium">{Math.round(settings.chimeVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.chimeVolume}
            onChange={(e) => onUpdate({ chimeVolume: Number(e.target.value) })}
            className="meadow-range w-full"
          />
        </label>
      </section>

      {/* Sensory Accessibility */}
      <section className="py-4 border-b border-[#1f2e24]/10 space-y-3">
        <h3 className="text-sm font-semibold text-[#233529]">Conforto Sensorial</h3>

        <label className="block">
          <div className="flex justify-between text-xs text-[#4b5f51] mb-1">
            <span>Intensidade luminosa</span>
            <span className="tabular-nums font-medium">{Math.round(settings.brightness * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.72}
            max={1.18}
            step={0.02}
            value={settings.brightness}
            onChange={(e) => onUpdate({ brightness: Number(e.target.value) })}
            className="meadow-range w-full"
          />
        </label>

        {(
          [
            {
              key: 'contemplativeMode',
              label: 'Modo contemplativo',
              desc: 'Brisa sempre mansa e ritmo sereno',
            },
            {
              key: 'reduceMotion',
              label: 'Reduzir movimento',
              desc: 'Suaviza oscilações das flores e pás',
            },
            {
              key: 'reduceParticles',
              label: 'Reduzir partículas',
              desc: 'Menos pétalas e faixas de vento no ar',
            },
            {
              key: 'voiceHints',
              label: 'Dicas por voz',
              desc: 'Lê instruções curtas em voz calma',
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
              onClick={() => onUpdate({ [item.key]: !checked })}
              className="w-full flex items-center justify-between gap-3 py-1.5 text-left cursor-pointer group"
            >
              <div>
                <div className="text-sm font-medium text-[#1b2920]">{item.label}</div>
                <div className="text-xs text-[#55695b]">{item.desc}</div>
              </div>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  checked ? 'bg-[#2d6a4f] justify-end' : 'bg-[#1f2e24]/18 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#fbf9f4] shadow-sm" />
              </span>
            </button>
          );
        })}
      </section>

      {/* Adaptive Graphics Quality */}
      <section className="py-4 border-b border-[#1f2e24]/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#233529]">Qualidade Gráfica</h3>
          <span className="text-xs text-[#55695b]">
            Ativa: {QUALITY_LABELS[activeQuality]}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'auto', label: `Automática (${QUALITY_LABELS[detectedQuality]})` },
              { id: 'cinema', label: 'Cinema' },
              { id: 'equilibrada', label: 'Equilibrada' },
              { id: 'leve', label: 'Leve' },
            ] as { id: QualityTier; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdate({ quality: opt.id })}
              className={`px-3 min-h-[40px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                settings.quality === opt.id
                  ? 'bg-[#2d6a4f] text-[#fbf9f4]'
                  : 'bg-[#eef3e8] text-[#283a2e] hover:bg-[#e1ead8]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* Reset Meadow */}
      <section className="pt-4">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#1f2e24]/15 bg-[#f4efe4] hover:bg-[#ebe3d3] text-sm font-semibold text-[#2b3b2f] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reiniciar campo</span>
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-[#4b5f51]">
              Restaurar os cataventos iniciais do prado? (Você poderá desfazer depois.)
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetMeadow();
                  setConfirmReset(false);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#c9563c] text-[#fbf9f4] text-sm font-semibold hover:bg-[#b0462e] transition-colors cursor-pointer"
              >
                Reiniciar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#eef3e8] text-[#1b2920] text-sm font-semibold hover:bg-[#e1ead8] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
};
