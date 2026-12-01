import React from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { QualitySetting, QualityTier, THREE_VERSION_PINNED } from '../data/botanicalData';
import { EngineTelemetry } from '../scene/WaterLilyEngine';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  qualitySetting: QualitySetting;
  detectedTier: QualityTier;
  onQualityChange: (q: QualitySetting) => void;
  reducedMotion: boolean;
  onReducedMotionChange: (val: boolean) => void;
  muted: boolean;
  volume: number;
  onMutedChange: (m: boolean) => void;
  onVolumeChange: (v: number) => void;
  telemetry: EngineTelemetry | null;
  gpuString: string;
}

const TIER_LABELS: Record<QualityTier, string> = {
  baixa: 'Baixa (Leve)',
  media: 'Média (Equilibrada)',
  alta: 'Alta (Cinema)',
};

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  qualitySetting,
  detectedTier,
  onQualityChange,
  reducedMotion,
  onReducedMotionChange,
  muted,
  volume,
  onMutedChange,
  onVolumeChange,
  telemetry,
  gpuString,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end bg-black/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="botanical-scroll flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-xl border border-[#e0b36a]/25 bg-[#0c1612] p-5 text-[#f3efe6] shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="text-xs tracking-wide text-[#e0b36a]">Desempenho e conforto</p>
            <h2 id="settings-title" className="font-editorial mt-1 text-2xl font-semibold text-[#f7f4ec]">
              Ajustes
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ajustes"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#f3efe6] transition-colors hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quality Tier */}
        <div className="mt-5">
          <label className="block text-xs font-semibold tracking-wide text-[#b9c4bc]">
            Qualidade gráfica
          </label>
          <p className="mt-1 text-xs text-[#9eaba2]">
            Detectada automaticamente: <strong className="text-[#f3efe6]">{TIER_LABELS[detectedTier]}</strong>
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'auto', label: `Automática (${TIER_LABELS[detectedTier].split(' ')[0]})` },
                { id: 'baixa', label: 'Baixa (Leve)' },
                { id: 'media', label: 'Média (Equilibrada)' },
                { id: 'alta', label: 'Alta (Cinema)' },
              ] as const
            ).map((opt) => {
              const active = qualitySetting === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onQualityChange(opt.id)}
                  className={`min-h-[44px] rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#e0b36a] bg-[#e0b36a]/15 text-[#f7f4ec]'
                      : 'border-white/15 bg-white/[0.03] text-[#c5cfc7] hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reduced motion */}
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/10 pt-4">
          <div>
            <span className="block text-sm font-medium text-[#f3efe6]">Reduzir movimento</span>
            <span className="text-xs text-[#9eaba2]">
              Desativa transições suaves de câmera e suaviza oscilações.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={reducedMotion}
            onClick={() => onReducedMotionChange(!reducedMotion)}
            className={`min-h-[44px] min-w-[72px] shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors ${
              reducedMotion
                ? 'border-[#e0b36a] bg-[#e0b36a]/20 text-[#e0b36a]'
                : 'border-white/15 bg-white/5 text-[#c5cfc7]'
            }`}
          >
            {reducedMotion ? 'Ativo' : 'Desligado'}
          </button>
        </div>

        {/* Audio */}
        <div className="mt-5 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <span className="block text-sm font-medium text-[#f3efe6]">Áudio procedural</span>
              <span className="text-xs text-[#9eaba2]">
                Desligado por padrão · sons sintéticos de água e seleção.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onMutedChange(!muted)}
              className="flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#f3efe6] hover:bg-white/10"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[#e0b36a]" />}
              <span>{muted ? 'Mudo' : 'Ativo'}</span>
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="volume-range" className="text-xs text-[#9eaba2]">
              Volume
            </label>
            <input
              id="volume-range"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="botanical-slider w-full"
            />
            <span className="font-tabular w-10 text-right text-xs text-[#c9d2cb]">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>

        {/* Keyboard & touch guide */}
        <div className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-[#b8c2ba]">
          <h3 className="font-semibold text-[#f3efe6]">Controles de navegação e teclado</h3>
          <ul className="mt-2 space-y-1">
            <li>Arrastar / 1 dedo: orbitar · Roda / pinça: aproximar · Botão direito: deslocar</li>
            <li>Toque na água: gerar ondas · Toque em uma parte da planta: inspecionar</li>
            <li>Setas / + / −: orbitar e aproximar por teclado</li>
            <li>Teclas 1–5: trocar vistas · R: reiniciar · Espaço: pausar · H: modo contemplar</li>
          </ul>
        </div>

        {/* Live measured diagnostics */}
        <div className="mt-5 border-t border-white/10 pt-4 text-xs text-[#9eaba2]">
          <h3 className="font-semibold text-[#f3efe6]">Diagnóstico medido na sessão</h3>
          <div className="font-tabular mt-2 grid grid-cols-2 gap-2 rounded-lg border border-white/10 bg-black/25 p-3">
            <div>Motor: Three.js {THREE_VERSION_PINNED}</div>
            <div>Nível ativo: {telemetry ? TIER_LABELS[telemetry.activeTier] : '—'}</div>
            <div>Draw calls: {telemetry?.drawCalls ?? '—'}</div>
            <div>Triângulos: {telemetry ? telemetry.triangles.toLocaleString('pt-BR') : '—'}</div>
            <div>Quadro: {telemetry ? `${telemetry.frameMs} ms` : '—'}</div>
            <div>Escala res.: {telemetry ? `${Math.round(telemetry.resolutionScale * 100)}%` : '—'}</div>
          </div>
          <p className="mt-2 truncate text-[11px] text-[#7f8c84]" title={gpuString}>
            Adaptador: {gpuString}
          </p>
        </div>
      </div>
    </div>
  );
};
