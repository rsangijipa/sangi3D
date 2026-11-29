/**
 * Gerenciador de persistência local, exportação/importação JSON e migração v1 -> v2.
 */

import { validateState, migrateState } from '../sim/EcosystemSimulation.js';

const STORAGE_KEY_V2 = 'estufa-v2';
const STORAGE_KEY_V1 = 'estufa-v1';

export class SaveManager {
  saveLocal(state) {
    try {
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
      return { ok: true, message: 'Jardim salvo neste navegador' };
    } catch {
      return { ok: false, message: 'Armazenamento indisponível. Exporte JSON.' };
    }
  }

  restoreLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_V2) || localStorage.getItem(STORAGE_KEY_V1);
      if (!raw) return { ok: false, message: 'Nenhum jardim salvo' };
      const parsed = JSON.parse(raw);
      if (!validateState(parsed)) throw new Error('Dados inválidos');
      const migrated = migrateState(parsed);
      return { ok: true, state: migrated, message: 'Jardim restaurado' };
    } catch (err) {
      return { ok: false, message: err.message || 'Falha ao restaurar' };
    }
  }

  exportJSON(state) {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'estufa-projeto.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async importJSON(file) {
    if (!file) throw new Error('Nenhum arquivo selecionado');
    if (file.size > 350000) throw new Error('Arquivo grande demais');
    const parsed = JSON.parse(await file.text());
    if (!validateState(parsed)) throw new Error('Arquivo incompatível ou dados inválidos.');
    return migrateState(parsed);
  }
}
