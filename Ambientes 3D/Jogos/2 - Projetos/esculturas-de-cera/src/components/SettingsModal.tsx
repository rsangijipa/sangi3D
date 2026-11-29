import { useRef, useState } from 'react';
import { Download, Play, RotateCcw, Upload, X } from 'lucide-react';
import {
  ASSET_MANIFEST,
  LIGHTING_PRESETS,
  QUALITY_PROFILES,
} from '../config/waxConfig';
import type {
  AccessibilitySettings,
  AudioSettings,
  LightingPresetId,
  QualitySetting,
  QualityTier,
  TelemetrySnapshot,
} from '../types/wax';

interface SettingsModalProps {
  open: boolean;
  qualitySetting: QualitySetting;
  detectedTier: QualityTier;
  lightingPreset: LightingPresetId;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
  telemetry: TelemetrySnapshot | null;
  onClose: () => void;
  onQualityChange: (q: QualitySetting) => void;
  onLightingChange: (l: LightingPresetId) => void;
  onAudioChange: (a: AudioSettings) => void;
  onAccessibilityChange: (acc: AccessibilitySettings) => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onResetConfirm: () => void;
  onExitToTitle: () => void;
}

type ModalTab = 'geral' | 'acessibilidade' | 'arquivo' | 'manifesto';

