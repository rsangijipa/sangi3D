/**
 * JournalManager — localStorage-backed exploration journal.
 * Schema v1: entries[] = { id, type, timestamp, zone, title, content, photo? }
 * AE fix: handles corrupted/missing data gracefully.
 */
export class JournalManager {
  static STORAGE_KEY = 'ae_journal_v1';

  constructor() {
    this._entries = [];
    this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(JournalManager.STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this._entries = parsed.filter(e =>
          e && typeof e === 'object' && typeof e.id === 'string'
        );
      }
    } catch (err) {
      // Corrupted data: start fresh
      this._entries = [];
      try { localStorage.removeItem(JournalManager.STORAGE_KEY); } catch (_) {}
    }
  }

  _save() {
    try {
      localStorage.setItem(JournalManager.STORAGE_KEY, JSON.stringify(this._entries));
    } catch (_) {}
  }

  addEntry({ type = 'note', zone = '', title = '', content = '', photo = null } = {}) {
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      timestamp: new Date().toISOString(),
      zone,
      title,
      content,
      photo: photo ?? undefined,
    };
    this._entries.unshift(entry);
    this._save();
    return entry;
  }

  getEntries() {
    return [...this._entries];
  }

  deleteEntry(id) {
    this._entries = this._entries.filter(e => e.id !== id);
    this._save();
  }

  clearAll() {
    this._entries = [];
    this._save();
  }

  exportJSON() {
    return JSON.stringify({ schema: 'ae_journal_v1', entries: this._entries }, null, 2);
  }

  get count() {
    return this._entries.length;
  }
}
