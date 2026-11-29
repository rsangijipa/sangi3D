import React from 'react';
import {
  Camera,
  Droplets,
  Eye,
  EyeOff,
  Hand,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Undo2,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  CameraViewId,
  CONSISTENCY_META,
  JELLY_FLAVORS,
  JellyConsistency,
  JellyShape,
  JellySize,
  LightPresetId,
  QualitySetting,
  ResolvedQuality,
  SensorySettings,
  SpawnConfig,
  ToolMode,
} from '../types/jelly';

export type ActivePanel = 'none' | 'spawn' | 'settings';

interface ImmersiveHUDProps {
  tool: ToolMode;
  onSelectTool: (tool: ToolMode) => void;
  cameraView: CameraViewId;
  onSelectCameraView: (view: CameraViewId) => void;
  statusMessage: string;
  canUndo: boolean;
  jellyCount: number;
  onUndo: () => void;
  onReset: () => void;
  activePanel: ActivePanel;
  onTogglePanel: (panel: ActivePanel) => void;
  controlsHidden: boolean;
  onToggleControlsHidden: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  settings: SensorySettings;
  onUpdateSettings: (patch: Partial<SensorySettings>) => void;
  detectedQuality: ResolvedQuality;
  spawnConfig: SpawnConfig;
  onUpdateSpawnConfig: (patch: Partial<SpawnConfig>) => void;
  onSpawnJelly: () => void;
}

const TOOL_ITEMS: Array<{
  id: ToolMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  { id: 'squeeze', label: 'Apertar', Icon: Hand, accent: '#E84A63' },
  { id: 'stack', label: 'Empilhar', Icon: Layers, accent: '#F38B2A' },
  { id: 'slice', label: 'Cortar', Icon: Scissors, accent: '#48C27E' },
  { id: 'mix', label: 'Misturar', Icon: Droplets, accent: '#9A63D9' },
  { id: 'shake', label: 'Balançar', Icon: Waves, accent: '#4A8FE7' },
];

const CAMERA_ITEMS: Array<{ id: CameraViewId; label: string }> = [
  { id: 'table', label: 'Mesa' },
  { id: 'closeup', label: 'Perto' },
  { id: 'top', label: 'Alto' },
];

const LIGHT_ITEMS: Array<{
  id: LightPresetId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'morning', label: 'Manhã', Icon: Sunrise },
  { id: 'golden', label: 'Dourada', Icon: Sun },
  { id: 'twilight', label: 'Entardecer', Icon: Sunset },
];

