import React from 'react';
import {
  Camera,
  Check,
  RotateCcw,
  Shuffle,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LIGHTING_PRESETS } from '../engine/lighting';
import type { QualitySetting } from '../engine/quality';
import type { LightingPresetId, ScenarioId } from '../persistence/storage';
import type { BirdTelemetry, FeederNode, RouteMetrics } from '../simulation/flightSim';

export type ActivePanelId = 'rotas' | 'ajustes' | 'guia' | null;

interface SidePanelsProps {
  activePanel: ActivePanelId;
  onClose: () => void;
  telemetry: BirdTelemetry;
  feeders: FeederNode[];
  currentRoute: RouteMetrics;
  previousRoute: RouteMetrics | null;
  seed: number;
  scenario: ScenarioId;
  completedScenarios: ScenarioId[];
  obstaclesActive: boolean;
  qualitySetting: QualitySetting;
  detectedQualityLabel: string;
  lightingPreset: LightingPresetId;
  volume: number;
  muted: boolean;
  reducedMotion: boolean;
  onSelectScenario: (s: ScenarioId) => void;
  onToggleObstacles: () => void;
  onResetWithSeed: (seed: number) => void;
  onChangeQuality: (q: QualitySetting) => void;
  onChangeLighting: (l: LightingPresetId) => void;
  onChangeVolume: (v: number) => void;
  onToggleMute: () => void;
  onToggleReducedMotion: () => void;
  onCaptureCover: () => void;
  onClearLocalData: () => void;
}

function fmtCm(meters: number): string {
  return `${Math.round(meters * 100)} cm`;
}

function fmtEnergy(ue: number): string {
  return `${ue.toFixed(1)} u.e.`;
}

function fmtSec(s: number): string {
  return `${s.toFixed(1)} s`;
}

