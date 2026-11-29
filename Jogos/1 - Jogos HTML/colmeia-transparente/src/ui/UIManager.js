/**
 * UIManager.js — Contemporary Natural History Museum UI.
 * Desktop sidebars + Mobile bottom nav & bottom sheets, Colony Health HUD,
 * 10 navigation tabs, Canvas time-series charts, A/B Experiment Lab,
 * Interactive Encyclopedia, Virtual Microscope, Honey Extraction, and 2D fallback.
 */
import {
  PLANT_SPECIES, ROLES, CELL_STATES, WEATHER_TYPES,
  GRAPHIC_PROFILES, SCIENTIFIC_SIMPLIFICATIONS, SIM_CONFIG,
} from '../core/Config.js';
import { GARDEN_PLOTS } from '../sim/Plots.js';
import { CAMERA_MODES } from '../render/CameraController.js';
import { GAME_MODES } from '../sim/MissionSystem.js';
import { ENCYCLOPEDIA_ENTRIES, MICROSCOPE_SPECIMENS } from './EncyclopediaData.js';

const $ = (id) => document.getElementById(id);

export class UIManager {
  constructor({ core, sim, save, missions, perf, bus, getScene, getAudio }) {
    this.core = core;
    this.sim = sim;
    this.save = save;
    this.missions = missions;
    this.perf = perf;
    this.bus = bus;
    this.getScene = getScene;
    this.getAudio = getAudio;

    this.activeTab = 'explore';
    this.activeTool = '';
    this.selectedPlantType = 0;
    this.selectedBeeId = null;
    this.selectedCell = null;
    this.combViewMode = 'natural';
    this.abResult = null;
    this.hiddenUI = false;
    this.sensoryCalm = false;
    this._toastTimer = null;

    this._bindTopBar();
    this._bindNav();
    this._bindModals();
    this._bindKeyboard();

    this.bus.on('toast', (msg) => this.showToast(msg));
    this.bus.on('mission:completed', ({ task }) => this.showToast(`Missão cumprida: ${task} ✓`));
    this.bus.on('bee:emerged', ({ id }) => {
      this.core.state.journal.unshift({ time: this.core.state.time, text: `Nova abelha emergiu: Apis-${id}` });
      if (this.core.state.journal.length > 50) this.core.state.journal.pop();
    });
    this.bus.on('webgl:lost', () => {
      $('fallback').hidden = false;
      $('fallbackLabel').textContent = 'Contexto WebGL perdido · Modo esquemático 2D ativo.';
    });
    this.bus.on('webgl:restored', () => {
      $('fallback').hidden = true;
    });
  }

  _bindTopBar() {
    $('pauseBtn').onclick = () => {
      this.core.setPaused(!this.core.paused);
      this.renderHealth();
    };
    $('soundBtn').onclick = () => {
      const a = this.getAudio();
      if (!a) return;
      a.setEnabled(!a.enabled);
      $('soundBtn').textContent = a.enabled ? 'Som: on' : 'Som: off';
      $('soundBtn').setAttribute('aria-pressed', a.enabled);
      if (a.enabled) a.playTone(520, 0.12);
    };
    $('speedSelect').onchange = (e) => this.core.setSpeed(e.target.value);
    $('helpBtn').onclick = () => { $('helpModal').hidden = false; };
    $('closeHelpBtn').onclick = () => { $('helpModal').hidden = true; };
    $('hideUiBtn').onclick = () => this.toggleHideUI();
  }

