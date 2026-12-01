import React from 'react';
import {
  Camera,
  Columns2,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Flashlight,
  History,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scissors,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wrench,
  X,
  BookOpen,
} from 'lucide-react';
import {
  CAMERA_VIEWS,
  GEOLOGICAL_STAGES,
  LIGHT_PRESETS,
  MINERAL_LAYERS,
  MINERAL_LAYER_MAP,
  SPECIMEN_PRESETS,
} from '../data/minerals';
import type {
  ActivePanelId,
  CameraViewId,
  CutAxis,
  ExplorationMode,
  GeodeDimensions,
  GeodeEngineState,
  LightPresetId,
  MineralLayerId,
  QualitySetting,
  ScaleBarState,
  SelectedMineralDetail,
} from '../types/mineralogy';

interface StudioHUDProps {
  state: GeodeEngineState;
  activePanel: ActivePanelId;
  setActivePanel: (panel: ActivePanelId) => void;
  hudCollapsed: boolean;
  setHudCollapsed: (collapsed: boolean) => void;
  statusMessage: string | null;
  hoveredLayer: MineralLayerId | null;
  selectedDetail: SelectedMineralDetail | null;
  dimensions: GeodeDimensions | null;
  compareDimensions: GeodeDimensions | null;
  scaleBar: ScaleBarState;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onUpdateState: (patch: Partial<GeodeEngineState>) => void;
  onSelectMode: (mode: ExplorationMode) => void;
  onToggleLayerVisibility: (id: MineralLayerId) => void;
  onIsolateLayer: (id: MineralLayerId | null) => void;
  onSelectSpecimenPreset: (presetId: string) => void;
  onRandomSeed: () => void;
  onResetSpecimen: () => void;
  onFlyToView: (viewId: CameraViewId) => void;
  onCapturePhoto: () => void;
  onSelectStage: (stageIndex: number) => void;
}

const MODE_TABS: { id: ExplorationMode; num: string; label: string; icon: React.ReactNode }[] = [
  { id: 'specimen', num: 'I', label: 'Espécime', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'section', num: 'II', label: 'Corte', icon: <Scissors className="w-3.5 h-3.5" /> },
  { id: 'loupe', num: 'III', label: 'Lupa', icon: <Search className="w-3.5 h-3.5" /> },
  { id: 'geologic_time', num: 'IV', label: 'Tempo Geológico', icon: <History className="w-3.5 h-3.5" /> },
  { id: 'lighting_lab', num: 'V', label: 'Iluminação', icon: <Sun className="w-3.5 h-3.5" /> },
];

const LOUPE_STEPS = [2, 4, 8, 12];

const QUALITY_LABELS: Record<QualitySetting, string> = {
  auto: 'Automática',
  cinema: 'Cinema',
  equilibrada: 'Equilibrada',
  leve: 'Leve',
};

function getStageForTime(t: number) {
  for (let i = GEOLOGICAL_STAGES.length - 1; i >= 0; i--) {
    if (t >= GEOLOGICAL_STAGES[i].range[0] - 0.001) return GEOLOGICAL_STAGES[i];
  }
  return GEOLOGICAL_STAGES[0];
}

