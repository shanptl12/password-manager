# Password Manager v2 — Cross-session Memory

## T1: Project scaffold + crypto core (2026-07-04)

### Files created
- `package.json` — Vite + React 18 + TypeScript, `npm run dev`/`build`/`preview` scripts
- `vite.config.ts` — React plugin, `base: './'` for relative asset paths
- `tsconfig.json` — strict mode, JSX react-jsx, ESNext target/module
- `index.html` — Vite entry, `<div id="root">`, loads `src/main.tsx`
- `src/main.tsx` — mounts `<App />` into `#root`
- `src/App.tsx` — minimal stub returning `<h1>Password Manager</h1>`
- `src/types.ts` — `VaultEntry`, `Base64String` types
- `src/crypto.ts` — see signatures below

### `src/crypto.ts` exported signatures
```typescript
export function generateSalt(): Uint8Array;
export function generateIV(): Uint8Array;
export function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey>;
export function encrypt(key: CryptoKey, plaintextObj: unknown): Promise<{ iv: Base64String; ciphertext: Base64String }>;
export function decrypt<T>(key: CryptoKey, iv: Base64String, ciphertext: Base64String): Promise<T>;
```

### `src/types.ts` exports
```typescript
export type Base64String = string;
export interface VaultEntry {
  id: string;
  label: string;
  url: string;
  username: string;
  password: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}
```

### Decisions
- Crypto is pure (no DOM/IndexedDB references)
- 16-byte salt, 12-byte IV, PBKDF2-SHA256 250k iterations, AES-GCM 256-bit
- All functions are `async` returning `Promise`
- `encrypt` accepts `unknown` to allow any JSON-serializable object
- `decrypt` is generic `<T>` and throws on auth failure
- No `any` in `crypto.ts` or `types.ts`

## T2: Storage layer (2026-07-04)

### Files created
- `src/storage.ts` — IndexedDB wrapper, see signatures below

### Files modified
- `src/types.ts` — added `VaultBlob`, `WrappedKeyRecord`

### `src/types.ts` additions
```typescript
export interface VaultBlob {
  iv: Base64String;
  ciphertext: Base64String;
}

export interface WrappedKeyRecord {
  credentialId: string;
  wrappedKey: Base64String;
  iv: Base64String;
}
```

### `src/storage.ts` exported signatures
```typescript
export function initStorage(): Promise<void>;
export function isPersistent(): boolean | null;
export function getSalt(): Promise<Uint8Array | null>;
export function putSalt(salt: Uint8Array): Promise<void>;
export function getVaultBlob(): Promise<VaultBlob | null>;
export function putVaultBlob(blob: VaultBlob): Promise<void>;
export function hasVault(): Promise<boolean>;
export function getWrappedKeyRecord(): Promise<WrappedKeyRecord | null>;
export function putWrappedKeyRecord(record: WrappedKeyRecord): Promise<void>;
export function deleteWrappedKeyRecord(): Promise<void>;
```