  _bindNav() {
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => {
        const tab = btn.dataset.nav;
        this.activeTab = this.activeTab === tab && $('drawer').dataset.open === '1' ? 'explore' : tab;
        const open = this.activeTab !== 'explore';
        $('drawer').hidden = !open;
        $('drawer').dataset.open = open ? '1' : '0';
        document.querySelectorAll('[data-nav]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.nav === this.activeTab));
        this.renderDrawer();
      };
    });
  }

  _bindModals() {
    $('closeMicroscopeBtn').onclick = () => { $('microscopeModal').hidden = true; };
    $('microscopeSpecimens').onchange = () => this._drawMicroscope();
  }

  _bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') {
        if (!$('helpModal').hidden) $('helpModal').hidden = true;
        else if (!$('microscopeModal').hidden) $('microscopeModal').hidden = true;
        else if ($('drawer').dataset.open === '1') {
          $('drawer').hidden = true;
          $('drawer').dataset.open = '0';
          this.activeTab = 'explore';
        } else {
          this.core.setPaused(!this.core.paused);
          this.renderHealth();
        }
      } else if (e.key.toLowerCase() === 'h') {
        this.toggleHideUI();
      }
    });
  }

  toggleHideUI() {
    this.hiddenUI = !this.hiddenUI;
    $('healthPanel').hidden = this.hiddenUI;
    $('navDock').hidden = this.hiddenUI;
    if (this.hiddenUI) $('drawer').hidden = true;
    $('hideUiBtn').textContent = this.hiddenUI ? 'Mostrar UI' : 'Ocultar (H)';
  }

  showToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  handleSceneInteract(data) {
    if (!data) return;
    const s = this.core.state;
    const sc = this.getScene();
    const audio = this.getAudio();

    if (data.kind === 'bee') {
      this.selectedBeeId = data.id;
      const b = s.agents.find((a) => a.id === data.id);
      if (b) {
        this.showToast(`${b.name} (${ROLES[b.role]?.label || b.role}) — ${b.phase}`);
        if (b.phase === 'waggle_dance') {
          this.unlockDiscovery('waggle_dance');
        }
      }
      this.activeTab = 'colony';
      $('drawer').hidden = false;
      $('drawer').dataset.open = '1';
      this.renderDrawer();
    } else if (data.kind === 'cell') {
      this.selectedCell = { frameId: data.frameId, index: data.index };
      if (sc) sc.honeycomb.selectedCell = this.selectedCell;
      const cell = s.frames[data.frameId]?.cells[data.index];
      if (cell) {
        this.showToast(`Célula ${cell.id}: ${CELL_STATES[cell.state]?.label || cell.state}`);
        if (cell.state === 'capped_honey') this.unlockDiscovery('honey_process');
      }
      this.activeTab = 'colony';
      $('drawer').hidden = false;
      $('drawer').dataset.open = '1';
      this.renderDrawer();
    } else if (data.kind === 'frame') {
      if (this.activeTool === 'frame') this.toggleFrame(data.id);
    } else if (data.kind === 'plant') {
      if (this.activeTool === 'water') {
        this.waterFlower(data.id);
      } else {
        this.plantAtPlot(data.id, this.selectedPlantType);
      }
      audio?.playTone(460, 0.12);
    } else if (data.kind === 'lab') {
      if (data.action === 'microscope') {
        this.openMicroscope();
      } else if (data.action === 'journal') {
        this.activeTab = 'journal';
        $('drawer').hidden = false;
        $('drawer').dataset.open = '1';
        this.renderDrawer();
      }
    }
  }

  unlockDiscovery(id) {
    const s = this.core.state;
    if (!s.discoveries.includes(id)) {
      s.discoveries.push(id);
      const entry = ENCYCLOPEDIA_ENTRIES.find((e) => e.id === id);
      if (entry) {
        s.journal.unshift({ time: s.time, text: `Descoberta desbloqueada: ${entry.title}` });
        this.showToast(`Nova descoberta: ${entry.title}`);
        this.getAudio()?.playChime();
      }
    }
  }

  toggleFrame(id) {
    const f = this.core.state.frames[id];
    if (!f) return;
    if (f.active && !confirm(`Retirar o quadro ${id + 1}?`)) return;
    this.core.mutateState((s) => {
      s.frames[id].active = !s.frames[id].active;
    }, f.active ? `Quadro ${id + 1} retirado.` : `Quadro ${id + 1} encaixado.`);
    this.unlockDiscovery('comb_hex');
  }

  plantAtPlot(plotId, speciesId) {
    this.core.mutateState((s) => {
      const existing = s.flowers.find((f) => f.id === plotId);
      if (existing) {
        existing.type = speciesId;
        existing.nectar = 4.0;
        existing.pollen = 3.5;
        existing.stage = 'bloom';
        existing.growth = 1.0;
      } else {
        s.flowers.push({
          id: plotId, type: speciesId, nectar: 3.5, pollen: 3.0, hydration: 0.85, stage: 'germination', growth: 0.25, pollinatedCount: 0,
        });
      }
    }, `${PLANT_SPECIES[speciesId].name} plantada no canteiro ${plotId + 1}.`);
    this.unlockDiscovery('botany');
  }

  waterFlower(plotId) {
    this.core.mutateState((s) => {
      const fl = s.flowers.find((f) => f.id === plotId);
      if (fl) fl.hydration = 1.0;
    }, 'Canteiro regado (hidratação 100%).');
  }

  harvestHoney() {
    const s = this.core.state;
    let ripeCells = [];
    for (const f of s.frames) {
      if (!f.active) continue;
      for (const c of f.cells) if (c.state === 'capped_honey') ripeCells.push(c);
    }
    if (ripeCells.length < 6) {
      return this.showToast('São necessárias ao menos 6 células de mel operculado para colher um pote.');
    }
    this.core.mutateState((st) => {
      let harvested = 0;
      for (const f of st.frames) {
        if (!f.active) continue;
        for (const c of f.cells) {
          if (c.state === 'capped_honey' && harvested < 8) {
            harvested += c.fill;
            c.state = 'empty';
            c.fill = 0;
            c.history.push('Mel extraído para pote');
          }
        }
      }
      st.jars = (st.jars || 0) + 1;
      st.ledger.honeyHarvested += harvested;
      st.journal.unshift({ time: st.time, text: `Colheita de pote de mel #${st.jars} (${harvested.toFixed(1)} u.).` });
    }, 'Pote de mel colhido e envazado! 🍯');

    const sc = this.getScene();
    sc?.lab?.triggerPour();
    sc?.particles?.triggerBurst(-1.8, 1.4, 0.5, 0xf6b932);
    this.getAudio()?.playChime();
    this.unlockDiscovery('honey_process');
  }

  openMicroscope(specId = 'pollen') {
    $('microscopeModal').hidden = false;
    $('microscopeSpecimens').value = specId;
    this._drawMicroscope();
    this.unlockDiscovery('pollen');
  }

  _drawMicroscope() {
    const id = $('microscopeSpecimens').value;
    const spec = MICROSCOPE_SPECIMENS.find((x) => x.id === id) || MICROSCOPE_SPECIMENS[0];
    $('microscopeTitle').textContent = `${spec.label} (${spec.mag})`;
    $('microscopeDesc').textContent = spec.desc;

    const c = $('microscopeCanvas');
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    ctx.fillStyle = '#181a14';
    ctx.fillRect(0, 0, w, h);

    // Circular optical field
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 115, 0, Math.PI * 2);
    ctx.clip();
    const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 115);
    grad.addColorStop(0, '#f7f1d5');
    grad.addColorStop(1, '#c8be96');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (id === 'pollen') {
      for (let i = 0; i < 9; i++) {
        const x = 95 + (i % 3) * 65 + Math.sin(i * 2) * 12;
        const y = 75 + Math.floor(i / 3) * 58;
        ctx.fillStyle = '#e69f22';
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#9c5c0c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    } else if (id === 'eye') {
      ctx.strokeStyle = '#2d1e14';
      ctx.fillStyle = '#5c412c';
      for (let y = 30; y < h; y += 18) {
        for (let x = 30 + ((y / 18) % 2) * 9; x < w; x += 18) {
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const px = x + Math.cos(a) * 8, py = y + Math.sin(a) * 8;
            k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (id === 'wing') {
      ctx.fillStyle = 'rgba(230,242,255,0.65)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(40, 180); ctx.quadraticCurveTo(150, 80, 270, 120); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, 200); ctx.quadraticCurveTo(160, 140, 260, 190); ctx.stroke();
    } else if (id === 'egg' || id === 'larva') {
      ctx.fillStyle = '#fff9e6';
      ctx.strokeStyle = '#c4a66a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (id === 'egg') ctx.ellipse(w / 2, h / 2, 16, 48, 0.2, 0, Math.PI * 2);
      else ctx.arc(w / 2, h / 2, 46, 0.3, Math.PI * 1.75);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  tickUpdate(mInfo) {
    this.renderHealth(mInfo);
    if (!$('fallback').hidden) this.render2DFallback();
    if (this.activeTab === 'lab' && $('drawer').dataset.open === '1') {
      this._drawLabCharts();
    }
  }

  renderAll() {
    this.renderHealth();
    this.renderDrawer();
    this.render2DFallback();
  }

  renderHealth(mInfo) {
    const s = this.core.state;
    if (!s) return;
    const m = this.sim.getMetrics(s);

    const hh = Math.floor(s.dayTime);
    const mm = Math.floor((s.dayTime - hh) * 60);
    const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const wLabel = WEATHER_TYPES[s.weather]?.label || s.weather;

    $('hudDay').textContent = `Dia ${s.dayCount} · ${timeStr} · ${wLabel}`;
    $('hudPop').textContent = `${s.agents.length} (${m.flyingBees} voo)`;
    $('hudHoney').textContent = `${m.cappedHoney.toFixed(1)} / ${m.capacity}`;
    $('hudRipening').textContent = `${m.ripeningHoney.toFixed(1)} u.`;
    $('hudPollen').textContent = `${m.pollen.toFixed(1)} u.`;
    $('hudBrood').textContent = `${m.broodCount} cél.`;
    $('hudTemp').textContent = `${s.hiveTemp.toFixed(1)} °C · ${s.hiveHumidity.toFixed(0)}%`;
    $('hudDiv').textContent = `${m.flowerDiversity} esp. (${s.flowers.length} fl.)`;
    $('hudJars').textContent = s.jars ? `🍯 ×${s.jars}` : '—';
    $('hudBar').style.width = `${m.capacity ? Math.min(100, (m.totalHoney / m.capacity) * 100) : 0}%`;

    $('pauseBtn').textContent = this.core.paused ? '▷ Continuar' : 'Ⅱ Pausar';
    $('pauseBtn').setAttribute('aria-pressed', this.core.paused);

    if (mInfo?.activeChapter) {
      $('hudMission').textContent = `${mInfo.activeChapter.title}: ${mInfo.activeChapter.tasks.filter(t => t.done).length}/${mInfo.activeChapter.tasks.length}`;
    } else {
      $('hudMission').textContent = 'Modo contemplativo livre';
    }
  }

  render2DFallback() {
    const s = this.core.state;
    if (!s) return;
    const html = s.frames.filter((f) => f.active).map((f) =>
      `<div class="comb2d">${f.cells.map((c) => `<span class="hex2d" style="background:${CELL_STATES[c.state]?.color || '#d9bc7a'}" title="${CELL_STATES[c.state]?.label}"></span>`).join('')}</div>`
    ).join('') + `<div class="flowers2d">${s.flowers.map((fl) => `<span title="${PLANT_SPECIES[fl.type]?.name}">✿</span>`).join('')}</div>`;
    $('diagram2d').innerHTML = html;
  }

  renderDrawer() {
    const d = $('drawer');
    if (d.dataset.open !== '1') return;
    const s = this.core.state;
    const sc = this.getScene();
    let html = '';

    if (this.activeTab === 'colony') {
      const counts = {};
      for (const a of s.agents) counts[a.role] = (counts[a.role] || 0) + 1;
      const selBee = s.agents.find((a) => a.id === this.selectedBeeId) || s.agents[0];
      const selCell = this.selectedCell ? s.frames[this.selectedCell.frameId]?.cells[this.selectedCell.index] : null;

      html = `
        <small>Biologia & Favos</small><h2>Colônia Apis mellifera</h2>
        <div class="chips">${Object.entries(counts).map(([r, n]) => `<span class="chip">${ROLES[r]?.label || r}: <b>${n}</b></span>`).join('')}</div>
        <label>Visualização dos favos
          <select id="combViewSel">
            <option value="natural" ${this.combViewMode==='natural'?'selected':''}>Natural (Cera e Mel)</option>
            <option value="categories" ${this.combViewMode==='categories'?'selected':''}>Categorias de Células</option>
            <option value="xray" ${this.combViewMode==='xray'?'selected':''}>Raio-X Ilustrativo</option>
            <option value="thermal" ${this.combViewMode==='thermal'?'selected':''}>Mapa Térmico</option>
            <option value="occupancy" ${this.combViewMode==='occupancy'?'selected':''}>Mapa de Ocupação</option>
          </select>
        </label>
        <div class="row">
          <button id="inspectHiveBtn">${sc?.apiary?.inspectionOpen ? 'Fechar Tampa' : 'Abrir Inspeção'}</button>
          <button id="harvestBtn" class="primary">🍯 Colher Pote</button>
        </div>
        <label>Vista Explodida <input id="explodeRange" type="range" min="0" max="1" step="0.05" value="${sc?.apiary?.exploded || 0}"></label>
        ${selBee ? `<div class="card"><b>${selBee.name}</b> · ${ROLES[selBee.role]?.label}<br>Estado: <code>${selBee.phase}</code> · Idade: ${selBee.age.toFixed(1)}d<br>Néctar: ${selBee.nectarCargo.toFixed(2)} · Pólen: ${selBee.pollenCargo.toFixed(2)}<br><button id="followSelBeeBtn" style="margin-top:6px">Seguir esta abelha</button></div>` : ''}
        ${selCell ? `<div class="card"><b>Célula ${selCell.id}</b> · ${CELL_STATES[selCell.state]?.label}<br>Preench.: ${(selCell.fill*100).toFixed(0)}% · Umidade: ${(selCell.moisture*100).toFixed(0)}% · Temp: ${selCell.temp.toFixed(1)}°C</div>` : ''}
      `;
    } else if (this.activeTab === 'garden') {
      html = `
        <small>Botânica & Polinização</small><h2>Jardim (${s.flowers.length}/${GARDEN_PLOTS.length})</h2>
        <div class="species-grid">
          ${PLANT_SPECIES.map((sp) => `<button class="sp-btn" data-sp="${sp.id}" aria-pressed="${this.selectedPlantType === sp.id}">${sp.name}</button>`).join('')}
        </div>
        <div class="row">
          <button id="plantNextBtn" class="primary">Plantar no próximo</button>
          <button id="waterAllBtn">💧 Regar todas</button>
        </div>
        <p class="hint">Clique em qualquer canteiro no cenário 3D para plantar ou substituir pela espécie selecionada.</p>
      `;
    } else if (this.activeTab === 'build') {
      html = `
        <small>Apiário & Clima</small><h2>Construção & Ambiente</h2>
        <div class="row">${s.frames.map((f) => `<button data-frame="${f.id}">${f.active ? 'Retirar' : 'Inserir'} Quadro ${f.id + 1}</button>`).join('')}</div>
        <label>Condição Climática
          <select id="weatherSel">${Object.entries(WEATHER_TYPES).map(([k, v]) => `<option value="${k}" ${s.weather === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        </label>
        <label>Hora do dia (${Math.floor(s.dayTime)}h)
          <input id="dayTimeRange" type="range" min="0" max="23.9" step="0.2" value="${s.dayTime}">
        </label>
        <div class="row">
          <button id="toggleRoutesBtn">${sc?.bees?.showRoutes ? 'Ocultar Rotas' : 'Mostrar Rotas'}</button>
          <button id="openScopeBtn">🔬 Microscópio</button>
        </div>
      `;
    } else if (this.activeTab === 'lab') {
      const l = s.ledger;
      html = `
        <small>Experimentação Científica</small><h2>Laboratório</h2>
        <canvas id="labChart" width="290" height="120" style="width:100%;border-radius:8px;background:#f5eed7"></canvas>
        <div class="card" style="font-size:11px">
          <b>Balanço de Massa (Néctar → Mel):</b><br>
          Coletado: ${l.nectarCollected.toFixed(1)} | Evaporado: ${l.moistureEvaporated.toFixed(1)} | Produzido: ${l.honeyProduced.toFixed(1)}<br>
          Consumido: ${l.honeyConsumed.toFixed(1)} | Colhido: ${l.honeyHarvested.toFixed(1)} | Descartado: ${l.discarded.toFixed(2)}
        </div>
        <label>População de Abelhas (${s.agents.length})
          <input id="labBeeCount" type="range" min="8" max="50" step="2" value="${s.agents.length}">
        </label>
        <div class="row">
          <button id="runABBtn" class="primary">Comparar Cenário A vs B</button>
          <button id="exportCsvBtn">CSV ↓</button>
        </div>
        ${this.abResult ? `<div class="card" style="font-size:11px"><b>Resultado A/B (60s sim):</b><br>Cenário A (Atual): ${this.abResult.a.visits} visitas, ${this.abResult.a.metrics.totalHoney.toFixed(1)} mel<br>Cenário B (+30% vento/calor): ${this.abResult.b.visits} visitas, ${this.abResult.b.metrics.totalHoney.toFixed(1)} mel</div>` : ''}
        <details><summary>Limites científicos da simulação</summary><ul style="font-size:11px;padding-left:16px">${SCIENTIFIC_SIMPLIFICATIONS.map(x => `<li>${x}</li>`).join('')}</ul></details>
      `;
    } else if (this.activeTab === 'missions') {
      const mInfo = this.missions.evaluate(s);
      html = `
        <small>Jogabilidade</small><h2>Campanha & Modos</h2>
        <label>Modo de Experiência
          <select id="modeSel">${Object.entries(GAME_MODES).map(([k, v]) => `<option value="${k}" ${s.mode === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        </label>
        <p class="hint">${GAME_MODES[s.mode]?.desc || ''}</p>
        ${mInfo.progress.map((ch) => `
          <div class="card"><b>${ch.title}</b> ${ch.allDone ? '✓' : ''}
            <ul style="margin:4px 0;padding-left:16px;font-size:12px">
              ${ch.tasks.map((t) => `<li style="color:${t.done ? '#456a28' : '#554d38'}">${t.done ? '✓' : '○'} ${t.text}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      `;
    } else if (this.activeTab === 'encyclopedia') {
      html = `
        <small>Acervo Científico</small><h2>Enciclopédia (${s.discoveries.length}/${ENCYCLOPEDIA_ENTRIES.length})</h2>
        ${ENCYCLOPEDIA_ENTRIES.map((e) => {
          const unlocked = s.discoveries.includes(e.id);
          return `<div class="card"><b>${unlocked ? e.title : '🔒 ' + e.cat}</b><br><span style="font-size:12px">${unlocked ? e.summary : 'Explore o cenário para desbloquear esta descoberta.'}</span></div>`;
        }).join('')}
      `;
    } else if (this.activeTab === 'journal') {
      html = `
        <small>Registros</small><h2>Diário de Campo</h2>
        ${s.journal.slice(0, 20).map((j) => `<div class="card" style="font-size:12px"><b>[${j.time.toFixed(0)}s]</b> ${j.text}</div>`).join('')}
      `;
    } else if (this.activeTab === 'cameras') {
      const curMode = sc?.camCtrl?.mode || 'free';
      html = `
        <small>Escalas de Observação</small><h2>Câmeras</h2>
        <div class="species-grid">
          ${Object.entries(CAMERA_MODES).map(([k, v]) => `<button data-cam="${k}" aria-pressed="${curMode === k}">${v.label}</button>`).join('')}
        </div>
      `;
    } else if (this.activeTab === 'settings') {
      const audio = this.getAudio();
      const diag = this.perf.getDiagnostics(sc?.renderer, s, sc?.particles?.getCount());
      html = `
        <small>Sistema & Acessibilidade</small><h2>Configurações</h2>
        <label>Perfil Gráfico
          <select id="qualitySel">${Object.keys(GRAPHIC_PROFILES).map((k) => `<option ${this.perf.profile === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
        </label>
        <div class="row">
          <button id="undoBtn" ${this.save.canUndo() ? '' : 'disabled'}>Desfazer</button>
          <button id="redoBtn" ${this.save.canRedo() ? '' : 'disabled'}>Refazer</button>
        </div>
        <div class="row">
          <button id="saveLocalBtn">Salvar Local</button>
          <button id="loadLocalBtn">Reabrir</button>
          <button id="exportJsonBtn">JSON ↓</button>
          <button id="importJsonBtn">JSON ↑</button>
        </div>
        <div class="row">
          <button data-preset="demo">Demo</button>
          <button data-preset="meadow">Prado Rico</button>
          <button data-preset="scarce">Escassez</button>
        </div>
        ${audio ? `
          <label>Volume Geral <input data-vol="master" type="range" min="0" max="1" step="0.05" value="${audio.volumes.master}"></label>
          <label>Volume Insetos <input data-vol="insects" type="range" min="0" max="1" step="0.05" value="${audio.volumes.insects}"></label>
          <label>Volume Ambiente <input data-vol="ambient" type="range" min="0" max="1" step="0.05" value="${audio.volumes.ambient}"></label>
        ` : ''}
        <div class="row">
          <button id="calmModeBtn" aria-pressed="${this.sensoryCalm}">Modo Sensorial Calmo</button>
          <button id="fullscreenBtn">Tela Cheia</button>
        </div>
        <div class="card" style="font-size:11px">
          <b>Diagnóstico WebGL:</b> ${diag.fps} FPS (${diag.frameTimeMs} ms) · Draw calls: ${diag.drawCalls} · Triângulos: ${diag.triangles} · Memória JS: ${diag.jsHeapMB} MB
        </div>
      `;
    }

    d.innerHTML = html;
    this._wireDrawerEvents();
    if (this.activeTab === 'lab') this._drawLabCharts();
  }

  _wireDrawerEvents() {
    const sc = this.getScene();
    const bind = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };

    if ($('combViewSel')) $('combViewSel').onchange = (e) => { this.combViewMode = e.target.value; sc?.honeycomb?.setViewMode(this.combViewMode); };
    bind('inspectHiveBtn', () => { sc?.apiary?.setInspectionOpen(!sc.apiary.inspectionOpen); this.renderDrawer(); });
    bind('harvestBtn', () => this.harvestHoney());
    if ($('explodeRange')) $('explodeRange').oninput = (e) => {
      const v = +e.target.value;
      sc?.apiary?.setExploded(v);
      sc?.honeycomb?.setExploded(v);
    };
    bind('followSelBeeBtn', () => { sc?.camCtrl?.setMode('follow', this.selectedBeeId || 1); });

    document.querySelectorAll('[data-sp]').forEach((b) => b.onclick = () => {
      this.selectedPlantType = +b.dataset.sp;
      this.activeTool = 'plant';
      sc?.setTool('plant');
      this.renderDrawer();
    });
    bind('plantNextBtn', () => {
      const nextPlot = GARDEN_PLOTS.find((p) => !this.core.state.flowers.some((f) => f.id === p.id));
      if (nextPlot) this.plantAtPlot(nextPlot.id, this.selectedPlantType);
      else this.showToast('Todos os 18 canteiros já estão ocupados.');
    });
    bind('waterAllBtn', () => {
      this.core.mutateState((s) => s.flowers.forEach((f) => { f.hydration = 1.0; }), 'Todas as flores regadas.');
    });

    document.querySelectorAll('[data-frame]').forEach((b) => b.onclick = () => this.toggleFrame(+b.dataset.frame));
    if ($('weatherSel')) $('weatherSel').onchange = (e) => {
      this.core.mutateState((s) => { s.weather = e.target.value; }, `Clima alterado para ${WEATHER_TYPES[e.target.value].label}.`);
      this.unlockDiscovery('climate');
    };
    if ($('dayTimeRange')) $('dayTimeRange').oninput = (e) => { this.core.state.dayTime = +e.target.value; };
    bind('toggleRoutesBtn', () => { if (sc?.bees) sc.bees.showRoutes = !sc.bees.showRoutes; this.renderDrawer(); });
    bind('openScopeBtn', () => this.openMicroscope());

    if ($('labBeeCount')) $('labBeeCount').onchange = (e) => {
      const target = +e.target.value;
      this.core.mutateState((s) => {
        while (s.agents.length < target) this.sim._spawnBeeFromCell(s, 0, 0, () => 0.5);
        if (s.agents.length > target) s.agents.length = target;
      }, `População ajustada para ${target} abelhas.`);
    };
    bind('runABBtn', () => {
      const a = this.sim.runExperiment(this.core.state, {}, 1200);
      const b = this.sim.runExperiment(this.core.state, { weather: 'windy', ambientTemp: 32 }, 1200);
      this.abResult = { a, b };
      this.renderDrawer();
    });
    bind('exportCsvBtn', () => {
      const csv = this.save.toCSV(this.core.state.telemetry);
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a'); a.href = url; a.download = 'colmeia-experimento.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    if ($('modeSel')) $('modeSel').onchange = (e) => { this.core.state.mode = e.target.value; this.renderDrawer(); this.renderHealth(); };
    document.querySelectorAll('[data-cam]').forEach((b) => b.onclick = () => { sc?.camCtrl?.setMode(b.dataset.cam, this.selectedBeeId); this.renderDrawer(); });

    if ($('qualitySel')) $('qualitySel').onchange = (e) => { this.perf.setProfile(e.target.value); sc?.applyQuality(); this.renderDrawer(); };
    bind('undoBtn', () => { const prev = this.save.undo(this.core.state); if (prev) this.core.replaceState(prev, 'Desfeito.'); });
    bind('redoBtn', () => { const next = this.save.redo(this.core.state); if (next) this.core.replaceState(next, 'Refeito.'); });
    bind('saveLocalBtn', () => { this.save.saveLocal('principal', this.core.state); this.showToast('Projeto salvo no navegador.'); });
    bind('loadLocalBtn', () => { try { this.core.replaceState(this.save.loadLocal('principal'), 'Projeto reaberto.'); } catch (err) { this.showToast(err.message); } });
    bind('exportJsonBtn', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(this.core.state, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'colmeia-ecossistema.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    bind('importJsonBtn', () => $('fileInput').click());
    document.querySelectorAll('[data-preset]').forEach((b) => b.onclick = () => {
      import('../sim/SimulationEngine.js').then(({ createInitialState }) => {
        this.core.replaceState(createInitialState(b.dataset.preset), `Preset "${b.dataset.preset}" carregado.`);
      });
    });
    document.querySelectorAll('[data-vol]').forEach((r) => r.oninput = (e) => this.getAudio()?.setVolume(r.dataset.vol, +e.target.value));
    bind('calmModeBtn', () => {
      this.sensoryCalm = !this.sensoryCalm;
      document.body.classList.toggle('calm-mode', this.sensoryCalm);
      this.renderDrawer();
    });
    bind('fullscreenBtn', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    });
  }

  _drawLabCharts() {
    const c = $('labChart');
    if (!c) return;
    const ctx = c.getContext('2d');
    const data = this.core.state.telemetry;
    ctx.clearRect(0, 0, c.width, c.height);
    if (data.length < 2) {
      ctx.fillStyle = '#6c654d';
      ctx.font = '11px system-ui';
      ctx.fillText('Coletando série temporal...', 12, 60);
      return;
    }
    const maxH = Math.max(10, ...data.map((d) => d.honeyReserve));
    ctx.strokeStyle = '#d48a1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = (i / (data.length - 1)) * (c.width - 16) + 8;
      const y = c.height - 10 - (d.honeyReserve / maxH) * (c.height - 24);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = '#4e7138';
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = (i / (data.length - 1)) * (c.width - 16) + 8;
      const y = c.height - 10 - (d.population / 60) * (c.height - 24);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}
