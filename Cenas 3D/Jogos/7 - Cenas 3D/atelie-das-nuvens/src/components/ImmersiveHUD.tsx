import React from 'react';
import {
  Camera,
  Cloud,
  CloudFog,
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MoveDiagonal2,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  CAMERA_VIEWS,
  CameraViewId,
  CLOUD_SHAPES,
  CLOUD_TINTS,
  CloudShapeId,
  CloudTool,
  ParticleDensity,
  QualitySetting,
  QualityTier,
  SelectedCloudSummary,
  SensorySettings,
  WEATHER_PRESETS,
  WeatherPresetId,
} from '../engine/types';

type OpenPanel = 'none' | 'settings' | 'camera' | 'shapes';

interface ImmersiveHUDProps {
  activeTool: CloudTool;
  onSelectTool: (tool: CloudTool) => void;
  weather: WeatherPresetId;
  onSelectWeather: (w: WeatherPresetId) => void;
  onSelectCamera: (v: CameraViewId) => void;
  onApplyShape: (shape: CloudShapeId) => void;
  onSpawnCloud: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onReset: () => void;
  selectedCloud: SelectedCloudSummary | null;
  cloudCount: number;
  onSelectTint: (hex: string) => void;
  onScaleCloud: (factor: number) => void;
  onRemoveCloud: () => void;
  onEnterCloudPov: () => void;
  onExitCloudPov: () => void;
  cloudPovActive: boolean;
  settings: SensorySettings;
  onUpdateSettings: (patch: Partial<SensorySettings>) => void;
  detectedQuality: QualityTier;
  statusMessage: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  openPanel: OpenPanel;
  onSetOpenPanel: (panel: OpenPanel) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

/**
 * Clean inline SVG shape icons so young children recognize cloud shapes immediately without needing to read.
 */
function ShapeGlyph({ shape, className }: { shape: CloudShapeId; className?: string }) {
  switch (shape) {
    case 'coracao':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 20.2c-.4 0-.8-.2-1.1-.4C6.4 16 3 12.8 3 8.8 3 6.1 5.1 4 7.7 4c1.6 0 3.1.8 4.3 2.2C13.2 4.8 14.7 4 16.3 4 18.9 4 21 6.1 21 8.8c0 4-3.4 7.2-7.9 11-.3.2-.7.4-1.1.4z" />
        </svg>
      );
    case 'baleia':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3.5 14c0-3.6 3-6.2 7.2-6.2 3.1 0 5.5 1.5 6.8 3.6.9-.8 2-1.9 2.4-3 .5.8.7 2 .3 3.2 1 .2 1.8.8 2.1 1.6-1.2.9-2.7 1.1-4.1.8-1.4 2.5-4.2 4-7.8 4-4.1 0-6.9-1.4-6.9-4z" />
        </svg>
      );
    case 'castelo':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 19v-7h2V9l2-2 2 2v3h1V6l2-2 2 2v6h1V9l2-2 2 2v10H4z" />
        </svg>
      );
    case 'estrela':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 3.4l2.5 5.1 5.6.8-4.1 4 1 5.6-5-2.6-5 2.6 1-5.6-4.1-4 5.6-.8L12 3.4z" />
        </svg>
      );
    case 'coelho':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M8.5 3.5c1.1 0 2 1.8 2 4.3v1.6c.5-.2 1-.3 1.5-.3s1 .1 1.5.3V7.8c0-2.5.9-4.3 2-4.3s2 1.8 2 4.3c0 1.4-.3 2.6-.8 3.4 1.1 1 1.8 2.4 1.8 4 0 3-2.9 5.3-6.5 5.3S5.5 18.2 5.5 15.2c0-1.6.7-3 1.8-4-.5-.8-.8-2-.8-3.4 0-2.5.9-4.3 2-4.3z" />
        </svg>
      );
    case 'arco':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" className={className} aria-hidden="true">
          <path d="M4 17a8 8 0 0 1 16 0" />
        </svg>
      );
    case 'cumulus':
    default:
      return <Cloud className={className} aria-hidden="true" />;
  }
}

