import {
  CAKE_SHAPES,
  DECOR_CATEGORIES,
  FILLINGS,
  FINISHES,
  FROSTINGS,
  GAME_MODES,
  LIGHTING_MODES,
  MASSES,
} from '../core/Config.js';
import { $, escapeHtml } from '../core/Utils.js';
import { getBowlSummary } from '../food/Ingredients.js';
import { DECOR_DEFAULTS } from '../food/Decorations.js';
import { RECIPES, cakeSurfaceHeight } from '../game/RecipeSystem.js';

const ICONS = {
  prep: '<path d="M5 12h14l-1.5 6.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5L5 12Z"/><path d="M9 12V7a3 3 0 0 1 6 0v5"/>',
  mixer: '<path d="M4 20h16M7 20v-7a2 2 0 0 1 2-2h7l2 2v7M11 11V7a3 3 0 0 1 6 0v2"/>',
  oven: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="7" y="9" width="10" height="8" rx="1"/><path d="M8 6.5h.01M12 6.5h.01M16 6.5h.01"/>',
  layers: '<ellipse cx="12" cy="7" rx="8" ry="3"/><path d="M4 7v10a8 3 0 0 0 16 0V7M4 12a8 3 0 0 0 16 0"/>',
  filling: '<path d="M12 3c4 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2-6.5 6-11Z"/>',
  coat: '<path d="m4 20 7-7m-1-2 2 2 7-6c2-2-.5-4.5-2.5-2.5l-6.5 6.5Z"/>',
  cut: '<path d="M4 19 19 4l1.5 1.5L9 17H4v2Z"/>',
  decor: '<path d="m6 4 14 2-9 10-3-1L6 4Zm2 11-2 4 2 1 3-4M5 21h14"/>',
  view: '<path d="M3 14h18M5 14v5h14v-5M12 5a7 7 0 0 0-7 7v2m7-9a7 7 0 0 1 7 7v2M10 4h4"/>',
  undo: '<path d="m8 7-4 4 4 4m-4-4h10a5 5 0 0 1 5 5v2"/>',
  redo: '<path d="m16 7 4 4-4 4m4-4H10a5 5 0 0 0-5 5v2"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4v13H4Z"/><circle cx="12" cy="13" r="3"/>',
  mute: '<path d="M4 10h4l4-4v12l-4-4H4Zm12 0 4 4m0-4-4 4"/>',
  sound: '<path d="M4 10h4l4-4v12l-4-4H4Zm12-1c2 1.5 2 4.5 0 6m2-8c3 2.5 3 7.5 0 10"/>',
  hide: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M15 5v14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2l-1.5 1.4v1M12 16.5h.01"/>',
  close: '<path d="m7 7 10 10m0-10L7 17"/>',
};

export const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

export const TOOLS = [
  { id: 'prep', label: 'Preparo', title: 'Preparar ingredientes' },
  { id: 'mixer', label: 'Batedeira', title: 'Mistura e batedeira' },
  { id: 'oven', label: 'Forno', title: 'Forno e cozimento' },
  { id: 'layers', label: 'Camadas', title: 'Montagem física' },
  { id: 'filling', label: 'Recheio', title: 'Rechear camadas' },
  { id: 'coat', label: 'Cobertura', title: 'Espatular cobertura' },
  { id: 'cut', label: 'Corte', title: 'Cortar e nivelar' },
  { id: 'decor', label: 'Decoração', title: 'Bicos e decorações' },
  { id: 'view', label: 'Vitrine', title: 'Ateliê e projetos' },
];

function selectHtml(label, id, options, current) {
  return `<label for="${id}">${escapeHtml(label)}</label><select id="${id}">${options
    .map((item) => {
      const val = typeof item === 'string' ? item : item.id;
      const text = typeof item === 'string' ? item : item.label;
      return `<option value="${escapeHtml(val)}"${val === current ? ' selected' : ''}>${escapeHtml(text)}</option>`;
    })
    .join('')}</select>`;
}