const QUALITY_LABELS: Record<ResolvedQuality, string> = {
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

export const ImmersiveHUD: React.FC<ImmersiveHUDProps> = ({
  tool,
  onSelectTool,
  cameraView,
  onSelectCameraView,
  statusMessage,
  canUndo,
  jellyCount,
  onUndo,
  onReset,
  activePanel,
  onTogglePanel,
  controlsHidden,
  onToggleControlsHidden,
  isFullscreen,
  onToggleFullscreen,
  isPaused,
  onTogglePause,
  settings,
  onUpdateSettings,
  detectedQuality,
  spawnConfig,
  onUpdateSpawnConfig,
  onSpawnJelly,
}) => {
  // Note: intentionally no CSS backdrop-filter over WebGL canvas to keep rendering fluid on all GPUs.
  const surfaceClass =
    'bg-[#FFFBF4]/92 border border-[#2F241D]/12 shadow-[0_8px_28px_rgba(47,36,29,0.12)] text-[#2F241D]';

  if (controlsHidden) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-start justify-end p-4 sm:p-5">
        <button
          type="button"
          onClick={onToggleControlsHidden}
          className={`pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] ${surfaceClass}`}
          aria-label="Mostrar controles"
        >
          <Eye className="h-4 w-4 text-[#D95D39]" />
          <span className="whitespace-nowrap">Mostrar controles</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* --- TOP BAR --- */}
      <div className="flex flex-col items-center gap-2">
        <header
          className={`pointer-events-auto flex w-full max-w-[1160px] items-center justify-between gap-2 rounded-2xl px-3.5 py-2 sm:px-5 ${surfaceClass}`}
        >
          {/* Brand Title */}
          <div className="flex min-w-0 items-baseline gap-2.5">
            <h1 className="font-display truncate text-lg font-bold tracking-tight text-[#2F241D] sm:text-xl">
              Atelier Gelatina
            </h1>
            <span className="hidden text-xs font-medium text-[#6F5C4E] md:inline whitespace-nowrap">
              {jellyCount} {jellyCount === 1 ? 'bloco' : 'blocos'} na bandeja
            </span>
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => onTogglePanel(activePanel === 'spawn' ? 'none' : 'spawn')}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] ${
                activePanel === 'spawn'
                  ? 'bg-[#D95D39] text-[#FFFBF4]'
                  : 'bg-[#D95D39]/12 text-[#A84020] hover:bg-[#D95D39]/20'
              }`}
              title="Adicionar nova gelatina"
              aria-label="Adicionar nova gelatina"
            >
              <Plus className="h-5 w-5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Nova</span>
            </button>

            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-[#4A3B31] transition-colors hover:bg-[#2F241D]/8 disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
              title="Desfazer última ação"
              aria-label="Desfazer"
            >
              <Undo2 className="h-5 w-5 shrink-0" />
              <span className="hidden lg:inline whitespace-nowrap">Desfazer</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-[#4A3B31] transition-colors hover:bg-[#2F241D]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
              title="Reiniciar bandeja"
              aria-label="Reiniciar bandeja"
            >
              <RotateCcw className="h-5 w-5 shrink-0" />
              <span className="hidden lg:inline whitespace-nowrap">Reiniciar</span>
            </button>

            <div className="mx-0.5 hidden h-6 w-px bg-[#2F241D]/12 sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => onUpdateSettings({ muted: !settings.muted })}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#4A3B31] transition-colors hover:bg-[#2F241D]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
              title={settings.muted ? 'Ativar som' : 'Silenciar som'}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
            >
              {settings.muted ? <VolumeX className="h-5 w-5 text-[#9A7E6E]" /> : <Volume2 className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] ${
                isPaused ? 'bg-[#D95D39] text-[#FFFBF4]' : 'text-[#4A3B31] hover:bg-[#2F241D]/8'
              }`}
              title={isPaused ? 'Continuar' : 'Pausar'}
              aria-label={isPaused ? 'Continuar' : 'Pausar'}
            >
              {isPaused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={() => onTogglePanel(activePanel === 'settings' ? 'none' : 'settings')}
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] ${
                activePanel === 'settings'
                  ? 'bg-[#2F241D] text-[#FFFBF4]'
                  : 'text-[#4A3B31] hover:bg-[#2F241D]/8'
              }`}
              title="Ajustes sensoriais e de luz"
              aria-label="Ajustes"
            >
              <SlidersHorizontal className="h-5 w-5 shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">Ajustes</span>
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              className="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#4A3B31] transition-colors hover:bg-[#2F241D]/8 sm:inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            >
              {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={onToggleControlsHidden}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#4A3B31] transition-colors hover:bg-[#2F241D]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
              title="Recolher controles (H)"
              aria-label="Recolher controles"
            >
              <EyeOff className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Inviting short status cue */}
        {statusMessage && !settings.contemplativeMode && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none max-w-[92vw] rounded-xl bg-[#2F241D]/82 px-3.5 py-1.5 text-center text-xs font-medium text-[#FFFBF4] sm:text-sm"
          >
            {statusMessage}
          </div>
        )}
      </div>

      {/* --- ON-DEMAND FLOATING PANEL (Only one open at a time) --- */}
      {activePanel !== 'none' && (
        <aside
          aria-label={activePanel === 'spawn' ? 'Nova gelatina' : 'Ajustes'}
          className={`pointer-events-auto fixed bottom-[96px] left-3 right-3 z-30 max-h-[62dvh] overflow-y-auto rounded-2xl p-4 sm:bottom-auto sm:left-auto sm:right-5 sm:top-[82px] sm:w-[336px] sm:max-h-[calc(100dvh-185px)] ${surfaceClass}`}
        >
          {activePanel === 'spawn' ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#2F241D]">Nova Gelatina</h2>
                <button
                  type="button"
                  onClick={() => onTogglePanel('none')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6F5C4E] hover:bg-[#2F241D]/8"
                  aria-label="Fechar painel"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Color Swatches */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[#6F5C4E]">Cor translúcida</p>
                <div className="grid grid-cols-6 gap-2">
                  {JELLY_FLAVORS.map((flav) => {
                    const active = spawnConfig.flavorId === flav.id;
                    return (
                      <button
                        key={flav.id}
                        type="button"
                        onClick={() => onUpdateSpawnConfig({ flavorId: flav.id })}
                        title={flav.name}
                        aria-label={flav.name}
                        className={`flex h-11 w-full items-center justify-center rounded-xl border-2 transition-transform active:scale-95 ${
                          active ? 'border-[#2F241D] scale-105' : 'border-transparent hover:scale-105'
                        }`}
                        style={{ backgroundColor: flav.hex }}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full opacity-70"
                          style={{ backgroundColor: flav.glowHex }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Consistency */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[#6F5C4E]">Consistência</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['soft', 'elastic', 'firm'] as JellyConsistency[]).map((c) => {
                    const active = spawnConfig.consistency === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateSpawnConfig({ consistency: c })}
                        className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#2F241D] text-[#FFFBF4]'
                            : 'bg-[#2F241D]/6 text-[#4A3B31] hover:bg-[#2F241D]/12'
                        }`}
                      >
                        {CONSISTENCY_META[c].label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-xs text-[#6F5C4E]">
                  {CONSISTENCY_META[spawnConfig.consistency].description}
                </p>
              </div>

              {/* Shape & Size */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#6F5C4E]">Forma</p>
                  <div className="flex flex-col gap-1.5">
                    {(
                      [
                        { id: 'cube', label: 'Cubo' },
                        { id: 'cushion', label: 'Almofada' },
                        { id: 'dome', label: 'Pudim' },
                      ] as Array<{ id: JellyShape; label: string }>
                    ).map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => onUpdateSpawnConfig({ shape: sh.id })}
                        className={`min-h-[40px] rounded-xl px-3 text-left text-xs font-semibold transition-colors ${
                          spawnConfig.shape === sh.id
                            ? 'bg-[#2F241D] text-[#FFFBF4]'
                            : 'bg-[#2F241D]/6 text-[#4A3B31] hover:bg-[#2F241D]/12'
                        }`}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-[#6F5C4E]">Tamanho</p>
                  <div className="flex flex-col gap-1.5">
                    {(
                      [
                        { id: 'sm', label: 'Pequena' },
                        { id: 'md', label: 'Média' },
                        { id: 'lg', label: 'Grande' },
                      ] as Array<{ id: JellySize; label: string }>
                    ).map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => onUpdateSpawnConfig({ size: sz.id })}
                        className={`min-h-[40px] rounded-xl px-3 text-left text-xs font-semibold transition-colors ${
                          spawnConfig.size === sz.id
                            ? 'bg-[#2F241D] text-[#FFFBF4]'
                            : 'bg-[#2F241D]/6 text-[#4A3B31] hover:bg-[#2F241D]/12'
                        }`}
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSpawnJelly}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D95D39] px-4 text-sm font-bold text-[#FFFBF4] transition-transform hover:bg-[#C4502E] active:scale-[0.98]"
              >
                <Plus className="h-5 w-5" />
                <span>Colocar na bandeja</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#2F241D]">Ajustes & Acessibilidade</h2>
                <button
                  type="button"
                  onClick={() => onTogglePanel('none')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6F5C4E] hover:bg-[#2F241D]/8"
                  aria-label="Fechar ajustes"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Light Presets */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[#6F5C4E]">Iluminação da janela</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {LIGHT_ITEMS.map(({ id, label, Icon }) => {
                    const active = settings.lightPreset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateSettings({ lightPreset: id })}
                        className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#2F241D] text-[#FFFBF4]'
                            : 'bg-[#2F241D]/6 text-[#4A3B31] hover:bg-[#2F241D]/12'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Light Intensity Slider */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#6F5C4E]">
                  <label htmlFor="light-intensity-slider">Intensidade luminosa</label>
                  <span className="tabular-nums text-[#2F241D]">{Math.round(settings.lightIntensity * 100)}%</span>
                </div>
                <input
                  id="light-intensity-slider"
                  type="range"
                  min={0.55}
                  max={1.25}
                  step={0.05}
                  value={settings.lightIntensity}
                  onChange={(e) => onUpdateSettings({ lightIntensity: Number(e.target.value) })}
                  className="atelier-slider w-full"
                />
              </div>

              {/* Volume Slider */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#6F5C4E]">
                  <label htmlFor="volume-slider">Volume dos sons</label>
                  <span className="tabular-nums text-[#2F241D]">
                    {settings.muted ? 'Mudo' : `${Math.round(settings.volume * 100)}%`}
                  </span>
                </div>
                <input
                  id="volume-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.muted ? 0 : settings.volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    onUpdateSettings({ volume: v, muted: v === 0 });
                  }}
                  className="atelier-slider w-full"
                />
              </div>

              {/* Sensory Accessibility Toggles */}
              <div className="flex flex-col gap-2 border-t border-[#2F241D]/10 pt-3">
                <ToggleRow
                  label="Instruções por voz"
                  description="Dicas curtas faladas em português"
                  checked={settings.voiceHints}
                  onChange={(v) => onUpdateSettings({ voiceHints: v })}
                />
                <ToggleRow
                  label="Modo contemplativo"
                  description="Câmera suave e tela serena"
                  checked={settings.contemplativeMode}
                  onChange={(v) => onUpdateSettings({ contemplativeMode: v })}
                />
                <ToggleRow
                  label="Reduzir partículas"
                  description="Remove poeira de luz e gotículas"
                  checked={settings.reducedParticles}
                  onChange={(v) => onUpdateSettings({ reducedParticles: v })}
                />
                <ToggleRow
                  label="Reduzir movimento"
                  description="Balanço mais calmo e transições suaves"
                  checked={settings.reducedMotion}
                  onChange={(v) => onUpdateSettings({ reducedMotion: v })}
                />
              </div>

              {/* Adaptive Graphics Quality */}
              <div className="border-t border-[#2F241D]/10 pt-3">
                <p className="mb-2 text-xs font-semibold text-[#6F5C4E]">Qualidade gráfica</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: `Automática (${QUALITY_LABELS[detectedQuality]})` },
                      { id: 'cinema', label: 'Cinema' },
                      { id: 'equilibrada', label: 'Equilibrada' },
                      { id: 'leve', label: 'Leve' },
                    ] as Array<{ id: QualitySetting; label: string }>
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onUpdateSettings({ qualitySetting: q.id })}
                      className={`min-h-[40px] rounded-xl px-2.5 text-xs font-semibold transition-colors ${
                        settings.qualitySetting === q.id
                          ? 'bg-[#2F241D] text-[#FFFBF4]'
                          : 'bg-[#2F241D]/6 text-[#4A3B31] hover:bg-[#2F241D]/12'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* --- BOTTOM UNIFIED TOOL & VIEW DOCK --- */}
      <div className="flex justify-center pb-[env(safe-area-inset-bottom,0px)]">
        {settings.contemplativeMode ? (
          <div className={`pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-2 ${surfaceClass}`}>
            <Sparkles className="h-4 w-4 text-[#D95D39]" />
            <span className="text-sm font-medium text-[#4A3B31]">Modo contemplativo</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ contemplativeMode: false })}
              className="min-h-[40px] rounded-xl bg-[#2F241D] px-3.5 text-xs font-semibold text-[#FFFBF4] hover:bg-[#46362C]"
            >
              Voltar a brincar
            </button>
          </div>
        ) : (
          <nav
            aria-label="Ferramentas de interação"
            className={`pointer-events-auto flex max-w-[96vw] items-center gap-2 overflow-x-auto rounded-2xl p-2 no-scrollbar ${surfaceClass}`}
          >
            {/* 5 Core Tactile Tools */}
            <div className="flex items-center gap-1.5">
              {TOOL_ITEMS.map(({ id, label, Icon, accent }) => {
                const active = tool === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTool(id)}
                    aria-pressed={active}
                    className={`flex min-h-[52px] min-w-[66px] flex-col items-center justify-center gap-1 rounded-xl px-3 py-1.5 transition-all active:scale-95 sm:min-w-[84px] sm:flex-row sm:gap-2 sm:px-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] ${
                      active
                        ? 'bg-[#2F241D] text-[#FFFBF4] shadow-sm'
                        : 'bg-[#2F241D]/5 text-[#3F3128] hover:bg-[#2F241D]/10'
                    }`}
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: active ? accent : `${accent}22`,
                        color: active ? '#FFFBF4' : accent,
                      }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-semibold whitespace-nowrap sm:text-sm">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mx-1 hidden h-8 w-px shrink-0 bg-[#2F241D]/12 md:block" aria-hidden="true" />

            {/* Compact Camera Viewpoints */}
            <div className="hidden items-center gap-1 md:flex" role="group" aria-label="Ângulo da câmera">
              <Camera className="mr-1 h-4 w-4 text-[#7D695B]" aria-hidden="true" />
              {CAMERA_ITEMS.map((view) => {
                const active = cameraView === view.id;
                return (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => onSelectCameraView(view.id)}
                    className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39] ${
                      active
                        ? 'bg-[#D95D39]/16 text-[#A84020]'
                        : 'text-[#5F4E42] hover:bg-[#2F241D]/8'
                    }`}
                  >
                    {view.label}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
};

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#2F241D]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D95D39]"
  >
    <span className="min-w-0">
      <span className="block text-xs font-semibold text-[#2F241D]">{label}</span>
      <span className="block text-[11px] text-[#6F5C4E]">{description}</span>
    </span>
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-[#D95D39]' : 'bg-[#2F241D]/20'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-[#FFFBF4] shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);
