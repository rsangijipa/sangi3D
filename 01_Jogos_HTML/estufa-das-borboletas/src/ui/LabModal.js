/**
 * Laboratório Científico Interativo:
 * Microscópio virtual (escamas, nervuras), anatomia comparada das 8 espécies,
 * comparador de metamorfose, enciclopédia botânica e diário de campo.
 */

import { BUTTERFLY_SPECIES, PLANT_SPECIES, STAGE_NAMES } from '../data/species.js';
import { createRng } from '../sim/EcosystemSimulation.js';

export class LabModal {
  constructor(modalEl, simGetter) {
    this.el = modalEl;
    this.getState = simGetter;
    this.selectedSpecies = 'monarch';
    this.tab = 'microscope';
    this.zoom = 1; // 1x .. 30x
  }

  open(tab = 'microscope') {
    this.tab = tab;
    this.el.hidden = false;
    this.render();
  }

  close() {
    this.el.hidden = true;
  }

  drawMicroscope() {
    const canvas = this.el.querySelector('#scopeCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const s = canvas.width;
    const sp = BUTTERFLY_SPECIES[this.selectedSpecies] || BUTTERFLY_SPECIES.monarch;
    const pal = sp.palette;

    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = '#0c1915';
    ctx.fillRect(0, 0, s, s);

    // Máscara circular da ocular do microscópio
    ctx.save();
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
    ctx.clip();

    if (this.zoom < 8) {
      // Visão macro da asa e nervuras
      ctx.fillStyle = pal.transparency > 0.5 ? 'rgba(215,235,235,0.22)' : pal.base;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = pal.vein;
      ctx.lineWidth = 4 + this.zoom * 0.7;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(20, s * 0.75);
        ctx.quadraticCurveTo(s * 0.45, s * (0.2 + i * 0.13), s - 20, s * (0.1 + i * 0.16));
        ctx.stroke();
      }
    } else {
      // Ampliação microscópica ilustrativa de escamas imbricadas (como telhas)
      const scaleW = 14 + (this.zoom - 8) * 1.1;
      const scaleH = scaleW * 1.45;
      const r = createRng(sp.kindIndex * 503 + 17);
      ctx.fillStyle = pal.vein;
      ctx.fillRect(0, 0, s, s);

      for (let row = 0; row < s / (scaleH * 0.65) + 2; row++) {
        for (let col = 0; col < s / scaleW + 2; col++) {
          const x = col * scaleW + (row % 2 ? scaleW * 0.5 : 0);
          const y = row * scaleH * 0.65;
          if (pal.transparency > 0.5 && r() > 0.25) {
            // Nanopilares antirreflexo de Greta oto
            ctx.fillStyle = 'rgba(210, 236, 235, 0.28)';
            ctx.beginPath();
            ctx.arc(x, y, 2.2, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }
          ctx.fillStyle = r() > 0.35 ? pal.base : pal.accent;
          ctx.beginPath();
          ctx.roundRect(x - scaleW * 0.44, y, scaleW * 0.88, scaleH, [2, 2, 7, 7]);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    ctx.restore();

    // Retículo óptico
    ctx.strokeStyle = 'rgba(230, 201, 138, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
    ctx.stroke();
  }

  render() {
    const state = this.getState();
    const sp = BUTTERFLY_SPECIES[this.selectedSpecies] || BUTTERFLY_SPECIES.monarch;
    const hosts = sp.hosts.map((h) => PLANT_SPECIES[h]?.name || h).join(', ');

    let bodyHtml = '';
    if (this.tab === 'microscope') {
      bodyHtml = `
        <div class="lab-grid">
          <div>
            <canvas id="scopeCanvas" width="320" height="320"></canvas>
            <label for="labSpecies">Espécie observada</label>
            <select id="labSpecies">
              ${Object.values(BUTTERFLY_SPECIES)
                .map((b) => `<option value="${b.id}" ${b.id === sp.id ? 'selected' : ''}>${b.commonName} (${b.scientific})</option>`)
                .join('')}
            </select>
            <label for="labZoom">Ampliação óptica · ${this.zoom}×</label>
            <input id="labZoom" type="range" min="1" max="30" step="1" value="${this.zoom}">
            <p class="mini">Nota: em ampliações acima de 8×, a visualização exibe uma reconstrução ilustrativa da disposição de escamas alares.</p>
          </div>
          <div>
            <span class="badge">${sp.origin}</span>
            <h3>${sp.commonName} — <em>${sp.scientific}</em></h3>
            <p>${sp.notes}</p>
            <div class="stage"><span>Envergadura média</span><strong>${sp.wingspanMm} mm</strong></div>
            <div class="stage"><span>Ritmo de atividade</span><strong>${sp.rhythm === 'crepuscular' ? 'Crepuscular' : sp.rhythm === 'shade' ? 'Umbrófila (sombra)' : 'Diurna'}</strong></div>
            <div class="stage"><span>Plantas hospedeiras</span><strong>${hosts}</strong></div>
            <div class="stage"><span>Alimentação adulta</span><strong>${sp.usesFruitFeeder ? 'Frutas fermentadas e néctar' : 'Néctar floral'}</strong></div>
            <div class="stage"><span>Frequência de batimento</span><strong>~${sp.flapHz} Hz (planeio ${(sp.glideRatio * 100).toFixed(0)}%)</strong></div>
            <div class="stage"><span>Ciclo real em campo</span><strong>${sp.realFieldDays}</strong></div>
            <div class="stage"><span>Ciclo acelerado na estufa</span><strong>${sp.durations.map((d, i) => `${STAGE_NAMES[i]} ${d}d`).join(' · ')}</strong></div>
          </div>
        </div>`;
    } else if (this.tab === 'plants') {
      bodyHtml = `
        <h3>Enciclopédia Botânica da Estufa</h3>
        <div class="photo-grid">
          ${Object.values(PLANT_SPECIES)
            .map(
              (p) => `
            <div class="photo-card">
              <strong>${p.name}</strong> (<em>${p.scientific}</em>)<br>
              <span class="badge">${p.roles.join(' · ')}</span>
              <p>${p.description}</p>
              <small>Néctar máx: ${p.nectarCapacity} · Rega: ${Math.round(p.waterNeed * 100)}%</small>
            </div>`
            )
            .join('')}
        </div>`;
    } else if (this.tab === 'journal') {
      const planted = new Set(state.plants.filter(Boolean).map((p) => p.type)).size;
      const speciesPresent = new Set(state.agents.map((a) => a.species)).size;
      bodyHtml = `
        <h3>Diário de Campo & Atividades Contemplativas</h3>
        <p>Observações registradas sem pressão competitiva ou cronômetros obrigatórios.</p>
        <div class="stage"><span>Diversidade botânica atual</span><strong>${planted} / ${Object.keys(PLANT_SPECIES).length} espécies</strong></div>
        <div class="stage"><span>Diversidade de borboletas</span><strong>${speciesPresent} / ${Object.keys(BUTTERFLY_SPECIES).length} espécies</strong></div>
        <div class="stage"><span>Ovos eclodidos nesta sessão</span><strong>${state.stats?.totalHatched || 0}</strong></div>
        <div class="stage"><span>Borboletas emergidas</span><strong>${state.stats?.totalEclosed || 0}</strong></div>
        <div class="stage"><span>Fotografias registradas</span><strong>${state.stats?.photosTaken || 0}</strong></div>
        <h3>Histórico recente de indivíduos</h3>
        <div>
          ${state.agents
            .slice(0, 8)
            .map((a) => {
              const b = BUTTERFLY_SPECIES[a.species];
              return `<div class="stage"><span>#${a.id} ${b.commonName} (${STAGE_NAMES[a.stage]})</span><small>${a.history?.[a.history.length - 1] || ''}</small></div>`;
            })
            .join('') || '<p>Nenhum indivíduo ativo no momento.</p>'}
        </div>`;
    }

    this.el.innerHTML = `
      <div class="row" style="justify-content:space-between">
        <div>
          <span class="eyebrow">Estação Científica</span>
          <h2>Laboratório de Observação</h2>
        </div>
        <button id="closeLab" class="close" aria-label="Fechar laboratório">Fechar ×</button>
      </div>
      <div class="row">
        <button data-labtab="microscope" class="${this.tab === 'microscope' ? 'active' : ''}">Microscópio & Espécies</button>
        <button data-labtab="plants" class="${this.tab === 'plants' ? 'active' : ''}">Enciclopédia Botânica</button>
        <button data-labtab="journal" class="${this.tab === 'journal' ? 'active' : ''}">Diário de Campo</button>
      </div>
      <div>${bodyHtml}</div>
    `;

    this.el.querySelector('#closeLab').onclick = () => this.close();
    this.el.querySelectorAll('[data-labtab]').forEach((b) => {
      b.onclick = () => {
        this.tab = b.dataset.labtab;
        this.render();
      };
    });
    const spSel = this.el.querySelector('#labSpecies');
    if (spSel) {
      spSel.onchange = (e) => {
        this.selectedSpecies = e.target.value;
        this.render();
      };
    }
    const zIn = this.el.querySelector('#labZoom');
    if (zIn) {
      zIn.oninput = (e) => {
        this.zoom = +e.target.value;
        this.el.querySelector('label[for="labZoom"]').textContent = `Ampliação óptica · ${this.zoom}×`;
        this.drawMicroscope();
      };
    }
    if (this.tab === 'microscope') this.drawMicroscope();
  }
}
