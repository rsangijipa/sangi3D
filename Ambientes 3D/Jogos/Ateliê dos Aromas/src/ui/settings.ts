// "Ajustes" panel: graphics quality, adaptive resolution, FPS readout,
// accessibility (large text, high contrast), volume and keyboard shortcuts.
import { button, el, line, note, section } from './widgets.js';
import { PROFILES, currentFps, detectQuality, dynamicScale, saveSettings, settings, type QualityId } from '../core/Quality';
import { setVolume, setChannelVolume } from '../audio/Sound';
import { saveStore } from '../persistence/SaveStore';
import { downloadRecovery } from './Recovery';
import { G } from '../core/state.js';
import { switchProfile } from '../gameplay/tycoon/runtime';

const sec = (t: string, s?: string) => section(t, s) as HTMLElement;
const graphicsReadout = () => `${currentFps()} FPS · resolução ${Math.round(dynamicScale * 100)}%`;

export function refreshGraphicsReadout(): void {
  const readout = document.getElementById('graphics-readout');
  if (readout) readout.textContent = graphicsReadout();
}

export function renderSettings(rerender: () => void): HTMLElement {
  const p = sec('Ajustes', 'Qualidade gráfica, acessibilidade e controles. Valem só para este dispositivo.');
  p.append(el('h3', 'Gráficos'));
  const sel = el('select') as HTMLSelectElement;
  sel.setAttribute('aria-label', 'Qualidade gráfica');
  const auto = el('option', `Automático (${PROFILES[detectQuality()].name})`) as HTMLOptionElement;
  auto.value = 'auto';
  sel.append(auto);
  for (const q of Object.values(PROFILES)) {
    const o = el('option', `${q.name} · ${q.fps} FPS${q.shadows ? ' · sombras' : ''}${q.bloom ? ' · brilho' : ''}`) as HTMLOptionElement;
    o.value = q.id;
    sel.append(o);
  }
  sel.value = settings.quality;
  sel.onchange = () => {
    settings.quality = sel.value as QualityId | 'auto';
    saveSettings();
    rerender();
  };
  p.append(sel);
  const toggle = (label: string, key: 'adaptive' | 'showFps' | 'bigText' | 'contrast') =>
    p.append(button(`${settings[key] ? '✓' : '○'} ${label}`, () => { settings[key] = !settings[key]; saveSettings(); rerender(); }, settings[key] ? 'wide active' : 'wide'));
  toggle('Resolução adaptativa (reduz quando o jogo fica lento)', 'adaptive');
  toggle('Mostrar FPS', 'showFps');
  if (settings.showFps) {
    const readout = el('p', graphicsReadout(), 'small');
    readout.id = 'graphics-readout';
    p.append(readout);
  }

  p.append(el('h3', 'Acessibilidade'));
  toggle('Texto grande', 'bigText');
  toggle('Alto contraste', 'contrast');
  const vol = el('input') as HTMLInputElement;
  vol.type = 'range';
  vol.min = '0';
  vol.max = '100';
  vol.value = String(Math.round(settings.volume * 100));
  vol.setAttribute('aria-label', 'Volume');
  vol.oninput = () => {
    settings.volume = +vol.value / 100;
    setVolume(settings.volume);
    saveSettings();
  };
  p.append(el('p', 'Volume', 'small'), vol);
  for (const [label, key, channel] of [
    ['Ambiente', 'ambienceVolume', 'ambience'], ['Ferramentas', 'toolsVolume', 'tools'], ['Interface e narração', 'uiVolume', 'ui'],
  ] as const) {
    const slider = el('input') as HTMLInputElement;
    slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.value = String(settings[key] * 100);
    slider.setAttribute('aria-label', `Volume: ${label}`);
    slider.oninput = () => { settings[key] = +slider.value / 100; setChannelVolume(channel, settings[key]); saveSettings(); };
    p.append(el('p', label, 'small'), slider);
  }

  if ((G as any).S.tycoon) {
    p.append(el('h3', 'Modo de jogo'));
    note(p, 'O Império e o Ateliê clássico guardam progressos separados.');
    p.append(button('Voltar ao Ateliê clássico', () => void switchProfile('classico'), 'wide'));
  }

  p.append(el('h3', 'Atalhos de teclado'));
  [['1 a 9, 0', 'Abrir abas'], ['← →', 'Girar a câmera'], ['+ −', 'Aproximar / afastar'], ['Home', 'Restaurar enquadramento'], ['P', 'Mostrar ou ocultar o painel'], ['K', 'Pausar ou retomar o ateliê'], ['M', 'Ligar ou desligar o som']].forEach(([k, v]) => line(p, k, v));
  note(p, 'No celular: arraste com um dedo para girar, use dois dedos para zoom e toque nas ferramentas para usá-las.');
  if (saveStore.recovery.length) {
    p.append(el('h3', 'Recuperação de progresso'));
    note(p, 'Um registro inválido foi preservado. Você pode guardar uma cópia para recuperação.');
    p.append(button('Exportar registros de recuperação', downloadRecovery, 'wide'));
  }
  return p;
}
