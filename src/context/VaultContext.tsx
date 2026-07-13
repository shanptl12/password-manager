import { createContext, useContext, useReducer, useCallback, useEffect, useRef, type ReactNode } from 'react';
import type { VaultEntry, LockState } from '../types';
import * as storage from '../storage';
import { generateSalt, deriveKey, encrypt, decrypt } from '../crypto';
import * as biometric from '../biometric';

// All possible state transitions for the vault
type VaultAction =
  | { type: 'INIT'; hasVault: boolean; hasBiometric: boolean }
  | { type: 'SETUP'; vaultKey: CryptoKey }
  | { type: 'UNLOCK'; vaultKey: CryptoKey; entries: VaultEntry[] }
  | { type: 'LOCK' }
  | { type: 'SET_SEARCH_QUERY'; query: string }
  | { type: 'SET_HAS_BIOMETRIC'; hasBiometric: boolean }
  | { type: 'ADD_ENTRY'; entry: VaultEntry }
  | { type: 'UPDATE_ENTRY'; entry: VaultEntry }
  | { type: 'DELETE_ENTRY'; id: string }
  | { type: 'IMPORT_ENTRIES'; entries: VaultEntry[] };

// Central vault state — single source of truth for the entire app
interface VaultState {
  status: LockState;
  vaultKey: CryptoKey | null;   // non-null only when unlocked (held only in memory, never persisted)
  entries: VaultEntry[];        // decrypted entries, populated on unlock, empty before first setup
  searchQuery: string;
  loading: boolean;             // true during the async init check (is there a vault in IndexedDB?)
  hasBiometric: boolean;        // whether a wrapped key record exists in storage (for LockScreen biometric button)
}

const initialState: VaultState = {
  status: 'locked',
  vaultKey: null,
  entries: [],
  searchQuery: '',
  loading: true,
  hasBiometric: false,
};

// Pure reducer — all state transitions are explicit and traceable
function vaultReducer(state: VaultState, action: VaultAction): VaultState {
  switch (action.type) {
    case 'INIT':
      return { ...state, status: action.hasVault ? 'locked' : 'setup', loading: false, hasBiometric: action.hasBiometric };
    case 'SETUP':
      return { ...state, status: 'unlocked', vaultKey: action.vaultKey, entries: [] };
    case 'UNLOCK':
      return { ...state, status: 'unlocked', vaultKey: action.vaultKey, entries: action.entries };
    case 'LOCK':
      return { ...state, status: 'locked', vaultKey: null };
    case 'SET_SEARCH_QUERY':
      return { ...state, searchQuery: action.query };
    case 'SET_HAS_BIOMETRIC':
      return { ...state, hasBiometric: action.hasBiometric };
    case 'ADD_ENTRY':
      return { ...state, entries: [...state.entries, action.entry] };
    case 'UPDATE_ENTRY':
      return { ...state, entries: state.entries.map(e => e.id === action.entry.id ? action.entry : e) };
    case 'DELETE_ENTRY':
      return { ...state, entries: state.entries.filter(e => e.id !== action.id) };
    case 'IMPORT_ENTRIES':
      return { ...state, entries: action.entries };
    default:
      return state;
  }
}

// Context value shape exposed via useVault() hook
interface VaultContextValue {
  state: VaultState;
  setupVault: (password: string) => Promise<void>;      // creates salt, derives key, encrypts [], persists
  unlockVault: (password: string) => Promise<void>;      // reads salt+blob from storage, derives key, decrypts
  lockVault: () => void;                                  // locks the vault, clears key from memory
  setSearchQuery: (query: string) => void;
  addEntry: (entry: VaultEntry) => Promise<void>;        // adds entry, re-encrypts full vault, persists
  updateEntry: (entry: VaultEntry) => Promise<void>;     // updates entry in-place, re-encrypts, persists
  deleteEntry: (id: string) => Promise<void>;             // removes entry, re-encrypts, persists
  importEntries: (entries: VaultEntry[]) => Promise<void>;// replaces all entries, re-encrypts, persists
  setupBiometric: () => Promise<void>;                    // registers a passkey via PRF, wraps vault key, persists
  unlockBiometric: () => Promise<void>;                   // authenticates via PRF, unwraps vault key, decrypts vault
  disableBiometric: () => Promise<void>;                  // deletes the stored wrapped key record
}

const VaultContext = createContext<VaultContextValue | null>(null);

