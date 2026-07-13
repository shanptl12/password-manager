import * as storage from './storage';

// PRF salt length: 32 bytes (256 bits) — input to HMAC-SHA256 via the WebAuthn PRF extension
const PRF_SALT_LENGTH = 32;

// Cached result of PRF feature detection so we only create a test credential once per session
let _prfSupported: boolean | null = null;

// Convert an ArrayBuffer or Uint8Array to a Base64String for JSON-safe transport/storage
function bufToBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return btoa(String.fromCharCode(...bytes));
}

// Convert a Base64String back to an ArrayBuffer
function base64ToBuf(s: string): ArrayBuffer {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
}

// Feature-detect WebAuthn PRF extension support.
// Attempts to create a lightweight credential with the prf extension and checks
// whether the authenticator enabled it. The result is cached for the session.
// A test credential is created because the prf extension can only be detected by
// attempting a creation and inspecting the extension results.
export async function isPRFSupported(): Promise<boolean> {
  if (_prfSupported !== null) return _prfSupported;
  if (!navigator.credentials?.create || !window.PublicKeyCredential) {
    _prfSupported = false;
    return false;
  }

  try {
    const uvpa = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!uvpa) {
      _prfSupported = false;
      return false;
    }

    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));
    const prfSalt = crypto.getRandomValues(new Uint8Array(PRF_SALT_LENGTH));

    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { id: window.location.hostname, name: document.title },
        user: { id: userId, name: 'prf-check', displayName: '' },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
        authenticatorSelection: { residentKey: 'discouraged' },
        extensions: { prf: { eval: { first: prfSalt } } },
      },
    }) as PublicKeyCredential | null;

    if (!cred) {
      _prfSupported = false;
      return false;
    }

    const ext = cred.getClientExtensionResults();
    _prfSupported = !!(ext as any).prf?.enabled;
    return _prfSupported;
  } catch {
    _prfSupported = false;
    return false;
  }
}

// Register biometric unlock: creates a WebAuthn passkey with the PRF extension,
// then immediately authenticates to retrieve the PRF output, which is used
// to derive a wrapping key that encrypts the vault key.
// Two user-verification prompts are needed (create + get) because the PRF output
// is only released during authentication, not credential creation.
export async function registerBiometric(vaultKey: CryptoKey): Promise<void> {
  const rpId = window.location.hostname;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));
  const prfSalt = crypto.getRandomValues(new Uint8Array(PRF_SALT_LENGTH));
  const wrapIv = crypto.getRandomValues(new Uint8Array(12));

  // Step 1: Create a resident passkey with the PRF extension
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { id: rpId, name: document.title },
      user: { id: userId, name: 'biometric-user', displayName: 'Biometric User' },
      pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
      authenticatorSelection: { residentKey: 'required' },
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  }) as PublicKeyCredential;

  const ext = cred.getClientExtensionResults();
  if (!(ext as any).prf?.enabled) {
    throw new Error('Biometric unlock requires a passkey that supports the PRF extension');
  }

  const credentialId = bufToBase64(cred.rawId);

  // Step 2: Authenticate to retrieve the PRF output (only available during get())
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId,
      allowCredentials: [
        { type: 'public-key', id: cred.rawId, transports: ['internal'] },
      ],
      userVerification: 'required',
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  }) as PublicKeyCredential;

  const prfResults = (assertion.getClientExtensionResults() as any).prf?.results;
  if (!prfResults?.first) {
    throw new Error('Failed to retrieve PRF output from authenticator');
  }

  // PRF output is a 32-byte HMAC-SHA256 result — use directly as an AES-256 key
  const prfOutput = new Uint8Array(prfResults.first);
  const wrappingKey = await crypto.subtle.importKey(
    'raw',
    prfOutput,
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );

  // Export the vault key's raw bytes and encrypt them under the PRF-derived key
  const rawVaultKey = await crypto.subtle.exportKey('raw', vaultKey);
  const wrappedKey = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: wrapIv },
    wrappingKey,
    rawVaultKey,
  );

  // Persist the wrapped key and metadata for biometric unlock on subsequent visits
  await storage.putWrappedKeyRecord({
    credentialId,
    wrappedKey: bufToBase64(wrappedKey),
    iv: bufToBase64(wrapIv),
    salt: bufToBase64(prfSalt),
  });
}

// Unlock the vault using a previously registered biometric passkey.
// Returns the unwrapped vault key as a CryptoKey with ['encrypt', 'decrypt'] usages.
// Throws if no biometric record exists, authentication is cancelled, or decryption fails.
export async function unlockWithBiometric(): Promise<CryptoKey> {
  const record = await storage.getWrappedKeyRecord();
  if (!record) throw new Error('No biometric key registered');

  const rpId = window.location.hostname;
  const credentialId = base64ToBuf(record.credentialId);
  const prfSalt = base64ToBuf(record.salt);

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId,
      allowCredentials: [
        { type: 'public-key', id: credentialId, transports: ['internal'] },
      ],
      userVerification: 'required',
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  }) as PublicKeyCredential;

  const prfResults = (assertion.getClientExtensionResults() as any).prf?.results;
  if (!prfResults?.first) {
    throw new Error('Failed to retrieve PRF output from authenticator');
  }

  // Derive the same wrapping key used during registration
  const prfOutput = new Uint8Array(prfResults.first);
  const wrappingKey = await crypto.subtle.importKey(
    'raw',
    prfOutput,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );

  // Decrypt the wrapped vault key bytes and re-import as a CryptoKey
  const rawVaultKey = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBuf(record.iv) },
    wrappingKey,
    base64ToBuf(record.wrappedKey),
  );

  return crypto.subtle.importKey(
    'raw',
    rawVaultKey,
    { name: 'AES-GCM' },
    false,  // the re-imported key stays in-memory like the original
    ['encrypt', 'decrypt'],
  );
}

// Disable biometric unlock: deletes the stored wrapped key record.
// The WebAuthn passkey remains on the device (the user must delete it via OS settings)
// since the WebAuthn API provides no programmatic delete for platform credentials.
export async function disableBiometric(): Promise<void> {
  await storage.deleteWrappedKeyRecord();
}
