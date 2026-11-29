import React, { useEffect } from 'react';
import {
  BookOpen,
  CloudRain,
  Droplets,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Mountain,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Moon,
  Volume2,
  VolumeX,
  X,
  RotateCcw,
  Microscope,
} from 'lucide-react';
import {
  GardenTelemetry,
  InteractionTool,
  PanelId,
  QualityLevel,
  QualitySetting,
  VIEWPOINTS,
  ViewpointId,
  WEATHER_PRESETS,
  WeatherPresetId,
} from '../types/garden';

interface ImmersiveHUDProps {
  loading: boolean;
  loadPercent: number;
  loadMessage: string;
  telemetry: GardenTelemetry | null;
  statusMessage: string | null;
  activePanel: PanelId;
  collapsed: boolean;
  tool: InteractionTool;
  audioEnabled: boolean;
  audioVolume: number;
  reducedMotion: boolean;
  isFullscreen: boolean;
  onToggleCollapsed: () => void;
  onSelectPanel: (panel: PanelId) => void;
  onSelectViewpoint: (id: ViewpointId) => void;
  onSelectWeather: (id: WeatherPresetId) => void;
  onToggleIrrigation: () => void;
  onSelectTool: (tool: InteractionTool) => void;
  onFocusSpecimen: (id: string) => void;
  onMistSpecimen: (id: string) => void;
  onToggleAudio: () => void;
  onChangeVolume: (vol: number) => void;
  onChangeQuality: (setting: QualitySetting) => void;
  onToggleReducedMotion: () => void;
  onToggleFullscreen: () => void;
}

const QUALITY_LABELS: Record<QualityLevel, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

const WEATHER_ICONS: Record<WeatherPresetId, React.ReactNode> = {
  manha: <Sun className="w-3.5 h-3.5 shrink-0" />,
  chuva: <CloudRain className="w-3.5 h-3.5 shrink-0" />,
  entardecer: <Sunset className="w-3.5 h-3.5 shrink-0" />,
  crepusculo: <Moon className="w-3.5 h-3.5 shrink-0" />,
};