export const StudioHUD: React.FC<StudioHUDProps> = ({
  state,
  activePanel,
  setActivePanel,
  hudCollapsed,
  setHudCollapsed,
  statusMessage,
  hoveredLayer,
  selectedDetail,
  dimensions,
  compareDimensions,
  scaleBar,
  isFullscreen,
  onToggleFullscreen,
  onUpdateState,
  onSelectMode,
  onToggleLayerVisibility,
  onIsolateLayer,
  onSelectSpecimenPreset,
  onRandomSeed,
  onResetSpecimen,
  onFlyToView,
  onCapturePhoto,
  onSelectStage,
}) => {
  const currentPreset =
    SPECIMEN_PRESETS.find((p) => p.id === state.specimenPresetId) ?? SPECIMEN_PRESETS[0];
  const comparePreset =
    SPECIMEN_PRESETS.find((p) => p.seed === state.compareSeed) ??
    SPECIMEN_PRESETS.find((p) => p.id !== state.specimenPresetId) ??
    SPECIMEN_PRESETS[1];
  const activeStage = getStageForTime(state.geologicTime);

  const ficheLayerId: MineralLayerId =
    selectedDetail?.layerId ??
    (state.isolatedLayer ?? (state.mode === 'geologic_time' ? activeStage.mineralHighlight : 'amethyst'));
  const ficheInfo = MINERAL_LAYER_MAP[ficheLayerId];

  const togglePanel = (panel: ActivePanelId) => {
    setActivePanel(activePanel === panel ? 'none' : panel);
  };

  // Photographic / Collapsed Zen Mode: leaves full specimen completely unobstructed
  if (hudCollapsed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCapturePhoto}
            title="Capturar fotografia PNG"
            className="pointer-events-auto inline-flex items-center gap-2 h-10 px-3.5 rounded-lg bg-[#0d0f14]/88 border border-white/12 text-xs font-medium text-[#eceef2] hover:bg-[#171b24] transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#c4b5fd]" />
            <span>Fotografar</span>
          </button>
          <button
            type="button"
            onClick={() => setHudCollapsed(false)}
            className="pointer-events-auto inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#0d0f14]/88 border border-white/12 text-xs font-medium text-[#eceef2] hover:bg-[#171b24] transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#c4b5fd]" />
            <span>Mostrar controles</span>
            <span className="font-mono text-[11px] text-[#9aa3b2]">H</span>
          </button>
        </div>

        {/* Discreet museum scale bar even in photographic mode */}
        <div className="flex items-end justify-start">
          <div className="bg-[#0d0f14]/75 border border-white/10 rounded-md px-2.5 py-1.5">
            <div className="flex items-center gap-2">
              <div
                className="h-1.5 border-x border-b border-[#d6dce6]/80"
                style={{ width: `${scaleBar.pixels}px` }}
              />
              <span className="font-mono text-[11px] tabular-nums text-[#d6dce6]">
                {scaleBar.label}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* OPTICAL GEMOLOGICAL LOUPE RETICLE OVERLAY */}
      {state.loupeEnabled && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10">
          <div className="relative w-[min(62vw,420px)] h-[min(62vw,420px)] rounded-full border border-[#c4b5fd]/45 shadow-[0_0_0_9999px_rgba(7,8,12,0.34)]">
            {/* Inner subtle ring & crosshairs */}
            <div className="absolute inset-3 rounded-full border border-white/12" />
            <div className="absolute left-1/2 top-4 bottom-4 w-px bg-white/10 -translate-x-1/2" />
            <div className="absolute top-1/2 left-4 right-4 h-px bg-white/10 -translate-y-1/2" />
            {/* Center millimeter reticule */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-[#c4b5fd]/55" />
            {/* Bottom lens readout */}
            <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-mono tabular-nums text-[#d9d2ec] bg-[#0d0f14]/90 border border-white/10 rounded-md px-3 py-1">
              Lupa Gemológica · {state.loupeZoom}× · {scaleBar.label}
            </div>
          </div>
        </div>
      )}

      {/* TOP IMMERSIVE BAR */}
      <header className="pointer-events-auto relative z-30 flex items-center justify-between gap-4 px-4 sm:px-5 h-14 bg-[#0c0e13]/92 border-b border-white/10">
        {/* Zone 1: Museum Title & Specimen Metadata (unboxed typography, zero pills) */}
        <div className="flex items-baseline gap-3 min-w-0">
          <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#f4f5f8] whitespace-nowrap shrink-0">
            SANGI3D
          </h1>
          <span aria-hidden="true" className="hidden sm:inline text-white/25">
            ·
          </span>
          <div className="hidden sm:flex items-center gap-2 text-xs text-[#a1a9b8] truncate">
            <span className="text-[#dce1eb] font-medium whitespace-nowrap">Geodo de Ametista</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">{currentPreset.catalogCode}</span>
            <span aria-hidden="true" className="hidden lg:inline">
              ·
            </span>
            <span className="hidden lg:inline truncate">{currentPreset.provenance}</span>
          </div>
        </div>

        {/* Zone 2: On-demand Drawer Toggles */}
        <nav aria-label="Painéis da bancada" className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <TopPanelButton
            active={activePanel === 'instruments'}
            onClick={() => togglePanel('instruments')}
            icon={<Wrench className="w-4 h-4" />}
            label="Instrumentos"
          />
          <TopPanelButton
            active={activePanel === 'layers'}
            onClick={() => togglePanel('layers')}
            icon={<Layers className="w-4 h-4" />}
            label="Camadas"
            dotCount={state.isolatedLayer ? 'Isolada' : undefined}
          />
          <TopPanelButton
            active={activePanel === 'fiche'}
            onClick={() => togglePanel('fiche')}
            icon={<BookOpen className="w-4 h-4" />}
            label="Ficha"
          />
          <TopPanelButton
            active={activePanel === 'settings'}
            onClick={() => togglePanel('settings')}
            icon={<SlidersHorizontal className="w-4 h-4" />}
            label="Ajustes"
          />
        </nav>

        {/* Zone 3: Quick Audio, Fullscreen & Collapse (Photographic Mode) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateState({ audioEnabled: !state.audioEnabled })}
            title={state.audioEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            aria-label={state.audioEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#b3bac8] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            {state.audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#b3bac8] hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setHudCollapsed(true)}
            title="Modo fotográfico (tecla H)"
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#eceef2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5 text-[#c4b5fd]" />
            <span className="hidden md:inline">Recolher</span>
          </button>
        </div>
      </header>

      {/* STATUS & HOVER INVITATION LINE (non-blocking, aria-live) */}
      <div className="pointer-events-none relative z-20 flex flex-col items-center gap-2 px-4 pt-2.5">
        {(statusMessage || hoveredLayer) && (
          <div
            role="status"
            aria-live="polite"
            className="px-3.5 py-1.5 rounded-lg bg-[#0d0f14]/88 border border-white/10 text-xs text-[#dce1eb] tracking-wide"
          >
            {hoveredLayer ? (
              <span>
                Pinça sobre{' '}
                <strong className="font-medium text-white">
                  {MINERAL_LAYER_MAP[hoveredLayer].name}
                </strong>{' '}
                · Clique para abrir a ficha mineralógica
              </span>
            ) : (
              statusMessage
            )}
          </div>
        )}

        {/* Side-by-side Comparator Header Banner when Compare Mode is Active */}
        {state.compareEnabled && dimensions && compareDimensions && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-4 sm:gap-8 px-4 py-2 rounded-lg bg-[#0d0f14]/90 border border-white/10 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#e9e4f5]">A · {currentPreset.name}</span>
              <span className="font-mono tabular-nums text-[#9aa3b2]">
                {dimensions.heightCm.toFixed(1)}×{dimensions.widthCm.toFixed(1)} cm ·{' '}
                {dimensions.crystalCount} cristais
              </span>
            </div>
            <span aria-hidden="true" className="text-white/20">
              vs
            </span>
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#d8b4fe]">B · {comparePreset.name}</span>
              <span className="font-mono tabular-nums text-[#9aa3b2]">
                {compareDimensions.heightCm.toFixed(1)}×{compareDimensions.widthCm.toFixed(1)} cm ·{' '}
                {compareDimensions.crystalCount} cristais
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ON-DEMAND SINGLE LATERAL DRAWER (Right edge on desktop, bottom sheet on mobile) */}
      {activePanel !== 'none' && (
        <aside
          aria-label="Painel da bancada mineralógica"
          className="pointer-events-auto fixed z-30 right-3 sm:right-4 top-16 bottom-36 sm:bottom-32 w-[calc(100vw-24px)] sm:w-[348px] flex flex-col rounded-xl bg-[#0e1016]/94 border border-white/12 shadow-[0_18px_48px_rgba(0,0,0,0.65)] overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
            <h2 className="font-serif text-lg font-semibold text-[#f4f5f8]">
              {activePanel === 'instruments' && 'Instrumentos Gemológicos'}
              {activePanel === 'layers' && 'Camadas Geológicas'}
              {activePanel === 'fiche' && 'Ficha Mineralógica'}
              {activePanel === 'settings' && 'Ajustes do Gabinete'}
            </h2>
            <button
              type="button"
              onClick={() => setActivePanel('none')}
              aria-label="Fechar painel"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#9aa3b2] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto sangi-scroll p-4 space-y-5 text-sm">
            {/* PANEL 1: INSTRUMENTS */}
            {activePanel === 'instruments' && (
              <>
                <section className="space-y-2">
                  <div className="text-xs font-medium text-[#9aa3b2]">Óptica e Inspeção</div>
                  <div className="grid grid-cols-2 gap-2">
                    <InstrumentTile
                      active={state.tweezersEnabled}
                      onClick={() =>
                        onUpdateState({ tweezersEnabled: !state.tweezersEnabled })
                      }
                      icon={<Crosshair className="w-4 h-4" />}
                      label="Pinça Mineral"
                    />
                    <InstrumentTile
                      active={state.loupeEnabled}
                      onClick={() =>
                        onUpdateState({
                          loupeEnabled: !state.loupeEnabled,
                          mode: !state.loupeEnabled ? 'loupe' : state.mode,
                        })
                      }
                      icon={<Search className="w-4 h-4" />}
                      label={`Lupa ${state.loupeZoom}×`}
                    />
                    <InstrumentTile
                      active={state.rakingLightEnabled}
                      onClick={() =>
                        onUpdateState({ rakingLightEnabled: !state.rakingLightEnabled })
                      }
                      icon={<Flashlight className="w-4 h-4" />}
                      label="Luz Rasante"
                    />
                    <InstrumentTile
                      active={state.transilluminationEnabled}
                      onClick={() =>
                        onUpdateState({
                          transilluminationEnabled: !state.transilluminationEnabled,
                        })
                      }
                      icon={<Sun className="w-4 h-4" />}
                      label="Transiluminação"
                    />
                    <InstrumentTile
                      active={state.uvLightEnabled}
                      onClick={() =>
                        onUpdateState({ uvLightEnabled: !state.uvLightEnabled })
                      }
                      icon={<Sparkles className="w-4 h-4" />}
                      label="Lanterna UV 365"
                    />
                    <InstrumentTile
                      active={state.cutEnabled}
                      onClick={() =>
                        onUpdateState({
                          cutEnabled: !state.cutEnabled,
                          mode: !state.cutEnabled ? 'section' : state.mode,
                        })
                      }
                      icon={<Scissors className="w-4 h-4" />}
                      label="Plano de Corte"
                    />
                    <InstrumentTile
                      active={state.rulerEnabled}
                      onClick={() =>
                        onUpdateState({ rulerEnabled: !state.rulerEnabled })
                      }
                      icon={<Ruler className="w-4 h-4" />}
                      label="Régua 3D"
                    />
                    <InstrumentTile
                      active={state.compareEnabled}
                      onClick={() =>
                        onUpdateState({ compareEnabled: !state.compareEnabled })
                      }
                      icon={<Columns2 className="w-4 h-4" />}
                      label="Comparador"
                    />
                  </div>
                </section>

                {/* UV Scientific Note */}
                {state.uvLightEnabled && (
                  <p className="text-xs leading-relaxed text-[#c6bddb] bg-[#1a1526] border border-[#7c3aed]/35 rounded-lg p-3">
                    Mova o cursor sobre a cavidade: sob UV 365 nm, a <strong className="text-[#fbbf77]">calcita acessória</strong> emite fluorescência âmbar-rosada e microveias de <strong className="text-[#86efac]">calcedônia opalina</strong> brilham em verde, enquanto os cristais de ametista permanecem escuros e inertes.
                  </p>
                )}

                {/* Transillumination Strength */}
                {state.transilluminationEnabled && (
                  <section className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#a1a9b8]">Intensidade da Transiluminação</span>
                      <span className="font-mono tabular-nums text-[#eceef2]">
                        {Math.round(state.transilluminationStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={state.transilluminationStrength}
                      onChange={(e) =>
                        onUpdateState({ transilluminationStrength: Number(e.target.value) })
                      }
                      className="w-full sangi-range"
                    />
                  </section>
                )}

                {/* Color Temperature Control */}
                <section className="space-y-2 pt-2 border-t border-white/8">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#a1a9b8]">Temperatura de Cor</span>
                    <span className="font-mono tabular-nums text-[#eceef2]">
                      {Math.round(state.colorTempKelvin)} K
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2700}
                    max={8500}
                    step={100}
                    value={state.colorTempKelvin}
                    onChange={(e) =>
                      onUpdateState({ colorTempKelvin: Number(e.target.value) })
                    }
                    className="w-full sangi-range"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-[#7c8496]">
                    <span>2700K Âmbar</span>
                    <span>5500K Neutro</span>
                    <span>8500K Frio</span>
                  </div>
                </section>

                {/* Procedural Specimen Variations & Deterministic Seed */}
                <section className="space-y-2.5 pt-2 border-t border-white/8">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#9aa3b2]">
                      Amostras Procedurais
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#9aa3b2]">
                      Semente #{state.seed}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {SPECIMEN_PRESETS.map((preset) => {
                      const selected = state.specimenPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectSpecimenPreset(preset.id)}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#7c3aed]/20 border-[#8b5cf6]/55 text-white'
                              : 'bg-white/3 border-white/8 text-[#c2c8d4] hover:bg-white/6'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium truncate">{preset.name}</span>
                            <span className="font-mono text-[11px] text-[#9aa3b2] shrink-0">
                              {preset.catalogCode}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8d96a6] truncate mt-0.5">
                            {preset.provenance}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onRandomSeed}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white/7 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#eceef2] transition-colors cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-[#c4b5fd]" />
                      <span>Nova semente</span>
                    </button>
                    <button
                      type="button"
                      onClick={onResetSpecimen}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-white/7 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#eceef2] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#9aa3b2]" />
                      <span>Reiniciar</span>
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* PANEL 2: GEOLOGICAL LAYERS & ISOLATION */}
            {activePanel === 'layers' && (
              <>
                <div className="flex items-center justify-between text-xs text-[#9aa3b2]">
                  <span>Ordem da crosta externa ao núcleo</span>
                  {state.isolatedLayer && (
                    <button
                      type="button"
                      onClick={() => onIsolateLayer(null)}
                      className="text-[#c4b5fd] hover:text-white underline cursor-pointer"
                    >
                      Mostrar todas
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  {MINERAL_LAYERS.map((layer) => {
                    const isIsolated = state.isolatedLayer === layer.id;
                    const visible =
                      state.isolatedLayer !== null
                        ? isIsolated
                        : state.layerVisibility[layer.id];

                    return (
                      <div
                        key={layer.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border transition-colors ${
                          isIsolated
                            ? 'bg-[#7c3aed]/20 border-[#8b5cf6]/55'
                            : 'bg-white/3 border-white/8'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onIsolateLayer(isIsolated ? null : layer.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                            style={{ backgroundColor: layer.swatchHex }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#f1f3f7] truncate">
                              {layer.order}. {layer.name}
                            </div>
                            <div className="text-[11px] text-[#8f98a8] truncate">
                              {layer.subtitle}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onIsolateLayer(isIsolated ? null : layer.id)}
                            className={`h-7 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                              isIsolated
                                ? 'bg-[#7c3aed] text-white'
                                : 'bg-white/7 text-[#b8c0ce] hover:text-white'
                            }`}
                          >
                            {isIsolated ? 'Isolada' : 'Isolar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleLayerVisibility(layer.id)}
                            aria-label={`Alternar visibilidade de ${layer.name}`}
                            className="inline-flex items-center justify-center w-7 h-7 rounded text-[#9aa3b2] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                          >
                            {visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 opacity-45" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Concentric Exploded Separation Slider */}
                <section className="space-y-2 pt-3 border-t border-white/10">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#a1a9b8]">Separação Concêntrica das Cascas</span>
                    <span className="font-mono tabular-nums text-[#eceef2]">
                      {Math.round(state.explodeFactor * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={state.explodeFactor}
                    onChange={(e) =>
                      onUpdateState({ explodeFactor: Number(e.target.value) })
                    }
                    className="w-full sangi-range"
                  />
                  <p className="text-[11px] text-[#8b94a4] leading-relaxed">
                    Afasta suavemente as camadas geológicas ao longo do eixo de abertura para observar a espessura e geometria independente de cada mineral.
                  </p>
                </section>
              </>
            )}

            {/* PANEL 3: CONTEXTUAL MINERALOGICAL FICHE */}
            {activePanel === 'fiche' && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div
                    className="w-4 h-10 rounded-sm border border-white/20 shrink-0 mt-0.5"
                    style={{ backgroundColor: ficheInfo.swatchHex }}
                  />
                  <div>
                    <div className="text-xs text-[#9aa3b2]">
                      Camada {ficheInfo.order} · Estágio Geológico {ficheInfo.formationStage}
                    </div>
                    <h3 className="font-serif text-xl font-semibold text-white leading-tight">
                      {ficheInfo.name}
                    </h3>
                    <p className="text-xs text-[#a9b1c0] mt-0.5">{ficheInfo.subtitle}</p>
                  </div>
                </div>

                {/* Crystal-level inspection metrics if clicked with Tweezers */}
                {selectedDetail && selectedDetail.layerId === ficheInfo.id && (
                  <div className="p-3 rounded-lg bg-[#161922] border border-[#8b5cf6]/30 space-y-1.5 text-xs">
                    <div className="font-medium text-[#ddd6fe]">
                      Ponto Inspecionado com Pinça
                    </div>
                    {selectedDetail.crystalArchetype && (
                      <div className="text-[#dce1eb]">
                        Hábito: <span className="text-white">{selectedDetail.crystalArchetype}</span>
                      </div>
                    )}
                    {selectedDetail.estimatedSizeMm !== undefined && (
                      <div className="font-mono tabular-nums text-[#b5bdd0]">
                        Comprimento do prisma: {selectedDetail.estimatedSizeMm.toFixed(1).replace('.', ',')} mm
                      </div>
                    )}
                    {selectedDetail.localPointCm && (
                      <div className="font-mono tabular-nums text-[#8d96a6] text-[11px]">
                        Coord. ({selectedDetail.localPointCm.x} · {selectedDetail.localPointCm.y} ·{' '}
                        {selectedDetail.localPointCm.z} cm)
                      </div>
                    )}
                  </div>
                )}

                {/* Scientific Properties Table */}
                <dl className="divide-y divide-white/8 text-xs">
                  <SpecRow label="Composição" value={ficheInfo.formula} />
                  <SpecRow label="Sistema" value={ficheInfo.crystalSystem} />
                  <SpecRow label="Dureza (Mohs)" value={ficheInfo.mohsHardness} mono />
                  <SpecRow label="Índice de Refração" value={ficheInfo.refractiveIndex} mono />
                  <SpecRow label="Brilho" value={ficheInfo.luster} />
                  <SpecRow label="Densidade" value={ficheInfo.specificGravity} mono />
                  <SpecRow label="Resposta UV 365 nm" value={ficheInfo.uvResponse} />
                </dl>

                <div className="space-y-2.5 pt-2 border-t border-white/10 text-xs leading-relaxed text-[#c0c7d4]">
                  <div>
                    <div className="text-[#8e97a8] font-medium mb-1">Papel Geológico</div>
                    <p>{ficheInfo.geologicalRole}</p>
                  </div>
                  <div>
                    <div className="text-[#8e97a8] font-medium mb-1">Óptica e Textura</div>
                    <p>{ficheInfo.opticalNotes}</p>
                  </div>
                </div>

                {/* Specimen physical dimensions summary */}
                {dimensions && (
                  <div className="pt-3 border-t border-white/10">
                    <div className="text-xs text-[#8e97a8] font-medium mb-1.5">
                      Dimensões do Espécime Atual
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums text-[#eceef2]">
                      <div className="bg-white/4 rounded-md p-2">
                        <div className="text-[10px] text-[#8d96a6]">Altura</div>
                        <div>{dimensions.heightCm.toFixed(1).replace('.', ',')} cm</div>
                      </div>
                      <div className="bg-white/4 rounded-md p-2">
                        <div className="text-[10px] text-[#8d96a6]">Largura</div>
                        <div>{dimensions.widthCm.toFixed(1).replace('.', ',')} cm</div>
                      </div>
                      <div className="bg-white/4 rounded-md p-2">
                        <div className="text-[10px] text-[#8d96a6]">Massa est.</div>
                        <div>{dimensions.massKg.toFixed(1).replace('.', ',')} kg</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PANEL 4: SETTINGS, QUALITY, VIEWPOINTS & AUDIO */}
            {activePanel === 'settings' && (
              <>
                {/* Quality Selector */}
                <section className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#9aa3b2]">Qualidade de Renderização</span>
                    <span className="font-mono text-[11px] text-[#c4b5fd]">
                      Ativo: {QUALITY_LABELS[state.activeQuality]}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['auto', 'cinema', 'equilibrada', 'leve'] as QualitySetting[]).map((q) => {
                      const active = state.qualitySetting === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onUpdateState({ qualitySetting: q })}
                          className={`h-9 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#7c3aed]/25 border-[#8b5cf6]/60 text-white'
                              : 'bg-white/4 border-white/8 text-[#b5bdd0] hover:bg-white/8'
                          }`}
                        >
                          {q === 'auto'
                            ? `Automática (${QUALITY_LABELS[state.detectedQuality]})`
                            : QUALITY_LABELS[q]}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#8d96a6] leading-relaxed">
                    Cinema ativa MSAA 4×, oclusão GTAO em meia resolução, luz de área e aberração sutil. Leve usa renderização direta otimizada para GPUs integradas e móveis.
                  </p>
                </section>

                {/* Camera Viewpoints */}
                <section className="space-y-2 pt-3 border-t border-white/10">
                  <div className="text-xs font-medium text-[#9aa3b2]">Pontos de Vista</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CAMERA_VIEWS.map((view) => (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => onFlyToView(view.id)}
                        className="h-9 px-3 rounded-lg bg-white/4 hover:bg-white/10 border border-white/8 text-xs text-[#dce1eb] text-left transition-colors cursor-pointer"
                      >
                        {view.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Audio Controls */}
                <section className="space-y-2 pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#9aa3b2]">Áudio de Bancada</span>
                    <button
                      type="button"
                      onClick={() => onUpdateState({ audioEnabled: !state.audioEnabled })}
                      className="text-[#c4b5fd] hover:text-white cursor-pointer"
                    >
                      {state.audioEnabled ? 'Ativado' : 'Silenciado'}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={state.audioVolume}
                    disabled={!state.audioEnabled}
                    onChange={(e) => onUpdateState({ audioVolume: Number(e.target.value) })}
                    className="w-full sangi-range disabled:opacity-40"
                  />
                  <p className="text-[11px] text-[#8d96a6] leading-relaxed">
                    Toques minerais e ressonâncias são recursos sonoros artísticos de interface e não representam medição acústica real dos minerais.
                  </p>
                </section>

                {/* Actions */}
                <section className="flex gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={onCapturePhoto}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Salvar PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={onResetSpecimen}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg bg-white/7 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#eceef2] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reiniciar</span>
                  </button>
                </section>
              </>
            )}
          </div>
        </aside>
      )}

      {/* BOTTOM AREA: SCALE BAR + UNIFIED EXPLORATION DOCK */}
      <div className="pointer-events-none relative z-30 flex flex-col items-center gap-2 px-3 pb-3 sm:pb-4">
        {/* Calibrated Scale Bar pinned discreetly left on desktop */}
        <div className="w-full max-w-[980px] flex items-end justify-between px-1">
          <div className="pointer-events-auto bg-[#0c0e13]/85 border border-white/10 rounded-md px-2.5 py-1.5 flex items-center gap-2.5">
            <div
              className="h-1.5 border-x border-b border-[#d4dbe8]/85 transition-[width] duration-150"
              style={{ width: `${scaleBar.pixels}px` }}
            />
            <span className="font-mono text-[11px] tabular-nums text-[#d8dee9] whitespace-nowrap">
              {scaleBar.label}
            </span>
          </div>

          {dimensions && (
            <div className="hidden md:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#8e97a8] bg-[#0c0e13]/80 border border-white/8 rounded-md px-2.5 py-1.5">
              <span>
                {dimensions.heightCm.toFixed(1).replace('.', ',')}×
                {dimensions.widthCm.toFixed(1).replace('.', ',')}×
                {dimensions.depthCm.toFixed(1).replace('.', ',')} cm
              </span>
              <span aria-hidden="true">·</span>
              <span>{dimensions.crystalCount} cristais</span>
            </div>
          )}
        </div>

        {/* UNIFIED BOTTOM BENCH DOCK */}
        <div className="pointer-events-auto w-full max-w-[980px] rounded-xl bg-[#0d0f15]/92 border border-white/12 shadow-[0_14px_40px_rgba(0,0,0,0.62)] overflow-hidden">
          {/* Context-sensitive Mode Toolbar */}
          <div className="px-3.5 py-2.5 border-b border-white/8">
            {/* MODE I: SPECIMEN COMPLETE */}
            {state.mode === 'specimen' && (
              <div className="flex items-center justify-between gap-2 overflow-x-auto sangi-scroll">
                <div className="flex items-center gap-1.5 shrink-0">
                  <DockToggle
                    active={state.tweezersEnabled}
                    onClick={() => onUpdateState({ tweezersEnabled: !state.tweezersEnabled })}
                    icon={<Crosshair className="w-3.5 h-3.5" />}
                    label="Pinça"
                  />
                  <DockToggle
                    active={state.rakingLightEnabled}
                    onClick={() =>
                      onUpdateState({ rakingLightEnabled: !state.rakingLightEnabled })
                    }
                    icon={<Flashlight className="w-3.5 h-3.5" />}
                    label="Luz Rasante"
                  />
                  <DockToggle
                    active={state.transilluminationEnabled}
                    onClick={() =>
                      onUpdateState({
                        transilluminationEnabled: !state.transilluminationEnabled,
                      })
                    }
                    icon={<Sun className="w-3.5 h-3.5" />}
                    label="Transiluminação"
                  />
                  <DockToggle
                    active={state.uvLightEnabled}
                    onClick={() => onUpdateState({ uvLightEnabled: !state.uvLightEnabled })}
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                    label="UV 365 nm"
                  />
                  <DockToggle
                    active={state.rulerEnabled}
                    onClick={() => onUpdateState({ rulerEnabled: !state.rulerEnabled })}
                    icon={<Ruler className="w-3.5 h-3.5" />}
                    label="Régua"
                  />
                  <DockToggle
                    active={state.compareEnabled}
                    onClick={() => onUpdateState({ compareEnabled: !state.compareEnabled })}
                    icon={<Columns2 className="w-3.5 h-3.5" />}
                    label="Comparar"
                  />
                </div>

                <div className="hidden lg:flex items-center gap-1 shrink-0 pl-2 border-l border-white/10">
                  {CAMERA_VIEWS.slice(0, 4).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onFlyToView(v.id)}
                      className="h-8 px-2.5 rounded-md text-xs text-[#a5aebe] hover:text-white hover:bg-white/8 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* MODE II: PROGRESSIVE MINERAL SECTION */}
            {state.mode === 'section' && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg shrink-0">
                  {(
                    [
                      ['z', 'Frontal Z'],
                      ['x', 'Sagital X'],
                      ['y', 'Horizontal Y'],
                      ['oblique', 'Oblíquo'],
                    ] as [CutAxis, string][]
                  ).map(([axis, label]) => (
                    <button
                      key={axis}
                      type="button"
                      onClick={() => onUpdateState({ cutEnabled: true, cutAxis: axis })}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        state.cutAxis === axis && state.cutEnabled
                          ? 'bg-[#7c3aed] text-white'
                          : 'text-[#aeb6c6] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 min-w-[160px] flex items-center gap-3">
                  <span className="text-xs text-[#9aa3b2] whitespace-nowrap">Profundidade</span>
                  <input
                    type="range"
                    min={-0.95}
                    max={0.95}
                    step={0.01}
                    value={state.cutPosition}
                    onChange={(e) =>
                      onUpdateState({ cutEnabled: true, cutPosition: Number(e.target.value) })
                    }
                    className="flex-1 sangi-range"
                  />
                  <span className="font-mono text-xs tabular-nums text-[#eceef2] w-12 text-right">
                    {Math.round(((state.cutPosition + 1) / 2) * 100)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onUpdateState({ cutInvert: !state.cutInvert })}
                  className="h-8 px-3 rounded-lg bg-white/7 hover:bg-white/12 border border-white/10 text-xs text-[#eceef2] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Inverter corte
                </button>
              </div>
            )}

            {/* MODE III: GEMOLOGICAL LOUPE */}
            {state.mode === 'loupe' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#9aa3b2] whitespace-nowrap">Ampliação</span>
                  <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg">
                    {LOUPE_STEPS.map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => onUpdateState({ loupeEnabled: true, loupeZoom: z })}
                        className={`h-7 px-3 rounded-md font-mono text-xs tabular-nums transition-colors cursor-pointer ${
                          state.loupeZoom === z && state.loupeEnabled
                            ? 'bg-[#7c3aed] text-white'
                            : 'text-[#aeb6c6] hover:text-white'
                        }`}
                      >
                        {z}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <DockToggle
                    active={state.rakingLightEnabled}
                    onClick={() =>
                      onUpdateState({ rakingLightEnabled: !state.rakingLightEnabled })
                    }
                    icon={<Flashlight className="w-3.5 h-3.5" />}
                    label="Estrias (Luz Rasante)"
                  />
                  <DockToggle
                    active={state.transilluminationEnabled}
                    onClick={() =>
                      onUpdateState({
                        transilluminationEnabled: !state.transilluminationEnabled,
                      })
                    }
                    icon={<Sun className="w-3.5 h-3.5" />}
                    label="Inclusões (Transiluminação)"
                  />
                </div>
              </div>
            )}

            {/* MODE IV: GEOLOGICAL TIME (5-STAGE INTERACTIVE TIMELINE) */}
            {state.mode === 'geologic_time' && (
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (state.geologicTime >= 0.995 && !state.geologicPlaying) {
                        onUpdateState({ geologicTime: 0.0, geologicPlaying: true });
                      } else {
                        onUpdateState({ geologicPlaying: !state.geologicPlaying });
                      }
                    }}
                    aria-label={state.geologicPlaying ? 'Pausar formação' : 'Reproduzir formação'}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white shrink-0 transition-colors cursor-pointer"
                  >
                    {state.geologicPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-white truncate">
                        {activeStage.index}. {activeStage.title}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[#b2bac9] shrink-0">
                        {activeStage.temperature} · {Math.round(state.geologicTime * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.002}
                      value={state.geologicTime}
                      onChange={(e) =>
                        onUpdateState({
                          geologicTime: Number(e.target.value),
                          geologicPlaying: false,
                        })
                      }
                      className="w-full sangi-range"
                    />
                  </div>
                </div>

                {/* 5 Clickable Stage Milestones */}
                <div className="flex items-center justify-between gap-1 overflow-x-auto sangi-scroll pt-0.5">
                  {GEOLOGICAL_STAGES.map((stage) => {
                    const isCurrent = activeStage.index === stage.index;
                    return (
                      <button
                        key={stage.index}
                        type="button"
                        onClick={() => onSelectStage(stage.index)}
                        className={`flex-1 min-w-[104px] px-2 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          isCurrent
                            ? 'bg-[#7c3aed]/28 text-[#ede9fe] border border-[#8b5cf6]/50'
                            : 'text-[#929bad] hover:text-white hover:bg-white/5 border border-transparent'
                        }`}
                      >
                        {stage.shortTitle}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* MODE V: LIGHTING LAB */}
            {state.mode === 'lighting_lab' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 overflow-x-auto sangi-scroll">
                  <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg shrink-0">
                    {(Object.keys(LIGHT_PRESETS) as LightPresetId[]).map((id) => {
                      const lp = LIGHT_PRESETS[id];
                      const active = state.lightPreset === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            onUpdateState({
                              lightPreset: id,
                              colorTempKelvin: lp.kelvin,
                              keyAngleDeg: lp.keyAzimuthDeg,
                              uvLightEnabled: lp.uvMode,
                            })
                          }
                          className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#7c3aed] text-white'
                              : 'text-[#aeb6c6] hover:text-white'
                          }`}
                        >
                          {lp.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <DockToggle
                      active={state.rakingLightEnabled}
                      onClick={() =>
                        onUpdateState({ rakingLightEnabled: !state.rakingLightEnabled })
                      }
                      icon={<Flashlight className="w-3.5 h-3.5" />}
                      label="Rasante"
                    />
                    <DockToggle
                      active={state.transilluminationEnabled}
                      onClick={() =>
                        onUpdateState({
                          transilluminationEnabled: !state.transilluminationEnabled,
                        })
                      }
                      icon={<Sun className="w-3.5 h-3.5" />}
                      label="Transil."
                    />
                    <DockToggle
                      active={state.uvLightEnabled}
                      onClick={() => onUpdateState({ uvLightEnabled: !state.uvLightEnabled })}
                      icon={<Sparkles className="w-3.5 h-3.5" />}
                      label="UV"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#9aa3b2] whitespace-nowrap">Temperatura</span>
                    <input
                      type="range"
                      min={2700}
                      max={8500}
                      step={100}
                      value={state.colorTempKelvin}
                      onChange={(e) =>
                        onUpdateState({ colorTempKelvin: Number(e.target.value) })
                      }
                      className="flex-1 sangi-range"
                    />
                    <span className="font-mono tabular-nums text-[#eceef2] w-14 text-right">
                      {state.colorTempKelvin}K
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[#9aa3b2] whitespace-nowrap">Ângulo Luz</span>
                    <input
                      type="range"
                      min={-150}
                      max={150}
                      step={2}
                      value={state.keyAngleDeg}
                      onChange={(e) =>
                        onUpdateState({ keyAngleDeg: Number(e.target.value) })
                      }
                      className="flex-1 sangi-range"
                    />
                    <span className="font-mono tabular-nums text-[#eceef2] w-10 text-right">
                      {state.keyAngleDeg}°
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary 5 Exploration Mode Tabs */}
          <div
            role="tablist"
            aria-label="Modos de exploração"
            className="flex items-center justify-between gap-1 px-2 py-1.5 bg-[#090b0f]/80 overflow-x-auto sangi-scroll"
          >
            {MODE_TABS.map((tab) => {
              const active = state.mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectMode(tab.id)}
                  className={`flex-1 inline-flex items-center justify-center gap-2 h-10 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#7c3aed]/25 text-white border border-[#8b5cf6]/50'
                      : 'text-[#9aa3b2] hover:text-[#eceef2] hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className={active ? 'text-[#c4b5fd]' : 'text-[#767f90]'}>
                    {tab.icon}
                  </span>
                  <span className="font-mono text-[11px] opacity-70">{tab.num}.</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* --- Helper sub-components --- */

const TopPanelButton: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  dotCount?: string;
}> = ({ active, onClick, icon, label, dotCount }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-[#7c3aed]/28 text-white border border-[#8b5cf6]/55'
        : 'text-[#b5bdd0] hover:text-white hover:bg-white/7 border border-transparent'
    }`}
  >
    <span className={active ? 'text-[#c4b5fd]' : ''}>{icon}</span>
    <span className="hidden sm:inline">{label}</span>
    {dotCount && <span className="hidden md:inline text-[10px] text-[#c4b5fd]">· {dotCount}</span>}
  </button>
);

const DockToggle: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-[#7c3aed]/28 border-[#8b5cf6]/60 text-white'
        : 'bg-white/4 border-white/8 text-[#b4bccb] hover:text-white hover:bg-white/8'
    }`}
  >
    <span className={active ? 'text-[#d8b4fe]' : 'text-[#8c95a6]'}>{icon}</span>
    <span>{label}</span>
  </button>
);

const InstrumentTile: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex items-center gap-2 h-11 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-[#7c3aed]/25 border-[#8b5cf6]/60 text-white'
        : 'bg-white/4 border-white/8 text-[#b7bfce] hover:bg-white/8 hover:text-white'
    }`}
  >
    <span className={active ? 'text-[#d8b4fe]' : 'text-[#8c95a6]'}>{icon}</span>
    <span className="truncate">{label}</span>
  </button>
);

const SpecRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => (
  <div className="py-2 flex items-start justify-between gap-3">
    <dt className="text-[#8d96a6] shrink-0">{label}</dt>
    <dd className={`text-right text-[#edf0f6] ${mono ? 'font-mono tabular-nums' : ''}`}>
      {value}
    </dd>
  </div>
);
