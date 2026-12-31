/**
 * Local Storage + IndexedDB persistence layer.
 * Cleanly isolated so migrating to Firestore + Cloud Storage in the future
 * only requires swapping this module.
 */

const SETTINGS_KEY = 'svs_settings_v1';
const PROJECTS_KEY = 'svs_projects_v1';
const ACTIVE_PROJECT_KEY = 'svs_active_project_v1';
const VAULT_KEY = 'svs_voice_vault_v1';

const DB_NAME = 'StoryVoiceStudioAudioDB';
const DB_VERSION = 1;
const AUDIO_STORE = 'audio_blobs';

export const DEFAULT_SETTINGS = {
  apiKey: '',
  uiLang: 'km',
  defaultModel: 'gemini-3.8-flash-tts',
  lineGapMs: 300,
  sceneGapMs: 700,
  stripTagsInSrt: true,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadProjects() {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjects(projects) {
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export function loadActiveProjectId() {
  return localStorage.getItem(ACTIVE_PROJECT_KEY) || '';
}

export function saveActiveProjectId(id) {
  localStorage.setItem(ACTIVE_PROJECT_KEY, id);
}

export function loadVoiceVault() {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveVoiceVault(vault) {
  localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
}

// --- IndexedDB Audio Store ---

function openAudioDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function audioKey(projectId, lineId) {
  return `${projectId}::${lineId}`;
}

export async function saveAudioBlob(projectId, lineId, blob) {
  const db = await openAudioDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    tx.objectStore(AUDIO_STORE).put(blob, audioKey(projectId, lineId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioBlob(projectId, lineId) {
  const db = await openAudioDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readonly');
    const req = tx.objectStore(AUDIO_STORE).get(audioKey(projectId, lineId));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAudioBlob(projectId, lineId) {
  const db = await openAudioDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    tx.objectStore(AUDIO_STORE).delete(audioKey(projectId, lineId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProjectAudios(projectId) {
  const db = await openAudioDB();
  const prefix = `${projectId}::`;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    const store = tx.objectStore(AUDIO_STORE);
    const req = store.openCursor();
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        if (String(cursor.key).startsWith(prefix)) {
          cursor.delete();
        }
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
