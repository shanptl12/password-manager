// PBKDF2 parameters: 250k iterations balances security and unlock latency
const ITERATIONS = 250_000;
// Salt length: 16 bytes (128 bits) — standard for PBKDF2
const SALT_LENGTH = 16;
// IV length: 12 bytes (96 bits) — recommended for AES-GCM
const IV_LENGTH = 12;

// Encode a byte array to a base64 string for JSON-safe transport/storage
function base64Encode(buf: Uint8Array): string {
  return btoa(String.fromCharCode(...buf));
}

// Decode a base64 string back to a byte array
function base64Decode(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

// Generate a cryptographically random salt (16 bytes)
// Called once per vault on setup; stored in IndexedDB unencrypted (salts are not secrets)
export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
}

// Generate a cryptographically random IV (12 bytes)
// Called per encrypt operation; stored alongside ciphertext since AES-GCM needs it for decryption
export function generateIV(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(IV_LENGTH));
}

// Convert a Uint8Array to an ArrayBuffer without copying (slicing the backing buffer)
// Web Crypto API requires ArrayBuffer inputs, but we work with Uint8Array for convenience
function toBuffer(b: Uint8Array): ArrayBuffer {
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

// Derive an AES-GCM 256-bit key from a password + salt using PBKDF2-SHA256
// The key is extractable so it can be wrapped for biometric unlock (via WebAuthn PRF).
// The key exists in process memory regardless of extractable status, so this does not
// materially change the security model — a compromised renderer can access both.
// Password is never stored — only this derived key exists in memory during an unlocked session
export async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toBuffer(salt),
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,   // extractable — needed for biometric key wrapping; key stays in-memory same as before
    ['encrypt', 'decrypt'],
  );
}

// Encrypt an arbitrary JSON-serializable object under the given key
// Generates a fresh IV internally each call and returns it alongside the ciphertext (both base64)
// The plaintext is JSON-stringified before encryption, so any `unknown` value works
export async function encrypt(
  key: CryptoKey,
  plaintextObj: unknown,
): Promise<{ iv: string; ciphertext: string }> {
  const iv = generateIV();
  const enc = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toBuffer(iv) },
    key,
    enc.encode(JSON.stringify(plaintextObj)),
  );
  return {
    iv: base64Encode(iv),
    ciphertext: base64Encode(new Uint8Array(ciphertext)),
  };
}

// Decrypt a ciphertext (base64 iv + base64 ciphertext) back to the original object
// Generic <T> allows callers to specify the expected return type
// Throws if the key is wrong or data has been tampered with (AES-GCM authenticates ciphertext)
export async function decrypt<T>(
  key: CryptoKey,
  iv: string,
  ciphertext: string,
): Promise<T> {
  const dec = new TextDecoder();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toBuffer(base64Decode(iv)) },
    key,
    toBuffer(base64Decode(ciphertext)),
  );
  return JSON.parse(dec.decode(plain)) as T;
}
