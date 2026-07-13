import type { VaultBlob, WrappedKeyRecord } from './types';

// IndexedDB database configuration — single database with three object stores
const DB_NAME = 'password-manager-v2';
const DB_VERSION = 1;

// Open (or create) the IndexedDB database
// Creates the three object stores on first run via onupgradeneeded
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('salt')) db.createObjectStore('salt');
      if (!db.objectStoreNames.contains('vault')) db.createObjectStore('vault');
      if (!db.objectStoreNames.contains('wrapped-key')) db.createObjectStore('wrapped-key');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Generic read helper: get a value by key from a named object store
function get<T>(storeName: string, key: string): Promise<T | null> {
  return (async () => {
    const db = await openDB();
    return new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  })();
}

// Generic write helper: put a value by key into a named object store
function put<T>(storeName: string, key: string, value: T): Promise<void> {
  return (async () => {
    const db = await openDB();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  })();
}

// Generic delete helper: remove a value by key from a named object store
function del(storeName: string, key: string): Promise<void> {
  return (async () => {
    const db = await openDB();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  })();
}

// Cached result of navigator.storage.persist() — null = not yet checked
let _persistent: boolean | null = null;

// Initialize the storage layer: request persistent storage (browser may grant or deny)
// Must be called once before any other storage function
export async function initStorage(): Promise<void> {
  if (navigator.storage?.persist) {
    _persistent = await navigator.storage.persist();
  }
}

// Returns whether persistent storage was granted (null = init not called yet)
export function isPersistent(): boolean | null {
  return _persistent;
}

// Fixed keys used within each object store (single-entry stores)
const SALT_ID = 'vault-salt';
const VAULT_ID = 'vault-blob';
const WRAPPED_KEY_ID = 'wrapped-key-record';

// Retrieve the vault salt as a Uint8Array
// Salt is stored as number[] because Uint8Array isn't directly structured-cloneable in all browsers
export async function getSalt(): Promise<Uint8Array | null> {
  const raw = await get<number[]>('salt', SALT_ID);
  return raw ? new Uint8Array(raw) : null;
}

// Store the vault salt (converted from Uint8Array to number[] for IndexedDB compatibility)
export async function putSalt(salt: Uint8Array): Promise<void> {
  await put('salt', SALT_ID, Array.from(salt));
}

// Retrieve the encrypted vault blob (IV + ciphertext, both base64)
export async function getVaultBlob(): Promise<VaultBlob | null> {
  return get<VaultBlob>('vault', VAULT_ID);
}

// Store the encrypted vault blob
export async function putVaultBlob(blob: VaultBlob): Promise<void> {
  await put('vault', VAULT_ID, blob);
}

// Check whether a vault exists by verifying both salt and blob are present
// Used on app load to decide between setup (first run) and lock screen (returning user)
export async function hasVault(): Promise<boolean> {
  const [salt, blob] = await Promise.all([getSalt(), getVaultBlob()]);
  return salt !== null && blob !== null;
}

// Retrieve the wrapped key record (credential ID + wrapped vault key + IV) used for biometric unlock
export async function getWrappedKeyRecord(): Promise<WrappedKeyRecord | null> {
  return get<WrappedKeyRecord>('wrapped-key', WRAPPED_KEY_ID);
}

// Store a wrapped key record (created during biometric registration)
export async function putWrappedKeyRecord(record: WrappedKeyRecord): Promise<void> {
  await put('wrapped-key', WRAPPED_KEY_ID, record);
}

// Delete the wrapped key record (called when biometric unlock is disabled)
export async function deleteWrappedKeyRecord(): Promise<void> {
  await del('wrapped-key', WRAPPED_KEY_ID);
}
