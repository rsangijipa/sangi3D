import {
  STATUS_OPTIONS,
  CYCLE_PRESETS,
  loadState,
  saveState,
  clearAllSavedData,
  swapSteps,
  addJournalEntry
} from '../core/state.js';
import { AmbientSoundscape } from '../audio/soundscape.js';
import { CourageGardenScene } from '../graphics/scene.js';
import { renderFallback2D } from './fallback2d.js';

let appState = loadState();
let gardenScene = null;
let isWebGLActive = false;
let toastTimer = null;
const soundscape = new AmbientSoundscape(appState.audio);

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function showToast(msg) {
  const banner = document.getElementById('toast-banner');
  const text = document.getElementById('toast-message');
  if (!banner || !text) return;
  text.textContent = msg;
  banner.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => banner.classList.remove('show'), 2500);
}

function syncVisuals(focusCamera = false) {
  if (gardenScene) {
    gardenScene.syncStepsVisualState(appState.activeStep, appState.steps, appState.reducedMotion);
    if (focusCamera) gardenScene.focusStepGently(appState.activeStep);
  }
  if (!isWebGLActive) {
    renderFallback2D(document.getElementById('webgl-fallback'), appState, (idx) => selectStep(idx, true));
  }
}

export function selectStep(idx, playSoundAndFocus = true) {
  appState.activeStep = Math.max(0, Math.min(6, idx));
  if (appState.activeTab === 'steps' && appState.stage !== 3 && playSoundAndFocus) {
    appState.stage = 3;
  }
  saveState(appState);
  renderUI();
  syncVisuals(playSoundAndFocus);
  if (playSoundAndFocus) {
    soundscape.playStepChime(appState.activeStep);
  }
}

function setStage(stageNum) {
  appState.activeTab = 'steps';
  appState.stage = Math.max(1, Math.min(4, stageNum));
  saveState(appState);
  renderUI();
  const scrollBody = document.getElementById('panel-scroll-body');
  if (scrollBody) scrollBody.scrollTop = 0;
}

function setTab(tabId) {
  appState.activeTab = tabId;
  saveState(appState);
  renderUI();
  const scrollBody = document.getElementById('panel-scroll-body');
  if (scrollBody) scrollBody.scrollTop = 0;
}