const QUALITY_LABELS: Record<QualityTier, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const ImmersiveHUD: React.FC<ImmersiveHUDProps> = ({
  activeTool,
  onSelectTool,
  weather,
  onSelectWeather,
  onSelectCamera,
  onApplyShape,
  onSpawnCloud,
  onUndo,
  canUndo,
  onReset,
  selectedCloud,
  cloudCount,
  onSelectTint,
  onScaleCloud,
  onRemoveCloud,
  onEnterCloudPov,
  onExitCloudPov,
  cloudPovActive,
  settings,
  onUpdateSettings,
  detectedQuality,
  statusMessage,
  collapsed,
  onToggleCollapse,
  openPanel,
  onSetOpenPanel,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const isDarkSky = weather === 'noite';

  // Solid-translucent surfaces (no backdrop-filter over WebGL for smooth performance everywhere)
  const surfaceClass = isDarkSky
    ? 'bg-[#17213de8] text-slate-100 border border-white/15 shadow-lg shadow-slate-950/40'
    : 'bg-[#fffffff0] text-slate-800 border border-slate-200/90 shadow-lg shadow-sky-950/10';

  const subtleBtnClass = isDarkSky
    ? 'text-slate-200 hover:bg-white/10 focus-visible:ring-sky-300'
    : 'text-slate-700 hover:bg-sky-50 focus-visible:ring-sky-500';

  const activeBtnClass = isDarkSky
    ? 'bg-sky-400 text-slate-950 font-semibold shadow-sm'
    : 'bg-sky-600 text-white font-semibold shadow-sm';

  const mutedTextClass = isDarkSky ? 'text-slate-300' : 'text-slate-500';

  const tools: { id: CloudTool; label: string; icon: React.ReactNode; keyHint: string }[] = [
    { id: 'juntar', label: 'Juntar', icon: <Hand className="w-5 h-5" />, keyHint: '1' },
    { id: 'esticar', label: 'Esticar', icon: <MoveDiagonal2 className="w-5 h-5" />, keyHint: '2' },
    { id: 'modelar', label: 'Modelar', icon: <Sparkles className="w-5 h-5" />, keyHint: '3' },
    { id: 'separar', label: 'Separar', icon: <Scissors className="w-5 h-5" />, keyHint: '4' },
  ];

  // Collapsed state: leave only a single unobtrusive "Mostrar controles" button
  if (collapsed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`pointer-events-auto inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full text-sm font-medium transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${surfaceClass}`}
            aria-label="Mostrar controles"
          >
            <Eye className="w-4 h-4" />
            <span className="whitespace-nowrap">Mostrar controles</span>
          </button>
        </div>
        {cloudPovActive && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={onExitCloudPov}
              className={`pointer-events-auto inline-flex items-center gap-2 min-h-[48px] px-6 py-2.5 rounded-full text-sm font-semibold transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${activeBtnClass}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Voltar ao ateliê</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR (Barra Imersiva Superior) */}
      <div className="flex flex-col items-center gap-2">
        <header
          className={`pointer-events-auto w-full max-w-[1120px] flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 py-2 rounded-2xl transition-colors ${surfaceClass}`}
        >
          {/* Brand Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isDarkSky ? 'bg-sky-400/20 text-sky-300' : 'bg-sky-100 text-sky-700'
              }`}
              aria-hidden="true"
            >
              <Cloud className="w-5 h-5" />
            </div>
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap truncate">
              Ateliê das Nuvens
            </h1>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Contemplative Mode */}
            <button
              type="button"
              onClick={() => onUpdateSettings({ contemplative: !settings.contemplative })}
              aria-pressed={settings.contemplative}
              title="Modo Contemplativo"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                settings.contemplative ? activeBtnClass : subtleBtnClass
              }`}
            >
              <CloudFog className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Contemplar</span>
            </button>

            {/* Optional Voice Instructions */}
            <button
              type="button"
              onClick={() => onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })}
              aria-pressed={settings.voiceEnabled}
              title={settings.voiceEnabled ? 'Desligar voz guia' : 'Ligar voz guia'}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                settings.voiceEnabled ? activeBtnClass : subtleBtnClass
              }`}
            >
              {settings.voiceEnabled ? (
                <Volume2 className="w-4 h-4 shrink-0" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden lg:inline whitespace-nowrap">Voz</span>
            </button>

            {/* Camera Viewpoints */}
            <button
              type="button"
              onClick={() => onSetOpenPanel(openPanel === 'camera' ? 'none' : 'camera')}
              aria-expanded={openPanel === 'camera'}
              title="Pontos de vista"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                openPanel === 'camera' ? activeBtnClass : subtleBtnClass
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Câmera</span>
            </button>

            {/* Settings & Sensory Comfort */}
            <button
              type="button"
              onClick={() => onSetOpenPanel(openPanel === 'settings' ? 'none' : 'settings')}
              aria-expanded={openPanel === 'settings'}
              title="Ajustes e conforto sensorial"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                openPanel === 'settings' ? activeBtnClass : subtleBtnClass
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Ajustes</span>
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 ${subtleBtnClass}`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {/* Collapse HUD (H) */}
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Recolher controles (H)"
              aria-label="Recolher controles"
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${subtleBtnClass}`}
            >
              <EyeOff className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline whitespace-nowrap">Recolher</span>
            </button>
          </div>
        </header>

        {/* Subtle Inviting Status Message (aria-live) */}
        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium text-center max-w-[92vw] truncate transition-colors ${
              isDarkSky
                ? 'bg-[#17213dd6] text-slate-100 border border-white/10'
                : 'bg-[#ffffffdc] text-slate-700 border border-slate-200/80'
            }`}
          >
            {statusMessage}
          </div>
        )}
      </div>

      {/* ON-DEMAND FLOATING PANELS (One at a time, Esc closes) */}
      {openPanel === 'camera' && (
        <div className="pointer-events-auto self-end mr-0 sm:mr-2 my-auto w-full max-w-[300px] rounded-2xl p-4 transition-colors z-30">
          <div className={`rounded-2xl p-4 ${surfaceClass}`}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold">Pontos de vista</h2>
              <button
                type="button"
                onClick={() => onSetOpenPanel('none')}
                aria-label="Fechar painel de câmera"
                className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl ${subtleBtnClass}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {CAMERA_VIEWS.map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => {
                    onSelectCamera(view.id);
                    onSetOpenPanel('none');
                  }}
                  className={`min-h-[44px] px-4 rounded-xl text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${subtleBtnClass} ${
                    isDarkSky ? 'bg-white/5' : 'bg-slate-50'
                  }`}
                >
                  {view.label}
                </button>
              ))}
              {selectedCloud && !cloudPovActive && (
                <button
                  type="button"
                  onClick={() => {
                    onEnterCloudPov();
                    onSetOpenPanel('none');
                  }}
                  className={`min-h-[44px] px-4 rounded-xl text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 ${activeBtnClass}`}
                >
                  Ver de cima da nuvem
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {openPanel === 'settings' && (
        <aside
          aria-label="Ajustes e conforto sensorial"
          className={`pointer-events-auto self-end my-auto w-full max-w-[360px] max-h-[72dvh] overflow-y-auto rounded-2xl p-5 z-30 ${surfaceClass}`}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold">Ajustes e Conforto</h2>
            <button
              type="button"
              onClick={() => onSetOpenPanel('none')}
              aria-label="Fechar ajustes"
              className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl ${subtleBtnClass}`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-5">
            {/* Clima e Luz */}
            <section>
              <h3 className={`text-xs font-semibold mb-2 ${mutedTextClass}`}>Luz e Clima</h3>
              <div className="grid grid-cols-2 gap-2">
                {WEATHER_PRESETS.map((w) => {
                  const active = weather === w.id;
                  const icon =
                    w.id === 'manha' ? (
                      <Sun className="w-4 h-4 shrink-0" />
                    ) : w.id === 'pordosol' ? (
                      <Sunrise className="w-4 h-4 shrink-0" />
                    ) : w.id === 'noite' ? (
                      <Moon className="w-4 h-4 shrink-0" />
                    ) : (
                      <Wind className="w-4 h-4 shrink-0" />
                    );
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onSelectWeather(w.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${
                        active
                          ? activeBtnClass
                          : `${subtleBtnClass} ${isDarkSky ? 'bg-white/5' : 'bg-slate-100/80'}`
                      }`}
                    >
                      {icon}
                      <span className="truncate">{w.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Áudio Independente */}
            <section className="space-y-3 pt-1 border-t border-current/10">
              <h3 className={`text-xs font-semibold ${mutedTextClass}`}>Sons</h3>

              <label className="block">
                <div className="flex justify-between text-sm mb-1.5">
                  <span>Brisa e sinos (Ambiente)</span>
                  <span className="tabular-nums font-medium">
                    {Math.round(settings.ambienceVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.ambienceVolume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ ambienceVolume: Number(e.target.value) / 100 })
                  }
                  className="cozy-slider w-full"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-sm mb-1.5">
                  <span>Sons ao tocar nuvens</span>
                  <span className="tabular-nums font-medium">
                    {Math.round(settings.sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.sfxVolume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ sfxVolume: Number(e.target.value) / 100 })
                  }
                  className="cozy-slider w-full"
                />
              </label>

              <div className="flex items-center justify-between pt-1">
                <span className="text-sm">Instruções suaves por voz</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.voiceEnabled}
                  onClick={() => onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })}
                  className={`min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors ${
                    settings.voiceEnabled
                      ? activeBtnClass
                      : `${subtleBtnClass} ${isDarkSky ? 'bg-white/10' : 'bg-slate-100'}`
                  }`}
                >
                  {settings.voiceEnabled ? 'Ligada' : 'Desligada'}
                </button>
              </div>
            </section>

            {/* Acessibilidade Sensorial */}
            <section className="space-y-3 pt-1 border-t border-current/10">
              <h3 className={`text-xs font-semibold ${mutedTextClass}`}>Conforto Sensorial</h3>

              <label className="block">
                <div className="flex justify-between text-sm mb-1.5">
                  <span>Intensidade da luz</span>
                  <span className="tabular-nums font-medium">
                    {Math.round(settings.brightness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={120}
                  value={Math.round(settings.brightness * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ brightness: Number(e.target.value) / 100 })
                  }
                  className="cozy-slider w-full"
                />
              </label>

              <div>
                <div className="text-sm mb-1.5">Partículas no ar</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'normal', label: 'Normal' },
                      { id: 'reduzidas', label: 'Suaves' },
                      { id: 'minimas', label: 'Mínimas' },
                    ] as { id: ParticleDensity; label: string }[]
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onUpdateSettings({ particles: p.id })}
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-medium transition-colors ${
                        settings.particles === p.id
                          ? activeBtnClass
                          : `${subtleBtnClass} ${isDarkSky ? 'bg-white/5' : 'bg-slate-100/80'}`
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm">Reduzir movimento</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.reducedMotion}
                  onClick={() =>
                    onUpdateSettings({ reducedMotion: !settings.reducedMotion })
                  }
                  className={`min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors ${
                    settings.reducedMotion
                      ? activeBtnClass
                      : `${subtleBtnClass} ${isDarkSky ? 'bg-white/10' : 'bg-slate-100'}`
                  }`}
                >
                  {settings.reducedMotion ? 'Ativo' : 'Normal'}
                </button>
              </div>
            </section>

            {/* Qualidade Gráfica */}
            <section className="space-y-2 pt-1 border-t border-current/10">
              <div className="flex items-center justify-between">
                <h3 className={`text-xs font-semibold ${mutedTextClass}`}>Qualidade Visual</h3>
                <span className={`text-xs ${mutedTextClass}`}>
                  Detectado: {QUALITY_LABELS[detectedQuality]}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'auto', label: `Auto (${QUALITY_LABELS[detectedQuality]})` },
                    { id: 'cinema', label: 'Cinema' },
                    { id: 'equilibrada', label: 'Equilibrada' },
                    { id: 'leve', label: 'Leve' },
                  ] as { id: QualitySetting; label: string }[]
                ).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onUpdateSettings({ quality: q.id })}
                    className={`min-h-[40px] px-2.5 rounded-xl text-xs font-medium transition-colors truncate ${
                      settings.quality === q.id
                        ? activeBtnClass
                        : `${subtleBtnClass} ${isDarkSky ? 'bg-white/5' : 'bg-slate-100/80'}`
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </aside>
      )}

      {/* BOTTOM UNIFIED DOCK (Barra Inferior de Gestos e Formas) */}
      <div className="flex flex-col items-center gap-2.5 pb-[env(safe-area-inset-bottom)]">
        {/* Cloud POV Return Banner */}
        {cloudPovActive ? (
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onExitCloudPov}
              className={`inline-flex items-center gap-2 min-h-[50px] px-6 rounded-full text-sm font-semibold transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${activeBtnClass}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Voltar ao ateliê</span>
            </button>
          </div>
        ) : settings.contemplative ? (
          <div className="pointer-events-auto">
            <button
              type="button"
              onClick={() => onUpdateSettings({ contemplative: false })}
              className={`inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full text-sm font-medium transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${surfaceClass}`}
            >
              <Hand className="w-4 h-4" />
              <span>Voltar a modelar nuvens</span>
            </button>
          </div>
        ) : (
          <>
            {/* Shapes Tray Popover directly above bottom dock */}
            {openPanel === 'shapes' && (
              <div
                className={`pointer-events-auto w-full max-w-[680px] rounded-2xl p-3 ${surfaceClass}`}
              >
                <div className="flex items-center justify-between px-1 mb-2">
                  <span className={`text-xs font-semibold ${mutedTextClass}`}>
                    Escolha uma forma para a nuvem selecionada
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetOpenPanel('none')}
                    aria-label="Fechar formas"
                    className={`w-8 h-8 inline-flex items-center justify-center rounded-lg ${subtleBtnClass}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {CLOUD_SHAPES.map((s) => {
                    const isCurrent = selectedCloud?.shapeId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onApplyShape(s.id);
                          onSetOpenPanel('none');
                        }}
                        className={`shrink-0 min-w-[78px] min-h-[60px] px-3 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-medium transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${
                          isCurrent
                            ? activeBtnClass
                            : `${subtleBtnClass} ${isDarkSky ? 'bg-white/5' : 'bg-slate-100/75'}`
                        }`}
                      >
                        <ShapeGlyph shape={s.id} className="w-5 h-5" />
                        <span className="whitespace-nowrap">{s.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Contextual Cloud Controls (tints, scale, POV, dissolve) */}
            {selectedCloud && openPanel !== 'shapes' && (
              <div
                className={`pointer-events-auto flex items-center gap-2 sm:gap-3 px-3 py-1.5 rounded-full max-w-[94vw] overflow-x-auto no-scrollbar ${surfaceClass}`}
              >
                {/* Soft Atmospheric Color Swatches */}
                <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Cor da nuvem">
                  {CLOUD_TINTS.map((t) => {
                    const active = selectedCloud.tintHex.toLowerCase() === t.hex.toLowerCase();
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTint(t.hex)}
                        title={t.label}
                        aria-label={t.label}
                        aria-pressed={active}
                        className={`w-8 h-8 rounded-full border-2 transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                          active
                            ? 'border-sky-500 scale-110'
                            : isDarkSky
                              ? 'border-white/30'
                              : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: t.swatch }}
                      />
                    );
                  })}
                </div>

                <div className="w-px h-6 bg-current opacity-15 shrink-0" aria-hidden="true" />

                {/* Size down / up */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onScaleCloud(0.86)}
                    title="Diminuir nuvem"
                    aria-label="Diminuir nuvem"
                    className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full ${subtleBtnClass}`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onScaleCloud(1.16)}
                    title="Aumentar nuvem"
                    aria-label="Aumentar nuvem"
                    className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full ${subtleBtnClass}`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="w-px h-6 bg-current opacity-15 shrink-0" aria-hidden="true" />

                {/* View from cloud */}
                <button
                  type="button"
                  onClick={onEnterCloudPov}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full text-xs font-medium whitespace-nowrap shrink-0 ${subtleBtnClass}`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ver da nuvem</span>
                </button>

                {/* Dissolve cloud (only when > 1 cloud) */}
                {cloudCount > 1 && (
                  <button
                    type="button"
                    onClick={onRemoveCloud}
                    title="Dissolver esta nuvem"
                    aria-label="Dissolver esta nuvem"
                    className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full ${subtleBtnClass}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Main Sculpting Tool Dock */}
            <nav
              aria-label="Ferramentas de modelagem de nuvens"
              className={`pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-2xl max-w-[96vw] overflow-x-auto no-scrollbar ${surfaceClass}`}
            >
              {tools.map((t) => {
                const active = activeTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTool(t.id)}
                    aria-pressed={active}
                    title={`${t.label} (tecla ${t.keyHint})`}
                    className={`shrink-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-h-[50px] min-w-[64px] sm:min-w-[104px] px-3 sm:px-4 rounded-xl text-xs sm:text-sm transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${
                      active ? activeBtnClass : subtleBtnClass
                    }`}
                  >
                    {t.icon}
                    <span className="whitespace-nowrap">{t.label}</span>
                  </button>
                );
              })}

              <div className="w-px h-8 bg-current opacity-15 shrink-0 mx-0.5" aria-hidden="true" />

              {/* Shapes Menu */}
              <button
                type="button"
                onClick={() => onSetOpenPanel(openPanel === 'shapes' ? 'none' : 'shapes')}
                aria-expanded={openPanel === 'shapes'}
                className={`shrink-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-h-[50px] min-w-[64px] sm:min-w-[96px] px-3 sm:px-3.5 rounded-xl text-xs sm:text-sm font-medium transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${
                  openPanel === 'shapes' ? activeBtnClass : subtleBtnClass
                }`}
              >
                <ShapeGlyph shape={selectedCloud?.shapeId ?? 'coracao'} className="w-5 h-5" />
                <span className="whitespace-nowrap">Formas</span>
              </button>

              {/* Spawn New Cloud */}
              <button
                type="button"
                onClick={onSpawnCloud}
                title="Criar nova nuvem"
                className={`shrink-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[50px] min-w-[60px] px-3 rounded-xl text-xs sm:text-sm font-medium transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${subtleBtnClass}`}
              >
                <Plus className="w-5 h-5" />
                <span className="whitespace-nowrap">Nova</span>
              </button>

              {/* Undo */}
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Desfazer (Z)"
                aria-label="Desfazer última ação"
                className={`shrink-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[50px] min-w-[56px] px-3 rounded-xl text-xs sm:text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 ${
                  canUndo
                    ? `${subtleBtnClass} active:scale-95`
                    : 'opacity-40 cursor-not-allowed'
                }`}
              >
                <Undo2 className="w-5 h-5" />
                <span className="hidden md:inline whitespace-nowrap">Desfazer</span>
              </button>

              {/* Reset */}
              <button
                type="button"
                onClick={onReset}
                title="Reiniciar ambiente"
                aria-label="Reiniciar ambiente"
                className={`shrink-0 inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[50px] min-w-[56px] px-3 rounded-xl text-xs sm:text-sm font-medium transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${subtleBtnClass}`}
              >
                <RotateCcw className="w-5 h-5" />
                <span className="hidden md:inline whitespace-nowrap">Reiniciar</span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
};