### Decisions
- IndexedDB database name: `password-manager-v2`, version 1
- Three object stores: `salt`, `vault`, `wrapped-key`
- `hasVault()` checks both salt and vault blob existence
- Salt stored as `number[]` (since `Uint8Array` can't be directly structured-cloned in all browsers)
- `initStorage()` calls `navigator.storage.persist()` and caches result; `isPersistent()` returns the cached value
- Internal `get`/`put`/`del` helpers abstract the IDB boilerplate

## T3: Vault state + lock/unlock screens (2026-07-04)

### Files created
- `src/context/VaultContext.tsx` — see signatures below
- `src/hooks/useAutoLock.ts` — see signature below
- `src/components/SetupScreen.tsx` — no props
- `src/components/LockScreen.tsx` — no props
- `src/styles.css` — plain CSS, imported once in `main.tsx`

### Files modified
- `src/types.ts` — added `LockState` type
- `src/App.tsx` — renders correct screen based on `status`
- `src/main.tsx` — imports `./styles.css`

### `src/types.ts` additions
```typescript
export type LockState = 'setup' | 'locked' | 'unlocked';
```

### `src/context/VaultContext.tsx` exported API
```typescript
// State shape (accessed via useVault().state):
interface VaultState {
  status: LockState;
  vaultKey: CryptoKey | null;   // only non-null when unlocked
  entries: VaultEntry[];        // only populated when unlocked
  searchQuery: string;
  loading: boolean;             // true during init check
}

// Action types (internal to reducer, not exported):
type VaultAction =
  | { type: 'INIT'; hasVault: boolean }
  | { type: 'SETUP'; vaultKey: CryptoKey }
  | { type: 'UNLOCK'; vaultKey: CryptoKey; entries: VaultEntry[] }
  | { type: 'LOCK' }
  | { type: 'SET_SEARCH_QUERY'; query: string };

// Component-facing API:
export function VaultProvider({ children }: { children: ReactNode }): JSX.Element;

export function useVault(): {
  state: VaultState;
  setupVault: (password: string) => Promise<void>;   // generates salt+key, encrypts [], persists, dispatches SETUP
  unlockVault: (password: string) => Promise<void>;   // reads salt from storage, derives key, decrypts, dispatches UNLOCK; throws on wrong password
  lockVault: () => void;                               // dispatches LOCK, clears vaultKey
  setSearchQuery: (query: string) => void;
};
```

### `src/hooks/useAutoLock.ts` exported signature
```typescript
export function useAutoLock(lockFn: () => void, isActive: boolean): void;
// When isActive === true: resets 5-min timer on mousemove/mousedown/keydown/touchstart/scroll,
// locks immediately on visibilitychange to hidden.
```

### Decisions
- `VaultProvider` calls `initStorage()` + `hasVault()` on mount in one `useEffect`; while loading, `AppInner` renders "Loading…"
- `setupVault` encrypts an empty array `[]` as the initial vault blob
- `unlockVault` throws on any failure (wrong password, missing data); `LockScreen` catches and shows generic "Incorrect password" message
- `LockScreen` shows a loading state while `unlockVault` is in progress to prevent double-submit
- `SetupScreen` enforces minimum 4-char password and confirms match before creating vault
- `encrypt` (from `crypto.ts`) generates a fresh IV internally each call
- Auto-lock interval is 5 minutes (hardcoded in `useAutoLock.ts`)

## T4: Vault CRUD UI (2026-07-04)

### Files created
- `src/components/VaultView.tsx` — unlocked container, toggles between entry list and add/edit form
- `src/components/EntryList.tsx` — renders entries from context with edit/delete buttons
- `src/components/EntryForm.tsx` — add/edit form with masked password, reveal toggle, copy-to-clipboard (30s clear), password generator integration
- `src/components/PasswordGenerator.tsx` — configurable length (8-64) + charset toggles (upper/lower/digits/symbols), uses `crypto.getRandomValues`

### Files modified
- `src/context/VaultContext.tsx` — added `ADD_ENTRY`/`UPDATE_ENTRY`/`DELETE_ENTRY` action types; added `addEntry`/`updateEntry`/`deleteEntry` async callbacks using refs for current vaultKey/entries; each re-encrypts full vault and persists via `storage.ts`
- `src/App.tsx` — imports and renders `<VaultView />` instead of placeholder
- `src/styles.css` — added styles for vault-view, entry cards, entry form, password generator, small/danger/cancel buttons

### `src/context/VaultContext.tsx` additions
```typescript
// New action types added:
// | { type: 'ADD_ENTRY'; entry: VaultEntry }
// | { type: 'UPDATE_ENTRY'; entry: VaultEntry }
// | { type: 'DELETE_ENTRY'; id: string }

// New methods on useVault():
// addEntry: (entry: VaultEntry) => Promise<void>;
// updateEntry: (entry: VaultEntry) => Promise<void>;
// deleteEntry: (id: string) => Promise<void>;
//
// Each method: reads current vaultKey/entries from refs, mutates array,
// re-encrypts full vault via encrypt(), persists via putVaultBlob(),
// then dispatches to reducer (state only updates after successful persist).
```

### New component prop types
```typescript
// VaultView — no props (reads/writes VaultContext directly)
// EntryList:
interface EntryListProps {
  onEdit: (entry: VaultEntry) => void;
  onDelete: (id: string) => Promise<void>;
}
// EntryForm:
interface EntryFormProps {
  initialEntry: VaultEntry | null;  // null = add mode
  onSave: (entry: VaultEntry) => Promise<void>;
  onCancel: () => void;
}
// PasswordGenerator:
interface PasswordGeneratorProps {
  onGenerate: (password: string) => void;
}
```

### Decisions
- CRUD callbacks (`addEntry`/`updateEntry`/`deleteEntry`) use refs (`vaultKeyRef`/`entriesRef`) to always read current state without recreating callbacks on every render
- All mutations re-encrypt the full entries array (one-ciphertext-blob model) before persisting — state is only updated after successful IndexedDB write
- `EntryList` shows label/url/username only (no plaintext password exposure in list view)
- Clipboard is cleared after ~30 seconds via `navigator.clipboard.writeText('')` (best-effort, errors silently caught)
- `PasswordGenerator` uses `crypto.getRandomValues` (secure RNG) — no `Math.random`
- Entry IDs generated via `crypto.randomUUID()`

## T5: Search (2026-07-04)

### Files created
- `src/components/SearchBar.tsx` — see prop type below

### Files modified
- `src/components/EntryList.tsx` — added `useMemo`-based filter on `searchQuery` matching label/URL/username (case-insensitive substring)
- `src/components/VaultView.tsx` — replaced inline search `<input>` with `<SearchBar />`

### Component signatures
```typescript
// SearchBar — no props (reads setSearchQuery from VaultContext)
export default function SearchBar(): JSX.Element;
```

### Decisions
- Filter is computed via `useMemo` in `EntryList`, deriving from `entries` + `searchQuery` already in `VaultContext` state — no duplication of render path
- Empty state differentiates: "No entries yet" when there are zero entries, "No entries match your search." when filter returns empty but vault has entries
- Search is case-insensitive and matches against label, URL, and username only (not password/notes) — consistent with spec

## T6: Export / Import (2026-07-04)

### Files created
- `src/export.ts` — see signatures below
- `src/components/SettingsPanel.tsx` — see prop type below

### Files modified
- `src/types.ts` — added `ExportFile` type
- `src/context/VaultContext.tsx` — added `IMPORT_ENTRIES` action + `importEntries` callback
- `src/components/VaultView.tsx` — added settings button and conditional SettingsPanel render

### `src/types.ts` additions
```typescript
export interface ExportFile {
  format: string;
  version: number;
  salt: Base64String;
  iv: Base64String;
  ciphertext: Base64String;
}
```

### `src/export.ts` exported signatures
```typescript
export function exportVault(entries: VaultEntry[], exportPassword: string): Promise<Blob>;
export function importVault(file: File, importPassword: string): Promise<VaultEntry[]>;
```

### `src/components/SettingsPanel.tsx` prop type
```typescript
interface SettingsPanelProps {
  onClose: () => void;
}
```

### `src/context/VaultContext.tsx` additions
```typescript
// New action type added:
// | { type: 'IMPORT_ENTRIES'; entries: VaultEntry[] }

// New method on useVault():
// importEntries: (entries: VaultEntry[]) => Promise<void>;
// Replaces all entries (encrypts full array, persists, dispatches IMPORT_ENTRIES).
```

### Decisions
- Export uses a separate password (independent from master password), derived via PBKDF2+AES-GCM (same as vault encryption)
- Export format is versioned JSON envelope: `{ format, version, salt, iv, ciphertext }`
- Merge strategy on import: imported entries overwrite existing entries with matching IDs (id-based dedup), non-conflicting entries are appended
- Import prompts user with `window.confirm` for merge vs replace; password entry via `window.prompt`
- SettingsPanel uses a hidden `<input type="file">` triggered by button click for file selection
- No file size restrictions since vaults are typically small (personal password manager)

## T7: Biometric unlock (opt-in, WebAuthn PRF) (2026-07-04)

### Files created
- `src/biometric.ts` — WebAuthn PRF registration, authentication, feature detection, see signatures below

### Files modified
- `src/types.ts` — added `salt` field to `WrappedKeyRecord` (PRF eval input)
- `src/crypto.ts` — `deriveKey` now produces extractable keys (needed for wrapping via `exportKey`)
- `src/context/VaultContext.tsx` — added `hasBiometric` state, `SET_HAS_BIOMETRIC` action, `INIT` now checks for wrapped key; added `setupBiometric`, `unlockBiometric`, `disableBiometric` methods
- `src/components/LockScreen.tsx` — added biometric unlock button (shown when `state.hasBiometric` is true)
- `src/components/SettingsPanel.tsx` — added biometric enable/disable section (shown when PRF supported)
- `src/styles.css` — added `.lock-screen__biometric`, `.btn-biometric` styles

### `src/types.ts` changes
```typescript
// WrappedKeyRecord now includes salt (PRF eval input, 32 bytes base64):
export interface WrappedKeyRecord {
  credentialId: string;
  wrappedKey: Base64String;
  iv: Base64String;
  salt: Base64String;   // added in T7 — must be same value for register + authenticate
}
```

### `src/crypto.ts` changes
- `deriveKey` extractable parameter changed from `false` to `true` so the vault key's raw bytes can be exported (`crypto.subtle.exportKey`) and wrapped under a PRF-derived key for biometric unlock.

### `src/biometric.ts` exported signatures
```typescript
export function isPRFSupported(): Promise<boolean>;
  // Feature-detect by attempting a lightweight credential creation with the prf extension.
  // Checks extensionResults.prf?.enabled. Result cached for the session.

export function registerBiometric(vaultKey: CryptoKey): Promise<void>;
  // Two-step: creates a resident passkey with PRF extension, then immediately authenticates
  // to retrieve the PRF output. Derives an AES-GCM wrapping key from the PRF output (HMAC-SHA256),
  // exports vaultKey raw bytes, encrypts them, and persists via storage.putWrappedKeyRecord().

export function unlockWithBiometric(): Promise<CryptoKey>;
  // Reads wrapped key record from storage, calls navigator.credentials.get() with the prf extension,
  // retrieves PRF output, derives the same wrapping key, decrypts and re-imports the vault key.

export function disableBiometric(): Promise<void>;
  // Deletes the stored wrapped key record via storage.deleteWrappedKeyRecord().
```

### `src/context/VaultContext.tsx` additions
```typescript
// State additions:
// hasBiometric: boolean;  // whether a wrapped key record exists in storage

// New action types:
// | { type: 'SET_HAS_BIOMETRIC'; hasBiometric: boolean }
// INIT payload expanded: { type: 'INIT'; hasVault: boolean; hasBiometric: boolean }

// New methods on useVault():
// setupBiometric: () => Promise<void>;
//   Calls biometric.registerBiometric(vaultKeyRef.current), dispatches SET_HAS_BIOMETRIC(true).
// unlockBiometric: () => Promise<void>;
//   Calls biometric.unlockWithBiometric(), reads vault blob from storage, decrypts via decrypt(),
//   dispatches UNLOCK with vaultKey + entries.
// disableBiometric: () => Promise<void>;
//   Calls biometric.disableBiometric(), dispatches SET_HAS_BIOMETRIC(false).
```

### Component changes
- `LockScreen`: reads `state.hasBiometric` from context; when true, renders an "Unlock with Face ID / Touch ID" button that calls `unlockBiometric()`. Master password field always visible and functional regardless.
- `SettingsPanel`: calls `isPRFSupported()` on mount via useEffect; if PRF supported or biometric already enabled, shows a section with enable/disable button. Enable calls `setupBiometric()`, disable calls `disableBiometric()`.

### Decisions
- PRF feature detection creates a temporary credential (the only reliable way to check extension support); result is cached per session to avoid repeated prompts
- `registerBiometric` requires two user-verification prompts (create + get) because PRF output is only released during authentication, not credential creation — this is a one-time setup cost
- Vault key is now extractable (`deriveKey` extractable=true) so `crypto.subtle.exportKey('raw', vaultKey)` works for wrapping — the key was already in process memory, so extractable vs non-extractable doesn't materially change the security model
- Master password unlock remains fully functional regardless of biometric enrollment status
- Disabling biometric deletes the wrapped key record but cannot programmatically delete the WebAuthn passkey (user must do so via OS settings)
- `WrappedKeyRecord.type.salt` stores the 32-byte PRF eval input needed to reproduce the same PRF output during authentication

## T8: PWA shell + README (2026-07-04)

### Files created
- `public/manifest.json` — PWA manifest (name, short_name, display standalone, 192/512 icons, theme/background colors)
- `public/sw.js` — cache-first service worker, precaches app shell on install, caches hashed assets on first fetch, cleans old caches on activate
- `public/icons/icon-192.png` — blue key-shaped placeholder icon (192×192)
- `public/icons/icon-512.png` — blue key-shaped placeholder icon (512×512)
- `README.md` — security model, local dev, build, deploy, PWA install, biometric support, backup/restore, known limitations

### Files modified
- `index.html` — added `<meta name="theme-color">`, `<meta name="apple-mobile-web-app-capable">`, `<meta name="apple-mobile-web-app-status-bar-style">`, `<link rel="apple-touch-icon">`, `<link rel="manifest">`
- `src/main.tsx` — added service worker registration (`navigator.serviceWorker.register('./sw.js')`) after load event

### PWA file details

#### `public/manifest.json`
```json
{
  "name": "Password Manager",
  "short_name": "Passwords",
  "description": "A local-only encrypted password manager. Credentials never leave your device.",
  "start_url": ".",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#1a73e8",
  "icons": [
    { "src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```

#### `public/sw.js` exported behavior
```typescript
// No exports — service worker is a static file with event handlers:
// install: precaches ./ and ./index.html, calls skipWaiting()
// activate: deletes old caches, calls clients.claim()
// fetch: cache-first for all GET requests; uncached responses are fetched and cached
```

### Decisions
- Service worker uses cache-first strategy — safe because Vite hashes asset filenames for cache busting
- App shell (`./` and `./index.html`) precached at install time; all other assets cached on first fetch
- Service worker registered after `window.load` to avoid blocking initial render
- Icons generated programmatically as simple PNG files (blue background with white key shape) — no external image dependency
- `README.md` written after reading all existing source files to accurately reflect the real implementation
- Known limitations documented prominently (no sync, storage eviction on iOS Safari, no password recovery)
