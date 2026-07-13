import { generateSalt, deriveKey, encrypt, decrypt } from './crypto';
import type { VaultEntry, ExportFile } from './types';

// Base64 helpers (mirrored from crypto.ts to keep crypto.ts's module boundary pure)
function base64Encode(buf: Uint8Array): string {
  return btoa(String.fromCharCode(...buf));
}
function base64Decode(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

// Serialize the vault entries into an encrypted export blob.
// Uses a separate export password (independent of the master password).
// The returned Blob is a JSON file containing the versioned ExportFile envelope.
export async function exportVault(entries: VaultEntry[], exportPassword: string): Promise<Blob> {
  const salt = generateSalt();
  const key = await deriveKey(exportPassword, salt);
  const { iv, ciphertext } = await encrypt(key, entries);
  const exportObj: ExportFile = {
    format: 'password-manager-v2',
    version: 1,
    salt: base64Encode(salt),
    iv,
    ciphertext,
  };
  return new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
}

// Parse an exported vault file, decrypt it with the given password, and return the entries.
// Throws a generic error if the file format is invalid or decryption fails (wrong password).
export async function importVault(file: File, importPassword: string): Promise<VaultEntry[]> {
  const text = await file.text();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Invalid export file');
  }

  if (parsed.format !== 'password-manager-v2' || parsed.version !== 1) {
    throw new Error('Invalid export file');
  }

  if (typeof parsed.salt !== 'string' || typeof parsed.iv !== 'string' || typeof parsed.ciphertext !== 'string') {
    throw new Error('Invalid export file');
  }

  const salt = base64Decode(parsed.salt);
  const key = await deriveKey(importPassword, salt);
  return decrypt<VaultEntry[]>(key, parsed.iv, parsed.ciphertext);
}
