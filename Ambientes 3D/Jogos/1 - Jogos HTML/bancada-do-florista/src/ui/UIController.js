import {
  CATALOG,
  CHALLENGES,
  COMPOSITION_MODES,
  CONTAINERS,
  EXPERIENCE_MODES,
  LIGHT_PRESETS,
  PAPERS,
  PRESETS,
  RIBBONS,
} from '../data/catalog.js';
import { TOOLS } from '../tools/ToolSystem.js';
import { CAMERA_MODES } from '../core/CameraController.js';

// Controlador de interface do Botanical Design Studio.
// Mantém identidade Flor de Ipê, painéis recolhíveis no desktop, bottom sheet no mobile e acessibilidade.
export class UIController {
  constructor(sm) {
    this.sm = sm;
    this.activeTab = 'flowers';
    this.searchQuery = '';
    this.filterGroup = 'todos';
    this.filterStyle = 'todos';
    this.panelOpen = true;
    this.galleryCache = [];
    this.projectsCache = [];

    this.$ = (s) => document.querySelector(s);
    this._bindTopBar();
    this._bindDock();
    this._bindEvents();
    this.applyBrand();
    this.refreshAll();
  }

  applyBrand() {
    const b = this.sm.brand;
    const root = document.documentElement;
    root.style.setProperty('--primary', b.cores.primaria);
    root.style.setProperty('--secondary', b.cores.secundaria);
    root.style.setProperty('--paper', b.cores.fundo);
    root.style.setProperty('--ink', b.cores.texto);
    root.style.setProperty('--accent', b.cores.destaque);
    document.body.style.fontFamily = b.fontes.texto;
    this.$('#brandName').textContent = b.logoTexto;
    this.$('#heroTitle').textContent = b.textos.titulo;
    this.$('#heroText').textContent = b.textos.apoio;
    this.$('#ctaOrder').textContent = b.cta.texto;
  }

