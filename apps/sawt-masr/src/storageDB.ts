import type { ClonedVoiceProfile, Recording } from './types';

// IndexedDB Helpers for Large Audio Recordings & Voice Approximation Profiles (avoids 5MB localStorage QuotaExceededError)
const DB_NAME = 'egyptian_tts_db';
const DB_VERSION = 2;
const STORE_NAME = 'recordings';
const CLONED_VOICES_STORE = 'cloned_voices';

export function openRecordingsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB غير مدعوم في هذا المتصفح'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CLONED_VOICES_STORE)) {
        db.createObjectStore(CLONED_VOICES_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllRecordingsFromDB(): Promise<Recording[]> {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result || []) as Recording[];
      items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveAllRecordingsToDB(recordingsList: Recording[]): Promise<void> {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const rec of recordingsList) {
      store.put(rec);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllClonedVoicesFromDB(): Promise<ClonedVoiceProfile[]> {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(CLONED_VOICES_STORE)) {
      resolve([]);
      return;
    }
    const tx = db.transaction(CLONED_VOICES_STORE, 'readonly');
    const store = tx.objectStore(CLONED_VOICES_STORE);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result || []) as ClonedVoiceProfile[];
      items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveAllClonedVoicesToDB(voicesList: ClonedVoiceProfile[]): Promise<void> {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(CLONED_VOICES_STORE)) {
      resolve();
      return;
    }
    const tx = db.transaction(CLONED_VOICES_STORE, 'readwrite');
    const store = tx.objectStore(CLONED_VOICES_STORE);
    store.clear();
    for (const v of voicesList) {
      store.put(v);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteClonedVoiceFromDB(id: string): Promise<void> {
  const db = await openRecordingsDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(CLONED_VOICES_STORE)) {
      resolve();
      return;
    }
    const tx = db.transaction(CLONED_VOICES_STORE, 'readwrite');
    const store = tx.objectStore(CLONED_VOICES_STORE);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface StudioBackupBundle {
  version: number;
  exportedAt: string;
  app: 'sawt_masr_studio';
  draftText?: string;
  notes?: string;
  fullScriptText?: string;
  clonedVoices: ClonedVoiceProfile[];
  recordings: Recording[];
}

export function buildStudioBackupBundle(data: {
  draftText?: string;
  notes?: string;
  fullScriptText?: string;
  clonedVoices: ClonedVoiceProfile[];
  recordings: Recording[];
}): StudioBackupBundle {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'sawt_masr_studio',
    draftText: data.draftText || '',
    notes: data.notes || '',
    fullScriptText: data.fullScriptText || '',
    clonedVoices: data.clonedVoices || [],
    recordings: data.recordings || [],
  };
}

export function parseStudioBackupBundle(rawJson: string): StudioBackupBundle {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }
  if (!Array.isArray(parsed.clonedVoices) && !Array.isArray(parsed.recordings)) {
    throw new Error('ملف النسخة الاحتياطية لا يحتوي على تسجيلات أو عينات صوتية صالحة');
  }
  return {
    version: Number(parsed.version) || 1,
    exportedAt: String(parsed.exportedAt || new Date().toISOString()),
    app: 'sawt_masr_studio',
    draftText: typeof parsed.draftText === 'string' ? parsed.draftText : undefined,
    notes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
    fullScriptText: typeof parsed.fullScriptText === 'string' ? parsed.fullScriptText : undefined,
    clonedVoices: Array.isArray(parsed.clonedVoices) ? parsed.clonedVoices : [],
    recordings: Array.isArray(parsed.recordings) ? parsed.recordings : [],
  };
}
