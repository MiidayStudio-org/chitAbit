/**
 * End-to-End Encryption (ECDH P-256 + AES-GCM-256) via Web Crypto API
 * Used for Secret Chats with self-destruct timers.
 */

const KEYPAIR_STORAGE_KEY = 'chitabit_ecdh_keypair';
const E2EE_PREFIX = '__E2EE__:';

export interface StoredKeyPair {
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
}

export async function getOrCreateIdentityKeyPair(): Promise<StoredKeyPair> {
  try {
    const saved = localStorage.getItem(KEYPAIR_STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved) as StoredKeyPair;
    }
  } catch {
    // Regenerate on parse error
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const stored: StoredKeyPair = { publicKeyJwk, privateKeyJwk };

  try {
    localStorage.setItem(KEYPAIR_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Ignore storage quota errors
  }

  return stored;
}

export async function deriveSharedSecretKey(
  myPrivateKeyJwk: JsonWebKey,
  peerPublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    myPrivateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey']
  );

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    peerPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: publicKey },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptSecretText(
  plaintext: string,
  sharedKey: CryptoKey
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    sharedKey,
    encoded
  );

  const ivB64 = btoa(String.fromCharCode(...iv));
  const cipherB64 = btoa(String.fromCharCode(...new Uint8Array(cipherBuffer)));
  return `${E2EE_PREFIX}${ivB64}.${cipherB64}`;
}

export async function decryptSecretText(
  payload: string,
  sharedKey: CryptoKey
): Promise<string> {
  if (!payload.startsWith(E2EE_PREFIX)) return payload;
  try {
    const raw = payload.slice(E2EE_PREFIX.length);
    const [ivB64, cipherB64] = raw.split('.');
    if (!ivB64 || !cipherB64) return '[Encrypted Message]';

    const ivStr = atob(ivB64);
    const iv = new Uint8Array(ivStr.length);
    for (let i = 0; i < ivStr.length; i++) iv[i] = ivStr.charCodeAt(i);

    const cipherStr = atob(cipherB64);
    const cipherBytes = new Uint8Array(cipherStr.length);
    for (let i = 0; i < cipherStr.length; i++) cipherBytes[i] = cipherStr.charCodeAt(i);

    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      sharedKey,
      cipherBytes
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    return '[Encrypted Message — Awaiting Key]';
  }
}

export function isEncryptedPayload(content: string): boolean {
  return content.startsWith(E2EE_PREFIX);
}