// Provides vault state and async action methods to the entire component tree
// On mount: initializes storage, checks for existing vault, dispatches INIT
export function VaultProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(vaultReducer, initialState);

  // Refs always hold the latest vaultKey and entries so async callbacks
  // (which are created once with useCallback) always read current values
  const vaultKeyRef = useRef<CryptoKey | null>(null);
  vaultKeyRef.current = state.vaultKey;
  const entriesRef = useRef<VaultEntry[]>([]);
  entriesRef.current = state.entries;

  // Init check: must complete before the first render decides which screen to show
  useEffect(() => {
    (async () => {
      await storage.initStorage();
      const [exists, wrappedKey] = await Promise.all([
        storage.hasVault(),
        storage.getWrappedKeyRecord(),
      ]);
      dispatch({ type: 'INIT', hasVault: exists, hasBiometric: wrappedKey !== null });
    })();
  }, []);

  // Create a brand-new vault with the given master password
  // Generates salt + derives key, encrypts an empty array, persists both salt and blob
  const setupVault = useCallback(async (password: string) => {
    const salt = generateSalt();
    const vaultKey = await deriveKey(password, salt);
    const blob = await encrypt(vaultKey, []);
    await Promise.all([
      storage.putSalt(salt),
      storage.putVaultBlob(blob),
    ]);
    dispatch({ type: 'SETUP', vaultKey });
  }, []);

  // Unlock an existing vault with the given master password
  // Reads salt from storage, re-derives the key, decrypts the blob
  // Throws on any failure (wrong password, missing data, tampered ciphertext)
  const unlockVault = useCallback(async (password: string) => {
    const salt = await storage.getSalt();
    if (!salt) throw new Error('No vault found');
    const vaultKey = await deriveKey(password, salt);
    const blob = await storage.getVaultBlob();
    if (!blob) throw new Error('No vault found');
    const entries = await decrypt<VaultEntry[]>(vaultKey, blob.iv, blob.ciphertext);
    dispatch({ type: 'UNLOCK', vaultKey, entries });
  }, []);

  // Lock the vault — clears the derived key from memory
  // The encrypted blob remains in IndexedDB, ready for the next unlock
  const lockVault = useCallback(() => {
    dispatch({ type: 'LOCK' });
  }, []);

  // Update the search filter string (matched against label/URL/username in EntryList)
  const setSearchQuery = useCallback((query: string) => {
    dispatch({ type: 'SET_SEARCH_QUERY', query });
  }, []);

  // Add a new entry, re-encrypt the full vault, persist, then update state
  // Re-encrypts the entire entries array since the vault is one ciphertext blob
  const addEntry = useCallback(async (entry: VaultEntry) => {
    const key = vaultKeyRef.current;
    if (!key) throw new Error('Vault is locked');
    const updated = [...entriesRef.current, entry];
    const blob = await encrypt(key, updated);
    await storage.putVaultBlob(blob);
    dispatch({ type: 'ADD_ENTRY', entry });
  }, []);

  // Replace an existing entry (matched by id), re-encrypt, persist, then update state
  const updateEntry = useCallback(async (entry: VaultEntry) => {
    const key = vaultKeyRef.current;
    if (!key) throw new Error('Vault is locked');
    const updated = entriesRef.current.map(e => e.id === entry.id ? entry : e);
    const blob = await encrypt(key, updated);
    await storage.putVaultBlob(blob);
    dispatch({ type: 'UPDATE_ENTRY', entry });
  }, []);

  // Remove an entry by id, re-encrypt the remaining entries, persist, then update state
  const deleteEntry = useCallback(async (id: string) => {
    const key = vaultKeyRef.current;
    if (!key) throw new Error('Vault is locked');
    const updated = entriesRef.current.filter(e => e.id !== id);
    const blob = await encrypt(key, updated);
    await storage.putVaultBlob(blob);
    dispatch({ type: 'DELETE_ENTRY', id });
  }, []);

  // Replace all entries (e.g. after import), re-encrypt the full vault, persist, then update state
  const importEntries = useCallback(async (entries: VaultEntry[]) => {
    const key = vaultKeyRef.current;
    if (!key) throw new Error('Vault is locked');
    const blob = await encrypt(key, entries);
    await storage.putVaultBlob(blob);
    dispatch({ type: 'IMPORT_ENTRIES', entries });
  }, []);

  // Register biometric unlock: creates a passkey with PRF, wraps the current vault key, persists
  const setupBiometric = useCallback(async () => {
    const key = vaultKeyRef.current;
    if (!key) throw new Error('Vault is locked');
    await biometric.registerBiometric(key);
    dispatch({ type: 'SET_HAS_BIOMETRIC', hasBiometric: true });
  }, []);

  // Unlock the vault via biometric (PRF): unwraps the vault key, decrypts the vault blob, dispatches UNLOCK
  const unlockBiometric = useCallback(async () => {
    const vaultKey = await biometric.unlockWithBiometric();
    const blob = await storage.getVaultBlob();
    if (!blob) throw new Error('No vault found');
    const entries = await decrypt<VaultEntry[]>(vaultKey, blob.iv, blob.ciphertext);
    dispatch({ type: 'UNLOCK', vaultKey, entries });
  }, []);

  // Disable biometric unlock: deletes the wrapped key record from storage
  const disableBiometric = useCallback(async () => {
    await biometric.disableBiometric();
    dispatch({ type: 'SET_HAS_BIOMETRIC', hasBiometric: false });
  }, []);

  return (
    <VaultContext.Provider value={{ state, setupVault, unlockVault, lockVault, setSearchQuery, addEntry, updateEntry, deleteEntry, importEntries, setupBiometric, unlockBiometric, disableBiometric }}>
      {children}
    </VaultContext.Provider>
  );
}

// Hook for consuming components — provides both state and action methods
// Must be used within a <VaultProvider> (throws a descriptive error if not)
export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within a VaultProvider');
  return ctx;
}
