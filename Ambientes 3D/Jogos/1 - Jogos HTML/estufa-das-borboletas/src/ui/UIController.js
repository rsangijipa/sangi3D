/**
 * Controlador da interface botânica, 7 modos de experiência,
 * painel de microclima, câmera fotográfica, galeria, minimapa e acessibilidade.
 */

import {
  PLANT_SPECIES,
  BUTTERFLY_SPECIES,
  STAGE_NAMES,
  HABITAT_TYPES,
  EXPERIENCE_MODES,
  BED_COORDS
} from '../data/species.js';
import { WEATHER_STATES, phaseFromHour } from '../sim/WeatherSystem.js';
import { getHostSlots, computeCarryingCapacity } from '../sim/EcosystemSimulation.js';
import { getMetamorphosisProgress } from '../sim/LifeCycleSystem.js';
import { BEHAVIOR_STATES } from '../sim/ButterflyBehaviorSystem.js';
import { CAMERA_MODES } from '../render/CameraController.js';

const $ = (id) => document.getElementById(id);

export class UIController {
  constructor(app) {
    this.app = app;
    this.tool = '';
    this.slot = 0;
    this.chosenPlant = 'milk';
    this.chosenButterfly = 'monarch';
    this.mode = 'gardening';
    this.guide = -1;
    this.toastTimer = null;
    this.hiddenHUD = false;

    this.guideTexts = [
      '1/4 · Plante uma hospedeira (ex.: Asclépia ou Maracujá) em um canteiro.',
      '2/4 · Ajuste o habitat do canteiro para Abrigo ou Umidade.',
      '3/4 · Avance 3 dias e observe a transformação dos estágios.',
      '4/4 · Abra Estágios ou o Laboratório para inspecionar os indivíduos.'
    ];

    this.bindGlobalEvents();
  }

  notify(msg) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  selectSlot(i) {
    this.slot = i;
    this.app.rendererAdapter?.highlight(i);
    if (!this.tool) this.openTool('life');
    else this.render();
  }

  openTool(t) {
    this.tool = this.tool === t ? '' : t;
    if (this.tool === 'life' && this.guide === 3) {
      this.guide = -1;
      this.notify('Percurso concluído. Explore livremente!');
    }
    const vf = $('viewfinder');
    if (vf) vf.hidden = this.tool !== 'photo';
    const hint = $('hint');
    if (hint && !this.hiddenHUD) hint.style.display = this.tool === 'photo' ? 'none' : '';
    this.render();
  }

  setExperienceMode(modeId) {
    this.mode = modeId;
    if (modeId === 'contemplative') {
      this.tool = '';
      $('viewfinder').hidden = true;
    } else if (modeId === 'gardening') this.tool = 'plant';
    else if (modeId === 'researcher') this.app.labModal.open('microscope');
    else if (modeId === 'photographer') this.openTool('photo');
    else if (modeId === 'metamorphosis') this.tool = 'life';
    else if (modeId === 'balance') this.tool = 'habitat';
    else if (modeId === 'sandbox') this.tool = 'time';
    this.render();
  }

  toggleHUD() {
    this.hiddenHUD = !this.hiddenHUD;
    $('stats').hidden = this.hiddenHUD;
    $('dock').hidden = this.hiddenHUD;
    $('microclimate-pill').hidden = this.hiddenHUD;
    $('minimap-wrap').hidden = this.hiddenHUD;
    $('panel').style.display = this.hiddenHUD ? 'none' : '';
    $('hint').style.display = this.hiddenHUD ? 'none' : '';
  }