export const SidePanels: React.FC<SidePanelsProps> = ({
  activePanel,
  onClose,
  telemetry,
  feeders,
  currentRoute,
  previousRoute,
  seed,
  scenario,
  completedScenarios,
  obstaclesActive,
  qualitySetting,
  detectedQualityLabel,
  lightingPreset,
  volume,
  muted,
  reducedMotion,
  onSelectScenario,
  onToggleObstacles,
  onResetWithSeed,
  onChangeQuality,
  onChangeLighting,
  onChangeVolume,
  onToggleMute,
  onToggleReducedMotion,
  onCaptureCover,
  onClearLocalData,
}) => {
  if (!activePanel) return null;

  const deltaEnergy =
    previousRoute && currentRoute.relativeEnergySpent > 0.1
      ? currentRoute.relativeEnergySpent - previousRoute.relativeEnergySpent
      : null;

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label={
        activePanel === 'rotas'
          ? 'Rotas e gasto energético relativo'
          : activePanel === 'ajustes'
            ? 'Ajustes de imagem, luz e áudio'
            : 'Guia de observação e controles'
      }
      className="hud-surface fixed right-3 bottom-24 left-3 z-30 max-h-[62dvh] overflow-y-auto rounded-2xl p-4 sm:top-20 sm:right-5 sm:bottom-auto sm:left-auto sm:w-[348px] sm:max-h-[calc(100dvh-11rem)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <h2 className="font-display text-base font-medium text-[#f8f2e4]">
          {activePanel === 'rotas' && 'Trajetórias e Energia'}
          {activePanel === 'ajustes' && 'Ajustes da Cena'}
          {activePanel === 'guia' && 'Guia e Progressão'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#d8d0be] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* PANEL 1: ROUTES & RELATIVE ENERGY COMPARISON */}
      {activePanel === 'rotas' && (
        <div className="mt-3.5 space-y-4 text-xs text-[#e6dfd0]">
          {/* Current bird reserve */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#c5beae]">Reserva energética relativa</span>
              <span className="font-mono-tabular font-medium text-amber-200">
                {Math.round(telemetry.energy)}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-150"
                style={{ width: `${Math.max(4, Math.min(100, telemetry.energy))}%` }}
              />
            </div>
            <p className="text-[11px] text-[#b4ad9e]">
              Estado atual: <strong className="text-[#f5efe2] font-medium">{telemetry.stateLabel}</strong>
            </p>
          </div>

          {/* Side-by-side route comparison table */}
          <div className="border-t border-white/10 pt-3">
            <div className="grid grid-cols-3 gap-2 pb-1.5 text-[11px] text-[#b4ad9e]">
              <span>Métrica</span>
              <span className="text-right text-emerald-300">Rota atual</span>
              <span className="text-right text-amber-300/90">Anterior</span>
            </div>
            <div className="divide-y divide-white/8 font-mono-tabular">
              <div className="grid grid-cols-3 gap-2 py-1.5">
                <span className="font-sans text-[#d0c9b8]">Distância</span>
                <span className="text-right">{fmtCm(currentRoute.totalDistanceM)}</span>
                <span className="text-right text-[#b9b1a1]">
                  {previousRoute ? fmtCm(previousRoute.totalDistanceM) : '—'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-1.5">
                <span className="font-sans text-[#d0c9b8]">Gasto relativo</span>
                <span className="text-right text-emerald-200">
                  {fmtEnergy(currentRoute.relativeEnergySpent)}
                </span>
                <span className="text-right text-amber-200/90">
                  {previousRoute ? fmtEnergy(previousRoute.relativeEnergySpent) : '—'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-1.5">
                <span className="font-sans text-[#d0c9b8]">Tempo pairado</span>
                <span className="text-right">
                  {fmtSec(currentRoute.hoverTimeS + currentRoute.feedTimeS)}
                </span>
                <span className="text-right text-[#b9b1a1]">
                  {previousRoute
                    ? fmtSec(previousRoute.hoverTimeS + previousRoute.feedTimeS)
                    : '—'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-1.5">
                <span className="font-sans text-[#d0c9b8]">Desvios</span>
                <span className="text-right">{currentRoute.detourCount}</span>
                <span className="text-right text-[#b9b1a1]">
                  {previousRoute ? previousRoute.detourCount : '—'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-1.5">
                <span className="font-sans text-[#d0c9b8]">Sequência</span>
                <span className="text-right">
                  {currentRoute.visitedOrder.length > 0
                    ? currentRoute.visitedOrder.join('→')
                    : '—'}
                </span>
                <span className="text-right text-[#b9b1a1]">
                  {previousRoute && previousRoute.visitedOrder.length > 0
                    ? previousRoute.visitedOrder.join('→')
                    : '—'}
                </span>
              </div>
            </div>

            {deltaEnergy !== null && (
              <p className="mt-2 text-[11px] text-[#d9d1c0]">
                Diferença atual vs. anterior:{' '}
                <span className="font-mono-tabular font-medium text-amber-200">
                  {deltaEnergy >= 0 ? '+' : ''}
                  {deltaEnergy.toFixed(1)} u.e.
                </span>
              </p>
            )}
          </div>

          {/* 3 Flower species nectar level */}
          <div className="border-t border-white/10 pt-3 space-y-2">
            <p className="text-[11px] font-medium text-[#c5beae]">Espécies fictícias na varanda</p>
            {feeders.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-[#ebe4d4]">
                  {f.id} · <em className="not-italic text-[#c9c1b0]">{f.speciesName}</em>
                </span>
                <span className="font-mono-tabular shrink-0 text-[#d8d0be]">
                  Néctar {Math.round(f.nectar * 100)}% · {f.visitCount}×
                </span>
              </div>
            ))}
          </div>

          {/* Seed & Obstacles controls */}
          <div className="border-t border-white/10 pt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onResetWithSeed(seed)}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/8 px-3 py-2 text-xs font-medium text-[#f5efe2] hover:bg-white/14 focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Repetir #{seed}
            </button>
            <button
              type="button"
              onClick={() => onResetWithSeed(((seed * 1664525 + 1013904223) % 8999) + 1000)}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/8 px-3 py-2 text-xs font-medium text-[#f5efe2] hover:bg-white/14 focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Nova semente
            </button>
            {scenario === 'livre' && (
              <button
                type="button"
                onClick={onToggleObstacles}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-amber-300/30 bg-amber-400/12 px-3 py-2 text-xs font-medium text-amber-100 hover:bg-amber-400/20 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {obstaclesActive ? 'Remover obstáculos suspensos' : 'Adicionar obstáculos suspensos'}
              </button>
            )}
          </div>

          <p className="border-t border-white/10 pt-2.5 text-[11px] leading-relaxed text-[#a8a192]">
            Modelo educativo ilustrativo de postura e trajetória. Não é simulador aerodinâmico nem
            orientação para manejo ou alimentação de fauna silvestre.
          </p>
        </div>
      )}

      {/* PANEL 2: SETTINGS (QUALITY, LIGHTING, AUDIO, MOTION, SNAPSHOT) */}
      {activePanel === 'ajustes' && (
        <div className="mt-3.5 space-y-4 text-xs text-[#e6dfd0]">
          {/* Quality Tier */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#f2ebd9]">Qualidade gráfica</span>
              <span className="text-[11px] text-[#b4ad9e]">Detectada: {detectedQualityLabel}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'auto', label: `Automática (${detectedQualityLabel})` },
                  { id: 'cinema', label: 'Cinema' },
                  { id: 'equilibrada', label: 'Equilibrada' },
                  { id: 'leve', label: 'Leve' },
                ] as Array<{ id: QualitySetting; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeQuality(opt.id)}
                  aria-pressed={qualitySetting === opt.id}
                  className={`min-h-[40px] rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    qualitySetting === opt.id
                      ? 'bg-amber-400/20 text-amber-100 border border-amber-300/45'
                      : 'bg-white/6 text-[#d8d0be] border border-transparent hover:bg-white/12'
                  }`}
                >
                  <span className="block truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Lighting Preset (3.5s smooth transition) */}
          <div className="space-y-1.5 border-t border-white/10 pt-3">
            <span className="font-medium text-[#f2ebd9]">Luz da varanda</span>
            <div className="space-y-1.5">
              {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((id) => {
                const preset = LIGHTING_PRESETS[id];
                const active = lightingPreset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeLighting(id)}
                    aria-pressed={active}
                    className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                      active
                        ? 'bg-amber-400/20 text-amber-100 border border-amber-300/45'
                        : 'bg-white/6 text-[#d8d0be] border border-transparent hover:bg-white/12'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-medium">{preset.label}</div>
                      <div className="text-[11px] text-[#b8b1a1]">{preset.subtitle}</div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Audio controls */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between">
              <label htmlFor="veranda-volume" className="font-medium text-[#f2ebd9]">
                Som ambiente e asas
              </label>
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={muted}
                className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/8 px-2.5 py-1 text-[11px] font-medium text-[#f2ebd9] hover:bg-white/14 focus-visible:outline-2 focus-visible:outline-amber-300"
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {muted ? 'Silencioso' : `${Math.round(volume * 100)}%`}
              </button>
            </div>
            <input
              id="veranda-volume"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
              className="h-2 w-full cursor-pointer accent-amber-400"
            />
          </div>

          {/* Reduced Motion */}
          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div>
              <div className="font-medium text-[#f2ebd9]">Redução de movimento</div>
              <div className="text-[11px] text-[#b4ad9e]">
                Suaviza vento, poeira e velocidade visual das asas
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={onToggleReducedMotion}
              className={`min-h-[36px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                reducedMotion
                  ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/40'
                  : 'bg-white/8 text-[#d8d0be] border border-transparent hover:bg-white/14'
              }`}
            >
              {reducedMotion ? 'Ativada' : 'Desativada'}
            </button>
          </div>

          {/* 16:9 Cover Capture & Local Data Clear */}
          <div className="space-y-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={onCaptureCover}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-amber-400/20 border border-amber-300/40 px-3 py-2 text-xs font-medium text-amber-100 hover:bg-amber-400/28 focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <Camera className="h-4 w-4" />
              Capturar capa 16:9 da cena real
            </button>
            <button
              type="button"
              onClick={onClearLocalData}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-white/6 px-3 py-2 text-xs text-[#cfc8b6] hover:bg-red-500/20 hover:text-red-100 focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Apagar preferências salvas localmente
            </button>
          </div>
        </div>
      )}

      {/* PANEL 3: PROGRESSION GUIDE & KEYBOARD ACCESSIBILITY */}
      {activePanel === 'guia' && (
        <div className="mt-3.5 space-y-4 text-xs text-[#e6dfd0]">
          <div className="space-y-2">
            <p className="font-medium text-[#f2ebd9]">Progressão de observação</p>
            {(
              [
                {
                  id: 'primeira-rota',
                  title: '01. Primeira Rota',
                  desc: 'Corredor aberto entre três flores tubulares. Arraste um vaso e observe a ave adaptar a rota e retornar ao poleiro.',
                },
                {
                  id: 'obstaculos',
                  title: '02. Obstáculos e Desvios',
                  desc: 'Sino de bambu e samambaia suspensa exigem desvios curvos em spline, aumentando distância e gasto energético relativo.',
                },
                {
                  id: 'livre',
                  title: '03. Exploração Livre',
                  desc: 'Sem objetivos fixos: combine posições, obstáculos, câmera lenta 0,25× e compare duas trajetórias.',
                },
              ] as Array<{ id: ScenarioId; title: string; desc: string }>
            ).map((item) => {
              const active = scenario === item.id;
              const done = completedScenarios.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectScenario(item.id)}
                  className={`w-full rounded-xl p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                    active
                      ? 'bg-amber-400/18 border border-amber-300/45'
                      : 'bg-white/5 border border-white/8 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#f8f2e4]">{item.title}</span>
                    {done && <span className="text-[11px] text-emerald-300">Observado</span>}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#cfc8b6]">{item.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="border-t border-white/10 pt-3 space-y-1.5">
            <p className="font-medium text-[#f2ebd9]">Controles por teclado (sem mouse)</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px]">
              <dt className="font-mono-tabular text-amber-200">A / B / C</dt>
              <dd className="text-[#d4cdbd]">Selecionar alimentador correspondente</dd>
              <dt className="font-mono-tabular text-amber-200">Setas</dt>
              <dd className="text-[#d4cdbd]">Mover o alimentador selecionado na varanda</dd>
              <dt className="font-mono-tabular text-amber-200">Espaço</dt>
              <dd className="text-[#d4cdbd]">Pausar ou retomar a simulação</dd>
              <dt className="font-mono-tabular text-amber-200">T</dt>
              <dd className="text-[#d4cdbd]">Alternar velocidade 1× / 0,25× (câmera lenta)</dd>
              <dt className="font-mono-tabular text-amber-200">R</dt>
              <dd className="text-[#d4cdbd]">Mostrar ou ocultar trajetórias em spline</dd>
              <dt className="font-mono-tabular text-amber-200">F</dt>
              <dd className="text-[#d4cdbd]">Alternar ponto de foco macro sobre a ave</dd>
              <dt className="font-mono-tabular text-amber-200">1 – 4</dt>
              <dd className="text-[#d4cdbd]">Enquadramentos (Macro, Varanda, Flores, Poleiro)</dd>
              <dt className="font-mono-tabular text-amber-200">Z / H / Esc</dt>
              <dd className="text-[#d4cdbd]">Desfazer movimento / Recolher barras / Fechar painel</dd>
            </dl>
          </div>
        </div>
      )}
    </aside>
  );
};
