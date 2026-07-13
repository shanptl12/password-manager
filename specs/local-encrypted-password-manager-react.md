# Local Encrypted Password Manager (PWA) — React + TypeScript

## Why
No backend, local-only password manager that installs on any device (desktop or mobile, any OS) via "Add to Home Screen" / "Install app," so credentials never leave the device and no server/hosting cost or liability is incurred. Migrated from a vanilla JS implementation to React + TypeScript for maintainable component structure and compile-time type safety around vault data and crypto boundaries.

## What
A single-page PWA (React + TypeScript, built with Vite) that lets the user set a master password, then add/search/edit/delete login entries, all encrypted client-side and stored in IndexedDB. Includes an encrypted JSON export/import flow and a README covering setup, build, deployment, and install. Done when: vault data is never persisted unencrypted, all 8 tasks below pass their verify steps, `tsc --noEmit` passes with no errors, and the built app installs and works offline across major browsers (Chrome, Safari, Edge, Firefox) on both desktop and mobile.

## Context

**Relevant files (all new):**
- `index.html` — Vite entry HTML, holds `<div id="root">` and loads `src/main.tsx`
- `src/main.tsx` — React entry point, mounts `<App />`
- `src/App.tsx` — top-level view switch (setup / lock / vault) driven by `VaultContext`
- `src/types.ts` — shared TS types: `VaultEntry`, `VaultBlob`, `ExportFile`, `LockState`, etc.
- `src/crypto.ts` — all WebCrypto calls: key derivation, encrypt/decrypt, salt/IV generation (typed, pure, no DOM/IndexedDB references)
- `src/storage.ts` — IndexedDB wrapper: get/put/delete vault blob, get/put salt, get/put wrapped biometric key
- `src/context/VaultContext.tsx` — React Context + reducer holding derived key (in memory only), decrypted entries array, lock state; exposes actions (`unlock`, `lock`, `addEntry`, `updateEntry`, `deleteEntry`, `setSearchQuery`)
- `src/hooks/useAutoLock.ts` — idle timer + `visibilitychange` hook that dispatches `lock`
- `src/components/SetupScreen.tsx` — first-run master password creation
- `src/components/LockScreen.tsx` — master password entry + conditional biometric unlock button
- `src/components/VaultView.tsx` — unlocked view: renders `SearchBar`, `EntryList`, add-entry trigger
- `src/components/SearchBar.tsx` — search input, filters via context
- `src/components/EntryList.tsx` — renders filtered entries
- `src/components/EntryForm.tsx` — add/edit form: label/url/username/password/notes, masked field + reveal toggle, copy-to-clipboard (clears after ~30s)
- `src/components/PasswordGenerator.tsx` — length + charset options, wired into `EntryForm`
- `src/components/SettingsPanel.tsx` — biometric enable/disable toggle, export/import triggers
- `src/export.ts` — encrypted export/import logic (JSON file read/write, separate password prompt), imported by `SettingsPanel`
- `src/biometric.ts` — WebAuthn registration/authentication, PRF feature detection, wrap/unwrap vault key
- `src/styles.css` — minimal responsive styling (mobile-first, scales up to desktop), plain CSS imported once in `main.tsx`
- `public/manifest.json` — PWA manifest (served as-is by Vite)
- `public/sw.js` — hand-written service worker, cache-first for the built app shell (served as-is by Vite)
- `public/icons/icon-192.png`, `public/icons/icon-512.png` — placeholder app icons
- `vite.config.ts` — Vite config (React plugin, relative `base` for GitHub Pages)
- `tsconfig.json` — strict TypeScript config
- `package.json` — deps: `react`, `react-dom`, devDeps: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`
- `README.md` — security model, local dev, build, GitHub Pages deploy, install instructions (desktop + mobile, any OS), backup
- `CLAUDE.md` / `AGENTS.md` — persistent cross-session memory: running log of what's been built, exact exported function signatures **and types** by each file, and decisions made during implementation (see "Cross-session memory protocol" below)

**Cross-session memory protocol:**
Each task below is implemented in a separate session with no chat history carried over. At the **start** of every task, before writing any code: if `CLAUDE.md` (if using Claude) or `AGENTS.md` (if using opencode/codex) is not already loaded in context, check the working directory root for it and read it fully — if neither exists, create one. At the **end** of every task, after the verify step passes, update that file with: which task was just completed, the exact exported function/component signatures (names, params, return/prop types) of any files touched, and any decisions made that aren't already in this spec's "Key decisions already made" list. This file is the substitute for chat memory — treat it as the single source of truth for "what already exists and how do I call it," and always prefer reading the actual file contents on disk over assumptions when the two might differ.

**Patterns to follow:**
- Functional components + hooks only — no class components
- All crypto isolated in `src/crypto.ts` so components never touch raw key material directly — they call `crypto.ts` functions (via context actions) and get ciphertext/plaintext back
- Shared domain types live in `src/types.ts` and are imported everywhere rather than re-declared per file
- State lives in one `VaultContext` + reducer, not scattered `useState` across components — components read via a `useVault()` hook and dispatch actions, they don't call `storage.ts`/`crypto.ts` directly
- **Add explanatory comments to all source files created or modified, following the same style as existing comments:** explain **why** each section exists (design rationale, security considerations, non-obvious behavior), not just **what** it does. Every exported function, non-trivial component, and important decision point must have a comment. Config files (`package.json`, `tsconfig.json`, `vite.config.ts`) cannot contain inline JSON comments — do not add comments to them; their content should be self-evident from the file structure. CSS uses `/* */` block comments for section headers.

**Key decisions already made:**
- **Build tooling:** Vite + `@vitejs/plugin-react` + TypeScript in strict mode; this replaces the original "no build step" constraint — a build step is now required and expected
- **State management:** React Context + `useReducer`, no external state library (no Redux/Zustand/Jotai)
- **Styling:** one plain global `styles.css`, no CSS-in-JS (styled-components/emotion) and no UI kit (MUI/Chakra/AntD)
- **Service worker:** hand-authored `public/sw.js`, not generated via `vite-plugin-pwa` — kept as a plain static file for full control and zero extra dependency
- PBKDF2 (SHA-256, ≥250,000 iterations) for key derivation; AES-GCM 256-bit for encryption; fresh random 12-byte IV per encryption op; 16-byte random salt generated once per vault
- One ciphertext blob in IndexedDB holding the entire vault (decrypt-all-on-unlock model), not per-entry encryption — simpler, fine at personal-vault scale
- Auto-lock after 5 minutes idle or on `visibilitychange` to hidden, implemented as a hook that dispatches a `lock` action
- Export file is itself encrypted (PBKDF2+AES-GCM again, user-supplied export password, may differ from master password) — never export plaintext JSON
- Export format is versioned: `{ format, version, salt, iv, ciphertext }` (all base64 except format/version)
- Search matches only on label/URL/username metadata, never on decrypted password/notes content
- Biometric unlock is opt-in via WebAuthn PRF extension: a passkey wraps the vault key (derived from master password), feature-detected at runtime, never the sole unlock path — master password is always a working fallback
- No password recovery, no sync, no backend — explicitly out of scope
- GitHub Pages deploy uses `base: './'` in `vite.config.ts` (relative asset paths) so the built `dist/` works from any subpath without hardcoding a repo name

## Constraints
**Must:**
- Use Web Crypto API (`crypto.subtle`) only — no third-party crypto libraries
- Keep everything client-side; zero network calls from app code
- Use TypeScript strict mode (`strict: true` in `tsconfig.json`); no `any` in `crypto.ts`, `storage.ts`, or `types.ts`
- Build with Vite to a static `dist/` folder deployable as static files as-is

**Must not:**
- Never write plaintext password/notes to IndexedDB, localStorage, or any export file
- Never log key material, derived keys, or plaintext vault contents to console
- Don't add a state management library, CSS-in-JS library, or component/UI kit — React + plain CSS only
- Don't use class components
- Don't implement cloud sync or browser autofill integration
- Don't make biometric unlock mandatory or the sole unlock path — master password must always remain a working fallback

**Out of scope:**
- Cross-device sync
- Browser extension / autofill integration
- Password breach-checking or strength-scoring against external services (no network calls)
- Multi-vault / multi-user support
- Automated test suite (manual verify steps only, matching original scope)

## Tasks

### T1: Project scaffold + crypto core

**Do:** Check for `CLAUDE.md`/`AGENTS.md` at the project root; create one if absent (see Cross-session memory protocol above). Scaffold the Vite + React + TypeScript project: `package.json`, `vite.config.ts` (with `base: './'`), `tsconfig.json` (strict), `index.html`, `src/main.tsx` (mounts an empty placeholder `<App />`), `src/App.tsx` (stub). Implement `src/types.ts` with initial shared types (`VaultEntry`, `Base64String`). Implement `src/crypto.ts` with: `deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey>`, `generateSalt(): Uint8Array`, `generateIV(): Uint8Array`, `encrypt(key: CryptoKey, plaintextObj: unknown): Promise<{iv: string; ciphertext: string}>` (base64), `decrypt<T>(key: CryptoKey, iv: string, ciphertext: string): Promise<T>` (throws on auth failure). Pure functions, no DOM/IndexedDB references. After verifying, update the memory file with `crypto.ts`'s exact exported function signatures and `npm run dev` / `npm run build` commands.

**Files:** `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/types.ts`, `src/crypto.ts`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `npm run dev` starts without errors, blank page loads with no console errors. `tsc --noEmit` passes. Manual: in browser console (or a scratch `.ts` snippet run via the dev server), derive a key from a test password+salt, encrypt a sample object, decrypt it back, confirm round-trip equality; confirm decrypt with wrong password throws.

### T2: Storage layer

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for T1's actual `crypto.ts` exports before starting. Extend `src/types.ts` with `VaultBlob { iv: string; ciphertext: string }` and `WrappedKeyRecord` (for T6). Implement `src/storage.ts` wrapping IndexedDB: store/retrieve the salt (separate, unencrypted — salts aren't secret), store/retrieve the single encrypted vault blob, and `hasVault(): Promise<boolean>` to decide lock-screen vs. setup-screen on load. Call `navigator.storage.persist()` on init and expose whether it was granted via an async getter. After verifying, update the memory file with `storage.ts`'s exact exported function signatures.

**Files:** `src/storage.ts`, `src/types.ts`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `tsc --noEmit` passes. Manual: save a vault blob, reload page, confirm `hasVault()` returns true and retrieved blob matches what was saved.

### T3: Vault state + lock/unlock screens

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for T1's `crypto.ts` exports (`deriveKey`, `generateSalt`, `encrypt`, `decrypt`) and T2's `storage.ts` exports (salt get/put, vault blob get/put, `hasVault()`) before starting — use those exact function names/signatures, don't guess. Implement `src/context/VaultContext.tsx`: a reducer holding `{ status: 'setup' | 'locked' | 'unlocked', vaultKey: CryptoKey | null, entries: VaultEntry[], searchQuery: string }`, with actions for `SETUP`, `UNLOCK`, `LOCK`, plus a `useVault()` hook for consumers. Implement `src/hooks/useAutoLock.ts` (5-minute idle timer + `visibilitychange` listener, dispatches `LOCK`, clears `vaultKey` from context state). Build `src/components/SetupScreen.tsx` (first run, sets master password, explicit "cannot be recovered" warning) and `src/components/LockScreen.tsx` (enter master password to unlock, generic error on failure). Wire `App.tsx` to render the correct screen based on `status`. After verifying, update the memory file with: `VaultContext`'s exact state shape and action types (T6 will need to store a wrapped key without duplicating the vault key), and `useVault()`'s return shape.

**Files:** `src/context/VaultContext.tsx`, `src/hooks/useAutoLock.ts`, `src/components/SetupScreen.tsx`, `src/components/LockScreen.tsx`, `src/App.tsx`, `src/styles.css`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `tsc --noEmit` passes. Manual: set master password → reload page → unlock with correct password succeeds → unlock attempt with wrong password shows generic error → leave tab hidden/idle past timeout → returns to lock screen.

### T4: Vault CRUD UI

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for T3's `VaultContext` action types and state shape before starting. Build `src/components/VaultView.tsx` (renders `EntryList` + an "Add entry" trigger), `src/components/EntryList.tsx` (renders `entries` from context), `src/components/EntryForm.tsx` (add/edit form: label/url/username/password/notes, masked password field with reveal toggle, copy-to-clipboard that clears clipboard after ~30s), `src/components/PasswordGenerator.tsx` (length + charset options, wired into `EntryForm`). Add `ADD_ENTRY` / `UPDATE_ENTRY` / `DELETE_ENTRY` actions to `VaultContext`, each re-encrypting and persisting the full vault via `storage.ts` after mutating in-memory `entries`. After verifying, update the memory file with the new action types and each new component's prop signatures.

**Files:** `src/components/VaultView.tsx`, `src/components/EntryList.tsx`, `src/components/EntryForm.tsx`, `src/components/PasswordGenerator.tsx`, `src/context/VaultContext.tsx`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `tsc --noEmit` passes. Manual: add 2 entries → reload page → unlock, see both entries → edit one, confirm change persists after reload → delete one, confirm it's gone after reload → reveal + copy a password, confirm clipboard clears after ~30s.

### T5: Search

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for T4's `EntryList` prop shape and `VaultContext` state before starting — the search filter must derive from the same `entries`/`searchQuery` state, not duplicate the render path. Build `src/components/SearchBar.tsx` (persistent search input above `EntryList` in `VaultView`), dispatching a `SET_SEARCH_QUERY` action; `EntryList` filters on `searchQuery` against label, URL, and username fields only (case-insensitive substring match), computed via `useMemo`. After verifying, update the memory file noting where the filtered-list derivation lives in case later tasks need to trigger a re-filter (e.g. after import).

**Files:** `src/components/SearchBar.tsx`, `src/components/EntryList.tsx`, `src/context/VaultContext.tsx`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `tsc --noEmit` passes. Manual: with 3+ entries of varying labels, type a partial label match and confirm only matching entries render; clear search and confirm full list returns.

### T6: Export / Import

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for T1's `encrypt`/`decrypt`/`deriveKey`/`generateSalt` signatures, T2's vault blob storage functions, and T3/T4's `VaultContext` state and actions before starting. Add `ExportFile` type to `types.ts`: `{ format: string; version: number; salt: string; iv: string; ciphertext: string }`. Implement `src/export.ts` with `exportVault(entries: VaultEntry[], exportPassword: string): Promise<Blob>` and `importVault(file: File, importPassword: string): Promise<VaultEntry[]>` (throws generic error on decrypt failure). Add a `SettingsPanel.tsx` section with export button (prompts for export password, triggers download of the returned blob as `.json`) and import button (accepts a file, prompts for its password, asks "merge" or "replace", dispatches an `IMPORT_ENTRIES` action that writes into `VaultContext` and persists via `storage.ts`). After verifying, update the memory file with `export.ts`'s exact exported function signatures.

**Files:** `src/export.ts`, `src/components/SettingsPanel.tsx`, `src/context/VaultContext.tsx`, `src/types.ts`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `tsc --noEmit` passes. Manual: export vault with entries → clear/replace vault → import the exported file with correct password → confirm entries restored; attempt import with wrong password shows generic decryption-failed error.

### T7: Biometric unlock (opt-in, WebAuthn PRF)

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for T3's exact location of the derived vault key in `VaultContext` (this task wraps that same key — do not re-derive or duplicate it) and T2's storage functions before starting. Implement `src/biometric.ts`: `isPRFSupported(): Promise<boolean>` (feature-detect by attempting a credential creation with the `prf` extension and checking `extensionResults.prf?.enabled`), `registerBiometric(vaultKey: CryptoKey): Promise<void>` (registers a passkey via `navigator.credentials.create()` with the `prf` extension, derives a wrapping key from the PRF output via HKDF, encrypts `vaultKey`, stores the wrapped key + credential ID via `storage.ts`), `unlockWithBiometric(): Promise<CryptoKey>` (calls `navigator.credentials.get()` with the `prf` extension, derives the same wrapping key, unwraps and returns the vault key), `disableBiometric(): Promise<void>` (deletes the stored wrapped key and credential). Add a `SettingsPanel` toggle ("Enable Face/Touch ID unlock," only shown when `isPRFSupported()` resolves true) and a "Unlock with Face ID / Touch ID" button on `LockScreen` shown only when a wrapped key exists in storage. Master password field and button on `LockScreen` must always remain visible and functional regardless of biometric availability. After verifying, update the memory file with `biometric.ts`'s exported function signatures and the IndexedDB key names used for the wrapped key/credential ID.

**Files:** `src/biometric.ts`, `src/components/SettingsPanel.tsx`, `src/components/LockScreen.tsx`, `src/storage.ts`, `CLAUDE.md`/`AGENTS.md`

**Verify:** `tsc --noEmit` passes. Manual: on a device/browser with PRF support (e.g. Mac/iPhone Safari 18+, or Android Chrome), enable biometric unlock, lock the app, unlock via biometric prompt successfully. Then confirm master password unlock still works on the same vault. On a browser without PRF support (or via feature-flag override), confirm the biometric option is simply not shown and password-only flow is unaffected.

### T8: PWA shell + README

**Do:** If `CLAUDE.md`/`AGENTS.md` isn't already in context, read it for the full inventory of what was built across T1–T7 before writing the README, so it accurately reflects the real implementation rather than just this spec's plan. Add `public/manifest.json` (name, short_name, 192/512 icons, `display: standalone`, theme/background colors), `public/sw.js` (cache-first service worker caching the built app-shell assets for offline use — reference the hashed filenames Vite produces in `dist/`, or precache the app-shell route and let runtime caching pick up hashed assets), placeholder icons in `public/icons/`. Link the manifest and register the service worker from `index.html`/`main.tsx`. Write `README.md`: security model in plain language (including how biometric unlock works and that it's strictly additive to the master password, never a replacement), local dev run commands (`npm install`, `npm run dev`), build command (`npm run build`), GitHub Pages deploy steps (`npm run build` then publish `dist/`), install steps for both desktop (Chrome/Edge "Install app" icon) and mobile (Android Chrome "Add to Home Screen" / "Install app"; iOS Safari "Add to Home Screen"), how to enable/disable biometric unlock and which browsers/OS versions currently support it, backup/restore via export-import, and known limitations (no sync between installs/devices, browsers may evict site storage if the app goes unused for a long time — recommend periodic export, with a note that this risk is more pronounced on iOS Safari than Chrome/Android/desktop).

**Files:** `public/manifest.json`, `public/sw.js`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `index.html`, `src/main.tsx`, `README.md`

**Verify:** `npm run build` succeeds. Serve `dist/` over a local static server, load in Chrome, confirm install prompt / manifest passes Lighthouse PWA installability check; go offline (DevTools) and reload, confirm app still loads.

## Done
- [ ] All 8 tasks' verify steps pass
- [ ] `tsc --noEmit` passes with zero errors on the final codebase
- [ ] `CLAUDE.md`/`AGENTS.md` exists and has a per-task entry for all 8 tasks with accurate, current function/component signatures for every file
- [ ] Manual: full flow on desktop (Chrome/Edge) — build, deploy `dist/` to GitHub Pages, open URL, install via browser install icon, set master password, add/search/edit/delete an entry, export, clear data, import, confirm restore
- [ ] Manual: full flow on at least one mobile browser (Android Chrome or iOS Safari) — same install-and-use flow via "Add to Home Screen" / "Install app"
- [ ] Manual: on a PRF-capable device, enable biometric unlock, lock, unlock via biometric, then confirm master password still unlocks the same vault afterward
- [ ] Manual: confirm no plaintext password ever appears in IndexedDB (inspect via DevTools Application tab) or in the exported file (open exported JSON in a text editor, confirm only ciphertext/iv/salt fields)
- [ ] No console errors on load, unlock, or lock