export function SettingsModal({
  open,
  qualitySetting,
  detectedTier,
  lightingPreset,
  audio,
  accessibility,
  telemetry,
  onClose,
  onQualityChange,
  onLightingChange,
  onAudioChange,
  onAccessibilityChange,
  onExportJson,
  onImportJsonFile,
  onResetConfirm,
  onExitToTitle,
}: SettingsModalProps) {
  const [tab, setTab] = useState<ModalTab>('geral');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/65"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] rounded-xl bg-[#191512] border border-[#f5efe6]/15 flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f5efe6]/10 flex items-center justify-between gap-4">
          <div>
            <h2 id="modal-title" className="font-display text-xl text-[#f7f1e7]">
              Oficina em pausa
            </h2>
            <p className="text-xs text-[#b8a794] mt-0.5">
              Ajustes gráficos, som, acessibilidade e exportação da peça
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Retomar experiência"
            className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-[#f5efe6]/10 text-[#e8dccb] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-1 border-b border-[#f5efe6]/10 overflow-x-auto wax-scroll">
          {(
            [
              ['geral', 'Ambiente e Som'],
              ['acessibilidade', 'Acessibilidade'],
              ['arquivo', 'Salvar e Carregar'],
              ['manifesto', 'Assets 3D'],
            ] as [ModalTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[40px] px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'border-[#e29b45] text-[#f7c886]'
                  : 'border-transparent text-[#b8a794] hover:text-[#f5efe6]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto wax-scroll flex-1 space-y-5 text-sm">
          {tab === 'geral' && (
            <>
              <div>
                <h3 className="text-xs font-semibold text-[#cbbba8] mb-2">
                  Iluminação do ateliê
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map(
                    (id) => {
                      const preset = LIGHTING_PRESETS[id];
                      const active = lightingPreset === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onLightingChange(id)}
                          className={`min-h-[44px] px-3 py-2 rounded-lg text-left text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#e29b45]/20 border-[#e29b45] text-[#f7c886]'
                              : 'bg-[#221c18] border-[#f5efe6]/10 text-[#e8dccb] hover:bg-[#2c251f]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#cbbba8] mb-2">
                  Qualidade gráfica (detectado: {QUALITY_PROFILES[detectedTier].label})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['auto', `Automática (${QUALITY_PROFILES[detectedTier].label})`],
                      ['economico', 'Econômico'],
                      ['equilibrado', 'Equilibrado'],
                      ['alto', 'Alto'],
                      ['cinematografico', 'Cinematográfico'],
                    ] as [QualitySetting, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onQualityChange(val)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        qualitySetting === val
                          ? 'bg-[#e29b45] border-[#e29b45] text-[#17120e] font-semibold'
                          : 'bg-[#221c18] border-[#f5efe6]/10 text-[#e8dccb] hover:bg-[#2c251f]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {telemetry && (
                  <p className="mt-2 text-xs text-[#a59582] font-mono-tabular">
                    Desempenho: {telemetry.fps} FPS · {telemetry.frameTimeMs} ms
                    (p95: {telemetry.p95FrameTimeMs} ms) · {telemetry.drawCalls} draw calls
                    · Escala {Math.round(telemetry.resolutionScale * 100)}%
                  </p>
                )}
              </div>

              <div className="space-y-3 pt-2 border-t border-[#f5efe6]/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#cbbba8]">
                    Áudio procedural
                  </span>
                  <button
                    type="button"
                    onClick={() => onAudioChange({ ...audio, muted: !audio.muted })}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer ${
                      audio.muted
                        ? 'bg-[#3b231b] text-[#ffd5c2]'
                        : 'bg-[#251f1a] text-[#e8dccb]'
                    }`}
                  >
                    {audio.muted ? 'Silenciado' : 'Som ativo'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5 text-xs text-[#d6c8b6]">
                    <span>Ambiente ({Math.round(audio.ambienceVolume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audio.ambienceVolume * 100)}
                      onChange={(e) =>
                        onAudioChange({
                          ...audio,
                          ambienceVolume: Number(e.target.value) / 100,
                        })
                      }
                      className="wax-slider"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs text-[#d6c8b6]">
                    <span>Efeitos táteis ({Math.round(audio.effectsVolume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audio.effectsVolume * 100)}
                      onChange={(e) =>
                        onAudioChange({
                          ...audio,
                          effectsVolume: Number(e.target.value) / 100,
                        })
                      }
                      className="wax-slider"
                    />
                  </label>
                </div>
              </div>
            </>
          )}

          {tab === 'acessibilidade' && (
            <div className="space-y-3">
              <label className="flex items-start justify-between gap-4 p-3 rounded-lg bg-[#221c18] border border-[#f5efe6]/10 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-[#f5efe6]">
                    Movimento reduzido
                  </div>
                  <div className="text-xs text-[#b8a794] mt-0.5">
                    Desativa câmera automática na abertura e suaviza oscilações.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibility.reducedMotion}
                  onChange={(e) =>
                    onAccessibilityChange({
                      ...accessibility,
                      reducedMotion: e.target.checked,
                    })
                  }
                  className="mt-1 w-4 h-4 accent-[#e29b45]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-3 rounded-lg bg-[#221c18] border border-[#f5efe6]/10 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-[#f5efe6]">
                    Reduzir partículas e vapor
                  </div>
                  <div className="text-xs text-[#b8a794] mt-0.5">
                    Oculta poeira luminosa, vapor do cadinho e névoa do resfriador.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibility.reducedParticles}
                  onChange={(e) =>
                    onAccessibilityChange({
                      ...accessibility,
                      reducedParticles: e.target.checked,
                    })
                  }
                  className="mt-1 w-4 h-4 accent-[#e29b45]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-3 rounded-lg bg-[#221c18] border border-[#f5efe6]/10 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-[#f5efe6]">
                    Alternativa sem arraste contínuo
                  </div>
                  <div className="text-xs text-[#b8a794] mt-0.5">
                    Exibe botões de passo discreto (+25 ml, aplicar na frente e girar)
                    para operar sem precisar segurar ou arrastar.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibility.noDragAssist}
                  onChange={(e) =>
                    onAccessibilityChange({
                      ...accessibility,
                      noDragAssist: e.target.checked,
                    })
                  }
                  className="mt-1 w-4 h-4 accent-[#e29b45]"
                />
              </label>

              <div className="p-3 rounded-lg bg-[#221c18] border border-[#f5efe6]/10 text-xs text-[#cbbba8] space-y-1">
                <div className="font-semibold text-[#f5efe6]">Atalhos de teclado</div>
                <p>1–5: Trocar ferramenta · Z: Desfazer · R: Recentralizar câmera</p>
                <p>[ / ]: Girar prato · H: Ocultar controles · Espaço: Pausar · Esc: Cancelar</p>
              </div>
            </div>
          )}

          {tab === 'arquivo' && (
            <div className="space-y-4">
              <p className="text-xs text-[#cbbba8] leading-relaxed">
                Exporte sua escultura em JSON validado (incluindo deformações por vértice,
                pigmentos aplicados e estado térmico) ou carregue um arquivo salvo anteriormente.
              </p>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#e29b45] hover:bg-[#ecaa58] text-[#17120e] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Exportar escultura (JSON)</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#251f1a] hover:bg-[#322923] border border-[#f5efe6]/15 text-[#f5efe6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Importar JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportJsonFile(file);
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="pt-4 border-t border-[#f5efe6]/10">
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#352019] hover:bg-[#472920] text-[#ffd5c2] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Limpar e reiniciar bancada</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[#ffd5c2]">
                      Descartar a peça atual e restaurar o início?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onResetConfirm();
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#b95c41] text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirmar reinício
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#251f1a] text-[#e8dccb] text-xs cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'manifesto' && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#b8a794]">
                Kit modular procedural da cena (IDs, dimensões em metros, materiais e colisores).
              </p>
              <div className="space-y-2">
                {ASSET_MANIFEST.map((asset) => (
                  <div
                    key={asset.id}
                    className="p-3 rounded-lg bg-[#221c18] border border-[#f5efe6]/10 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#f5efe6]">
                        {asset.name}
                      </span>
                      <span className="font-mono-tabular text-[#d4c4b0]">
                        {asset.dimensionsM}
                      </span>
                    </div>
                    <div className="mt-1 text-[#b8a794]">
                      {asset.category} · {asset.material} · {asset.collider} · {asset.initialState}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#f5efe6]/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExitToTitle}
            className="min-h-[40px] px-4 rounded-lg text-xs font-medium text-[#cbbba8] hover:text-[#f5efe6] hover:bg-[#f5efe6]/5 cursor-pointer"
          >
            Sair para abertura
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-lg bg-[#e29b45] hover:bg-[#ecaa58] text-[#17120e] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Retomar oficina</span>
          </button>
        </div>
      </div>
    </div>
  );
}