function renderUI() {
  // Tabs
  document.querySelectorAll('.panel-tab').forEach((tab) => {
    const active = tab.dataset.tab === appState.activeTab;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  // Tab containers
  document.getElementById('tab-steps').classList.toggle('hidden', appState.activeTab !== 'steps');
  document.getElementById('tab-journal').classList.toggle('hidden', appState.activeTab !== 'journal');
  document.getElementById('tab-therapist').classList.toggle('hidden', appState.activeTab !== 'therapist');

  // Stage progress
  const pct = (appState.stage / 4) * 100;
  document.getElementById('stage-progress-fill').style.width = `${pct}%`;
  document.getElementById('stage-counter-label').textContent = `Etapa ${appState.stage} de 4`;
  document.querySelectorAll('.stage-dot').forEach((dot) => {
    const s = Number(dot.dataset.gotoStage);
    dot.style.background = s === appState.stage ? '#5eead4' : 'rgba(255,255,255,0.22)';
  });

  for (let i = 1; i <= 4; i++) {
    document.getElementById(`stage-${i}`).classList.toggle('hidden', i !== appState.stage);
  }

  // Top controls state
  const qualityLabels = { auto: 'Auto', high: 'Alta', balanced: 'Equilibrada', eco: 'Econômica' };
  document.getElementById('quality-label').textContent = qualityLabels[appState.quality] || 'Auto';
  document.querySelectorAll('.quality-opt').forEach((el) => {
    el.classList.toggle('selected', el.dataset.quality === appState.quality);
  });

  const navLabels = { orbital: 'Orbital', firstPerson: '1ª Pessoa', guided: 'Guiada' };
  document.getElementById('nav-mode-label').textContent = navLabels[appState.navMode] || 'Orbital';
  document.querySelectorAll('.nav-mode-opt').forEach((el) => {
    el.classList.toggle('selected', el.dataset.navMode === appState.navMode);
  });
  document.getElementById('fp-controls-hud').classList.toggle('hidden', appState.navMode !== 'firstPerson' || !isWebGLActive);
  document.getElementById('guided-hud').classList.toggle('hidden', appState.navMode !== 'guided' || !isWebGLActive);

  const cyclePreset = CYCLE_PRESETS.find((c) => c.id === appState.envCycle) || CYCLE_PRESETS[0];
  document.getElementById('cycle-label').textContent = cyclePreset.label;
  document.querySelectorAll('.cycle-opt').forEach((el) => {
    el.classList.toggle('selected', el.dataset.cycle === appState.envCycle);
  });
  document.getElementById('chk-auto-cycle').checked = Boolean(appState.autoCycle);

  const motionBtn = document.getElementById('btn-motion');
  motionBtn.classList.toggle('active', appState.reducedMotion);
  motionBtn.setAttribute('aria-pressed', String(appState.reducedMotion));

  // Audio controls
  const soundBtn = document.getElementById('btn-sound');
  soundBtn.classList.toggle('active', soundscape.enabled);
  soundBtn.setAttribute('aria-pressed', String(soundscape.enabled));
  document.getElementById('icon-sound-off').classList.toggle('hidden', soundscape.enabled);
  document.getElementById('icon-sound-on').classList.toggle('hidden', !soundscape.enabled);

  // Render active tab
  if (appState.activeTab === 'steps') {
    if (appState.stage === 1) renderStage1();
    if (appState.stage === 2) renderStage2();
    if (appState.stage === 3) renderStage3();
    if (appState.stage === 4) renderStage4();
  } else if (appState.activeTab === 'journal') {
    renderJournalTab();
  } else if (appState.activeTab === 'therapist') {
    renderTherapistTab();
  }
}

function renderStage1() {
  const input = document.getElementById('goal-input');
  if (document.activeElement !== input) input.value = appState.goal;
}

function renderStage2() {
  const container = document.getElementById('stage2-steps-list');
  container.innerHTML = '';

  appState.steps.forEach((step, idx) => {
    const row = document.createElement('div');
    row.className = 'reorder-row';
    row.draggable = true;
    row.dataset.idx = String(idx);

    row.innerHTML = `
      <span class="reorder-handle" title="Arrastar para reorganizar" aria-hidden="true">⋮⋮</span>
      <span style="width:24px;height:24px;border-radius:7px;background:#092826;border:1px solid rgba(246,211,139,0.35);color:#f6d38b;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</span>
      <input type="text" data-step-idx="${idx}" value="${escapeHtml(step.title)}" class="stage2-input glass-input" style="padding:6px 10px;font-size:12px;" placeholder="Descreva o degrau ${idx + 1}..." aria-label="Degrau ${idx + 1}" />
      <div style="display:flex;flex-direction:column;gap:2px;">
        <button type="button" class="move-step-btn" data-move="-1" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Mover degrau ${idx + 1} para cima" title="Subir">▲</button>
        <button type="button" class="move-step-btn" data-move="1" data-idx="${idx}" ${idx === 6 ? 'disabled' : ''} aria-label="Mover degrau ${idx + 1} para baixo" title="Descer">▼</button>
      </div>
    `;

    // Drag & drop reorder
    row.addEventListener('dragstart', (e) => {
      row.classList.add('dragging');
      e.dataTransfer.setData('text/plain', String(idx));
    });
    row.addEventListener('dragend', () => row.classList.remove('dragging'));
    row.addEventListener('dragover', (e) => e.preventDefault());
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const fromIdx = Number(e.dataTransfer.getData('text/plain'));
      const toIdx = idx;
      if (!Number.isNaN(fromIdx) && swapSteps(appState, fromIdx, toIdx)) {
        saveState(appState);
        renderStage2();
        syncVisuals(false);
        showToast(`Degraus ${fromIdx + 1} e ${toIdx + 1} reorganizados.`);
      }
    });

    container.appendChild(row);
  });

  container.querySelectorAll('.stage2-input').forEach((inp) => {
    inp.addEventListener('focus', () => {
      const idx = Number(inp.dataset.stepIdx);
      appState.activeStep = idx;
      syncVisuals(true);
    });
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.stepIdx);
      appState.steps[idx].title = inp.value;
      saveState(appState);
    });
  });

  container.querySelectorAll('.move-step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const dir = Number(btn.dataset.move);
      if (swapSteps(appState, idx, idx + dir)) {
        saveState(appState);
        renderStage2();
        syncVisuals(false);
      }
    });
  });
}

