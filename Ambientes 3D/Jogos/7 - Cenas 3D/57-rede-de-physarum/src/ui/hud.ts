import type { NetworkMap } from '../render/networkMap';

export interface HudState {
  foods: number;
  elapsed: number;
  nodes: number;
  edges: number;
  flowOn: boolean;
  macroOn: boolean;
  mapOn: boolean;
  hasSelection: boolean;
  quality: string;
}

export interface HudCallbacks {
  onToggleFlow(): void;
  onToggleMacro(): void;
  onToggleMap(): void;
  onAddFood(): void;
  onRemoveSelected(): void;
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** Instrumento de leitura da placa: alimento, tempo e fluxo, sem cartões genéricos. */
export class Hud {
  readonly mapHost: HTMLDivElement;
  private mapVisible = true;
  private valueFood!: HTMLElement;
  private valueTime!: HTMLElement;
  private valueNodes!: HTMLElement;
  private valueEdges!: HTMLElement;
  private buttonFlow!: HTMLButtonElement;
  private buttonMacro!: HTMLButtonElement;
  private buttonMap!: HTMLButtonElement;
  private buttonRemove!: HTMLButtonElement;
  private noteQuality!: HTMLElement;

  constructor(root: HTMLElement, private callbacks: HudCallbacks, private map: NetworkMap) {
    const wrapper = document.createElement('div');
    wrapper.className = 'hud';
    wrapper.innerHTML = `
      <header class="panel panel--title">
        <h1>Rede de Physarum</h1>
        <p class="hud__subtitle">Placa escura e úmida · veias vivas entre fontes de alimento</p>
        <p class="hud__disclaimer">
          Comportamento computacional <strong>inspirado em Physarum</strong> —
          não é uma simulação celular completa.
        </p>
      </header>

      <section class="panel panel--readout" aria-label="Leitura da placa">
        <div class="readout">
          <span class="readout__label">Alimento</span>
          <span class="readout__value" data-role="food">0</span>
          <span class="readout__unit">fontes</span>
        </div>
        <div class="readout">
          <span class="readout__label">Tempo</span>
          <span class="readout__value" data-role="time">00:00</span>
          <span class="readout__unit">de cultura</span>
        </div>
        <div class="readout readout--minor">
          <span class="readout__label">Vasos</span>
          <span class="readout__value" data-role="edges">0</span>
        </div>
        <div class="readout readout--minor">
          <span class="readout__label">Nós</span>
          <span class="readout__value" data-role="nodes">0</span>
        </div>
      </section>

      <section class="panel panel--controls" aria-label="Controles">
        <button type="button" class="btn" data-action="flow">Mostrar fluxo</button>
        <button type="button" class="btn" data-action="macro">Vista macro</button>
        <button type="button" class="btn" data-action="map">Mapa de rede</button>
        <button type="button" class="btn" data-action="add">Nova fonte</button>
        <button type="button" class="btn btn--danger" data-action="remove" hidden>Remover fonte</button>
        <p class="hud__hint" data-role="hint">
          Arraste uma fonte de alimento para movê-la · arraste para fora da placa para removê-la · arraste o fundo para girar
        </p>
        <p class="hud__quality" data-role="quality"></p>
      </section>

      <aside class="panel panel--map" aria-label="Mapa de rede">
        <div class="map__head">
          <span>Mapa de rede</span>
          <span class="map__legend"><i class="map__swatch map__swatch--flow"></i>fluxo <i class="map__swatch map__swatch--food"></i>alimento</span>
        </div>
        <div class="map__canvas" data-role="map"></div>
      </aside>
    `;
    root.appendChild(wrapper);

    this.valueFood = wrapper.querySelector('[data-role="food"]')!;
    this.valueTime = wrapper.querySelector('[data-role="time"]')!;
    this.valueNodes = wrapper.querySelector('[data-role="nodes"]')!;
    this.valueEdges = wrapper.querySelector('[data-role="edges"]')!;
    this.buttonFlow = wrapper.querySelector('[data-action="flow"]')!;
    this.buttonMacro = wrapper.querySelector('[data-action="macro"]')!;
    this.buttonMap = wrapper.querySelector('[data-action="map"]')!;
    this.buttonRemove = wrapper.querySelector('[data-action="remove"]')!;
    this.noteQuality = wrapper.querySelector('[data-role="quality"]')!;
    this.mapHost = wrapper.querySelector('[data-role="map"]')!;
    this.mapHost.appendChild(this.map.canvas);

    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const hint = wrapper.querySelector('[data-role="hint"]')!;
    if (coarse) {
      hint.textContent = 'Arraste uma fonte de alimento para movê-la · leve para fora da placa para removê-la · um dedo gira a vista';
    }

    this.buttonFlow.addEventListener('click', () => this.callbacks.onToggleFlow());
    this.buttonMacro.addEventListener('click', () => this.callbacks.onToggleMacro());
    this.buttonMap.addEventListener('click', () => this.callbacks.onToggleMap());
    wrapper.querySelector('[data-action="add"]')!.addEventListener('click', () => this.callbacks.onAddFood());
    this.buttonRemove.addEventListener('click', () => this.callbacks.onRemoveSelected());
  }

  setQualityLabel(text: string): void {
    this.noteQuality.textContent = text;
  }

  update(state: HudState): void {
    this.valueFood.textContent = String(state.foods);
    this.valueTime.textContent = formatTime(state.elapsed);
    this.valueNodes.textContent = String(state.nodes);
    this.valueEdges.textContent = String(state.edges);
    this.buttonFlow.classList.toggle('btn--on', state.flowOn);
    this.buttonFlow.setAttribute('aria-pressed', String(state.flowOn));
    this.buttonMacro.classList.toggle('btn--on', state.macroOn);
    this.buttonMacro.setAttribute('aria-pressed', String(state.macroOn));
    this.buttonMap.classList.toggle('btn--on', state.mapOn);
    this.buttonMap.setAttribute('aria-pressed', String(state.mapOn));
    this.buttonRemove.hidden = !state.hasSelection;
  }

  setMapVisible(visible: boolean): void {
    this.mapVisible = visible;
    this.mapHost.parentElement!.classList.toggle('panel--map-off', !visible);
  }

  get isMapVisible(): boolean {
    return this.mapVisible;
  }
}
