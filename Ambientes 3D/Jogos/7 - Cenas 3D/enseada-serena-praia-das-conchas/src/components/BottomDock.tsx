import React from 'react';
import {
  Archive,
  ArrowLeft,
  CircleDot,
  Droplets,
  Eye,
  Hand,
  Mountain,
  Pencil,
  RotateCw,
  Shell,
  Shovel,
  SlidersHorizontal,
  Sun,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import {
  LightPresetId,
  SelectedObjectInfo,
  SPECIMENS,
  SpecimenTypeId,
  ToolMode,
} from '../beach/types';

export type ActivePanel = 'collection' | 'light' | 'settings' | null;

interface BottomDockProps {
  activeTool: ToolMode;
  brushSize: 'small' | 'medium' | 'large';
  activePlaceType: SpecimenTypeId;
  activePlaceCount: number;
  lightPreset: LightPresetId;
  selectedObject: SelectedObjectInfo | null;
  viewingFromObject: boolean;
  canUndo: boolean;
  activePanel: ActivePanel;
  totalCollected: number;
  onSelectTool: (tool: ToolMode) => void;
  onSelectBrushSize: (size: 'small' | 'medium' | 'large') => void;
  onUndo: () => void;
  onTogglePanel: (panel: ActivePanel) => void;
  onCollectSelected: () => void;
  onRotateSelected: () => void;
  onViewFromSelected: () => void;
  onListenSelected: () => void;
  onDeselect: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTool,
  brushSize,
  activePlaceType,
  activePlaceCount,
  lightPreset,
  selectedObject,
  viewingFromObject,
  canUndo,
  activePanel,
  totalCollected,
  onSelectTool,
  onSelectBrushSize,
  onUndo,
  onTogglePanel,
  onCollectSelected,
  onRotateSelected,
  onViewFromSelected,
  onListenSelected,
  onDeselect,
}) => {
  const isNight = lightPreset === 'luar';

  const dockBg = isNight
    ? 'bg-[#132233]/92 text-[#eef4fa] border-white/14'
    : 'bg-[#fcf8f1]/92 text-[#1d2c35] border-[#26353d]/14';
  const inactiveBtn = isNight
    ? 'text-[#cde0f2] hover:bg-white/10'
    : 'text-[#2b3f4a] hover:bg-[#1d2c35]/8';
  const activeBtn = isNight
    ? 'bg-[#2a9ba3] text-white shadow-sm'
    : 'bg-[#0d7c85] text-white shadow-sm';
  const warmActiveBtn = isNight
    ? 'bg-[#d48252] text-white shadow-sm'
    : 'bg-[#c96f3e] text-white shadow-sm';
  const dividerClass = isNight ? 'bg-white/14' : 'bg-[#1d2c35]/12';

  const showBrushSizes =
    activeTool === 'draw' ||
    activeTool === 'sculpt' ||
    activeTool === 'dig' ||
    activeTool === 'wet';

  // When viewing from a shell/starfish's POV, show a clean uncluttered return bar
  if (viewingFromObject) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-3 safe-bottom">
        <div
          className={`pointer-events-auto flex items-center gap-3 rounded-2xl border px-4 py-2.5 shadow-[0_8px_28px_rgba(16,28,38,0.18)] ${dockBg}`}
        >
          <span className="text-sm font-medium">
            Vendo a praia do lugar de{' '}
            <strong className="font-semibold">{selectedObject?.name ?? 'concha'}</strong>
          </span>
          <button
            type="button"
            onClick={onViewFromSelected}
            className={`flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${activeBtn}`}
          >
            <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
            Voltar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3 safe-bottom">
      {/* Contextual Selection Action Bar (appears only when an object on the beach is selected) */}
      {selectedObject && (
        <div
          role="region"
          aria-label={`Ações para ${selectedObject.name}`}
          className={`pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border px-3 py-2 shadow-[0_8px_24px_rgba(16,28,38,0.16)] ${dockBg}`}
        >
          <span className="px-2 text-sm font-semibold whitespace-nowrap shrink-0">
            {selectedObject.name}
          </span>
          <div className={`mx-1 h-6 w-px shrink-0 ${dividerClass}`} aria-hidden="true" />

          <button
            type="button"
            onClick={onCollectSelected}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${warmActiveBtn}`}
          >
            <Archive className="h-[18px] w-[18px]" aria-hidden="true" />
            Recolher
          </button>

          <button
            type="button"
            onClick={onRotateSelected}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${inactiveBtn}`}
          >
            <RotateCw className="h-[18px] w-[18px]" aria-hidden="true" />
            Girar
          </button>

          <button
            type="button"
            onClick={onViewFromSelected}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${inactiveBtn}`}
          >
            <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
            Ver do lugar
          </button>

          <button
            type="button"
            onClick={onListenSelected}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${inactiveBtn}`}
          >
            <Volume2 className="h-[18px] w-[18px]" aria-hidden="true" />
            Ouvir
          </button>

          <button
            type="button"
            onClick={onDeselect}
            aria-label="Fechar seleção"
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors shrink-0 ${inactiveBtn}`}
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Brush Size / Active Place Indicator Sub-bar */}
      {!selectedObject && showBrushSizes && (
        <div
          className={`pointer-events-auto flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 shadow-sm ${dockBg}`}
        >
          <span className="px-1.5 text-xs font-medium opacity-75 whitespace-nowrap">
            Tamanho do traço:
          </span>
          {(
            [
              { id: 'small', label: 'Fino' },
              { id: 'medium', label: 'Médio' },
              { id: 'large', label: 'Largo' },
            ] as const
          ).map((sz) => (
            <button
              key={sz.id}
              type="button"
              onClick={() => onSelectBrushSize(sz.id)}
              aria-pressed={brushSize === sz.id}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                brushSize === sz.id ? activeBtn : inactiveBtn
              }`}
            >
              {sz.label}
            </button>
          ))}
        </div>
      )}

      {!selectedObject && activeTool === 'place' && (
        <div
          className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 shadow-sm ${dockBg}`}
        >
          <CircleDot className="h-4 w-4 text-[#0d7c85] shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium whitespace-nowrap">
            Colocando: <strong>{SPECIMENS[activePlaceType].name}</strong> ({activePlaceCount} na
            cesta)
          </span>
          <button
            type="button"
            onClick={() => onTogglePanel('collection')}
            className="text-xs font-semibold underline underline-offset-2 whitespace-nowrap"
          >
            Trocar peça
          </button>
        </div>
      )}

      {/* Primary Bottom Interactive Tool Dock */}
      <nav
        aria-label="Ferramentas da praia"
        className={`pointer-events-auto flex max-w-[min(980px,96vw)] items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl border p-1.5 shadow-[0_10px_30px_rgba(16,28,38,0.16)] transition-colors duration-300 ${dockBg}`}
      >
        <button
          type="button"
          onClick={() => onSelectTool('explore')}
          aria-pressed={activeTool === 'explore'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTool === 'explore' ? activeBtn : inactiveBtn
          }`}
        >
          <Hand className="h-5 w-5" aria-hidden="true" />
          <span>Explorar</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('draw')}
          aria-pressed={activeTool === 'draw'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTool === 'draw' ? warmActiveBtn : inactiveBtn
          }`}
        >
          <Pencil className="h-5 w-5" aria-hidden="true" />
          <span>Desenhar</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('sculpt')}
          aria-pressed={activeTool === 'sculpt'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTool === 'sculpt' ? warmActiveBtn : inactiveBtn
          }`}
        >
          <Mountain className="h-5 w-5" aria-hidden="true" />
          <span>Montinho</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('dig')}
          aria-pressed={activeTool === 'dig'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTool === 'dig' ? warmActiveBtn : inactiveBtn
          }`}
        >
          <Shovel className="h-5 w-5" aria-hidden="true" />
          <span>Cavar</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('wet')}
          aria-pressed={activeTool === 'wet'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTool === 'wet' ? activeBtn : inactiveBtn
          }`}
        >
          <Droplets className="h-5 w-5" aria-hidden="true" />
          <span>Água</span>
        </button>

        <div className={`mx-1 h-7 w-px shrink-0 ${dividerClass}`} aria-hidden="true" />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Desfazer última ação"
          title="Desfazer (Ctrl+Z)"
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            canUndo ? inactiveBtn : 'cursor-not-allowed opacity-35'
          }`}
        >
          <Undo2 className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">Desfazer</span>
        </button>

        <div className={`mx-1 h-7 w-px shrink-0 ${dividerClass}`} aria-hidden="true" />

        <button
          type="button"
          onClick={() => onTogglePanel(activePanel === 'collection' ? null : 'collection')}
          aria-expanded={activePanel === 'collection'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activePanel === 'collection' || activeTool === 'place' ? activeBtn : inactiveBtn
          }`}
        >
          <Shell className="h-5 w-5" aria-hidden="true" />
          <span>Coleção</span>
          <span className="tabular-nums text-xs opacity-80">({totalCollected})</span>
        </button>

        <button
          type="button"
          onClick={() => onTogglePanel(activePanel === 'light' ? null : 'light')}
          aria-expanded={activePanel === 'light'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activePanel === 'light' ? activeBtn : inactiveBtn
          }`}
        >
          <Sun className="h-5 w-5" aria-hidden="true" />
          <span className="hidden md:inline">Luz</span>
        </button>

        <button
          type="button"
          onClick={() => onTogglePanel(activePanel === 'settings' ? null : 'settings')}
          aria-expanded={activePanel === 'settings'}
          className={`flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activePanel === 'settings' ? activeBtn : inactiveBtn
          }`}
        >
          <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
          <span className="hidden md:inline">Ajustes</span>
        </button>
      </nav>
    </div>
  );
};
