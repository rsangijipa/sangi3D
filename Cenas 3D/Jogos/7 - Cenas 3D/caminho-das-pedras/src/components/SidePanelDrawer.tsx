import { useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { ASSET_MANIFEST } from '../engine/assetManifest.ts';
import { LIGHTING_PRESETS, QUALITY_PROFILE_SPECS } from '../engine/config.ts';
import type {
  AccessibilitySettings,
  AudioSettings,
  GallerySnapshot,
  LightingPresetId,
  PerformanceStats,
  QualityProfileId,
  QualitySetting,
  SimulationParams,
} from '../engine/types.ts';
import type { ActiveDrawerTab } from './ImmersiveTopBar.tsx';

interface SidePanelDrawerProps {
  activeTab: ActiveDrawerTab;
  onClose: () => void;
  lightingPreset: LightingPresetId;
  onSelectLighting: (id: LightingPresetId) => void;
  simulation: SimulationParams;
  onChangeSimulation: (next: SimulationParams) => void;
  audio: AudioSettings;
  onChangeAudio: (next: AudioSettings) => void;
  qualitySetting: QualitySetting;
  onChangeQuality: (q: QualitySetting) => void;
  accessibility: AccessibilitySettings;
  onChangeAccessibility: (next: AccessibilitySettings) => void;
  perfStats: PerformanceStats;
  gallery: GallerySnapshot[];
  onLoadSnapshot: (snap: GallerySnapshot) => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => void;
  onClearLocalData: () => void;
}

const LIGHTING_LIST: LightingPresetId[] = [
  'manha',
  'meio_dia',
  'entardecer',
  'crepusculo',
];

const QUALITY_LIST: QualitySetting[] = [
  'auto',
  'economico',
  'equilibrado',
  'alto',
  'cinematografico',
];

export function SidePanelDrawer({
  activeTab,
  onClose,
  lightingPreset,
  onSelectLighting,
  simulation,
  onChangeSimulation,
  audio,
  onChangeAudio,
  qualitySetting,
  onChangeQuality,
  accessibility,
  onChangeAccessibility,
  perfStats,
  gallery,
  onLoadSnapshot,
  onExportJson,
  onImportJson,
  onClearLocalData,
}: SidePanelDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmClearData, setConfirmClearData] = useState(false);

  if (!activeTab) return null;

  const titles: Record<Exclude<ActiveDrawerTab, null>, string> = {
    ambiente: 'Ambiente, Luz e Física',
    ajustes: 'Ajustes, Qualidade e Dados',
    ajuda: 'Guia e Manifesto de Assets',
  };

  return (
    <aside
      role="dialog"
      aria-label={titles[activeTab]}
      className="pointer-events-auto fixed inset-x-3 bottom-20 z-30 max-h-[65dvh] overflow-y-auto rounded-xl border border-[#f4f1ea]/15 bg-[#161817]/95 p-4 text-[#f4f1ea] shadow-2xl sm:inset-x-auto sm:right-4 sm:top-20 sm:bottom-auto sm:w-[360px] sm:max-h-[calc(100dvh-11rem)]"
    >
      <div className="mb-4 flex items-center justify-between border-b border-[#f4f1ea]/10 pb-2.5">
        <h2 className="font-display text-base font-semibold text-[#f4f1ea]">
          {titles[activeTab]}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#b7b2a6] hover:bg-[#2b2f2c] hover:text-[#f4f1ea]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {activeTab === 'ambiente' && (
        <div className="space-y-5 text-xs">
          {/* Lighting presets */}
          <section className="space-y-2">
            <h3 className="font-medium text-[#e7e2d8]">Luz natural e horário</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {LIGHTING_LIST.map((id) => {
                const p = LIGHTING_PRESETS[id];
                const active = lightingPreset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectLighting(id)}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#d4b98c] bg-[#d4b98c]/20 text-[#f4f1ea]'
                        : 'border-[#f4f1ea]/10 bg-[#202321] text-[#cfcac0] hover:bg-[#2b2f2c]'
                    }`}
                  >
                    <div className="font-medium">{p.label}</div>
                    <div className="mt-0.5 truncate text-[11px] text-[#a7a296]">
                      {p.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Physics parameters */}
          <section className="space-y-3 border-t border-[#f4f1ea]/10 pt-4">
            <div className="flex items-center justify-between">
              <label htmlFor="friction-slider" className="font-medium text-[#e7e2d8]">
                Atrito das superfícies (μ)
              </label>
              <span className="font-mono-tabular text-[#d4b98c]">
                {simulation.friction.toFixed(2)} (ilustrativo)
              </span>
            </div>
            <input
              id="friction-slider"
              type="range"
              min={0.25}
              max={0.95}
              step={0.05}
              value={simulation.friction}
              onChange={(e) =>
                onChangeSimulation({
                  ...simulation,
                  friction: parseFloat(e.target.value),
                })
              }
              className="w-full accent-[#d4b98c]"
            />
            <p className="text-[11px] leading-relaxed text-[#a7a296]">
              Valores baixos simulam seixos lisos e molhados; valores altos simulam arenito áspero com maior aderência.
            </p>
          </section>

          {/* Audio channels */}
          <section className="space-y-3 border-t border-[#f4f1ea]/10 pt-4">
            <h3 className="font-medium text-[#e7e2d8]">Som ambiental e contato</h3>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-[#cfcac0]">
                  <input
                    type="checkbox"
                    checked={audio.ambientEnabled}
                    onChange={(e) =>
                      onChangeAudio({ ...audio, ambientEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#d4b98c]"
                  />
                  <span>Ribeirão e brisa (Ambiente)</span>
                </label>
                <span className="font-mono-tabular text-[#a7a296]">
                  {Math.round(audio.ambientVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Volume do ambiente"
                min={0}
                max={1}
                step={0.05}
                value={audio.ambientVolume}
                onChange={(e) =>
                  onChangeAudio({ ...audio, ambientVolume: parseFloat(e.target.value) })
                }
                className="w-full accent-[#d4b98c]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-[#cfcac0]">
                  <input
                    type="checkbox"
                    checked={audio.effectsEnabled}
                    onChange={(e) =>
                      onChangeAudio({ ...audio, effectsEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#d4b98c]"
                  />
                  <span>Toque das pedras (Efeitos)</span>
                </label>
                <span className="font-mono-tabular text-[#a7a296]">
                  {Math.round(audio.effectsVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="Volume dos efeitos"
                min={0}
                max={1}
                step={0.05}
                value={audio.effectsVolume}
                onChange={(e) =>
                  onChangeAudio({ ...audio, effectsVolume: parseFloat(e.target.value) })
                }
                className="w-full accent-[#d4b98c]"
              />
            </div>
          </section>

          {/* Gallery snapshots */}
          <section className="space-y-2 border-t border-[#f4f1ea]/10 pt-4">
            <h3 className="font-medium text-[#e7e2d8]">Galeria guardada</h3>
            {gallery.length === 0 ? (
              <p className="text-[11px] text-[#a7a296]">
                Nenhuma composição guardada ainda. Use “Guardar” na barra inferior para exibir uma miniatura nos pedestais da galeria.
              </p>
            ) : (
              <div className="space-y-1.5">
                {gallery.map((snap) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => onLoadSnapshot(snap)}
                    className="flex min-h-[40px] w-full items-center justify-between rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-3 py-1.5 text-left hover:bg-[#2b2f2c]"
                  >
                    <span className="font-medium text-[#f4f1ea]">{snap.title}</span>
                    <span className="font-mono-tabular text-[11px] text-[#a7a296]">
                      {snap.stones.filter((s) => s.zone === 'plataforma').length} pedras
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'ajustes' && (
        <div className="space-y-5 text-xs">
          {/* Quality Profile */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-[#e7e2d8]">Qualidade gráfica</h3>
              <span className="text-[11px] text-[#a7a296]">
                Detectada: {QUALITY_PROFILE_SPECS[perfStats.detectedProfile].label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {QUALITY_LIST.map((q) => {
                const active = qualitySetting === q;
                const label =
                  q === 'auto'
                    ? `Automática (${QUALITY_PROFILE_SPECS[perfStats.activeProfile].label})`
                    : QUALITY_PROFILE_SPECS[q as QualityProfileId].label;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChangeQuality(q)}
                    className={`min-h-[40px] rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#d4b98c] bg-[#d4b98c]/20 text-[#f4f1ea]'
                        : 'border-[#f4f1ea]/10 bg-[#202321] text-[#cfcac0] hover:bg-[#2b2f2c]'
                    } ${q === 'auto' ? 'col-span-2' : ''}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="font-mono-tabular text-[11px] text-[#a7a296]">
              {perfStats.fps} FPS · p95 {perfStats.p95FrameMs} ms · {perfStats.drawCalls} draw calls
            </p>
          </section>

          {/* Accessibility */}
          <section className="space-y-2.5 border-t border-[#f4f1ea]/10 pt-4">
            <h3 className="font-medium text-[#e7e2d8]">Acessibilidade</h3>
            <label className="flex min-h-[36px] items-center justify-between gap-2 text-[#cfcac0]">
              <span>Movimento reduzido (câmera e juncos)</span>
              <input
                type="checkbox"
                checked={accessibility.reducedMotion}
                onChange={(e) =>
                  onChangeAccessibility({
                    ...accessibility,
                    reducedMotion: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#d4b98c]"
              />
            </label>
            <label className="flex min-h-[36px] items-center justify-between gap-2 text-[#cfcac0]">
              <span>Reduzir partículas flutuantes</span>
              <input
                type="checkbox"
                checked={accessibility.reducedParticles}
                onChange={(e) =>
                  onChangeAccessibility({
                    ...accessibility,
                    reducedParticles: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#d4b98c]"
              />
            </label>
          </section>

          {/* Local Save & Export/Import */}
          <section className="space-y-2.5 border-t border-[#f4f1ea]/10 pt-4">
            <h3 className="font-medium text-[#e7e2d8]">Estado local (JSON)</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#f4f1ea]/12 bg-[#202321] px-3 py-1.5 font-medium text-[#e7e2d8] hover:bg-[#2b2f2c]"
              >
                <Download className="h-3.5 w-3.5 text-[#d4b98c]" aria-hidden="true" />
                <span>Exportar</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#f4f1ea]/12 bg-[#202321] px-3 py-1.5 font-medium text-[#e7e2d8] hover:bg-[#2b2f2c]"
              >
                <Upload className="h-3.5 w-3.5 text-[#d4b98c]" aria-hidden="true" />
                <span>Importar</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      onImportJson(reader.result);
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
            </div>

            {!confirmClearData ? (
              <button
                type="button"
                onClick={() => setConfirmClearData(true)}
                className="min-h-[38px] w-full rounded-lg border border-[#f4f1ea]/10 bg-[#202321] px-3 py-1.5 text-[#cfcac0] hover:bg-[#2b2f2c]"
              >
                Limpar dados salvos localmente
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#e5a95c]/45 bg-[#2a2117] px-3 py-2">
                <span className="text-[#f7d8a8]">Apagar progresso local?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearLocalData();
                      setConfirmClearData(false);
                    }}
                    className="rounded px-2 py-1 font-semibold text-[#f7d8a8] hover:bg-[#3a2d1f]"
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearData(false)}
                    className="rounded px-2 py-1 text-[#cfcac0] hover:bg-[#2b2f2c]"
                  >
                    Não
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'ajuda' && (
        <div className="space-y-4 text-xs">
          <section className="space-y-1.5">
            <h3 className="font-medium text-[#e7e2d8]">Controles e atalhos</h3>
            <ul className="space-y-1 text-[#cfcac0]">
              <li>Arrastar pedra: pegar e posicionar sobre bancada ou outra pedra</li>
              <li>Arrastar no vazio / roda: orbitar e aproximar câmera</li>
              <li>Q / E · R / F · Z / C: girar nos eixos Y, X e Z</li>
              <li>Espaço: mover pedra selecionada para a plataforma</li>
              <li>Esc / Botão direito: cancelar movimento atual</li>
              <li>Ctrl+Z: desfazer · H: recolher interface</li>
            </ul>
          </section>

          <section className="space-y-2 border-t border-[#f4f1ea]/10 pt-3">
            <h3 className="font-medium text-[#e7e2d8]">
              Manifesto de assets (Sangi-123)
            </h3>
            <div className="space-y-2">
              {ASSET_MANIFEST.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#f4f1ea]/10 bg-[#202321] p-2.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-[#f4f1ea]">{item.name}</span>
                    <span className="font-mono-tabular text-[10px] text-[#a7a296]">
                      {item.id}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#b7b2a6]">
                    {item.dimensionsMeters} · {item.category} · {item.zone}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9b968a]">
                    {item.material} · Colisor: {item.collider}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </aside>
  );
}