function renderStage3() {
  const idx = appState.activeStep;
  const step = appState.steps[idx];

  document.getElementById('stage3-step-title').textContent = `Degrau ${idx + 1} de 7`;

  const descInput = document.getElementById('stage3-step-desc');
  if (document.activeElement !== descInput) descInput.value = step.title;

  const selector = document.getElementById('stage3-step-selector');
  selector.innerHTML = '';
  appState.steps.forEach((s, i) => {
    const hasActivity = Boolean((s.reflection && s.reflection.trim()) || (s.outcomeNote && s.outcomeNote.trim()) || s.status !== 'plan');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `step-chip ${i === idx ? 'active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(i === idx));
    btn.setAttribute('aria-label', `Degrau ${i + 1}`);
    btn.innerHTML = `${i + 1}${hasActivity ? '<span class="activity-dot" title="Possui registro"></span>' : ''}`;
    btn.addEventListener('click', () => selectStep(i, true));
    selector.appendChild(btn);
  });

  // Expected difficulty
  const slider = document.getElementById('difficulty-slider');
  slider.value = step.difficulty;
  document.getElementById('difficulty-badge').textContent = `${step.difficulty} / 10`;
  const fillPct = (step.difficulty / 10) * 100;
  slider.style.background = `linear-gradient(90deg, #5eead4 0%, #5eead4 ${fillPct}%, rgba(255,255,255,0.16) ${fillPct}%)`;

  // Actual / perceived difficulty (optional, never requires reduction)
  const actualSlider = document.getElementById('actual-difficulty-slider');
  const actualVal = step.actualDifficulty !== null && step.actualDifficulty !== undefined ? step.actualDifficulty : step.difficulty;
  actualSlider.value = actualVal;
  document.getElementById('actual-difficulty-badge').textContent =
    step.actualDifficulty !== null && step.actualDifficulty !== undefined ? `${step.actualDifficulty} / 10` : 'Não registrado';
  const actualPct = (actualVal / 10) * 100;
  actualSlider.style.background = `linear-gradient(90deg, #f6d38b 0%, #f6d38b ${actualPct}%, rgba(255,255,255,0.16) ${actualPct}%)`;

  // Status choices
  const statusWrap = document.getElementById('stage3-status-options');
  statusWrap.innerHTML = '';
  STATUS_OPTIONS.forEach((opt) => {
    const selected = step.status === opt.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `choice-card ${selected ? 'selected' : ''}`;
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', String(selected));
    card.innerHTML = `
      <span class="choice-radio"><span class="choice-radio-dot"></span></span>
      <span>${opt.label}</span>
    `;
    card.addEventListener('click', () => {
      appState.steps[appState.activeStep].status = opt.id;
      saveState(appState);
      renderStage3();
      syncVisuals(false);
    });
    statusWrap.appendChild(card);
  });

  const refl = document.getElementById('reflection-input');
  if (document.activeElement !== refl) refl.value = step.reflection || '';

  const outcome = document.getElementById('outcome-note-input');
  if (document.activeElement !== outcome) outcome.value = step.outcomeNote || '';
}

function renderStage4() {
  document.getElementById('summary-goal-text').textContent = appState.goal.trim() || 'Objetivo ainda não definido.';
  const list = document.getElementById('summary-steps-list');
  list.innerHTML = '';

  appState.steps.forEach((step, idx) => {
    const statusObj = STATUS_OPTIONS.find((o) => o.id === step.status) || STATUS_OPTIONS[0];
    const card = document.createElement('button');
    card.type = 'button';
    card.style.cssText = 'width:100%;text-align:left;border-radius:14px;background:rgba(8,36,34,0.72);border:1px solid rgba(255,255,255,0.1);padding:11px;cursor:pointer;color:inherit;font-family:inherit;';
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span style="width:24px;height:24px;border-radius:7px;background:rgba(246,211,139,0.15);border:1px solid rgba(246,211,139,0.4);color:#f6d38b;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</span>
          <span style="font-size:12px;font-weight:500;color:#f2f7f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(step.title || `Degrau ${idx + 1}`)}</span>
        </div>
        <span style="font-size:10.5px;color:#8ce6d6;background:rgba(94,234,212,0.1);padding:2px 8px;border-radius:999px;flex-shrink:0;">Prev: ${step.difficulty}/10${step.actualDifficulty !== null && step.actualDifficulty !== undefined ? ` · Real: ${step.actualDifficulty}/10` : ''}</span>
      </div>
      <div style="font-size:11px;color:rgba(180,212,205,0.88);padding-left:32px;margin-top:4px;">
        <span style="color:#7be4d4;">${statusObj.label}</span>
        ${step.reflection ? `<p style="color:rgba(227,242,238,0.92);margin:4px 0 0;font-style:italic;">“${escapeHtml(step.reflection)}”</p>` : ''}
        ${step.outcomeNote ? `<p style="color:rgba(246,211,139,0.9);margin:3px 0 0;">Resultado: ${escapeHtml(step.outcomeNote)}</p>` : ''}
      </div>
    `;
    card.addEventListener('click', () => selectStep(idx, true));
    list.appendChild(card);
  });
}

function renderJournalTab() {
  const select = document.getElementById('journal-step-select');
  select.innerHTML = appState.steps
    .map((s, i) => `<option value="${i}" ${i === appState.activeStep ? 'selected' : ''}>Degrau ${i + 1}: ${escapeHtml(s.title.slice(0, 38))}</option>`)
    .join('');

  const list = document.getElementById('journal-history-list');
  if (!appState.journal.length) {
    list.innerHTML = `<p style="font-size:12px;color:var(--text-muted);text-align:center;padding:16px 8px;">Nenhum registro no diário ainda. Você pode registrar qualquer experiência — independentemente de como se sentiu.</p>`;
    return;
  }

  list.innerHTML = appState.journal
    .map((entry) => {
      const dateStr = new Date(entry.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      return `
        <div style="border-radius:12px;background:rgba(8,32,30,0.72);border:1px solid rgba(154,212,202,0.18);padding:10px 12px;space-y:4px;">
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:10.5px;color:#7be4d4;">
            <span>Degrau ${Number(entry.stepIndex) + 1}</span>
            <span style="color:var(--text-muted);">${dateStr}</span>
          </div>
          <div style="font-size:12px;font-weight:500;color:#f2f7f5;margin-top:2px;">${escapeHtml(entry.stepTitle)}</div>
          ${entry.note ? `<p style="font-size:12px;color:#d8eee9;margin:5px 0 0;line-height:1.4;">${escapeHtml(entry.note)}</p>` : ''}
          ${entry.whatHelped ? `<p style="font-size:11px;color:#f6d38b;margin:4px 0 0;">O que ajudou: ${escapeHtml(entry.whatHelped)}</p>` : ''}
        </div>
      `;
    })
    .join('');
}

function renderTherapistTab() {
  const notesEl = document.getElementById('therapist-notes-input');
  if (document.activeElement !== notesEl) notesEl.value = appState.therapistNotes || '';

  const tbody = document.getElementById('therapist-comparison-body');
  tbody.innerHTML = appState.steps
    .map((s, i) => {
      const st = (STATUS_OPTIONS.find((o) => o.id === s.status) || STATUS_OPTIONS[0]).label;
      const actual = s.actualDifficulty !== null && s.actualDifficulty !== undefined ? `${s.actualDifficulty}/10` : '—';
      return `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:6px 4px;font-weight:600;color:#f6d38b;">${i + 1}</td>
          <td style="padding:6px 4px;color:#e6f4f1;">${escapeHtml(s.title)}</td>
          <td style="padding:6px 4px;text-align:center;">${s.difficulty}/10</td>
          <td style="padding:6px 4px;text-align:center;color:#5eead4;">${actual}</td>
          <td style="padding:6px 4px;font-size:10.5px;color:#b4d4cd;">${st}</td>
        </tr>
      `;
    })
    .join('');

  // Telemetry info
  const metricsEl = document.getElementById('perf-telemetry-text');
  if (metricsEl && gardenScene) {
    const m = gardenScene.getMetrics();
    metricsEl.textContent = `FPS: ${m.fps} · Perfil ativo: ${m.quality} · Draw calls: ${m.drawCalls} · Triângulos: ${m.triangles.toLocaleString('pt-BR')}`;
  }
}

function bindUIEvents() {
  ['therapeutic-panel', 'ambient-card', 'help-modal', 'reset-modal', 'privacy-modal', 'audio-menu', 'cycle-menu', 'nav-menu', 'quality-menu', 'fp-controls-hud', 'guided-hud'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      ['pointerdown', 'wheel', 'touchstart'].forEach((evt) => {
        el.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
      });
    }
  });

  // Panel tabs
  document.querySelectorAll('.panel-tab').forEach((tab) => {
    tab.addEventListener('click', () => setTab(tab.dataset.tab));
  });

  // Stage dots & navigation
  document.querySelectorAll('.stage-dot').forEach((dot) => {
    dot.addEventListener('click', () => setStage(Number(dot.dataset.gotoStage)));
  });

  document.getElementById('goal-input').addEventListener('input', (e) => {
    appState.goal = e.target.value;
    saveState(appState);
  });
  document.getElementById('btn-stage1-next').addEventListener('click', () => setStage(2));
  document.getElementById('btn-stage2-back').addEventListener('click', () => setStage(1));
  document.getElementById('btn-stage2-next').addEventListener('click', () => setStage(3));

  document.getElementById('stage3-step-desc').addEventListener('input', (e) => {
    appState.steps[appState.activeStep].title = e.target.value;
    saveState(appState);
  });

  document.getElementById('difficulty-slider').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    appState.steps[appState.activeStep].difficulty = val;
    document.getElementById('difficulty-badge').textContent = `${val} / 10`;
    const pct = (val / 10) * 100;
    e.target.style.background = `linear-gradient(90deg, #5eead4 0%, #5eead4 ${pct}%, rgba(255,255,255,0.16) ${pct}%)`;
    saveState(appState);
  });

  document.getElementById('actual-difficulty-slider').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    appState.steps[appState.activeStep].actualDifficulty = val;
    document.getElementById('actual-difficulty-badge').textContent = `${val} / 10`;
    const pct = (val / 10) * 100;
    e.target.style.background = `linear-gradient(90deg, #f6d38b 0%, #f6d38b ${pct}%, rgba(255,255,255,0.16) ${pct}%)`;
    saveState(appState);
    syncVisuals(false);
  });

  let rippleDebounce = null;
  document.getElementById('reflection-input').addEventListener('input', (e) => {
    appState.steps[appState.activeStep].reflection = e.target.value;
    saveState(appState);
    syncVisuals(false);
    clearTimeout(rippleDebounce);
    rippleDebounce = setTimeout(() => {
      if (e.target.value.trim().length > 0 && gardenScene) {
        gardenScene.triggerReflectionRipple(appState.activeStep, appState.reducedMotion);
      }
    }, 650);
  });

  document.getElementById('outcome-note-input').addEventListener('input', (e) => {
    appState.steps[appState.activeStep].outcomeNote = e.target.value;
    saveState(appState);
    syncVisuals(false);
  });

  document.getElementById('btn-stage3-back').addEventListener('click', () => setStage(2));
  document.getElementById('btn-stage3-next').addEventListener('click', () => setStage(4));
  document.getElementById('btn-stage4-back').addEventListener('click', () => setStage(3));

  // Journal form
  document.getElementById('btn-journal-save').addEventListener('click', () => {
    const stepIdx = Number(document.getElementById('journal-step-select').value);
    const note = document.getElementById('journal-note-input').value;
    const whatHelped = document.getElementById('journal-helped-input').value;
    if (!note.trim() && !whatHelped.trim()) {
      showToast('Escreva uma observação ou o que ajudou antes de salvar.');
      return;
    }
    const step = appState.steps[stepIdx];
    addJournalEntry(appState, {
      stepIndex: stepIdx,
      expectedDifficulty: step.difficulty,
      actualDifficulty: step.actualDifficulty,
      note,
      whatHelped
    });
    saveState(appState);
    document.getElementById('journal-note-input').value = '';
    document.getElementById('journal-helped-input').value = '';
    renderJournalTab();
    if (gardenScene) gardenScene.triggerReflectionRipple(stepIdx, appState.reducedMotion);
    showToast('Experiência registrada no diário.');
  });

  // Therapist notes
  document.getElementById('therapist-notes-input').addEventListener('input', (e) => {
    appState.therapistNotes = e.target.value;
    saveState(appState);
  });

  // Exports
  const exportJSON = () => {
    const payload = {
      aplicacao: 'Escada da Coragem — Jardins da TCC 2.0',
      exportadoEm: new Date().toISOString(),
      objetivo: appState.goal,
      degraus: appState.steps.map((s, i) => ({
        degrau: i + 1,
        descricao: s.title,
        dificuldadeEsperada: s.difficulty,
        dificuldadePercebida: s.actualDifficulty,
        escolha: (STATUS_OPTIONS.find((o) => o.id === s.status) || STATUS_OPTIONS[0]).label,
        reflexao: s.reflection,
        resultadoPercebido: s.outcomeNote
      })),
      diario: appState.journal,
      notasAcompanhamento: appState.therapistNotes
    };
    downloadFile('escada-da-coragem-v2.json', JSON.stringify(payload, null, 2), 'application/json');
    showToast('Arquivo JSON exportado.');
  };

  const exportTXT = () => {
    const lines = [
      'ESCADA DA CORAGEM — JARDINS DA TCC 2.0',
      `Data: ${new Date().toLocaleDateString('pt-BR')}`,
      '',
      `OBJETIVO: ${appState.goal || '(não preenchido)'}`,
      '',
      'OS SETE DEGRAUS:',
      ...appState.steps.map((s, i) => {
        const st = (STATUS_OPTIONS.find((o) => o.id === s.status) || STATUS_OPTIONS[0]).label;
        const real = s.actualDifficulty !== null && s.actualDifficulty !== undefined ? ` | Percebida: ${s.actualDifficulty}/10` : '';
        return `\nDegrau ${i + 1}: ${s.title}\n  Dificuldade esperada: ${s.difficulty}/10${real}\n  Como avançar: ${st}${s.reflection ? `\n  Reflexão: ${s.reflection}` : ''}${s.outcomeNote ? `\n  Resultado: ${s.outcomeNote}` : ''}`;
      })
    ];
    if (appState.journal.length) {
      lines.push('', 'DIÁRIO DE EXPERIÊNCIAS:');
      appState.journal.forEach((j) => {
        lines.push(`- [${new Date(j.createdAt).toLocaleString('pt-BR')}] Degrau ${j.stepIndex + 1}: ${j.note}${j.whatHelped ? ` (Ajudou: ${j.whatHelped})` : ''}`);
      });
    }
    downloadFile('resumo-escada-da-coragem.txt', lines.join('\n'), 'text/plain;charset=utf-8');
    showToast('Resumo em texto baixado.');
  };

  document.getElementById('btn-export-json').addEventListener('click', exportJSON);
  document.getElementById('btn-export-txt').addEventListener('click', exportTXT);
  document.getElementById('btn-therapist-export').addEventListener('click', exportTXT);

  document.getElementById('btn-export-photo').addEventListener('click', () => {
    if (!gardenScene) {
      showToast('Captura 3D indisponível no modo sem WebGL.');
      return;
    }
    const dataUrl = gardenScene.captureGardenPhoto();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'jardim-escada-da-coragem.png';
    a.click();
    showToast('Foto do jardim salva (sem dados pessoais).');
  });

  // Reset & Data Deletion Modal
  const resetModal = document.getElementById('reset-modal');
  document.getElementById('btn-reset-open').addEventListener('click', () => resetModal.classList.remove('hidden'));
  document.getElementById('btn-privacy-delete').addEventListener('click', () => {
    document.getElementById('privacy-modal').classList.add('hidden');
    resetModal.classList.remove('hidden');
  });
  document.getElementById('btn-reset-cancel').addEventListener('click', () => resetModal.classList.add('hidden'));
  document.getElementById('btn-reset-confirm').addEventListener('click', () => {
    appState = clearAllSavedData();
    saveState(appState);
    resetModal.classList.add('hidden');
    renderUI();
    syncVisuals(false);
    if (gardenScene) gardenScene.updateCameraFraming(false);
    showToast('Todos os dados locais foram excluídos.');
  });

  // Privacy Modal
  const privacyModal = document.getElementById('privacy-modal');
  document.getElementById('btn-privacy-open').addEventListener('click', () => privacyModal.classList.remove('hidden'));
  document.getElementById('btn-privacy-close').addEventListener('click', () => {
    appState.privacyAcknowledged = true;
    saveState(appState);
    privacyModal.classList.add('hidden');
  });

  // Contemplation Mode
  const toggleContemplation = () => {
    const active = document.body.classList.toggle('contemplation-mode');
    document.getElementById('contemplation-overlay').classList.toggle('hidden', !active);
    if (active) showToast('Modo Contemplação ativado.');
  };
  document.getElementById('btn-contemplation').addEventListener('click', toggleContemplation);
  document.getElementById('btn-exit-contemplation').addEventListener('click', toggleContemplation);

  document.getElementById('btn-camera').addEventListener('click', () => {
    if (gardenScene) gardenScene.updateCameraFraming(false);
    showToast('Câmera recentralizada.');
  });

  document.getElementById('btn-motion').addEventListener('click', () => {
    appState.reducedMotion = !appState.reducedMotion;
    saveState(appState);
    renderUI();
    syncVisuals(false);
    showToast(appState.reducedMotion ? 'Movimento reduzido ativado.' : 'Movimento natural restaurado.');
  });

  // Dropdown helpers
  const closeAllDropdowns = () => {
    ['quality-menu', 'cycle-menu', 'nav-menu', 'audio-menu'].forEach((id) => {
      document.getElementById(id).classList.add('hidden');
    });
  };
  const wireDropdown = (btnId, menuId) => {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = menu.classList.contains('hidden');
      closeAllDropdowns();
      if (wasHidden) menu.classList.remove('hidden');
      btn.setAttribute('aria-expanded', String(wasHidden));
    });
  };
  wireDropdown('btn-quality', 'quality-menu');
  wireDropdown('btn-cycle', 'cycle-menu');
  wireDropdown('btn-nav-mode', 'nav-menu');
  wireDropdown('btn-audio-mixer', 'audio-menu');
  window.addEventListener('click', closeAllDropdowns);

  // Quality options
  document.querySelectorAll('.quality-opt').forEach((opt) => {
    opt.addEventListener('click', () => {
      appState.quality = opt.dataset.quality;
      if (gardenScene) gardenScene.applyQuality(appState.quality);
      saveState(appState);
      renderUI();
      closeAllDropdowns();
      showToast(`Qualidade gráfica: ${opt.querySelector('span').textContent}.`);
    });
  });

  // Cycle options
  document.querySelectorAll('.cycle-opt').forEach((opt) => {
    opt.addEventListener('click', () => {
      appState.envCycle = opt.dataset.cycle;
      if (gardenScene) gardenScene.setEnvironmentPreset(appState.envCycle, false);
      saveState(appState);
      renderUI();
      closeAllDropdowns();
      showToast(`Ciclo ambiental: ${opt.querySelector('span').textContent}.`);
    });
  });
  document.getElementById('chk-auto-cycle').addEventListener('change', (e) => {
    appState.autoCycle = e.target.checked;
    saveState(appState);
  });

  // Navigation mode options
  document.querySelectorAll('.nav-mode-opt').forEach((opt) => {
    opt.addEventListener('click', () => {
      appState.navMode = opt.dataset.navMode;
      if (gardenScene) gardenScene.setNavigationMode(appState.navMode);
      saveState(appState);
      renderUI();
      closeAllDropdowns();
      showToast(`Navegação: ${opt.querySelector('span').textContent}.`);
    });
  });

  // Guided HUD controls
  document.getElementById('btn-guided-prev').addEventListener('click', () => selectStep((appState.activeStep + 6) % 7, true));
  document.getElementById('btn-guided-next').addEventListener('click', () => selectStep((appState.activeStep + 1) % 7, true));
  document.getElementById('btn-guided-pause').addEventListener('click', (e) => {
    if (!gardenScene) return;
    gardenScene.guidedPaused = !gardenScene.guidedPaused;
    e.currentTarget.textContent = gardenScene.guidedPaused ? 'Retomar' : 'Pausar';
  });

  // First-person mobile D-pad
  document.querySelectorAll('[data-fp-dir]').forEach((btn) => {
    const dir = btn.dataset.fpDir;
    const setDir = (val) => { if (gardenScene) gardenScene.setFirstPersonKey(dir, val); };
    btn.addEventListener('pointerdown', () => setDir(true));
    btn.addEventListener('pointerup', () => setDir(false));
    btn.addEventListener('pointerleave', () => setDir(false));
  });

  // Sound toggle & spatial mixer sliders
  document.getElementById('btn-sound').addEventListener('click', () => {
    const on = soundscape.toggle();
    appState.audio.enabled = on;
    saveState(appState);
    renderUI();
    showToast(on ? 'Sons do jardim ativados.' : 'Áudio silenciado.');
  });

  ['master', 'breeze', 'stream', 'birds', 'chimes'].forEach((ch) => {
    const slider = document.getElementById(`vol-${ch}`);
    if (!slider) return;
    slider.value = String(Math.round((appState.audio[ch] ?? 0.65) * 100));
    slider.addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      appState.audio[ch] = v;
      soundscape.setVolume(ch, v);
      saveState(appState);
    });
  });

  // Help Modal
  const helpModal = document.getElementById('help-modal');
  const closeHelp = () => helpModal.classList.add('hidden');
  document.getElementById('btn-help').addEventListener('click', () => helpModal.classList.remove('hidden'));
  document.getElementById('btn-help-close').addEventListener('click', closeHelp);
  document.getElementById('btn-help-ok').addEventListener('click', closeHelp);
  helpModal.addEventListener('click', (e) => { if (e.target === helpModal) closeHelp(); });

  // Mobile sheet toggle
  const panel = document.getElementById('therapeutic-panel');
  const mobileToggle = document.getElementById('mobile-sheet-toggle');
  const mobileLabel = document.getElementById('mobile-sheet-label');
  mobileToggle.addEventListener('click', () => {
    const collapsed = panel.classList.toggle('mobile-collapsed');
    mobileLabel.textContent = collapsed ? 'Toque para abrir a Escada da Coragem' : 'Toque para recolher e ver o jardim';
  });

  // Keyboard shortcuts & First-person WASD
  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    const k = e.key.toLowerCase();
    if (appState.navMode === 'firstPerson' && gardenScene) {
      if (k === 'w' || e.key === 'ArrowUp') gardenScene.setFirstPersonKey('forward', true);
      if (k === 's' || e.key === 'ArrowDown') gardenScene.setFirstPersonKey('backward', true);
      if (k === 'a' || e.key === 'ArrowLeft') gardenScene.setFirstPersonKey('left', true);
      if (k === 'd' || e.key === 'ArrowRight') gardenScene.setFirstPersonKey('right', true);
    }

    if (e.key >= '1' && e.key <= '7') {
      selectStep(Number(e.key) - 1, true);
    } else if (k === 'r') {
      if (gardenScene) gardenScene.updateCameraFraming(false);
    } else if (k === 'h') {
      toggleContemplation();
    } else if (e.key === 'Escape') {
      helpModal.classList.add('hidden');
      resetModal.classList.add('hidden');
      privacyModal.classList.add('hidden');
      closeAllDropdowns();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (!gardenScene) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') gardenScene.setFirstPersonKey('forward', false);
    if (k === 's' || e.key === 'ArrowDown') gardenScene.setFirstPersonKey('backward', false);
    if (k === 'a' || e.key === 'ArrowLeft') gardenScene.setFirstPersonKey('left', false);
    if (k === 'd' || e.key === 'ArrowRight') gardenScene.setFirstPersonKey('right', false);
  });
}