export function createUI(ctx) {
  function render() {
    const focused = document.activeElement?.id;
    const state = ctx.getState();
    const settings = ctx.getSettings();
    const tool = ctx.getTool();
    const panelOpen = ctx.isPanelOpen();
    const hasCake = state.layers.length > 0;
    const disabled = hasCake ? '' : 'disabled';

    const rank = ctx.progression.getRank();
    const modeSpec = GAME_MODES.find((m) => m.id === ctx.progression.mode) || GAME_MODES[0];

    $('modeLabel').textContent = modeSpec.label;
    $('rankLine').textContent = `${rank.title} · ${rank.xp} XP`;
    $('recipeName').textContent = state.name;
    $('summary').textContent =
      `${state.shape} · ${state.layers.length} ${state.layers.length === 1 ? 'camada' : 'camadas'} · ${Math.round(
        cakeSurfaceHeight(state) * 10,
      )} cm · ${state.decor.length + (state.strokes?.length || 0)} dec.`;

    $('undo').disabled = !ctx.canUndo();
    $('redo').disabled = !ctx.canRedo();
    $('panel').hidden = !panelOpen;

    for (const btn of $('dock').querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', String(panelOpen && btn.dataset.tool === tool));
    }
    if (!panelOpen) return;

    const item = TOOLS.find((t) => t.id === tool) || TOOLS[0];
    let html = `<div class="panel-head"><h2>${item.title}</h2><button class="icon" id="closePanel" aria-label="Recolher opções">${iconSvg('close')}</button></div>`;

    if (tool === 'prep') {
      const sum = getBowlSummary(ctx.prep);
      html += `<div class="pill-card"><strong>Tigela de Preparo (${sum.totalMass} g)</strong>Temp: ${sum.avgTemp}°C · Liquidez: ${Math.round(sum.liquidity * 100)}%<div class="meter"><i style="width:${Math.round(sum.fillLevel * 100)}%"></i></div></div>`;
      html += `<div class="grid2">
        <button id="prepEgg">Quebrar ovo</button>
        <button id="prepSep">Separar gema/clara</button>
        <button id="prepFlour">Peneirar farinha</button>
        <button id="prepSugar">Medir açúcar</button>
        <button id="prepMilk">Despejar leite</button>
        <button id="prepButter">Cortar manteiga</button>
        <button id="prepYeast">Adicionar fermento</button>
        <button id="prepChoc">Derreter chocolate</button>
        <button id="prepFruit">Cortar morangos</button>
        <button id="prepClear" class="soft">Esvaziar tigela</button>
      </div>`;
    }

    if (tool === 'mixer') {
      const m = ctx.mixing.state;
      html += `<div class="pill-card"><strong>${ctx.mixing.getPeakStage()}</strong>Homogeneidade: ${Math.round(m.homogeneity * 100)}% · Aeração: ${Math.round(m.aeration * 100)}%<div class="meter"><i style="width:${Math.round(m.homogeneity * 100)}%"></i></div></div>`;
      html += `<label for="mixerSpeed">Velocidade planetária (${m.speed})</label><input id="mixerSpeed" type="range" min="0" max="6" step="1" value="${m.speed}">`;
      html += `<div class="stack"><div class="row"><button id="mixerToggle" class="primary">${m.running ? 'Pausar batedeira' : 'Ligar batedeira'}</button><button id="manualWhisk">Bater com fouet</button></div><button id="mixerReset" class="soft">Zerar mistura</button></div>`;
    }

    if (tool === 'oven') {
      const o = ctx.thermal.state;
      const status = ctx.thermal.getBakeStatus();
      html += `<div class="pill-card"><strong>Forno: ${Math.round(o.ovenTemp)}°C · Massa: ${Math.round(o.batterTemp)}°C</strong>Estado: ${status} · Douramento: ${Math.round(o.browning * 100)}% · Umidade: ${Math.round(o.moisture * 100)}%<div class="meter"><i style="width:${Math.round(o.browning * 100)}%"></i></div></div>`;
      html += selectHtml('Massa para assar', 'ovenMass', Object.keys(MASSES), settings.mass);
      html += `<label for="ovenTemp">Temperatura alvo (${o.targetTemp}°C)</label><input id="ovenTemp" type="range" min="120" max="230" step="5" value="${o.targetTemp}">`;
      html += `<div class="grid2">
        <button id="ovenDoor">${o.doorOpen ? 'Fechar porta' : 'Abrir porta'}</button>
        <button id="ovenPan">${o.panInserted ? 'Retirar forma' : 'Inserir forma'}</button>
        <button id="ovenPower" class="primary">${o.ovenOn ? 'Desligar forno' : 'Ligar forno'}</button>
        <button id="ovenSpeed">Acelerar (${o.timeScale}x)</button>
      </div>`;
      if (o.panInserted) {
        html += `<div class="stack"><button id="ovenToStand" class="primary">Transferir para pedestal</button></div>`;
      }
    }

    if (tool === 'layers') {
      const phys = ctx.physics.computeStackMetrics(state);
      html += selectHtml('Formato do bolo', 'cakeShape', CAKE_SHAPES, state.shape);
      html += selectHtml('Massa', 'mass', Object.keys(MASSES), settings.mass);
      html += `<div class="pill-card"><strong>Estabilidade física: ${Math.round(phys.stability * 100)}%</strong>Massa estimada: ${Math.round(phys.totalMass * 450)} g · Inclinação: ${(phys.tiltAngle * 57.3).toFixed(1)}°</div>`;
      html += `<div class="stack"><button id="addLayer" class="primary" ${state.layers.length >= 6 ? 'disabled' : ''}>Adicionar camada</button><div class="row"><button id="removeLayer" class="soft" ${disabled}>Retirar topo</button><button id="centerLayers" class="soft" ${disabled}>Alinhar centro</button></div><button id="pressLayers" class="soft" ${disabled}>Pressionar camadas</button></div>`;
    }

    if (tool === 'filling') {
      html += selectHtml('Creme de recheio', 'filling', Object.keys(FILLINGS), settings.filling);
      html += `<div class="stack"><button id="fillApply" class="primary" ${disabled}>Aplicar recheio</button><button id="fillRemove" class="soft" ${state.layers.at(-1)?.f ? '' : 'disabled'}>Retirar recheio superior</button></div>`;
    }

    if (tool === 'coat') {
      const cStats = ctx.creamSim.getStats();
      html += `<div class="pill-card"><strong>Cobertura: ${cStats.coverage}% · Espessura: ${cStats.avgThicknessCm} cm</strong>Arraste a espátula sobre o bolo para trabalhar o creme.</div>`;
      html += selectHtml('Creme de cobertura', 'coat', Object.keys(FROSTINGS), settings.coat);
      html += selectHtml('Acabamento', 'finish', FINISHES, state.finish);
      html += selectHtml('Ação da espátula', 'spatulaMode', ['Aplicar', 'Alisar', 'Nivelar', 'Ondular', 'Remover excesso'], settings.spatulaMode);
      html += `<div class="stack"><button id="coatApply" class="primary" ${disabled}>Aplicar cobertura</button><button id="coatRemove" class="soft" ${state.coat ? '' : 'disabled'}>Retirar cobertura</button></div>`;
    }

    if (tool === 'cut') {
      html += `<p class="meta">Corte fatias, divida camadas ou nivele o topo abobadado com partículas de migalhas.</p>`;
      html += `<div class="stack">
        <button id="cutLevel" class="primary" ${disabled}>Nivelar topo (remover domo)</button>
        <button id="cutSplit" ${disabled}>Dividir camada superior</button>
        <button id="cutSlice" ${disabled}>Cortar fatia (expor interior)</button>
        <button id="cutReset" class="soft" ${state.cutAngle > 0 ? '' : 'disabled'}>Restaurar bolo inteiro</button>
      </div>`;
    }

    if (tool === 'decor') {
      const cat = settings.decorCat || 'Bicos';
      const items = DECOR_CATEGORIES[cat] || DECOR_CATEGORIES.Bicos;
      html += selectHtml('Categoria', 'decorCat', Object.keys(DECOR_CATEGORIES), cat);
      html += selectHtml('Elemento / Bico', 'tip', items, settings.kind);
      html += selectHtml('Modo do bico', 'pipingMode', ['Pontual', 'Contínuo'], settings.pipingMode);
      html += `<div class="row"><div><label for="color">Cor</label><input id="color" type="color" value="${settings.color}"></div><div><label for="size">Tamanho</label><input id="size" type="range" min="0.04" max="0.24" step="0.01" value="${settings.size}"></div></div>`;
      html += `<label for="pressure">Pressão do saco (${Math.round((settings.pressure ?? 0.9) * 100)}%)</label><input id="pressure" type="range" min="0.4" max="1.4" step="0.05" value="${settings.pressure ?? 0.9}">`;
      html += `<div class="stack"><div class="row"><button id="centerDecor" ${disabled}>Centro</button><button id="ringDecor" class="primary" ${disabled}>Coroa (12)</button></div><div class="row"><button id="sprinkle" ${disabled}>Confeitos</button><button id="clearDecor" class="soft" ${state.decor.length || state.strokes?.length ? '' : 'disabled'}>Limpar</button></div></div>`;
    }

    if (tool === 'view') {
      html += selectHtml('Modo de jogo', 'gameMode', GAME_MODES, ctx.progression.mode);
      if (ctx.progression.mode === 'orders') {
        const ord = ctx.orders.currentOrder || ctx.orders.generateOrder();
        html += `<div class="pill-card"><strong>Pedido de ${ord.client}</strong>${ord.shape} · ${ord.minLayers}+ camadas de ${ord.mass} · Recheio ${ord.filling} · Cobertura ${ord.coat} (${ord.finish})<div class="row" style="margin-top:6px"><button id="evalOrder" class="primary">Entregar</button><button id="newOrder">Novo pedido</button></div></div>`;
      } else if (ctx.progression.mode === 'school') {
        const l = ctx.progression.schoolLessons[ctx.progression.schoolLesson];
        html += `<div class="pill-card"><strong>${l.title}</strong>${l.hint}<div style="margin-top:6px"><button id="nextLesson" class="primary wide">Próxima aula</button></div></div>`;
      } else if (ctx.progression.mode === 'therapeutic') {
        const t = ctx.progression.therapeuticTasks[ctx.progression.therapeuticTask];
        html += `<div class="pill-card"><strong>${t.title}</strong>${t.hint}<div style="margin-top:6px"><button id="nextTask" class="primary wide">Próxima atividade</button></div></div>`;
      }

      html += selectHtml('Catálogo da casa', 'preset', ['Escolher receita…', ...RECIPES.map((r) => r.name)], 'Escolher receita…');
      html += `<div class="grid2" style="margin-top:8px">
        <button id="saveProj" class="primary">Salvar projeto</button>
        <button id="openGallery">Galeria</button>
        <button id="exportJson">Exportar JSON</button>
        <button id="importJson">Importar JSON</button>
        <button id="photoPng">Foto PNG</button>
        <button id="compareVer">${ctx.hasCompare() ? 'Alternar versão' : 'Guardar versão'}</button>
        <button id="newEmpty">Começar vazio</button>
        <button id="audioPrefs">Mixer de áudio</button>
      </div>`;
    }

    const detailsOpen = $('settings')?.open || false;
    html += `<details id="settings" class="settings-toggle" ${detailsOpen ? 'open' : ''}><summary>Câmera, Luz e Qualidade</summary>
      ${selectHtml('Câmera', 'camPreset', ['Bancada', 'Macro', 'Superior', 'Forno', 'Batedeira', 'Preparo', 'Estúdio', 'Livre'], ctx.getCamPreset())}
      ${selectHtml('Iluminação', 'lightMode', Object.keys(LIGHTING_MODES), ctx.getLightMode())}
      ${selectHtml('Qualidade gráfica', 'quality', ['Auto', 'Cinema', 'Alto', 'Equilibrado', 'Leve'], ctx.quality.setting)}
      <div class="stack">
        <button id="spin" aria-pressed="${ctx.isSpinning()}">${ctx.isSpinning() ? 'Parar pedestal' : 'Girar pedestal'}</button>
        <button id="full" ${document.fullscreenEnabled ? '' : 'disabled'}>Tela cheia</button>
        <button id="diagBtn">Autodiagnóstico</button>
      </div>
    </details>`;

    const panel = $('panel');
    const prevScroll = panel.dataset.tool === tool ? panel.scrollTop : 0;
    panel.innerHTML = html;
    panel.dataset.tool = tool;
    panel.scrollTop = prevScroll;

    bindHandlers(tool);
    if (focused && $(focused)) $(focused).focus({ preventScroll: true });
  }

  function bindHandlers(tool) {
    const bind = (id, fn) => {
      if ($(id)) $(id).onclick = fn;
    };
    const onChange = (id, fn) => {
      if ($(id)) $(id).onchange = (e) => fn(e.target.value);
    };

    bind('closePanel', () => ctx.togglePanel(false));

    // Prep
    bind('prepEgg', () => ctx.prepAction('egg'));
    bind('prepSep', () => ctx.prepAction('sep'));
    bind('prepFlour', () => ctx.prepAction('flour'));
    bind('prepSugar', () => ctx.prepAction('sugar'));
    bind('prepMilk', () => ctx.prepAction('milk'));
    bind('prepButter', () => ctx.prepAction('butter'));
    bind('prepYeast', () => ctx.prepAction('yeast'));
    bind('prepChoc', () => ctx.prepAction('chocolate'));
    bind('prepFruit', () => ctx.prepAction('strawberry'));
    bind('prepClear', () => ctx.prepAction('clear'));

    // Mixer
    if ($('mixerSpeed')) {
      $('mixerSpeed').oninput = (e) => ctx.setMixerSpeed(Number(e.target.value));
    }
    bind('mixerToggle', () => ctx.toggleMixer());
    bind('manualWhisk', () => ctx.manualWhisk());
    bind('mixerReset', () => ctx.resetMixer());

    // Oven
    onChange('ovenMass', (v) => (ctx.getSettings().mass = v));
    if ($('ovenTemp')) {
      $('ovenTemp').oninput = (e) => (ctx.thermal.state.targetTemp = Number(e.target.value));
    }
    bind('ovenDoor', () => ctx.ovenAction('door'));
    bind('ovenPan', () => ctx.ovenAction('pan'));
    bind('ovenPower', () => ctx.ovenAction('power'));
    bind('ovenSpeed', () => ctx.ovenAction('speed'));
    bind('ovenToStand', () => ctx.ovenAction('transfer'));

    // Layers
    onChange('cakeShape', (v) => ctx.setShape(v));
    onChange('mass', (v) => (ctx.getSettings().mass = v));
    bind('addLayer', () => ctx.addLayer());
    bind('removeLayer', () => ctx.removeLayer());
    bind('centerLayers', () => ctx.centerLayers());
    bind('pressLayers', () => ctx.pressLayers());

    // Filling
    onChange('filling', (v) => (ctx.getSettings().filling = v));
    bind('fillApply', () => ctx.applyFilling(ctx.getSettings().filling));
    bind('fillRemove', () => ctx.applyFilling(null));

    // Coat
    onChange('coat', (v) => (ctx.getSettings().coat = v));
    onChange('finish', (v) => ctx.setFinish(v));
    onChange('spatulaMode', (v) => (ctx.getSettings().spatulaMode = v));
    bind('coatApply', () => ctx.applyCoat(ctx.getSettings().coat));
    bind('coatRemove', () => ctx.applyCoat(null));

    // Cut
    bind('cutLevel', () => ctx.cutAction('level'));
    bind('cutSplit', () => ctx.cutAction('split'));
    bind('cutSlice', () => ctx.cutAction('slice'));
    bind('cutReset', () => ctx.cutAction('reset'));

    // Decor
    onChange('decorCat', (v) => {
      const s = ctx.getSettings();
      s.decorCat = v;
      const first = DECOR_CATEGORIES[v]?.[0];
      if (first) {
        s.kind = first;
        if (DECOR_DEFAULTS[first]) {
          s.color = DECOR_DEFAULTS[first].color;
          s.size = DECOR_DEFAULTS[first].size;
        }
      }
      render();
    });
    onChange('tip', (v) => {
      const s = ctx.getSettings();
      s.kind = v;
      if (DECOR_DEFAULTS[v]) {
        s.color = DECOR_DEFAULTS[v].color;
        s.size = DECOR_DEFAULTS[v].size;
        render();
      }
    });
    onChange('pipingMode', (v) => (ctx.getSettings().pipingMode = v));
    onChange('color', (v) => (ctx.getSettings().color = v));
    if ($('size')) $('size').oninput = (e) => (ctx.getSettings().size = Number(e.target.value));
    if ($('pressure')) $('pressure').oninput = (e) => (ctx.getSettings().pressure = Number(e.target.value));
    bind('centerDecor', () => ctx.applyPattern([{ x: 0, z: 0, u: 1, side: false }], 'Elemento aplicado no centro.'));
    bind('ringDecor', () => ctx.applyCrown());
    bind('sprinkle', () => ctx.sprinkleBurst());
    bind('clearDecor', () => ctx.clearDecor());

    // View & Modes
    onChange('gameMode', (v) => ctx.setGameMode(v));
    bind('evalOrder', () => ctx.evalOrder());
    bind('newOrder', () => ctx.newOrder());
    bind('nextLesson', () => ctx.nextLesson());
    bind('nextTask', () => ctx.nextTask());
    onChange('preset', (v) => {
      const idx = RECIPES.findIndex((r) => r.name === v);
      if (idx >= 0) ctx.loadPreset(idx);
    });
    bind('saveProj', () => ctx.saveProject());
    bind('openGallery', () => ctx.openGallery());
    bind('exportJson', () => ctx.exportJSON());
    bind('importJson', () => $('file').click());
    bind('photoPng', () => ctx.capturePNG());
    bind('compareVer', () => ctx.toggleCompare());
    bind('newEmpty', () => ctx.newEmpty());
    bind('audioPrefs', () => $('audioDialog').showModal());

    // Settings
    onChange('camPreset', (v) => ctx.setCamPreset(v));
    onChange('lightMode', (v) => ctx.setLightMode(v));
    onChange('quality', (v) => ctx.setQuality(v));
    bind('spin', () => ctx.toggleSpin());
    bind('full', () => ctx.toggleFullscreen());
    bind('diagBtn', () => ctx.runDiag());
  }

  return { render };
}
