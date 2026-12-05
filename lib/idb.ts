// Call recordings are stored in the visitor's browser (IndexedDB), keyed by call id.
const DB = "cc-recordings";
const STORE = "audio";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function saveAudio(id: string, blob: Blob) {
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(blob, id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    return true;
  } catch { return false; }
}

export async function getAudio(id: string): Promise<Blob | null> {
  try {
    const db = await open();
    return await new Promise((res) => {
      const r = db.transaction(STORE).objectStore(STORE).get(id);
      r.onsuccess = () => res((r.result as Blob) || null);
      r.onerror = () => res(null);
    });
  } catch { return null; }
}

export async function clearAudio() {
  try {
    const db = await open();
    db.transaction(STORE, "readwrite").objectStore(STORE).clear();
  } catch { /* nothing stored */ }
}
