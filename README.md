# Password Manager

A local-only, encrypted password manager that runs entirely in your browser. No server, no backend, no network calls — your credentials never leave your device.

## Security model

Everything is encrypted before it touches disk. There is no server, no sync, and no network communication from app code.

**Encryption at rest:** Your vault (all entries) is encrypted as a single AES-GCM 256-bit ciphertext blob stored in IndexedDB. The encryption key is derived from your master password via PBKDF2-SHA256 with 250,000 iterations and a random 16-byte salt. Each encryption operation uses a fresh random 12-byte IV. Without the correct master password, the vault contents cannot be decrypted.

**In memory:** The derived key exists only in process memory while the vault is unlocked. Locking the vault (manually, after 5 minutes of inactivity, or when the browser tab is hidden) clears the key from memory. The encrypted blob remains in IndexedDB ready for the next unlock.

**Biometric unlock (opt-in):** On supported devices, you can enable biometric unlock via the WebAuthn PRF extension. This creates a passkey that wraps your vault key. When you authenticate with Face ID / Touch ID / Windows Hello, the PRF output is used to derive a wrapping key that decrypts the vault key. This is strictly additive to the master password — the master password always remains a working fallback. Disabling biometric unlock deletes the wrapped key record, but the passkey itself must be deleted via your OS settings.

**Export:** Exported vault files are independently encrypted with a separate password (may differ from the master password). Export files are never plaintext.

**What is NOT protected against:** This app cannot protect against an attacker who has physical access to your unlocked device while the vault is open, a compromised browser/extension that can read process memory, or keyloggers capturing your master password at input time. These are inherent limitations of any client-side-only encryption app.

## Quick start

```bash
npm install
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173`).

## Build for production

```bash
npm run build
```

Output goes to `dist/`. This is a static site — serve it with any HTTP server.

## Deploy to GitHub Pages

```bash
npm run build
# Then publish the dist/ directory as a GitHub Pages site
# (Settings → Pages → Source → GitHub Actions, or push dist/ to gh-pages branch)
```

The `base: './'` config in `vite.config.ts` ensures the app works from any subpath without configuration changes.

## Install as a PWA (Add to Home Screen)

The app is a Progressive Web App (PWA) and can be installed on any supported device for a native-app-like experience with offline support.

### Desktop (Chrome / Edge)

1. Open the app in Chrome or Edge.
2. Click the install icon in the address bar (or menu → Cast, save, and share → Install page as app).
3. The app opens in its own window with no browser chrome.

### Android (Chrome)

1. Open the app in Chrome.
2. Tap the menu (⋮) → "Add to Home Screen" or "Install app".
3. Follow the prompts. The app appears on your home screen with its own icon.

### iOS (Safari)

1. Open the app in Safari.
2. Tap the Share button (square with arrow).
3. Scroll down and tap "Add to Home Screen".
4. Name the app and tap "Add". It appears on your home screen.

**Note:** On iOS, the app must be opened from the home screen icon (not Safari) for offline support and standalone mode.

## Biometric unlock support

Biometric unlock uses the WebAuthn PRF (Password-Recorded Function) extension, which is currently supported on:

| Platform | Browser | Support |
|---|---|---|
| macOS 14+ | Safari 18+ | Yes |
| iOS / iPadOS 18+ | Safari | Yes |
| Android | Chrome (recent versions) | Yes |
| Windows 10/11 | Edge / Chrome (with Windows Hello) | Partial |
| Linux | — | Not supported |

The option is only shown when PRF support is detected at runtime. On unsupported browsers, the master password is the only unlock method.

### Enabling biometric unlock

1. Unlock the vault with your master password.
2. Open Settings (gear icon) → "Biometric unlock".
3. Click "Enable biometric unlock" and follow your device's authentication prompt.
4. On subsequent lock screens, a biometric unlock button appears.

### Disabling biometric unlock

1. Unlock the vault → Settings → "Disable biometric unlock".
2. The wrapped key record is deleted. To fully remove the passkey from your device, use your OS settings (iCloud Keychain / Windows Hello / Android Settings).

## Backup and restore

Use the export/import feature to back up your vault.

**Export:** Open Settings → Export → enter an export password (can differ from your master password) → download the `.json` file. This file is encrypted.

**Import:** Open Settings → Import → select an exported `.json` file → enter the export password. You can choose to merge or replace entries.

**Store the export file somewhere safe** (encrypted backup, offline storage). Without it, there is no recovery option — if you lose your master password and the device's IndexedDB is cleared, all data is unrecoverable.

## Known limitations

- **No sync:** This is a local-only app. Each install has its own vault. Export/import is the only way to move data between devices.
- **Storage eviction:** Browsers may evict IndexedDB data if the site goes unused for an extended period. This risk is higher on iOS Safari than on Chrome/Android/desktop. To protect against data loss, periodically export your vault and store the file somewhere safe.
- **No password recovery:** The master password cannot be reset or recovered. If you forget it, your vault is permanently inaccessible. There is no backdoor.
- **Single vault:** Only one vault (one master password) per install.
- **No autofill:** This app does not integrate with browser autofill or act as a browser extension.

## Commands reference

| Command | Description |
|---|---|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | Type-check with `tsc --noEmit` then build for production |
| `npm run preview` | Preview the production build locally |

## Tech stack

- **Framework:** React 18 + TypeScript (strict mode)
- **Build:** Vite with `@vitejs/plugin-react`
- **Crypto:** Web Crypto API (PBKDF2-SHA256, AES-GCM 256-bit)
- **Storage:** IndexedDB (via direct API, no wrapper library)
- **Styling:** Plain CSS (no CSS-in-JS or UI kit)
- **Biometric:** WebAuthn PRF extension
- **Offline:** Hand-authored service worker with cache-first strategy
- **PWA manifest:** Hand-authored
