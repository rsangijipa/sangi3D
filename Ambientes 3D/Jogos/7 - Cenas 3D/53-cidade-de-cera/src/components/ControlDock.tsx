import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
  BookOpen,
  Compass,
  BugOff,
} from 'lucide-react';
import {
  LAYER_LABELS,
  LayerKey,
  LIGHT_PRESETS,
  LightPresetId,
  QualityMode,
  ResolvedQuality,
  STRUCTURES,
  StructureId,
  VIEWS,
  ViewId,
} from '../data/nestData';

type DrawerTab = 'camadas' | 'luz' | 'estruturas' | null;

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  contemplateMode: boolean;
  onToggleContemplate: () => void;
  activeView: ViewId;
  onSelectView: (v: ViewId) => void;
  activeLight: LightPresetId;
  onSelectLight: (l: LightPresetId) => void;
  layers: Record<LayerKey, boolean>;
  onToggleLayer: (k: LayerKey) => void;
  paused: boolean;
  onTogglePause: () => void;
  slowMo: boolean;
  onToggleSlowMo: () => void;
  beeActivity: number;
  onChangeBeeActivity: (val: number) => void;
  insectFree: boolean;
  onToggleInsectFree: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  audioVolume: number;
  onChangeAudioVolume: (v: number) => void;
  qualityMode: QualityMode;
  resolvedQuality: ResolvedQuality;
  onChangeQuality: (q: QualityMode) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  selectedStructure: StructureId | null;
  onSelectStructureFromList: (id: StructureId) => void;
  onReset: () => void;
  onOpenReality: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapse,
  contemplateMode,
  onToggleContemplate,
  activeView,
  onSelectView,
  activeLight,
  onSelectLight,
  layers,
  onToggleLayer,
  paused,
  onTogglePause,
  slowMo,
  onToggleSlowMo,
  beeActivity,
  onChangeBeeActivity,
  insectFree,
  onToggleInsectFree,
  audioEnabled,
  onToggleAudio,
  audioVolume,
  onChangeAudioVolume,
  qualityMode,
  resolvedQuality,
  onChangeQuality,
  reducedMotion,
  onToggleReducedMotion,
  selectedStructure,
  onSelectStructureFromList,
  onReset,
  onOpenReality,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const [openDrawer, setOpenDrawer] = useState<DrawerTab>(null);

  const toggleDrawer = (tab: Exclude<DrawerTab, null>) => {
    setOpenDrawer((cur) => (cur === tab ? null : tab));
  };

  if (contemplateMode) {
    return (
      <div className="fixed top-3 right-3 z-30 pointer-events-auto">
        <button
          type="button"
          onClick={onToggleContemplate}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#e7d4a8]/20 bg-[#141712]/90 text-xs font-medium text-[#f4ecdc] hover:bg-[#1e221b] focus-visible:outline-2 focus-visible:outline-[#f0bc58] inline-flex items-center gap-2"
          aria-label="Sair do modo contemplar e mostrar controles (tecla H)"
        >
          <Eye className="w-4 h-4 text-[#e0a63b]" aria-hidden="true" />
          <span>Mostrar controles (H)</span>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Top slim bar */}
      <header className="fixed top-0 inset-x-0 z-20 pointer-events-none px-3 pt-3 sm:px-5 sm:pt-4 flex items-center justify-between gap-3">
        <div className="pointer-events-auto px-3.5 py-2 rounded-xl border border-[#e7d4a8]/15 bg-[#121510]/88 flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#f7ebd1] whitespace-nowrap shrink-0">
            Cidade de Cera
          </h1>
          <span className="hidden md:inline text-xs text-[#bdb5a2] truncate">
            Tetragonisca angustula · Ninho de jataí em corte
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenReality}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border border-[#e7d4a8]/18 bg-[#121510]/88 text-xs font-medium text-[#f2e9d6] hover:bg-[#1d221a] focus-visible:outline-2 focus-visible:outline-[#f0bc58] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#e0a63b]" aria-hidden="true" />
            <span>O que é real aqui</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl border border-[#e7d4a8]/15 bg-[#121510]/88 text-xs font-medium text-[#e6decb] hover:bg-[#1d221a] focus-visible:outline-2 focus-visible:outline-[#f0bc58] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            title="Voltar ao primeiro quadro (R)"
            aria-label="Reiniciar vista e camadas"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Reiniciar</span>
          </button>

          <button
            type="button"
            onClick={onToggleContemplate}
            className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl border border-[#e7d4a8]/15 bg-[#121510]/88 text-xs font-medium text-[#e6decb] hover:bg-[#1d221a] focus-visible:outline-2 focus-visible:outline-[#f0bc58] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            title="Modo Contemplar (H)"
            aria-label="Ativar modo contemplar e esconder painéis"
          >
            <EyeOff className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Contemplar</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="hidden sm:inline-flex min-w-[44px] min-h-[44px] px-2.5 py-2 rounded-xl border border-[#e7d4a8]/15 bg-[#121510]/88 text-xs font-medium text-[#e6decb] hover:bg-[#1d221a] focus-visible:outline-2 focus-visible:outline-[#f0bc58] items-center justify-center"
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Bottom collapsible dock */}
      <div className="fixed bottom-0 inset-x-0 z-20 pointer-events-none flex flex-col items-center px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4">
        {/* Expandable drawer above dock */}
        {!collapsed && openDrawer !== null && (
          <div
            className="pointer-events-auto w-full max-w-3xl mb-2 rounded-xl border border-[#e7d4a8]/18 bg-[#141712]/95 text-[#f4ecdc] shadow-2xl p-3.5 sm:p-4 max-h-[44dvh] overflow-y-auto drawer-scroll"
            role="region"
            aria-label="Opções do painel"
          >
            {openDrawer === 'camadas' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#f7e7c4]">
                    Camadas anatômicas e atividade das abelhas
                  </h2>
                  <button
                    type="button"
                    onClick={onToggleInsectFree}
                    className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                      insectFree
                        ? 'bg-[#e0a63b] text-[#141712]'
                        : 'bg-[#20251d] text-[#e5decb] border border-[#e7d4a8]/15 hover:bg-[#2a3026]'
                    }`}
                  >
                    <BugOff className="w-4 h-4" aria-hidden="true" />
                    <span>{insectFree ? 'Modo sem insetos ativo' : 'Sem insetos'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {LAYER_LABELS.map((item) => {
                    const active = layers[item.key] && !(item.key === 'abelhas' && insectFree);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => onToggleLayer(item.key)}
                        aria-pressed={active}
                        className={`min-h-[44px] px-3 py-2 rounded-lg border text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                          active
                            ? 'border-[#e0a63b]/45 bg-[#24281e] text-[#f8eed8]'
                            : 'border-[#e7d4a8]/10 bg-[#191c17] text-[#8f8a7c]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {active ? (
                          <Eye className="w-4 h-4 text-[#e0a63b] shrink-0" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-[#6d695e] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-[#e7d4a8]/10 flex flex-col sm:flex-row sm:items-center gap-3">
                  <label htmlFor="bee-activity-slider" className="text-xs font-medium text-[#dcd3c0] whitespace-nowrap">
                    Atividade das abelhas
                  </label>
                  <input
                    id="bee-activity-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(beeActivity * 100)}
                    onChange={(e) => onChangeBeeActivity(Number(e.target.value) / 100)}
                    disabled={insectFree}
                    className="wax-slider flex-1 disabled:opacity-40"
                  />
                  <span className="font-mono-tabular text-xs text-[#e8d4a7] w-24 text-right">
                    {beeActivity === 0
                      ? 'Parada'
                      : beeActivity < 0.4
                        ? 'Lenta'
                        : beeActivity < 0.8
                          ? 'Natural'
                          : 'Ilustrativa'}
                  </span>
                </div>
              </div>
            )}

            {openDrawer === 'luz' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold text-[#f7e7c4]">Iluminação natural e de bancada</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {LIGHT_PRESETS.map((preset) => {
                      const active = preset.id === activeLight;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectLight(preset.id)}
                          aria-pressed={active}
                          className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                            active
                              ? 'border-[#e0a63b] bg-[#2a2417] text-[#fbf0d9]'
                              : 'border-[#e7d4a8]/12 bg-[#1a1d17] text-[#d3cbb9] hover:bg-[#22271e]'
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">{preset.label}</div>
                          <div className="text-[11px] text-[#a8a08e] truncate">{preset.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#e7d4a8]/10 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#dcd3c0]">Qualidade gráfica</span>
                      <span className="text-[#b8b09e] font-mono-tabular">
                        Ativa: {resolvedQuality.toUpperCase()}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['auto', 'baixa', 'media', 'alta'] as QualityMode[]).map((q) => {
                        const active = qualityMode === q;
                        const label =
                          q === 'auto'
                            ? 'Auto'
                            : q === 'baixa'
                              ? 'Baixa'
                              : q === 'media'
                                ? 'Média'
                                : 'Alta';
                        return (
                          <button
                            key={q}
                            type="button"
                            onClick={() => onChangeQuality(q)}
                            aria-pressed={active}
                            className={`min-h-[44px] px-2 py-1.5 rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                              active
                                ? 'bg-[#e0a63b] text-[#141712] font-semibold'
                                : 'bg-[#1e221b] text-[#d5cdbb] border border-[#e7d4a8]/12 hover:bg-[#272c23]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-[#dcd3c0]">
                      Conforto e movimento
                    </span>
                    <button
                      type="button"
                      onClick={onToggleReducedMotion}
                      aria-pressed={reducedMotion}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                        reducedMotion
                          ? 'border-[#e0a63b]/60 bg-[#2a2417] text-[#fbf0d9]'
                          : 'border-[#e7d4a8]/12 bg-[#1a1d17] text-[#d3cbb9] hover:bg-[#22271e]'
                      }`}
                    >
                      <span>Reduzir movimento</span>
                      <span>{reducedMotion ? 'Ativo' : 'Desligado'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {openDrawer === 'estruturas' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#f7e7c4]">
                    Estruturas do ninho (selecione para focar e inspecionar)
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {STRUCTURES.map((st) => {
                    const active = selectedStructure === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          onSelectStructureFromList(st.id);
                          setOpenDrawer(null);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                          active
                            ? 'border-[#e0a63b] bg-[#2a2417] text-[#fbf0d9]'
                            : 'border-[#e7d4a8]/12 bg-[#1a1d17] text-[#ddd5c4] hover:bg-[#23281f]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold truncate">{st.name}</span>
                          <span className="text-[11px] text-[#d4b06a] shrink-0">
                            {st.status === 'fonte' ? '● Fonte' : '◐ Aprox.'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#a8a08e] truncate mt-0.5">{st.dimensions}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Collapse / expand handle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="pointer-events-auto min-h-[44px] sm:min-h-[36px] px-4 py-1.5 mb-1.5 rounded-t-xl rounded-b-lg border border-[#e7d4a8]/18 bg-[#121510]/92 text-xs font-medium text-[#e9dfc9] hover:bg-[#1d221a] focus-visible:outline-2 focus-visible:outline-[#f0bc58] inline-flex items-center gap-1.5"
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expandir painel de controles' : 'Recolher painel de controles'}
        >
          {collapsed ? <ChevronUp className="w-4 h-4 text-[#e0a63b]" /> : <ChevronDown className="w-4 h-4 text-[#e0a63b]" />}
          <span>{collapsed ? 'Controles e vistas' : 'Recolher'}</span>
        </button>

        {/* Main single-row compact dock */}
        {!collapsed && (
          <nav
            className="pointer-events-auto w-full max-w-4xl rounded-xl border border-[#e7d4a8]/18 bg-[#121510]/92 px-2.5 py-2 shadow-2xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
            aria-label="Controles principais da cena 3D"
          >
            {/* Camera views (scrollable horizontally on narrow phones) */}
            <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5 sm:pb-0">
              {VIEWS.map((view) => {
                const active = view.id === activeView;
                return (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => onSelectView(view.id)}
                    aria-pressed={active}
                    title={`${view.description} (Tecla ${view.shortcut})`}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                      active
                        ? 'bg-[#e0a63b] text-[#141712] font-semibold'
                        : 'text-[#e5decb] hover:bg-white/8'
                    }`}
                  >
                    {view.label}
                  </button>
                );
              })}
            </div>

            {/* Divider */}
            <div className="hidden sm:block w-px h-7 bg-[#e7d4a8]/15 shrink-0" aria-hidden="true" />

            {/* Drawers + Playback + Audio */}
            <div className="flex items-center gap-1 overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => toggleDrawer('camadas')}
                aria-expanded={openDrawer === 'camadas'}
                className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                  openDrawer === 'camadas'
                    ? 'bg-[#2a2e24] text-[#f8ebd0]'
                    : 'text-[#ddd5c4] hover:bg-white/8'
                }`}
              >
                <Layers className="w-4 h-4 text-[#e0a63b]" aria-hidden="true" />
                <span>Camadas</span>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('luz')}
                aria-expanded={openDrawer === 'luz'}
                className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                  openDrawer === 'luz'
                    ? 'bg-[#2a2e24] text-[#f8ebd0]'
                    : 'text-[#ddd5c4] hover:bg-white/8'
                }`}
              >
                <Sun className="w-4 h-4 text-[#e0a63b]" aria-hidden="true" />
                <span>Luz</span>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('estruturas')}
                aria-expanded={openDrawer === 'estruturas'}
                className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                  openDrawer === 'estruturas'
                    ? 'bg-[#2a2e24] text-[#f8ebd0]'
                    : 'text-[#ddd5c4] hover:bg-white/8'
                }`}
              >
                <Compass className="w-4 h-4 text-[#e0a63b]" aria-hidden="true" />
                <span>Estruturas</span>
              </button>

              <button
                type="button"
                onClick={onTogglePause}
                aria-pressed={paused}
                title="Pausar / retomar simulação (Espaço)"
                aria-label={paused ? 'Retomar animação' : 'Pausar animação'}
                className="min-w-[44px] min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-medium text-[#ddd5c4] hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-[#f0bc58] inline-flex items-center justify-center shrink-0"
              >
                {paused ? <Play className="w-4 h-4 text-[#e0a63b]" /> : <Pause className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onToggleSlowMo}
                aria-pressed={slowMo}
                title="Câmera lenta (0,25×)"
                className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-mono-tabular font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                  slowMo
                    ? 'bg-[#2a2417] text-[#f4cb77] border border-[#e0a63b]/40'
                    : 'text-[#ddd5c4] hover:bg-white/8'
                }`}
              >
                {slowMo ? '0,25×' : '1×'}
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleAudio}
                  aria-pressed={audioEnabled}
                  aria-label={audioEnabled ? 'Desligar som ambiente' : 'Ligar som ambiente'}
                  title={audioEnabled ? 'Som ligado' : 'Som desligado por padrão'}
                  className={`min-w-[44px] min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-medium inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#f0bc58] ${
                    audioEnabled
                      ? 'bg-[#2a2417] text-[#f4cb77]'
                      : 'text-[#a9a290] hover:bg-white/8'
                  }`}
                >
                  {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                {audioEnabled && (
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(audioVolume * 100)}
                    onChange={(e) => onChangeAudioVolume(Number(e.target.value) / 100)}
                    aria-label="Volume do som ambiente"
                    className="wax-slider w-16 hidden md:block"
                  />
                )}
              </div>
            </div>
          </nav>
        )}
      </div>
    </>
  );
};
