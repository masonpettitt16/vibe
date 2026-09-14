const DB_NAME = "vibe-encryption";
const STORE_NAME = "keys";
const KEY_ID = "account-key";
const KEY_VERSION = 1;

type StoredKeyPair = {
  id: string;
  version: number;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
};

function getDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Could not open encryption storage."));
  });
}

function getStoredKeyPair(): Promise<StoredKeyPair | undefined> {
  return getDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(KEY_ID);

        request.onsuccess = () =>
          resolve(request.result as StoredKeyPair | undefined);
        request.onerror = () =>
          reject(request.error ?? new Error("Could not read encryption keys."));
      }),
  );
}

function storeKeyPair(keyPair: CryptoKeyPair): Promise<void> {
  return getDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);

        store.put({
          id: KEY_ID,
          version: KEY_VERSION,
          publicKey: keyPair.publicKey,
          privateKey: keyPair.privateKey,
        } satisfies StoredKeyPair);

        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error("Could not store encryption keys."));
        tx.onabort = () =>
          reject(tx.error ?? new Error("Could not store encryption keys."));
      }),
  );
}

export async function getOrCreateEncryptionKeyPair(): Promise<CryptoKeyPair> {
  const stored = await getStoredKeyPair();

  if (stored?.version === KEY_VERSION && stored.publicKey && stored.privateKey) {
    return {
      publicKey: stored.publicKey,
      privateKey: stored.privateKey,
    };
  }

  const keyPair = await crypto.subtle.generateKey(
    {
      name: "ECDH",
      namedCurve: "P-256",
    },
    true,
    ["deriveKey", "deriveBits"],
  );

  await storeKeyPair(keyPair);
  return keyPair;
}

export async function exportPublicKey(publicKey: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", publicKey);
  return arrayBufferToBase64(raw);
}

export async function importPublicKey(
  publicKeyBase64: string,
): Promise<CryptoKey> {
  const raw = base64ToArrayBuffer(publicKeyBase64);

  return crypto.subtle.importKey(
    "raw",
    raw,
    {
      name: "ECDH",
      namedCurve: "P-256",
    },
    true,
    [],
  );
}

export async function deriveChatKey(
  privateKey: CryptoKey,
  otherPublicKey: CryptoKey,
): Promise<CryptoKey> {
  return crypto.subtle.deriveKey(
    {
      name: "ECDH",
      public: otherPublicKey,
    },
    privateKey,
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptText(
  plaintext: string,
  chatKey: CryptoKey,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
    },
    chatKey,
    encoded,
  );

  return {
    ciphertext: arrayBufferToBase64(encrypted),
    iv: uint8ArrayToBase64(iv),
  };
}

export async function decryptText(
  ciphertextBase64: string,
  ivBase64: string,
  chatKey: CryptoKey,
): Promise<string> {
  const ciphertext = base64ToArrayBuffer(ciphertextBase64);
  const iv = base64ToArrayBuffer(ivBase64);

  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
    },
    chatKey,
    ciphertext,
  );

  return new TextDecoder().decode(decrypted);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return uint8ArrayToBase64(bytes);
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(
      ...Array.from(bytes.subarray(i, i + chunkSize)),
    );
  }

  return btoa(binary);
}

function base64ToArrayBuffer(value: string): ArrayBuffer {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
}

function base64ToUint8Array(value: string): Uint8Array {
  return new Uint8Array(base64ToArrayBuffer(value));
}