window.addEventListener('load', () => {
  const loadingBar = document.getElementById('loading-bar');
  const loadingOverlay = document.getElementById('loading-overlay');

  bindUIEvents();
  renderUI();

  const forceNoWebGL = new URLSearchParams(window.location.search).get('nowebgl') === '1';

  try {
    if (forceNoWebGL) throw new Error('WebGL disabled via query parameter');
    loadingBar.style.width = '70%';
    const container = document.getElementById('canvas-container');
    gardenScene = new CourageGardenScene(container, {
      getState: () => appState,
      isReducedMotion: () => appState.reducedMotion,
      onSelectStep: (idx) => selectStep(idx, true),
      onHoverChange: () => syncVisuals(false),
      onToast: (msg) => showToast(msg),
      onCameraUpdate: (camPos, streamPos) => soundscape.updateSpatialListener(camPos, streamPos)
    });
    gardenScene.setEnvironmentPreset(appState.envCycle, true);
    gardenScene.applyQuality(appState.quality);
    gardenScene.syncStepsVisualState(appState.activeStep, appState.steps, appState.reducedMotion);
    gardenScene.animate();
    isWebGLActive = true;
    loadingBar.style.width = '100%';
  } catch (err) {
    console.warn('WebGL indisponível, ativando modo 2D acessível:', err);
    isWebGLActive = false;
    const fb = document.getElementById('webgl-fallback');
    fb.classList.remove('hidden');
    renderFallback2D(fb, appState, (idx) => selectStep(idx, true));
  }

  setTimeout(() => {
    loadingOverlay.classList.add('hidden-fade');
  }, 350);
});