export const ImmersiveHUD: React.FC<ImmersiveHUDProps> = ({
  loading,
  loadPercent,
  loadMessage,
  telemetry,
  statusMessage,
  activePanel,
  collapsed,
  tool,
  audioEnabled,
  audioVolume,
  reducedMotion,
  isFullscreen,
  onToggleCollapsed,
  onSelectPanel,
  onSelectViewpoint,
  onSelectWeather,
  onToggleIrrigation,
  onSelectTool,
  onFocusSpecimen,
  onMistSpecimen,
  onToggleAudio,
  onChangeVolume,
  onChangeQuality,
  onToggleReducedMotion,
  onToggleFullscreen,
}) => {
  // Global keyboard shortcuts (H = collapse, Esc = close panels/exit macro, 1-5 = viewpoints, I = irrigation, R = rain, M = audio)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        onToggleCollapsed();
      } else if (e.key === 'Escape') {
        if (activePanel) {
          onSelectPanel(null);
        } else if (
          telemetry?.activeViewpoint === 'macro-bromelia' ||
          telemetry?.activeViewpoint === 'macro-orquidea'
        ) {
          onSelectViewpoint('passarela');
        }
      } else if (e.key === '1') {
        onSelectViewpoint('subbosque');
      } else if (e.key === '2') {
        onSelectViewpoint('passarela');
      } else if (e.key === '3') {
        onSelectViewpoint('dossel');
      } else if (e.key === '4') {
        onSelectViewpoint('macro-bromelia');
      } else if (e.key === '5') {
        onSelectViewpoint('macro-orquidea');
      } else if (e.key === 'i' || e.key === 'I') {
        onToggleIrrigation();
      } else if (e.key === 'r' || e.key === 'R') {
        onSelectWeather(telemetry?.weather === 'chuva' ? 'manha' : 'chuva');
      } else if (e.key === 'm' || e.key === 'M') {
        onToggleAudio();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    activePanel,
    telemetry?.activeViewpoint,
    telemetry?.weather,
    onToggleCollapsed,
    onSelectPanel,
    onSelectViewpoint,
    onToggleIrrigation,
    onSelectWeather,
    onToggleAudio,
  ]);

  const currentWeatherLabel =
    WEATHER_PRESETS.find((w) => w.id === telemetry?.weather)?.label ?? 'Manhã na Mata';

  const isMacroView =
    telemetry?.activeViewpoint === 'macro-bromelia' ||
    telemetry?.activeViewpoint === 'macro-orquidea';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* === POLISHED BOTANICAL LOADING SCREEN === */}
      {loading && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#08120c] px-6 text-center transition-opacity duration-500"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-md space-y-6">
            <div className="space-y-2">
              <p className="text-xs tracking-wide text-[#95c4a3]">
                Floresta Tropical · Estratos de 6 m a 19 m
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-[#eef7f0] text-balance">
                Jardim Suspenso de Bromélias
              </h1>
            </div>

            <div className="space-y-2.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2e22]">
                <div
                  className="h-full rounded-full bg-[#7fd89b] transition-all duration-300"
                  style={{ width: `${Math.max(4, Math.min(100, loadPercent))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#b2d1bc]">
                <span className="truncate pr-3">{loadMessage}</span>
                <span className="font-mono-tabular shrink-0">{Math.round(loadPercent)}%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === WEBGL CONTEXT LOSS RECOVERY OVERLAY === */}
      {telemetry?.contextLost && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#08120c]/95 px-6"
          role="alert"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#c9e6d0]/20 bg-[#0d1c14] p-6 space-y-4">
            <h2 className="font-display text-xl text-[#eef7f0]">
              Contexto gráfico WebGL interrompido
            </h2>
            <p className="text-sm leading-relaxed text-[#b7d2bf]">
              O driver de vídeo suspendeu temporariamente a cena 3D. Você pode alternar para o modo
              Leve ou recarregar o ambiente para retomar a exploração.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onChangeQuality('leve')}
                className="min-h-[44px] rounded-lg bg-[#7fd89b] px-4 py-2 text-sm font-semibold text-[#08150d] hover:bg-[#9ae4b1] transition-colors cursor-pointer whitespace-nowrap"
              >
                Usar qualidade Leve
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] rounded-lg border border-[#c9e6d0]/25 bg-transparent px-4 py-2 text-sm font-medium text-[#e5f3e9] hover:bg-[#192f22] transition-colors cursor-pointer whitespace-nowrap"
              >
                Recarregar cena
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === COLLAPSED MODE: DISCREET RESTORE BUTTON === */}
      {!loading && collapsed && (
        <div className="pointer-events-auto fixed bottom-5 right-5 z-30 pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="min-h-[44px] flex items-center gap-2 rounded-xl border border-[#c9e6d0]/20 bg-[#0a1610]/88 px-4 py-2 text-xs font-medium text-[#e8f5ec] hover:bg-[#13291d] focus-visible:outline-2 focus-visible:outline-[#8be0a4] transition-colors cursor-pointer whitespace-nowrap"
            aria-label="Mostrar controles (atalho H)"
          >
            <Eye className="w-4 h-4 text-[#8be0a4]" />
            <span>Mostrar controles</span>
          </button>
        </div>
      )}

      {/* === TOP BAR (BARRA SUPERIOR IMERSIVA) === */}
      {!loading && !collapsed && (
        <header className="pointer-events-none w-full px-3 pt-3 sm:px-5 sm:pt-4">
          <div className="pointer-events-auto mx-auto flex max-w-[1380px] items-center justify-between gap-4 rounded-2xl border border-[#c9e6d0]/15 bg-[#0a1610]/88 px-3.5 py-2 sm:px-5 sm:py-2.5">
            {/* Title + quiet unboxed elevation/weather metadata */}
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="font-display text-base sm:text-lg font-normal tracking-tight text-[#f1f8f3] whitespace-nowrap shrink-0">
                Jardim Suspenso de Bromélias
              </h1>
              {telemetry && (
                <div className="hidden md:flex items-center gap-2 text-xs text-[#9ec0a9] whitespace-nowrap truncate">
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {telemetry.currentAltitudeMeters.toFixed(1)} m
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentWeatherLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Tanques {telemetry.avgTankFillPercent}%
                  </span>
                </div>
              )}
            </div>

            {/* Compact functional action buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              {isMacroView && (
                <button
                  type="button"
                  onClick={() => onSelectViewpoint('passarela')}
                  className="min-h-[40px] flex items-center gap-1.5 rounded-lg bg-[#7fd89b] px-3 py-1.5 text-xs font-semibold text-[#08150d] hover:bg-[#9be3b1] focus-visible:outline-2 focus-visible:outline-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onSelectPanel(activePanel === 'caderno' ? null : 'caderno')}
                aria-expanded={activePanel === 'caderno'}
                className={`min-h-[40px] flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                  activePanel === 'caderno'
                    ? 'bg-[#214530] text-[#effaf2]'
                    : 'text-[#cde2d4] hover:bg-[#152b1f] hover:text-white'
                }`}
                title="Caderno Botânico e Microecossistemas"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Caderno</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectPanel(activePanel === 'ajustes' ? null : 'ajustes')}
                aria-expanded={activePanel === 'ajustes'}
                className={`min-h-[40px] flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                  activePanel === 'ajustes'
                    ? 'bg-[#214530] text-[#effaf2]'
                    : 'text-[#cde2d4] hover:bg-[#152b1f] hover:text-white'
                }`}
                title="Ajustes gráficos e áudio"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Ajustes</span>
              </button>

              <button
                type="button"
                onClick={onToggleAudio}
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                  audioEnabled
                    ? 'bg-[#1c3d29] text-[#95ebb0]'
                    : 'text-[#cde2d4] hover:bg-[#152b1f] hover:text-white'
                }`}
                aria-label={audioEnabled ? 'Silenciar som ambiente' : 'Ativar som da floresta'}
                title={audioEnabled ? 'Som ligado (M)' : 'Ativar som ambiente (M)'}
              >
                {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onToggleFullscreen}
                className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#cde2d4] hover:bg-[#152b1f] hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4]"
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onToggleCollapsed}
                className="min-h-[40px] flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#cde2d4] hover:bg-[#152b1f] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4]"
                title="Recolher interface (H)"
                aria-label="Recolher controles"
              >
                <EyeOff className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Recolher</span>
              </button>
            </div>
          </div>

          {/* Subtle status message or hover readout below top bar */}
          {(statusMessage || telemetry?.hoveredLabel) && (
            <div className="mt-2.5 flex justify-center" aria-live="polite">
              <div className="rounded-xl border border-[#c9e6d0]/14 bg-[#0a1610]/84 px-3.5 py-1.5 text-xs text-[#d6eadc] max-w-[90vw] truncate">
                {telemetry?.hoveredLabel ? (
                  <span>
                    {telemetry.hoveredLabel}
                    <span className="text-[#8cb89b]">
                      {' '}
                      · {tool === 'gotejar' ? 'Clique para gotejar água' : 'Clique para observar'}
                    </span>
                  </span>
                ) : (
                  statusMessage
                )}
              </div>
            </div>
          )}
        </header>
      )}

      {/* === ON-DEMAND PANEL: CADERNO BOTÂNICO OR AJUSTES (ONE AT A TIME) === */}
      {!loading && !collapsed && activePanel && (
        <aside
          aria-label={activePanel === 'caderno' ? 'Caderno Botânico' : 'Ajustes'}
          className="pointer-events-auto fixed bottom-[106px] left-3 right-3 sm:bottom-auto sm:top-[82px] sm:left-auto sm:right-5 z-20 max-h-[58dvh] sm:max-h-[calc(100dvh-210px)] sm:w-[348px] overflow-y-auto rounded-2xl border border-[#c9e6d0]/16 bg-[#0a1610]/92 p-4 sm:p-5 text-[#e8f4ec]"
        >
          {activePanel === 'caderno' && telemetry && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-normal text-[#f2faf4]">
                    Caderno Botânico
                  </h2>
                  <p className="text-xs text-[#95b8a1]">
                    Microecossistemas e hidrologia das bromélias
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectPanel(null)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#a4c5b0] hover:bg-[#173022] hover:text-white cursor-pointer"
                  aria-label="Fechar painel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Active Specimen Detail */}
              {telemetry.selectedSpecimen && (
                <div className="space-y-3 border-t border-[#c9e6d0]/12 pt-3.5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#f1faf4]">
                      {telemetry.selectedSpecimen.name}
                    </h3>
                    <p className="text-xs italic text-[#93ba9f]">
                      {telemetry.selectedSpecimen.scientificName} · {telemetry.selectedSpecimen.stratum}
                    </p>
                  </div>

                  <p className="text-xs leading-relaxed text-[#cce0d2]">
                    {telemetry.selectedSpecimen.microEcosystemNote}
                  </p>

                  {/* Water Reservoir Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#a5c6b0]">
                        {telemetry.selectedSpecimen.kind === 'bromelia'
                          ? 'Nível do reservatório (fitotelma)'
                          : 'Umidade superficial nas raízes'}
                      </span>
                      <span className="font-mono-tabular font-medium text-[#8be0a4]">
                        {telemetry.selectedSpecimen.waterLevel}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#182d21]">
                      <div
                        className="h-full rounded-full bg-[#68cf96] transition-all duration-300"
                        style={{ width: `${telemetry.selectedSpecimen.waterLevel}%` }}
                      />
                    </div>
                  </div>

                  {/* Clean key-value ecological summary */}
                  <div className="grid grid-cols-2 gap-3 border-t border-[#c9e6d0]/10 pt-3 text-xs">
                    <div>
                      <div className="text-[#8cb198]">Gotas acumuladas</div>
                      <div className="font-mono-tabular mt-0.5 text-[#eef7f0]">
                        {telemetry.selectedSpecimen.dropletCount} visíveis
                      </div>
                    </div>
                    <div>
                      <div className="text-[#8cb198]">Altitude</div>
                      <div className="font-mono-tabular mt-0.5 text-[#eef7f0]">
                        {telemetry.selectedSpecimen.altitudeMeters.toFixed(1)} m
                      </div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-[#8cb198]">Microfauna observada</div>
                      <div className="mt-0.5 text-[#eef7f0]">
                        {telemetry.selectedSpecimen.faunaSummary}
                      </div>
                    </div>
                  </div>

                  {/* Direct tactile specimen actions */}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onMistSpecimen(telemetry.selectedSpecimen!.id)}
                      className="min-h-[40px] flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#7fd89b] px-3 py-2 text-xs font-semibold text-[#08150d] hover:bg-[#9be4b2] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Droplets className="w-3.5 h-3.5" />
                      <span>Borrifar gotas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onFocusSpecimen(telemetry.selectedSpecimen!.id)}
                      className="min-h-[40px] flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-[#c9e6d0]/20 bg-[#12261b] px-3 py-2 text-xs font-medium text-[#e8f5ec] hover:bg-[#1a3727] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Microscope className="w-3.5 h-3.5" />
                      <span>Ver em macro</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Specimen Index List */}
              <div className="space-y-1.5 border-t border-[#c9e6d0]/12 pt-3.5">
                <div className="text-xs font-medium text-[#95b8a1]">
                  Espécimes nos estratos da floresta
                </div>
                <div className="space-y-1">
                  {telemetry.specimens.map((sp) => {
                    const isSelected = telemetry.selectedSpecimen?.id === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onFocusSpecimen(sp.id)}
                        className={`min-h-[40px] w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#1c3d2a] text-[#f2faf4]'
                            : 'text-[#c9dfd0] hover:bg-[#13261b]'
                        }`}
                      >
                        <span className="truncate font-medium">{sp.name}</span>
                        <span className="font-mono-tabular shrink-0 text-[#8db89c]">
                          {sp.altitudeMeters.toFixed(0)}m · {sp.waterLevel}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activePanel === 'ajustes' && telemetry && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-normal text-[#f2faf4]">Ajustes</h2>
                  <p className="text-xs text-[#95b8a1]">
                    Qualidade gráfica, som e conforto visual
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectPanel(null)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#a4c5b0] hover:bg-[#173022] hover:text-white cursor-pointer"
                  aria-label="Fechar ajustes"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quality Selector */}
              <div className="space-y-2 border-t border-[#c9e6d0]/12 pt-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#d5e8db]">Qualidade de renderização</span>
                  <span className="text-[#8cb69a]">
                    Ativa: {QUALITY_LABELS[telemetry.activeQuality]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        value: 'auto' as QualitySetting,
                        label: `Automática (${QUALITY_LABELS[telemetry.detectedQuality]})`,
                      },
                      { value: 'cinema' as QualitySetting, label: 'Cinema' },
                      { value: 'equilibrada' as QualitySetting, label: 'Equilibrada' },
                      { value: 'leve' as QualitySetting, label: 'Leve' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeQuality(opt.value)}
                      className={`min-h-[40px] rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                        telemetry.qualitySetting === opt.value
                          ? 'bg-[#7fd89b] text-[#08150d] font-semibold'
                          : 'border border-[#c9e6d0]/14 bg-[#112319] text-[#cfe3d6] hover:bg-[#193325]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio Volume */}
              <div className="space-y-2 border-t border-[#c9e6d0]/12 pt-3.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="canopy-volume" className="font-medium text-[#d5e8db]">
                    Volume da floresta
                  </label>
                  <span className="font-mono-tabular text-[#8cb69a]">
                    {audioEnabled ? `${Math.round(audioVolume * 100)}%` : 'Mudo'}
                  </span>
                </div>
                <input
                  id="canopy-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioVolume}
                  onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
                  className="botanical-slider w-full cursor-pointer"
                />
              </div>

              {/* Reduced Motion Toggle */}
              <div className="flex items-center justify-between gap-3 border-t border-[#c9e6d0]/12 pt-3.5">
                <div>
                  <div className="text-xs font-medium text-[#d5e8db]">Reduzir movimento</div>
                  <div className="text-[11px] text-[#8cb198]">
                    Suaviza vento, insetos e transições de câmera
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reducedMotion}
                  onClick={onToggleReducedMotion}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    reducedMotion
                      ? 'bg-[#7fd89b] text-[#08150d]'
                      : 'border border-[#c9e6d0]/16 bg-[#112319] text-[#cfe3d6]'
                  }`}
                >
                  {reducedMotion ? 'Ativo' : 'Padrão'}
                </button>
              </div>

              {/* Concise Navigation Shortcuts */}
              <div className="space-y-1.5 border-t border-[#c9e6d0]/12 pt-3.5 text-xs text-[#9cbda8]">
                <div className="font-medium text-[#d5e8db]">Navegação e atalhos</div>
                <p>Arraste para orbitar · Roda do mouse para aproximar</p>
                <p>W A S D para deslocar · Q / E para subir ou descer</p>
                <p>Teclas 1–5 mudam estratos · I irrigação · R chuva · H recolher</p>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* === UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK === */}
      {!loading && !collapsed && telemetry && (
        <nav
          aria-label="Controles do jardim suspenso"
          className="pointer-events-none w-full px-3 pb-3 sm:px-5 sm:pb-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="pointer-events-auto mx-auto max-w-[960px] rounded-2xl border border-[#c9e6d0]/15 bg-[#0a1610]/88 px-2.5 py-2 sm:px-3.5 sm:py-2.5">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              {/* Heights & Macro Viewpoints */}
              <div className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
                <span className="hidden xl:flex items-center gap-1 pr-1.5 text-[11px] font-medium text-[#8cb198] whitespace-nowrap shrink-0">
                  <Mountain className="w-3.5 h-3.5" />
                  Alturas
                </span>
                {VIEWPOINTS.map((vp) => {
                  const active = telemetry.activeViewpoint === vp.id;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => onSelectViewpoint(vp.id)}
                      className={`min-h-[40px] rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                        active
                          ? 'bg-[#7fd89b] text-[#08150d] font-semibold'
                          : 'text-[#d1e4d7] hover:bg-[#162d20] hover:text-white'
                      }`}
                      title={vp.description}
                    >
                      {vp.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="hidden lg:block h-6 w-px bg-[#c9e6d0]/14 shrink-0" aria-hidden="true" />

              {/* Interactive Irrigation, Drip Tool & Weather Presets */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                {/* Irrigation system switch */}
                <button
                  type="button"
                  onClick={onToggleIrrigation}
                  aria-pressed={telemetry.irrigationActive}
                  className={`min-h-[40px] flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                    telemetry.irrigationActive
                      ? 'bg-[#369e8c] text-[#f4fffc] font-semibold'
                      : 'border border-[#c9e6d0]/16 bg-[#11241a] text-[#d1e4d7] hover:bg-[#193526]'
                  }`}
                  title="Ligar ou desligar os nebulizadores de cobre (I)"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{telemetry.irrigationActive ? 'Irrigando' : 'Irrigar'}</span>
                </button>

                {/* Drip / Observe gesture toggle */}
                <button
                  type="button"
                  onClick={() => onSelectTool(tool === 'gotejar' ? 'observar' : 'gotejar')}
                  aria-pressed={tool === 'gotejar'}
                  className={`min-h-[40px] flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                    tool === 'gotejar'
                      ? 'bg-[#2a6280] text-[#f0faff] font-semibold'
                      : 'border border-[#c9e6d0]/16 bg-[#11241a] text-[#d1e4d7] hover:bg-[#193526]'
                  }`}
                  title="Alternar clique entre aproximar em macro ou gotejar água diretamente"
                >
                  <Droplets className="w-3.5 h-3.5 shrink-0" />
                  <span>{tool === 'gotejar' ? 'Gotejar' : 'Observar'}</span>
                </button>

                <div className="h-5 w-px bg-[#c9e6d0]/14 shrink-0 mx-0.5" aria-hidden="true" />

                {/* Weather & Light Presets */}
                <div className="flex items-center gap-1 rounded-lg bg-[#0d1c14] p-0.5 shrink-0">
                  {WEATHER_PRESETS.map((wp) => {
                    const active = telemetry.weather === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => onSelectWeather(wp.id)}
                        className={`min-h-[36px] flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#8be0a4] ${
                          active
                            ? 'bg-[#214530] text-[#f2faf4]'
                            : 'text-[#a5c5b0] hover:text-white hover:bg-[#152d1f]'
                        }`}
                        title={wp.description}
                      >
                        {WEATHER_ICONS[wp.id]}
                        <span className="hidden sm:inline">{wp.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </nav>
      )}
    </div>
  );
};
