import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  MATERIAL_SPECS,
  type AcousticReadout,
  type MaterialId,
  type QualitySetting,
  type QualityTier,
  type SculptureNodeConfig,
  type SculptureNodeKind,
  type StudioLightingMood,
} from '../types/resonance';
import type { DrawerTab } from './TopBar';

interface SideDrawerProps {
  activeTab: DrawerTab;
  onClose: () => void;
  // Settings props
  qualitySetting: QualitySetting;
  detectedTier: QualityTier;
  onQualityChange: (q: QualitySetting) => void;
  dynamicResolution: boolean;
  onToggleDynamicResolution: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  showAcousticField: boolean;
  onToggleAcousticField: () => void;
  lightingMood: StudioLightingMood;
  onLightingMoodChange: (m: StudioLightingMood) => void;
  volume: number;
  onVolumeChange: (v: number) => void;
  amplitude: number;
  onAmplitudeChange: (a: number) => void;
  readout: AcousticReadout;
  // Sculpture props
  sculptureNodes: SculptureNodeConfig[];
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  onAddNode: (kind: SculptureNodeKind, material: MaterialId) => void;
  onUpdateNode: (id: string, patch: Partial<SculptureNodeConfig>) => void;
  onRemoveNode: (id: string) => void;
}

const NODE_KINDS: { id: SculptureNodeKind; label: string }[] = [
  { id: 'bowl', label: 'Tigela Sonora' },
  { id: 'plate', label: 'Mini Placa' },
  { id: 'chime', label: 'Lâmina Madeira' },
  { id: 'string', label: 'Corda Tensa' },
  { id: 'crystal', label: 'Cristal Quartzo' },
];

