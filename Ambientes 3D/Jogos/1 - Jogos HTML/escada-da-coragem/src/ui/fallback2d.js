/**
 * Functional Non-WebGL 2D Garden Fallback
 * Provides a calm, illustrated 7-step path when WebGL is unavailable or disabled.
 */
export function renderFallback2D(container, state, onSelectStep) {
  if (!container) return;
  const active = state.activeStep;

  const stepsHtml = state.steps
    .slice()
    .reverse()
    .map((step, revIdx) => {
      const idx = 6 - revIdx;
      const isSelected = idx === active;
      const hasNote = Boolean((step.reflection && step.reflection.trim()) || (step.outcomeNote && step.outcomeNote.trim()) || step.status !== 'plan');
      return `
        <button type="button" class="fallback-step-btn ${isSelected ? 'active' : ''}" data-fallback-step="${idx}" aria-pressed="${isSelected}">
          <span style="width:34px;height:34px;border-radius:10px;background:${isSelected ? '#5eead4' : 'rgba(246,211,139,0.16)'};color:${isSelected ? '#072624' : '#f6d38b'};border:1px solid rgba(246,211,139,0.45);display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0;">
            ${idx + 1}
          </span>
          <div style="flex:1;min-width:0;">
            <div style="font-size:13px;font-weight:600;color:#f2f7f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeText(step.title || `Degrau ${idx + 1}`)}
            </div>
            <div style="font-size:11px;color:rgba(197,226,219,0.78);margin-top:2px;">
              Dificuldade prevista: ${step.difficulty}/10 ${hasNote ? '· Com registro' : ''}
            </div>
          </div>
          ${hasNote ? '<span style="width:8px;height:8px;border-radius:50%;background:#f6d38b;" title="Possui registro"></span>' : ''}
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="glass-panel fallback-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <span style="font-size:10px;text-transform:uppercase;letter-spacing:0.18em;color:#7be4d4;font-weight:600;">Modo Jardim Ilustrado (Sem WebGL)</span>
          <h2 class="font-serif-display" style="margin:4px 0 0;font-size:22px;color:#f6d38b;">Trilha dos Sete Degraus</h2>
        </div>
        <span style="font-size:11px;color:#cde4de;background:rgba(94,234,212,0.12);border:1px solid rgba(94,234,212,0.28);padding:4px 10px;border-radius:999px;">
          100% Funcional
        </span>
      </div>
      <p style="font-size:12.5px;color:#d6eae5;line-height:1.5;margin:0 0 16px;">
        Seu dispositivo está exibindo a versão acessível sem WebGL. Todos os recursos terapêuticos — hierarquia reorganizável, diário, expectativas e resultados, exportação e privacidade — permanecem totalmente disponíveis.
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${stepsHtml}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-fallback-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.fallbackStep);
      onSelectStep(idx);
    });
  });
}

function escapeText(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