  renderMinimap() {
    const canvas = $('minimap');
    if (!canvas || this.hiddenHUD) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Contorno da estufa
    ctx.strokeStyle = 'rgba(230,201,138,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    const toX = (x) => w * 0.5 + x * 9.5;
    const toY = (z) => h * 0.5 + z * 9.5;

    // 12 canteiros
    const s = this.app.state;
    for (let i = 0; i < 12; i++) {
      const c = BED_COORDS[i];
      const p = s.plants[i];
      ctx.fillStyle = p ? '#4f8254' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(toX(c.x) - 5, toY(c.z) - 9, 10, 18);
      if (i === this.slot) {
        ctx.strokeStyle = '#e6c98a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(toX(c.x) - 6, toY(c.z) - 10, 12, 20);
      }
    }

    // Borboletas adultas em tempo real
    if (this.app.behaviorSystem) {
      for (const rt of this.app.behaviorSystem.agents.values()) {
        const sp = BUTTERFLY_SPECIES[rt.species];
        ctx.fillStyle = sp?.palette?.accent || '#f4b342';
        ctx.beginPath();
        ctx.arc(toX(rt.body.pos.x), toY(rt.body.pos.z), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  renderStats() {
    const s = this.app.state;
    $('day').textContent = s.day.toFixed(1).replace('.', ',');
    $('plantCount').textContent = s.plants.filter(Boolean).length;
    $('adultCount').textContent = s.agents.filter((a) => a.stage === 3).length;

    const pill = $('microclimate-pill');
    if (pill) {
      const hh = Math.floor(s.env.hour);
      const mm = Math.floor((s.env.hour - hh) * 60);
      const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const wLabel = WEATHER_STATES[s.env.weather]?.label || 'Céu limpo';
      pill.textContent = `${timeStr} · ${wLabel} · ${s.env.temperature.toFixed(1)}°C · ${Math.round(s.env.humidity * 100)}% UR`;
    }

    if (this.tool === 'photo' && this.app.rendererAdapter) {
      const vf = $('viewfinder');
      vf.classList.toggle('grid', this.app.photoSystem.showGrid);
      const subj = this.app.photoSystem.identifySubject(
        this.app.rendererAdapter.camera,
        s,
        this.app.behaviorSystem
      );
      $('vfSubject').textContent = `${subj.subject} · ${subj.detail}`;
      $('vfMeta').textContent = `${this.app.photoSystem.zoom.toFixed(1)}× · f/${this.app.photoSystem.aperture.toFixed(1)}`;
    }
  }

  render() {
    this.renderStats();
    this.renderMinimap();
    const s = this.app.state;
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === this.tool));

    const p = $('panel');
    p.hidden = !this.tool;
    if (!this.tool) return;

    const plant = s.plants[this.slot];
    const grid =
      '<div class="slots">' +
      s.plants
        .map(
          (q, i) =>
            `<button data-slot="${i}" class="${i === this.slot ? 'selected ' : ''}${q ? 'filled' : ''}" title="${q ? PLANT_SPECIES[q.type].name : 'Vazio'}">${i + 1} ${q ? '♧' : '·'}</button>`
        )
        .join('') +
      '</div>';

    let h = `<button class="close" id="closePanel" aria-label="Fechar painel">×</button>
      <div class="eyebrow">Caderno de campo · Modo ${EXPERIENCE_MODES.find((m) => m.id === this.mode)?.label || ''}</div>
      ${this.guide >= 0 ? `<div id="guide">${this.guideTexts[this.guide]} <button id="skip" class="mini">Pular</button></div>` : ''}`;

    if (this.tool === 'plant') {
      h += `<h2>Plantio & Solo</h2>
        <p>Cultive hospedeiras para lagartas e flores nectaríferas para adultas.</p>
        ${grid}
        <div class="sub">Canteiro ${this.slot + 1}: ${plant ? `${PLANT_SPECIES[plant.type].name} (${Math.round((plant.soilMoisture ?? 0.65) * 100)}% umidade)` : 'livre'}</div>
        <label for="species">Espécie vegetal</label>
        <select id="species">${Object.values(PLANT_SPECIES)
          .map((v) => `<option value="${v.id}" ${v.id === this.chosenPlant ? 'selected' : ''}>${v.name} · ${v.roles.join('/')}</option>`)
          .join('')}</select>
        <div class="row split">
          <button id="doPlant">Plantar</button>
          <button id="waterBed" ${!plant ? 'disabled' : ''}>Regar canteiro</button>
          <button id="remove" ${!plant ? 'disabled' : ''}>Remover</button>
        </div>`;
    } else if (this.tool === 'habitat') {
      const cap = computeCarryingCapacity(s);
      h += `<h2>Habitats & Equilíbrio</h2>
        <p>Capacidade atual da estufa: <strong>${s.agents.length}/${cap}</strong> indivíduos.</p>
        ${grid}
        <div class="sub">Canteiro ${this.slot + 1} · ${HABITAT_TYPES[s.habitats[this.slot]].name}</div>
        <div class="row split">${Object.entries(HABITAT_TYPES)
          .map(([k, v]) => `<button data-hab="${k}" class="${s.habitats[this.slot] === k ? 'active' : ''}">${v.name}</button>`)
          .join('')}</div>`;
    } else if (this.tool === 'life') {
      const hosts = getHostSlots(s);
      h += `<h2>Metamorfose & Espécies</h2>
        <p>Ciclo em 4 estágios (tempo acelerado da estufa; consulte o Laboratório para dados de campo).</p>
        ${STAGE_NAMES.map((v, i) => `<div class="stage"><span>${['◦', '≋', '⬭', '🦋'][i]} ${v}</span><strong>${s.agents.filter((a) => a.stage === i).length}</strong></div>`).join('')}
        <div class="split">
          <label>Canteiro ${this.slot + 1}</label>${grid}
          ${s.agents
            .filter((a) => a.home === this.slot)
            .map((a) => {
              const sp = BUTTERFLY_SPECIES[a.species];
              const prog = getMetamorphosisProgress(a);
              const rt = this.app.behaviorSystem?.agents.get(a.id);
              const behav = rt ? ` · ${BEHAVIOR_STATES[rt.state] || ''}` : '';
              return `<div class="stage"><span>#${a.id} ${sp.commonName} (${prog.stageName}${behav})</span><span>${a.age.toFixed(1)}/${prog.totalStageDays}d</span></div>`;
            })
            .join('') || '<p>Nenhum indivíduo associado a este canteiro.</p>'}
          <label for="bfSpecies">Introduzir espécie</label>
          <select id="bfSpecies">${Object.values(BUTTERFLY_SPECIES)
            .map((b) => `<option value="${b.id}" ${b.id === this.chosenButterfly ? 'selected' : ''}>${b.commonName} (${b.scientific})</option>`)
            .join('')}</select>
          <div class="row split">
            <button id="introduce" ${!hosts.length || s.agents.length >= 28 ? 'disabled' : ''}>Introduzir ovo</button>
            <button id="openLab">Laboratório</button>
          </div>
        </div>`;
    } else if (this.tool === 'time') {
      h += `<h2>Tempo & Microclima</h2>
        <div class="row">
          <button id="pause">${this.app.paused ? 'Retomar' : 'Pausar'}</button>
          <button id="advance">+ 3 dias</button>
        </div>
        <label for="speed">Velocidade · ${this.app.speed}×</label>
        <input id="speed" type="range" min="0.25" max="8" step="0.25" value="${this.app.speed}">
        <label for="hourSlider">Horário solar · ${Math.floor(s.env.hour)}h</label>
        <input id="hourSlider" type="range" min="0" max="23.5" step="0.5" value="${s.env.hour.toFixed(1)}">
        <label for="weatherSel">Clima</label>
        <select id="weatherSel">${Object.values(WEATHER_STATES)
          .map((w) => `<option value="${w.id}" ${w.id === s.env.weather ? 'selected' : ''}>${w.label}</option>`)
          .join('')}</select>
        <label for="ventSlider">Ventilação (venezianas) · ${Math.round(s.env.ventilation * 100)}%</label>
        <input id="ventSlider" type="range" min="0" max="1" step="0.05" value="${s.env.ventilation}">
        <div class="row split">
          <button id="toggleIrrig" class="${s.env.irrigationActive ? 'active' : ''}">Irrigação: ${s.env.irrigationActive ? 'ON' : 'OFF'}</button>
          <button id="toggleAutoW" class="${s.env.autoWeather ? 'active' : ''}">Clima Auto</button>
        </div>`;
    } else if (this.tool === 'photo') {
      const ps = this.app.photoSystem;
      h += `<h2>Fotografia & Álbum</h2>
        <p>Capture borboletas, metamorfose e flores diretamente do renderizador 3D.</p>
        <div class="row">
          <button id="shutter" class="active">📷 Fotografar</button>
          <button id="toggleGrid">${ps.showGrid ? 'Grade: ON' : 'Grade: OFF'}</button>
        </div>
        <label for="camZoom">Zoom óptico · ${ps.zoom.toFixed(1)}×</label>
        <input id="camZoom" type="range" min="1" max="3.5" step="0.1" value="${ps.zoom}">
        <label for="camExp">Exposição · ${ps.exposureBias >= 0 ? '+' : ''}${ps.exposureBias.toFixed(1)} EV</label>
        <input id="camExp" type="range" min="-0.8" max="0.8" step="0.1" value="${ps.exposureBias}">
        <div class="split">
          <strong>Álbum (${ps.photos.length})</strong>
          <div class="photo-grid">
            ${ps.photos
              .slice(0, 6)
              .map(
                (ph) => `
              <div class="photo-card">
                <img src="${ph.dataUrl}" alt="${ph.subject}">
                <div><strong>${ph.subject}</strong></div>
                <div>Dia ${ph.day} · ${ph.detail}</div>
                <div class="row" style="margin-top:4px">
                  <button class="mini" data-exp-png="${ph.id}">PNG</button>
                  <button class="mini" data-exp-jpg="${ph.id}">JPG</button>
                </div>
              </div>`
              )
              .join('') || '<p>Nenhuma foto capturada ainda.</p>'}
          </div>
        </div>`;
    } else if (this.tool === 'menu') {
      h += `<h2>Seu Jardim & Sistema</h2>
        <button id="tutorial">Iniciar percurso guiado</button>
        <label>Presets de jardim</label>
        <div class="row">
          <button data-preset="demo">Misto</button>
          <button data-preset="monarch">Asclépias</button>
          <button data-preset="tropical">Tropical</button>
          <button data-preset="empty">Vazio</button>
        </div>
        <div class="row split">
          <button id="undo" ${this.app.undo.length ? '' : 'disabled'}>Desfazer</button>
          <button id="redo" ${this.app.redo.length ? '' : 'disabled'}>Refazer</button>
        </div>
        <div class="row split">
          <button id="save">Salvar local</button>
          <button id="restore">Reabrir local</button>
          <button id="export">Exportar JSON</button>
          <button id="import">Importar JSON</button>
        </div>
        <div class="split">
          <button id="diagnose">Autodiagnóstico</button>
          <p id="metrics">${this.app.qualityManager?.getMetricsText() || 'Visualização alternativa'}</p>
          <p class="mini">Atalhos: WASD (1ª pessoa) · H (ocultar HUD) · Esc (fechar/pausar)</p>
        </div>`;
    }

    p.innerHTML = h;
  }

  bindGlobalEvents() {
    $('panel').addEventListener('click', async (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.slot !== undefined) return this.selectSlot(+d.slot);
      if (d.hab) return this.app.habitatAt(this.slot, d.hab);
      if (d.preset) return this.app.resetGarden(d.preset);
      if (d.expPng) {
        const ph = this.app.photoSystem.photos.find((x) => x.id === d.expPng);
        if (ph) this.app.photoSystem.exportPhoto(ph, 'png');
        return;
      }
      if (d.expJpg) {
        const ph = this.app.photoSystem.photos.find((x) => x.id === d.expJpg);
        if (ph) this.app.photoSystem.exportPhoto(ph, 'jpeg');
        return;
      }

      switch (b.id) {
        case 'closePanel':
          this.openTool('');
          break;
        case 'skip':
          this.guide = -1;
          this.render();
          break;
        case 'doPlant':
          this.app.plantAt(this.slot, this.chosenPlant);
          break;
        case 'waterBed':
          this.app.waterBed(this.slot);
          break;
        case 'remove':
          if (confirm('Remover a planta deste canteiro?')) this.app.removePlant(this.slot);
          break;
        case 'introduce':
          this.app.introduceEgg(this.slot, this.chosenButterfly);
          break;
        case 'openLab':
          this.app.labModal.open('microscope');
          break;
        case 'pause':
          this.app.paused = !this.app.paused;
          this.render();
          break;
        case 'advance':
          this.app.advanceDays(3);
          if (this.guide === 2) this.guide = 3;
          break;
        case 'toggleIrrig':
          this.app.state.env.irrigationActive = !this.app.state.env.irrigationActive;
          this.render();
          break;
        case 'toggleAutoW':
          this.app.state.env.autoWeather = !this.app.state.env.autoWeather;
          this.render();
          break;
        case 'shutter':
          await this.app.takePhoto();
          this.render();
          break;
        case 'toggleGrid':
          this.app.photoSystem.showGrid = !this.app.photoSystem.showGrid;
          this.render();
          break;
        case 'tutorial':
          this.guide = 0;
          this.tool = 'plant';
          this.slot = 3;
          this.app.rendererAdapter?.highlight(3);
          this.render();
          break;
        case 'undo':
          this.app.undoStep(false);
          break;
        case 'redo':
          this.app.undoStep(true);
          break;
        case 'save':
          this.notify(this.app.saveManager.saveLocal(this.app.state).message);
          break;
        case 'restore':
          this.app.restoreLocal();
          break;
        case 'export':
          this.app.saveManager.exportJSON(this.app.state);
          this.notify('Projeto JSON exportado');
          break;
        case 'import':
          $('file').click();
          break;
        case 'diagnose':
          this.notify(this.app.diagnose().message);
          break;
      }
    });

    $('panel').addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'species') this.chosenPlant = t.value;
      if (t.id === 'bfSpecies') this.chosenButterfly = t.value;
      if (t.id === 'weatherSel') {
        this.app.state.env.weather = t.value;
        this.app.state.env.autoWeather = false;
        this.render();
      }
    });

    $('panel').addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'speed') {
        this.app.speed = +t.value;
        const lbl = $('panel').querySelector('label[for="speed"]');
        if (lbl) lbl.textContent = `Velocidade · ${this.app.speed}×`;
      } else if (t.id === 'hourSlider') {
        this.app.state.env.hour = +t.value;
        const lbl = $('panel').querySelector('label[for="hourSlider"]');
        if (lbl) lbl.textContent = `Horário solar · ${Math.floor(this.app.state.env.hour)}h`;
      } else if (t.id === 'ventSlider') {
        this.app.state.env.ventilation = +t.value;
        const lbl = $('panel').querySelector('label[for="ventSlider"]');
        if (lbl) lbl.textContent = `Ventilação (venezianas) · ${Math.round(this.app.state.env.ventilation * 100)}%`;
      } else if (t.id === 'camZoom') {
        this.app.photoSystem.zoom = +t.value;
        this.app.rendererAdapter?.cameraController.setFov(45 / this.app.photoSystem.zoom);
        this.renderStats();
      } else if (t.id === 'camExp') {
        this.app.photoSystem.exposureBias = +t.value;
        if (this.app.rendererAdapter) {
          this.app.rendererAdapter.renderer.toneMappingExposure = 1.1 + this.app.photoSystem.exposureBias * 0.45;
        }
      }
    });

    $('dock').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.tool) {
        if (b.dataset.tool === 'lab') {
          this.app.labModal.open('microscope');
        } else {
          this.openTool(b.dataset.tool);
        }
      }
    });

    $('expMode').onchange = (e) => this.setExperienceMode(e.target.value);
    $('cameraMode').onchange = (e) => {
      this.app.rendererAdapter?.cameraController.setMode(e.target.value, this.slot);
    };
    $('quality').onchange = (e) => {
      this.app.qualityManager?.apply(e.target.value);
    };
    $('sound').onclick = () => {
      const muted = !this.app.audioSystem.muted;
      this.app.audioSystem.setMuted(muted);
      $('sound').textContent = 'Som: ' + (muted ? 'off' : 'on');
      $('sound').setAttribute('aria-pressed', String(!muted));
      this.app.audioSystem.playTone();
    };
    $('full').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        this.notify('Tela cheia não disponível');
      }
    };
    $('hide').onclick = () => this.toggleHUD();
    $('retry').onclick = () => location.reload();

    $('file').addEventListener('change', async (e) => {
      try {
        const f = e.target.files[0];
        if (!f) return;
        const imported = await this.app.saveManager.importJSON(f);
        this.app.checkpoint();
        this.app.setState(imported);
        this.notify('Jardim importado com sucesso');
      } catch (err) {
        this.notify(err.message);
      } finally {
        e.target.value = '';
      }
    });

    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName) && e.key !== 'Escape') return;
      if (e.key.toLowerCase() === 'h') this.toggleHUD();
      if (e.key === 'Escape') {
        if (!$('labModal').hidden) this.app.labModal.close();
        else if (this.tool) this.openTool('');
        else {
          this.app.paused = true;
          this.render();
          this.notify('Ciclo pausado');
        }
      }
    });
  }
}