export const SideDrawer: React.FC<SideDrawerProps> = ({
  activeTab,
  onClose,
  qualitySetting,
  detectedTier,
  onQualityChange,
  dynamicResolution,
  onToggleDynamicResolution,
  reducedMotion,
  onToggleReducedMotion,
  showAcousticField,
  onToggleAcousticField,
  lightingMood,
  onLightingMoodChange,
  volume,
  onVolumeChange,
  amplitude,
  onAmplitudeChange,
  readout,
  sculptureNodes,
  selectedNodeId,
  onSelectNode,
  onAddNode,
  onUpdateNode,
  onRemoveNode,
}) => {
  const [newKind, setNewKind] = useState<SculptureNodeKind>('bowl');
  const [newMaterial, setNewMaterial] = useState<MaterialId>('brass');

  if (!activeTab) return null;

  const selectedNode = sculptureNodes.find((n) => n.id === selectedNodeId) ?? null;

  const tierLabel = (t: QualityTier) =>
    t === 'cinema' ? 'Cinema' : t === 'balanced' ? 'Equilibrada' : 'Leve';

  return (
    <aside
      aria-label={
        activeTab === 'physics'
          ? 'Fidelidade científica e modelos físicos'
          : activeTab === 'settings'
          ? 'Ajustes do estúdio'
          : 'Editor de escultura sonora'
      }
      className="fixed z-30 right-3 top-16 bottom-24 sm:bottom-28 w-[min(370px,94vw)] rounded-xl bg-[#0e1014]/94 border border-white/10 shadow-2xl flex flex-col overflow-hidden pointer-events-auto"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <h2 className="font-display text-sm font-medium text-[#f2eee7]">
          {activeTab === 'physics' && 'Física Acústica e Escala'}
          {activeTab === 'settings' && 'Ajustes do Estúdio'}
          {activeTab === 'sculpture' && 'Escultura Sonora Interativa'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel (Esc)"
          className="p-1.5 rounded-lg text-[#a5a096] hover:text-[#f2eee7] hover:bg-white/8 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5 text-xs text-[#c7c2b8] leading-relaxed">
        {activeTab === 'physics' && (
          <>
            <div>
              <h3 className="text-[#f2eee7] font-medium mb-1">Fenômenos Físicos Modelados</h3>
              <p>
                As linhas nodais sobre a placa retangular seguem a solução estacionária de Chladni:
                a superposição ortogonal <span className="font-mono-tabular text-amber-300">cos(nπx)cos(mπz) − cos(mπx)cos(nπz) = 0</span>.
                Nos locais onde a velocidade vertical é nula, os grãos permanecem em repouso.
              </p>
            </div>

            <div className="pt-3 border-t border-white/8">
              <h3 className="text-[#f2eee7] font-medium mb-1">Membranas e Cordas</h3>
              <p>
                A membrana circular utiliza parciais inarmônicos inspirados nas raízes de funções de Bessel
                (<span className="font-mono-tabular">1.00, 1.59, 2.14, 2.30…</span>), enquanto as cordas seguem a
                relação de Mersenne (<span className="font-mono-tabular">f ∝ (1/L)·√(T/μ)</span>), permitindo variar
                comprimento vibrante pelo cavalete móvel e rigidez pelo material.
              </p>
            </div>

            <div className="pt-3 border-t border-white/8">
              <h3 className="text-[#f2eee7] font-medium mb-1">Aproximações Visuais e Ilustrativas</h3>
              <ul className="space-y-1.5 list-disc pl-4 text-[#b3aea4]">
                <li>
                  <strong>Escala de deslocamento:</strong> oscilações reais em placas metálicas ocorrem em
                  micrômetros; aqui são ampliadas para leitura espacial em 3D.
                </li>
                <li>
                  <strong>Migração granular:</strong> os grãos seguem o gradiente da energia modal
                  (<span className="font-mono-tabular">−∇Z²</span>) com agitação estocástica em antinodos, sem
                  colisão completa grão-a-grão.
                </li>
                <li>
                  <strong>Anéis de campo espacial:</strong> os halos concêntricos sobre a bancada são uma
                  visualização ilustrativa da frente de onda acústica, e podem ser ocultados em Ajustes.
                </li>
              </ul>
            </div>

            <div className="pt-3 border-t border-white/8 flex items-center justify-between text-[11px] text-[#9b968c]">
              <span>Perfil de renderização</span>
              <span className="font-mono-tabular text-[#e5e0d6]">
                {tierLabel(readout.resolvedQuality)} · {readout.frameMs} ms · {readout.fpsEstimate} fps
              </span>
            </div>
          </>
        )}

        {activeTab === 'settings' && (
          <>
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[#f2eee7] font-medium">Qualidade Gráfica</span>
                <span className="text-[11px] text-[#9b968c]">
                  Detectada: {tierLabel(detectedTier)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'auto', label: `Automática (${tierLabel(detectedTier)})` },
                    { id: 'cinema', label: 'Cinema' },
                    { id: 'balanced', label: 'Equilibrada' },
                    { id: 'light', label: 'Leve' },
                  ] as { id: QualitySetting; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onQualityChange(opt.id)}
                    className={`px-2.5 py-2 rounded-lg text-left text-[11px] font-medium transition-colors border ${
                      qualitySetting === opt.id
                        ? 'bg-[#e3a857]/18 text-amber-200 border-amber-400/45'
                        : 'bg-white/5 text-[#b5b0a6] border-white/8 hover:text-[#f2eee7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-3">
              <span className="text-[#f2eee7] font-medium block">Iluminação do Estúdio</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'warm-amber', label: 'Âmbar' },
                    { id: 'neutral-day', label: 'Dia Neutro' },
                    { id: 'nocturne', label: 'Noturno' },
                  ] as { id: StudioLightingMood; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onLightingMoodChange(m.id)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors border ${
                      lightingMood === m.id
                        ? 'bg-white/14 text-[#f2eee7] border-white/25'
                        : 'bg-white/5 text-[#9f9a90] border-white/8 hover:text-[#f2eee7]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-3">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#f2eee7]">Volume Geral</span>
                  <span className="font-mono-tabular text-[#b5b0a6]">{Math.round(volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="studio-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-[#f2eee7]">Amplitude Visual da Onda</span>
                  <span className="font-mono-tabular text-[#b5b0a6]">{Math.round(amplitude * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.4}
                  step={0.05}
                  value={amplitude}
                  onChange={(e) => onAmplitudeChange(Number(e.target.value))}
                  className="studio-slider w-full"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer py-1">
                <span>Resolução dinâmica adaptativa</span>
                <input
                  type="checkbox"
                  checked={dynamicResolution}
                  onChange={onToggleDynamicResolution}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer py-1">
                <span>Visualizar campo de onda ilustrativo</span>
                <input
                  type="checkbox"
                  checked={showAcousticField}
                  onChange={onToggleAcousticField}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer py-1">
                <span>Redução de movimento e estímulos</span>
                <input
                  type="checkbox"
                  checked={reducedMotion}
                  onChange={onToggleReducedMotion}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-white/8 flex items-center justify-between text-[11px] text-[#948f85]">
              <span>Escala de resolução ativa</span>
              <span className="font-mono-tabular">
                {Math.round(readout.dynamicScale * 100)}% · {readout.frameMs} ms
              </span>
            </div>
          </>
        )}

        {activeTab === 'sculpture' && (
          <>
            <p className="text-[#b5b0a6]">
              Clique na bancada para posicionar um novo ressonador ou selecione um existente para ajustar
              afinação. Nós em intervalos harmônicos criam acoplamento simpático.
            </p>

            {/* Add new resonator node */}
            <div className="p-3 rounded-lg bg-white/5 border border-white/8 space-y-2.5">
              <div className="text-[#f2eee7] font-medium">Adicionar Ressonador</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as SculptureNodeKind)}
                  aria-label="Tipo de ressonador"
                  className="bg-[#16181e] border border-white/12 rounded-md px-2 py-1.5 text-xs text-[#edeae4]"
                >
                  {NODE_KINDS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <select
                  value={newMaterial}
                  onChange={(e) => setNewMaterial(e.target.value as MaterialId)}
                  aria-label="Material do ressonador"
                  className="bg-[#16181e] border border-white/12 rounded-md px-2 py-1.5 text-xs text-[#edeae4]"
                >
                  {Object.values(MATERIAL_SPECS).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => onAddNode(newKind, newMaterial)}
                disabled={sculptureNodes.length >= 10}
                className="w-full py-1.5 px-3 rounded-lg bg-[#e3a857] text-[#111215] font-medium flex items-center justify-center gap-1.5 hover:bg-[#ebb76d] disabled:opacity-40 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Inserir na Bancada ({sculptureNodes.length}/10)</span>
              </button>
            </div>

            {/* Selected node inspector */}
            {selectedNode && (
              <div className="p-3 rounded-lg bg-amber-500/8 border border-amber-400/25 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[#f2eee7] font-medium">
                    Nó Selecionado · {NODE_KINDS.find((k) => k.id === selectedNode.kind)?.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveNode(selectedNode.id)}
                    title="Remover ressonador"
                    className="p-1 rounded text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span>Frequência Fundamental</span>
                    <span className="font-mono-tabular text-amber-200">{selectedNode.frequency} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={110}
                    max={880}
                    step={2}
                    value={selectedNode.frequency}
                    onChange={(e) => onUpdateNode(selectedNode.id, { frequency: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span>Tensão Estrutural</span>
                    <span className="font-mono-tabular">{Math.round(selectedNode.tension * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.0}
                    step={0.02}
                    value={selectedNode.tension}
                    onChange={(e) => onUpdateNode(selectedNode.id, { tension: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span>Orientação</span>
                    <span className="font-mono-tabular">
                      {Math.round((selectedNode.rotationY * 180) / Math.PI)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-Math.PI}
                    max={Math.PI}
                    step={0.05}
                    value={selectedNode.rotationY}
                    onChange={(e) => onUpdateNode(selectedNode.id, { rotationY: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}

            {/* Node list */}
            <div className="space-y-1">
              <div className="text-[11px] text-[#9b968c] mb-1">Ressonadores Ativos</div>
              {sculptureNodes.map((n, idx) => {
                const isSel = n.id === selectedNodeId;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onSelectNode(n.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                      isSel ? 'bg-white/12 text-[#f2eee7]' : 'hover:bg-white/6 text-[#b5b0a6]'
                    }`}
                  >
                    <span>
                      {idx + 1}. {NODE_KINDS.find((k) => k.id === n.kind)?.label} ·{' '}
                      {MATERIAL_SPECS[n.material].label.split(' ')[0]}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-amber-300">
                      {n.frequency} Hz
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