  _bindTopBar() {
    this.$('#btnUndo').onclick = () => {
      const msg = this.sm.undoRedo.undo();
      this.setStatus(msg || 'Nada para desfazer.');
      this.refreshAll();
    };
    this.$('#btnRedo').onclick = () => {
      const msg = this.sm.undoRedo.redo();
      this.setStatus(msg || 'Nada para refazer.');
      this.refreshAll();
    };
    this.$('#btnHideUI').onclick = () => {
      document.body.classList.toggle('hidden-ui');
    };
    this.$('#btnFull').onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    };
    this.$('#btnSound').onclick = () => {
      const next = !this.sm.audio.enabled;
      this.sm.audio.setEnabled(next);
      this.$('#btnSound').classList.toggle('active', next);
      this.$('#btnSound').setAttribute('aria-pressed', String(next));
      this.setStatus(next ? 'Paisagem sonora ativada.' : 'Som desativado.');
    };
    this.$('#ctaOrder').onclick = () => this.openTab('order');
    this.$('#btnTogglePanel').onclick = () => {
      this.panelOpen = !this.panelOpen;
      document.body.classList.toggle('panel-collapsed', !this.panelOpen);
    };
  }

  _bindDock() {
    const tabs = [
      ['flowers', 'Catálogo'],
      ['inspector', 'Inspetor'],
      ['tools', 'Ferramentas'],
      ['wrap', 'Embalagem'],
      ['studio', 'Estúdio'],
      ['modes', 'Modos'],
      ['order', 'Encomenda'],
      ['settings', 'Ajustes'],
    ];
    this.$('#dock').innerHTML = tabs
      .map(([id, label]) => `<button type="button" data-tab="${id}" class="${this.activeTab === id ? 'active' : ''}">${label}</button>`)
      .join('');
  }

  _bindEvents() {
    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        this.openTab(tabBtn.dataset.tab);
        return;
      }
      const actBtn = e.target.closest('[data-action]');
      if (actBtn) {
        this.handleAction(actBtn.dataset.action, actBtn.dataset.id, actBtn);
      }
    });

    document.addEventListener('input', (e) => {
      const el = e.target;
      if (el.id === 'catalogSearch') {
        this.searchQuery = el.value.toLowerCase();
        this.renderPanel();
      } else if (el.dataset.inspector) {
        this._handleInspectorInput(el.dataset.inspector, el.value);
      } else if (el.dataset.studio) {
        this._handleStudioInput(el.dataset.studio, el.value);
      }
    });

    document.addEventListener('change', (e) => {
      const el = e.target;
      if (el.id === 'filterGroup') { this.filterGroup = el.value; this.renderPanel(); }
      else if (el.id === 'filterStyle') { this.filterStyle = el.value; this.renderPanel(); }
      else if (el.id === 'importJsonInput' && el.files?.[0]) {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result));
            if (this.sm.loadProjectData(parsed)) {
              this.setStatus('Projeto importado com sucesso.');
              this.refreshAll();
            }
          } catch {
            this.setStatus('Arquivo JSON inválido.');
          }
        };
        reader.readAsText(el.files[0]);
      }
    });
  }

  openTab(tab) {
    this.activeTab = tab;
    this.panelOpen = true;
    document.body.classList.remove('panel-collapsed');
    document.querySelectorAll('#dock button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'studio') {
      this.sm.studio.listGallery().then((list) => {
        this.galleryCache = list;
        if (this.activeTab === 'studio') this.renderPanel();
      });
    }
    if (tab === 'modes') {
      this.sm.saveManager.listProjects().then((list) => {
        this.projectsCache = list;
        if (this.activeTab === 'modes') this.renderPanel();
      });
    }
    this.renderPanel();
  }

  setStatus(msg) {
    const el = this.$('#status');
    if (el) el.textContent = msg;
  }

  refreshAll() {
    const st = this.sm.getState();
    const step = st.ribbon ? 3 : st.paper ? 3 : st.stems.length >= 3 ? 2 : st.stems.length ? 1 : 0;
    this.$('#steps').innerHTML = this.sm.brand.textos.passos
      .map((p, i) => `<li class="${step === i ? 'current' : ''}"><span class="stepnum">${i + 1}</span>${p}</li>`)
      .join('');

    const dims = this.sm.tools?.measureArrangement(this.sm.entities);
    this.$('#summary').textContent = `${st.stems.length} ${st.stems.length === 1 ? 'haste' : 'hastes'} · ${dims?.heightCm || 0} cm · ${st.compositionMode}`;
    this.$('#btnUndo').disabled = !this.sm.undoRedo.canUndo();
    this.$('#btnRedo').disabled = !this.sm.undoRedo.canRedo();
    this.renderPanel();
  }

  renderPanel() {
    const host = this.$('#panelContent');
    if (!host) return;

    switch (this.activeTab) {
      case 'flowers': host.innerHTML = this._tplCatalog(); break;
      case 'inspector': host.innerHTML = this._tplInspector(); break;
      case 'tools': host.innerHTML = this._tplTools(); break;
      case 'wrap': host.innerHTML = this._tplWrap(); break;
      case 'studio': host.innerHTML = this._tplStudio(); break;
      case 'modes': host.innerHTML = this._tplModes(); break;
      case 'order': host.innerHTML = this._tplOrder(); break;
      case 'settings': host.innerHTML = this._tplSettings(); break;
    }
  }

  _tplCatalog() {
    const items = CATALOG.filter((c) => {
      if (!this.sm.commerce.isSpeciesAvailable(c.id)) return false;
      if (this.filterGroup !== 'todos' && c.grupo !== this.filterGroup) return false;
      if (this.filterStyle !== 'todos' && c.style !== this.filterStyle) return false;
      if (this.searchQuery && !c.nome.toLowerCase().includes(this.searchQuery)) return false;
      return true;
    });

    return `
      <h3>Catálogo Botânico (${items.length})</h3>
      <div class="field-row">
        <input id="catalogSearch" type="search" placeholder="Buscar espécie (ex: rosa, ipê, eucalipto)..." value="${this.searchQuery}" aria-label="Buscar espécie">
      </div>
      <div class="field-row two">
        <select id="filterGroup" aria-label="Filtrar categoria">
          <option value="todos" ${this.filterGroup === 'todos' ? 'selected' : ''}>Todas categorias</option>
          <option value="flores" ${this.filterGroup === 'flores' ? 'selected' : ''}>Flores</option>
          <option value="folhas" ${this.filterGroup === 'folhas' ? 'selected' : ''}>Folhagens</option>
          <option value="ornamentais" ${this.filterGroup === 'ornamentais' ? 'selected' : ''}>Ornamentais / Secos</option>
        </select>
        <select id="filterStyle" aria-label="Filtrar estilo">
          <option value="todos" ${this.filterStyle === 'todos' ? 'selected' : ''}>Todos estilos</option>
          <option value="classico" ${this.filterStyle === 'classico' ? 'selected' : ''}>Clássico</option>
          <option value="romantico" ${this.filterStyle === 'romantico' ? 'selected' : ''}>Romântico</option>
          <option value="campestre" ${this.filterStyle === 'campestre' ? 'selected' : ''}>Campestre</option>
          <option value="escultural" ${this.filterStyle === 'escultural' ? 'selected' : ''}>Escultural</option>
          <option value="ikebana" ${this.filterStyle === 'ikebana' ? 'selected' : ''}>Ikebana</option>
          <option value="botanico" ${this.filterStyle === 'botanico' ? 'selected' : ''}>Botânico</option>
        </select>
      </div>
      <div class="catalog-grid">
        ${items.map((o) => `
          <button type="button" class="item-card" data-action="add" data-id="${o.id}">
            <span class="swatch" style="background:${o.cor}"></span>
            <span class="item-meta">
              <strong>${o.nome}</strong>
              <small>${o.subgrupo} · ${o.season}</small>
            </span>
          </button>
        `).join('')}
      </div>
    `;
  }

  _tplInspector() {
    const sel = this.sm.getSelectedEntity();
    const layers = this.sm.entities.map((e, i) => `
      <button type="button" class="layer-chip ${e.uid === sel?.uid ? 'selected' : ''}" data-action="selectEntity" data-id="${e.uid}">
        <span class="dot" style="background:${e.color}"></span>
        <span>${i + 1}. ${e.def.nome}</span>
      </button>
    `).join('');

    if (!sel) {
      return `
        <h3>Inspetor & Camadas</h3>
        <p class="muted">Adicione ou clique em uma flor na bancada para editar suas propriedades individuais.</p>
        <div class="layers-list">${layers || '<span class="muted">Nenhuma haste no arranjo.</span>'}</div>
      `;
    }

    return `
      <h3>Inspetor: ${sel.def.nome}</h3>
      <div class="pill-row">
        ${sel.def.variedades.map((hex) => `
          <button type="button" class="color-dot ${sel.color === hex ? 'active' : ''}" style="background:${hex}" data-action="setColor" data-id="${hex}" aria-label="Cor ${hex}"></button>
        `).join('')}
      </div>
      <label>Estágio de abertura</label>
      <div class="seg-row">
        <button type="button" class="${sel.stage === 'bud' ? 'active' : ''}" data-action="setStage" data-id="bud">Botão</button>
        <button type="button" class="${sel.stage === 'semi' ? 'active' : ''}" data-action="setStage" data-id="semi">Semiaberta</button>
        <button type="button" class="${sel.stage === 'bloom' ? 'active' : ''}" data-action="setStage" data-id="bloom">Madura</button>
      </div>
      <label>Comprimento da haste (${Math.round(sel.stemLength * 100)} cm)</label>
      <input type="range" min="0.16" max="0.65" step="0.01" value="${sel.stemLength}" data-inspector="stemLength">
      <label>Curvatura orgânica (${sel.curvature.toFixed(2)})</label>
      <input type="range" min="-0.35" max="0.45" step="0.02" value="${sel.curvature}" data-inspector="curvature">
      <label>Inclinação Z (${sel.rotation[2].toFixed(2)} rad)</label>
      <input type="range" min="-1.1" max="1.1" step="0.05" value="${sel.rotation[2]}" data-inspector="rotZ">
      <label>Escala (${sel.scale.toFixed(2)}×)</label>
      <input type="range" min="0.65" max="1.45" step="0.05" value="${sel.scale}" data-inspector="scale">
      <div class="btn-row">
        <button type="button" data-action="cutOne">Cortar haste</button>
        <button type="button" data-action="duplicateOne">Duplicar</button>
        <button type="button" class="danger" data-action="removeOne">Remover</button>
      </div>
      <hr>
      <h4>Camadas do Arranjo (${this.sm.entities.length})</h4>
      <div class="layers-list">${layers}</div>
    `;
  }

  _tplTools() {
    const harmony = this.sm.composer.analyzeHarmony(this.sm.entities);
    return `
      <h3>Ferramentas & Composição</h3>
      <div class="tools-grid">
        ${TOOLS.map((t) => `
          <button type="button" class="tool-btn ${this.sm.tools.activeTool === t.id ? 'active' : ''}" data-action="tool" data-id="${t.id}" title="${t.desc}">
            ${t.nome}
          </button>
        `).join('')}
      </div>
      <div class="btn-row">
        <button type="button" data-action="trim">Nivelar todas</button>
        <button type="button" data-action="rotate">Girar 45°</button>
        <button type="button" data-action="sprayAll">Borrifar</button>
        <button type="button" data-action="cleanBench">Limpar bancada</button>
      </div>
      <hr>
      <h4>Modo de Composição</h4>
      <select data-inspector="compositionMode">
        ${COMPOSITION_MODES.map((m) => `<option value="${m.id}" ${this.sm.composer.mode === m.id ? 'selected' : ''}>${m.nome}</option>`).join('')}
      </select>
      <div class="btn-row">
        <button type="button" data-action="toggleGuides">${this.sm.composer.showGuides ? 'Ocultar guias 3D' : 'Mostrar guias 3D'}</button>
        <button type="button" data-action="toggleAssisted">${this.sm.composer.assisted ? 'Modo assistido: ON' : 'Modo assistido: OFF'}</button>
      </div>
      <hr>
      <h4>Harmonia Cromática: ${harmony.scheme}</h4>
      <div class="color-wheel-bar">
        ${harmony.hues.map((h) => `<span class="wheel-chip" style="background:${h.hex}" title="${h.name}"></span>`).join('')}
      </div>
      <p class="muted">${harmony.balance}<br>${harmony.suggestion}</p>
    `;
  }

  _tplWrap() {
    const st = this.sm.getState();
    return `
      <h3>Recipientes, Água, Papel & Fita</h3>
      <h4>Recipiente / Vaso</h4>
      <div class="catalog-grid">
        ${CONTAINERS.map((c) => `
          <button type="button" class="item-card ${st.container === c.id ? 'active' : ''}" data-action="container" data-id="${c.id}">
            <span class="swatch" style="background:${c.cor}"></span>
            <span class="item-meta"><strong>${c.nome}</strong><small>${c.hasWater ? 'Com água' : c.hasFoam ? 'Espuma floral' : 'Suporte'}</small></span>
          </button>
        `).join('')}
      </div>
      <div class="btn-row">
        <button type="button" data-action="refreshWater">Trocar água fresca</button>
        <button type="button" data-action="toggleConservation">${this.sm.water.conservationEnabled ? 'Conservação: Ativa' : 'Conservação: Livre'}</button>
      </div>
      <hr>
      <h4>Papel / Tecido (${PAPERS.length})</h4>
      <div class="catalog-grid">
        ${PAPERS.map((p) => `
          <button type="button" class="item-card ${st.paper === p.id ? 'active' : ''}" data-action="wrap" data-id="${p.id}">
            <span class="swatch" style="background:${p.cor}"></span>
            <span class="item-meta"><strong>${p.nome}</strong><small>Rigidez ${Math.round(p.stiffness * 100)}%</small></span>
          </button>
        `).join('')}
      </div>
      <label>Dobra / Envolvimento</label>
      <input type="range" min="0.2" max="1" step="0.05" value="${this.sm.paperSim.foldAmount}" data-inspector="foldAmount">
      <button type="button" class="wide" data-action="unpaper">Retirar papel</button>
      <hr>
      <h4>Fita / Cordão (${RIBBONS.length})</h4>
      <div class="catalog-grid">
        ${RIBBONS.map((r) => `
          <button type="button" class="item-card ${st.ribbon === r.id ? 'active' : ''}" data-action="tie" data-id="${r.id}">
            <span class="swatch" style="background:${r.cor}"></span>
            <span class="item-meta"><strong>${r.nome}</strong><small>${r.material}</small></span>
          </button>
        `).join('')}
      </div>
      <div class="seg-row">
        <button type="button" data-action="knotStyle" data-id="classic_bow">Laço clássico</button>
        <button type="button" data-action="knotStyle" data-id="double_bow">Laço duplo</button>
        <button type="button" data-action="knotStyle" data-id="simple_knot">Nó simples</button>
        <button type="button" data-action="knotStyle" data-id="spiral_wrap">Espiral</button>
      </div>
      <label>Tensão da amarração</label>
      <input type="range" min="0.1" max="1" step="0.05" value="${this.sm.ribbonSim.tension}" data-inspector="ribbonTension">
      <button type="button" class="wide" data-action="unribbon">Retirar fita</button>
      <hr>
      <h4>Cartão 3D Personalizado</h4>
      <textarea id="cardTextInput" rows="3" maxlength="200" placeholder="Escreva sua mensagem no cartão...">${this.sm.cardText}</textarea>
      <div class="btn-row">
        <button type="button" class="primary" data-action="savecard">Aplicar no cartão 3D</button>
        <button type="button" data-action="removecard">Retirar</button>
      </div>
    `;
  }

  _tplStudio() {
    const st = this.sm.studio;
    return `
      <h3>Estúdio Fotográfico & Câmeras</h3>
      <h4>Ângulo de Câmera</h4>
      <div class="tools-grid">
        ${CAMERA_MODES.map((c) => `
          <button type="button" class="tool-btn ${this.sm.cameraController.mode === c.id ? 'active' : ''}" data-action="camMode" data-id="${c.id}">${c.nome}</button>
        `).join('')}
      </div>
      <hr>
      <h4>Enquadramento & Lente</h4>
      <div class="seg-row">
        ${['free', '1:1', '4:5', '9:16', '16:9'].map((a) => `
          <button type="button" class="${st.aspect === a ? 'active' : ''}" data-action="photoAspect" data-id="${a}">${a === 'free' ? 'Livre' : a}</button>
        `).join('')}
      </div>
      <label>Distância focal (${st.focalMm} mm)</label>
      <input type="range" min="24" max="120" step="2" value="${st.focalMm}" data-studio="focal">
      <label>Exposição</label>
      <input type="range" min="0.6" max="1.6" step="0.05" value="${this.sm.renderer?.toneMappingExposure || 1.05}" data-studio="exposure">
      <div class="btn-row">
        <button type="button" data-action="togglePhotoGrid">${st.showGrid ? 'Ocultar grade' : 'Grade de terços'}</button>
        <button type="button" data-action="toggleTransparent">${st.transparentBg ? 'Fundo transparente: ON' : 'Fundo transparente: OFF'}</button>
      </div>
      <div class="btn-row">
        <button type="button" class="primary" data-action="exportimg">Baixar PNG</button>
        <button type="button" data-action="savePhotoGallery">Salvar na galeria</button>
      </div>
      <hr>
      <h4>Galeria Local (${this.galleryCache.length})</h4>
      <div class="gallery-grid">
        ${this.galleryCache.map((g) => `
          <div class="gallery-item">
            <img src="${g.dataUrl}" alt="${g.title}">
            <button type="button" data-action="deletePhoto" data-id="${g.id}">Excluir</button>
          </div>
        `).join('') || '<p class="muted">Nenhuma foto salva ainda.</p>'}
      </div>
    `;
  }

  _tplModes() {
    const st = this.sm.getState();
    return `
      <h3>Modos, Desafios & Projetos</h3>
      <h4>Modo de Experiência</h4>
      <select data-inspector="experienceMode">
        ${EXPERIENCE_MODES.map((m) => `<option value="${m.id}" ${this.sm.experienceMode === m.id ? 'selected' : ''}>${m.nome} — ${m.desc}</option>`).join('')}
      </select>
      <hr>
      <h4>Desafios Opcionais</h4>
      <div class="challenge-list">
        ${CHALLENGES.map((ch) => {
          const ok = ch.check(st);
          return `<div class="challenge-card ${ok ? 'done' : ''}"><strong>${ok ? '✓ ' : ''}${ch.nome}</strong><small>${ch.desc}</small></div>`;
        }).join('')}
      </div>
      <hr>
      <h4>Projetos Salvos (${this.projectsCache.length})</h4>
      <div class="btn-row">
        <button type="button" data-action="newProject">Novo projeto</button>
        <button type="button" data-action="exportJson">Exportar JSON</button>
        <label class="file-btn">Importar JSON<input id="importJsonInput" type="file" accept="application/json" hidden></label>
      </div>
      <div class="layers-list">
        ${this.projectsCache.map((p) => `
          <button type="button" class="layer-chip" data-action="loadProject" data-id="${p.id}">
            <span>${p.name} (${p.stems?.length || 0} hastes)</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  _tplOrder() {
    const st = this.sm.getState();
    const dims = this.sm.tools?.measureArrangement(this.sm.entities);
    const text = this.sm.commerce.buildOrderText(st, this.sm.brand.nome, dims);
    return `
      <h3>Configurador Comercial & Encomenda</h3>
      <pre class="order-preview">${text}</pre>
      <div class="btn-row">
        <button type="button" class="primary" data-action="sendorder">Enviar / Copiar pedido</button>
        <button type="button" data-action="exportorder">Baixar TXT</button>
        <button type="button" data-action="exportJson">Baixar JSON</button>
      </div>
      <hr>
      <h4>Recebimento</h4>
      <div class="seg-row">
        <button type="button" class="${this.sm.commerce.config.deliveryMode === 'retirada' ? 'active' : ''}" data-action="deliveryMode" data-id="retirada">Retirada</button>
        <button type="button" class="${this.sm.commerce.config.deliveryMode === 'entrega' ? 'active' : ''}" data-action="deliveryMode" data-id="entrega">Entrega</button>
      </div>
      <hr>
      <h4>Administração da Loja (Opcional)</h4>
      <label>Link de contato (ex: https://wa.me/55...?text={pedido})</label>
      <input type="url" value="${this.sm.commerce.config.contactLink}" data-inspector="contactLink" placeholder="Deixe vazio se não configurado">
      <div class="btn-row">
        <button type="button" data-action="reset" class="danger">Limpar bancada</button>
      </div>
    `;
  }

  _tplSettings() {
    const m = this.sm.getMetrics();
    return `
      <h3>Configurações & Acessibilidade</h3>
      <h4>Identidade Visual</h4>
      <div class="seg-row">
        <button type="button" class="${this.sm.presetId === 'ipe' ? 'active' : ''}" data-action="preset" data-id="ipe">Flor de Ipê</button>
        <button type="button" class="${this.sm.presetId === 'neutro' ? 'active' : ''}" data-action="preset" data-id="neutro">Ateliê Botânico</button>
      </div>
      <h4>Iluminação do Ateliê</h4>
      <div class="tools-grid">
        ${LIGHT_PRESETS.map((l) => `
          <button type="button" class="tool-btn ${this.sm.lighting?.presetId === l.id ? 'active' : ''}" data-action="light" data-id="${l.id}">${l.nome}</button>
        `).join('')}
      </div>
      <h4>Perfil Gráfico (${m.fps} FPS · ${m.triangles} tri)</h4>
      <div class="seg-row">
        ${['auto', 'economic', 'light', 'balanced', 'high', 'cinema'].map((q) => `
          <button type="button" class="${this.sm.quality.mode === q ? 'active' : ''}" data-action="quality" data-id="${q}">${q}</button>
        `).join('')}
      </div>
      <h4>Áudio & Acessibilidade</h4>
      <label>Volume de efeitos</label>
      <input type="range" min="0" max="1" step="0.05" value="${this.sm.audio.sfxVolume}" data-inspector="sfxVol">
      <label>Volume ambiente</label>
      <input type="range" min="0" max="1" step="0.05" value="${this.sm.audio.ambientVolume}" data-inspector="ambVol">
      <div class="btn-row">
        <button type="button" data-action="toggleReducedMotion">Movimento reduzido: ${this.sm.reducedMotion ? 'ON' : 'OFF'}</button>
        <button type="button" data-action="toggleLargeText">Texto ampliado</button>
      </div>
    `;
  }

  _handleInspectorInput(key, value) {
    const num = Number(value);
    if (key === 'stemLength') this.sm.updateSelectedEntity({ stemLength: num });
    else if (key === 'curvature') this.sm.updateSelectedEntity({ curvature: num });
    else if (key === 'scale') this.sm.updateSelectedEntity({ scale: num });
    else if (key === 'rotZ') {
      const sel = this.sm.getSelectedEntity();
      if (sel) this.sm.updateSelectedEntity({ rotation: [sel.rotation[0], sel.rotation[1], num] });
    } else if (key === 'compositionMode') {
      this.sm.composer.setMode(value);
      this.sm._persistAll();
      this.refreshAll();
    } else if (key === 'experienceMode') {
      this.sm.experienceMode = value;
      this.sm.water.conservationEnabled = value === 'conservacao';
      this.setStatus(`Modo ${value} ativado.`);
    } else if (key === 'foldAmount') {
      this.sm.paperSim.setPaper(this.sm.paperId, { foldAmount: num });
    } else if (key === 'ribbonTension') {
      this.sm.ribbonSim.setRibbon(this.sm.ribbonId, { tension: num });
      this.sm.physics.setTieRadius(this.sm.ribbonSim.getTieRadius());
    } else if (key === 'contactLink') {
      this.sm.commerce.setConfig({ contactLink: value.trim() });
    } else if (key === 'sfxVol') {
      this.sm.audio.setVolumes({ sfx: num });
    } else if (key === 'ambVol') {
      this.sm.audio.setVolumes({ ambient: num });
    }
  }

  _handleStudioInput(key, value) {
    if (key === 'focal') this.sm.studio.setFocalMm(Number(value));
    else if (key === 'exposure') this.sm.lighting.setExposure(Number(value));
  }

  handleAction(a, id) {
    switch (a) {
      case 'add': this.sm.addStem(id); break;
      case 'selectEntity': this.sm.selectEntity(id); break;
      case 'setColor': this.sm.updateSelectedEntity({ color: id }); break;
      case 'setStage': this.sm.updateSelectedEntity({ stage: id }); break;
      case 'cutOne': {
        const sel = this.sm.getSelectedEntity();
        if (sel) this.sm.tools.cutEntity(sel, 0.18);
        break;
      }
      case 'duplicateOne': this.sm.duplicateEntity(); break;
      case 'removeOne': this.sm.removeEntity(); break;
      case 'tool': this.sm.tools.setTool(id); this.renderPanel(); break;
      case 'trim': this.sm.trimAll(); break;
      case 'rotate': this.sm.rotateBouquet(); break;
      case 'sprayAll':
        this.sm.entities.forEach((e) => { e.hydration = Math.min(1, e.hydration + 0.25); });
        this.sm.tools.spawnMist({ x: 0, y: 1.0, z: 0.22 });
        break;
      case 'cleanBench': this.sm.tools.clearWorkbenchDebris(); break;
      case 'toggleGuides': this.sm.composer.setGuidesVisible(!this.sm.composer.showGuides); this.renderPanel(); break;
      case 'toggleAssisted': this.sm.composer.assisted = !this.sm.composer.assisted; this.renderPanel(); break;
      case 'container': this.sm.setContainer(id); break;
      case 'refreshWater': this.sm.water.refreshWater(); this.sm.audio.play('water'); break;
      case 'toggleConservation':
        this.sm.water.conservationEnabled = !this.sm.water.conservationEnabled;
        this.renderPanel();
        break;
      case 'wrap': this.sm.setPaper(id); break;
      case 'unpaper': this.sm.setPaper(null); break;
      case 'tie': this.sm.setRibbon(id); break;
      case 'unribbon': this.sm.setRibbon(null); break;
      case 'knotStyle': this.sm.ribbonSim.setRibbon(this.sm.ribbonId, { knotStyle: id }); break;
      case 'savecard': {
        const txt = this.$('#cardTextInput')?.value || '';
        this.sm.setCard(txt);
        this.setStatus('Cartão atualizado no arranjo 3D.');
        break;
      }
      case 'removecard': this.sm.setCard(''); break;
      case 'camMode': this.sm.cameraController.setMode(id); this.renderPanel(); break;
      case 'photoAspect':
        this.sm.studio.aspect = id;
        this.$('#photoGuide').dataset.aspect = id;
        this.renderPanel();
        break;
      case 'togglePhotoGrid':
        this.sm.studio.showGrid = !this.sm.studio.showGrid;
        this.$('#photoGuide').hidden = !this.sm.studio.showGrid;
        this.renderPanel();
        break;
      case 'toggleTransparent':
        this.sm.studio.transparentBg = !this.sm.studio.transparentBg;
        this.renderPanel();
        break;
      case 'exportimg': {
        const url = this.sm.studio.captureDataURL();
        const link = document.createElement('a');
        link.href = url;
        link.download = 'meu-buque.png';
        link.click();
        this.setStatus('Fotografia PNG exportada.');
        break;
      }
      case 'savePhotoGallery': {
        const url = this.sm.studio.captureDataURL();
        this.sm.studio.saveToGallery(this.sm.projectName, url).then(() => {
          this.sm.studio.listGallery().then((list) => {
            this.galleryCache = list;
            this.renderPanel();
          });
          this.setStatus('Foto salva na galeria local.');
        });
        break;
      }
      case 'deletePhoto':
        this.sm.studio.deletePhoto(id).then(() => {
          this.galleryCache = this.galleryCache.filter((g) => g.id !== id);
          this.renderPanel();
        });
        break;
      case 'newProject':
        this.sm.projectId = `proj_${Date.now()}`;
        this.sm.projectName = `Arranjo ${this.projectsCache.length + 1}`;
        this.sm.resetArrangement();
        break;
      case 'loadProject':
        this.sm.saveManager.getProject(id).then((p) => {
          if (p) this.sm.loadProjectData(p);
          this.setStatus(`Projeto "${p?.name || ''}" carregado.`);
        });
        break;
      case 'exportJson': {
        const blob = new Blob([JSON.stringify(this.sm.getState(), null, 2)], { type: 'application/json' });
        const u = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = u;
        a.download = `${this.sm.projectId}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(u), 1000);
        break;
      }
      case 'exportorder': {
        const txt = this.sm.commerce.buildOrderText(this.sm.getState(), this.sm.brand.nome);
        const u = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = u;
        a.download = 'pedido-buque.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(u), 1000);
        break;
      }
      case 'sendorder': {
        const txt = this.sm.commerce.buildOrderText(this.sm.getState(), this.sm.brand.nome);
        if (this.sm.commerce.config.contactLink) {
          window.open(this.sm.commerce.config.contactLink.replace('{pedido}', encodeURIComponent(txt)), '_blank', 'noopener');
        } else if (navigator.clipboard) {
          navigator.clipboard.writeText(txt).then(() => this.setStatus('Resumo copiado para a área de transferência.'));
        }
        break;
      }
      case 'deliveryMode':
        this.sm.commerce.setConfig({ deliveryMode: id });
        this.renderPanel();
        break;
      case 'preset':
        this.sm.presetId = id;
        this.sm.brand = { ...PRESETS[id] };
        window.MARCA = { ...this.sm.brand, catalogos: { flores: CATALOG } };
        this.applyBrand();
        this.sm._persistAll();
        this.renderPanel();
        break;
      case 'light':
        this.sm.lighting.applyPreset(id);
        this.sm._persistAll();
        this.renderPanel();
        break;
      case 'quality':
        this.sm.quality.setMode(id);
        this.sm._persistAll();
        this.renderPanel();
        break;
      case 'toggleReducedMotion':
        this.sm.reducedMotion = !this.sm.reducedMotion;
        this.renderPanel();
        break;
      case 'toggleLargeText':
        document.body.classList.toggle('large-text');
        break;
      case 'reset':
        this.sm.resetArrangement();
        this.setStatus('Bancada limpa para nova composição.');
        break;
    }
  }
}
