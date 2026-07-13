// Base64-encoded string — used for all encrypted/serialized binary data in JSON-safe format
export type Base64String = string;

// A single password entry in the vault
// id is a random UUID; createdAt/updatedAt are Unix timestamps (ms) for sorting and display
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

// Encrypted vault blob stored in IndexedDB
// Entire vault (all entries) is encrypted as one AES-GCM payload; IV is unique per encryption
export interface VaultBlob {
  iv: Base64String;
  ciphertext: Base64String;
}

// Stored alongside the vault when biometric unlock is enabled
// credentialId references the WebAuthn passkey; wrappedKey is the vault key encrypted under a PRF-derived key
// salt is the PRF eval input (32 bytes, base64) — must be the same value during registration and authentication
// to produce the same PRF output for key unwrapping
export interface WrappedKeyRecord {
  credentialId: string;
  wrappedKey: Base64String;
  iv: Base64String;
  salt: Base64String;
}

// Export file format — versioned envelope with its own salt/iv/ciphertext
// The export password is independent of the master password (may differ)
export interface ExportFile {
  format: string;
  version: number;
  salt: Base64String;
  iv: Base64String;
  ciphertext: Base64String;
}

// App lifecycle states — drives which screen is rendered
// 'setup': first run, user must create a master password
// 'locked': vault exists but is locked, user must enter password (or use biometric)
// 'unlocked': vault is decrypted and accessible
export type LockState = 'setup' | 'locked' | 'unlocked';
