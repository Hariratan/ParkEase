const PREFIX = 'parkease:';

function getStore() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readJSON(key, fallback) {
  const store = getStore();
  if (!store) return fallback;
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  const store = getStore();
  if (!store) return false;
  try {
    store.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key) {
  const store = getStore();
  if (!store) return;
  try {
    store.removeItem(PREFIX + key);
  } catch {
    /* storage unavailable — nothing to clean */
  }
}

export function readText(key, fallback = '') {
  const store = getStore();
  if (!store) return fallback;
  try {
    return store.getItem(PREFIX + key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeText(key, value) {
  const store = getStore();
  if (!store) return;
  try {
    store.setItem(PREFIX + key, value);
  } catch {
    /* storage unavailable — preference is not persisted */
  }
}
