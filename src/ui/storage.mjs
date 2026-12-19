import { storageKeys } from './constants.mjs';

export function createStorage() {
  function loadDraft() {
    try {
      const raw = localStorage.getItem(storageKeys.draft);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.markdown === 'string') return parsed;
    } catch {
      // Ignore corrupt local storage entries
    }
    return null;
  }

  function saveDraft({ markdown, fileName = '', activeSlide = 0 }) {
    try {
      localStorage.setItem(storageKeys.draft, JSON.stringify({
        markdown,
        fileName,
        activeSlide,
        updatedAt: Date.now()
      }));
      return true;
    } catch {
      return false;
    }
  }

  function loadPrefs() {
    const defaults = { showNotes: true, mobileTab: 'editor' };
    try {
      const raw = localStorage.getItem(storageKeys.prefs);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(storageKeys.prefs, JSON.stringify(prefs));
    } catch {
      // Ignore quota errors
    }
  }

  return {
    loadDraft,
    saveDraft,
    loadPrefs,
    savePrefs
  };
}
