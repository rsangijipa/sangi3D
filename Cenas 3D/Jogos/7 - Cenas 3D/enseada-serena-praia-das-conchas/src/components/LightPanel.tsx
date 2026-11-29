import React from 'react';
import { Camera, Moon, Sun, Sunrise, Sunset, X } from 'lucide-react';
import { LIGHT_PRESET_LIST } from '../beach/lighting';
import { CameraPresetId, LightPresetId } from '../beach/types';

interface LightPanelProps {
  activeLight: LightPresetId;
  activeCamera: CameraPresetId;
  onSelectLight: (id: LightPresetId) => void;
  onSelectCamera: (id: CameraPresetId) => void;
  onClose: () => void;
}

const LIGHT_ICONS: Record<LightPresetId, React.ReactNode> = {
  manha: <Sunrise className="h-5 w-5" aria-hidden="true" />,
  tarde: <Sun className="h-5 w-5" aria-hidden="true" />,
  'por-do-sol': <Sunset className="h-5 w-5" aria-hidden="true" />,
  luar: <Moon className="h-5 w-5" aria-hidden="true" />,
};

const LIGHT_SWATCHES: Record<LightPresetId, string> = {
  manha: 'linear-gradient(135deg, #74b9e2 0%, #f4ebd8 100%)',
  tarde: 'linear-gradient(135deg, #689dc7 0%, #f5cfa0 100%)',
  'por-do-sol': 'linear-gradient(135deg, #56638f 0%, #f2a47d 100%)',
  luar: 'linear-gradient(135deg, #162847 0%, #4e749c 100%)',
};

const CAMERA_VIEWS: Array<{ id: CameraPresetId; label: string; desc: string }> = [
  { id: 'geral', label: 'Enseada Completa', desc: 'Vista aberta da areia e do mar' },
  { id: 'beira', label: 'Beira d’Água', desc: 'Rente às ondas e à espuma' },
  { id: 'perto', label: 'Olhar de Perto', desc: 'Para desenhar e observar detalhes' },
  { id: 'cima', label: 'Vista de Cima', desc: 'Ideal para criar mandalas na areia' },
];

export const LightPanel: React.FC<LightPanelProps> = ({
  activeLight,
  activeCamera,
  onSelectLight,
  onSelectCamera,
  onClose,
}) => {
  const isNight = activeLight === 'luar';
  const panelBg = isNight
    ? 'bg-[#122030]/94 text-[#eef4fa] border-white/14'
    : 'bg-[#fcf8f1]/94 text-[#1d2c35] border-[#26353d]/14';
  const mutedText = isNight ? 'text-[#9bb3cb]' : 'text-[#54656e]';
  const cardSurface = isNight
    ? 'bg-white/6 border-white/10 hover:bg-white/10'
    : 'bg-white/85 border-[#26353d]/10 hover:bg-white';

  return (
    <aside
      role="dialog"
      aria-label="Luz, Clima e Pontos de Vista"
      className={`pointer-events-auto fixed right-3 bottom-24 left-3 z-30 flex max-h-[64dvh] flex-col rounded-2xl border shadow-[0_14px_40px_rgba(15,26,36,0.22)] sm:left-auto sm:top-20 sm:bottom-auto sm:max-h-[calc(100dvh-11rem)] sm:w-[350px] ${panelBg}`}
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Luz &amp; Pontos de Vista</h2>
          <p className={`mt-0.5 text-xs ${mutedText}`}>
            Escolha o momento do dia com transição suave
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel de luz"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-black/8 transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="beach-scroll flex-1 space-y-5 overflow-y-auto px-5 pb-5">
        {/* Lighting Presets */}
        <section aria-label="Momentos do dia" className="space-y-2">
          <h3 className={`text-xs font-semibold ${mutedText}`}>Momento do dia</h3>
          <div className="space-y-2">
            {LIGHT_PRESET_LIST.map((preset) => {
              const selected = activeLight === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectLight(preset.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${cardSurface} ${
                    selected ? 'ring-2 ring-[#0d7c85]' : ''
                  }`}
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white shadow-inner"
                    style={{ background: LIGHT_SWATCHES[preset.id] }}
                  >
                    {LIGHT_ICONS[preset.id]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">{preset.label}</div>
                    <div className={`truncate text-xs ${mutedText}`}>{preset.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Named Camera Viewpoints */}
        <section aria-label="Pontos de vista" className="space-y-2">
          <h3 className={`text-xs font-semibold ${mutedText}`}>Pontos de vista</h3>
          <div className="grid grid-cols-2 gap-2">
            {CAMERA_VIEWS.map((view) => {
              const selected = activeCamera === view.id;
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => onSelectCamera(view.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[60px] flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${cardSurface} ${
                    selected ? 'ring-2 ring-[#0d7c85]' : ''
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Camera className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                    <span className="truncate">{view.label}</span>
                  </div>
                  <span className={`mt-1 text-[11px] leading-snug ${mutedText}`}>{view.desc}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
};
