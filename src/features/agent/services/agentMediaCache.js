/**
 * User-scoped, size-bounded IndexedDB LRU cache for authenticated Agent
 * attachments (ZIP/PDF/DOCX/images) and gallery originals.
 *
 * - Strictly scoped by authenticated userId (never shared across accounts).
 * - Cleared automatically on logout (`auth:cleared`).
 * - Bounded by total bytes (150 MB), entry count (200), single-file size (25 MB),
 *   and TTL (7 days), with LRU eviction and graceful fallback when IndexedDB is
 *   unavailable or quota-constrained.
 */

const DB_NAME = "dinqor-agent-media-cache";
const DB_VERSION = 1;
const STORE_NAME = "entries";
const ACCESSED_INDEX = "by_accessed";

export const CACHE_LIMITS = {
    MAX_TOTAL_BYTES: 150 * 1024 * 1024,
    MAX_ENTRY_BYTES: 25 * 1024 * 1024,
    MAX_ENTRIES: 200,
    TTL_MS: 7 * 24 * 60 * 60 * 1000,
};

let dbPromise = null;

function resolveCurrentUserId() {
    try {
        const rawUser = localStorage.getItem("user_info");
        if (rawUser) {
            const parsed = JSON.parse(rawUser);
            const id = Number(parsed?.id ?? parsed?.userId);
            if (Number.isSafeInteger(id) && id > 0) return String(id);
        }
        const token = localStorage.getItem("access_token");
        if (token && token.includes(".")) {
            const payloadB64 = token.split(".")[1];
            if (payloadB64) {
                const normalized = payloadB64
                    .replace(/-/g, "+")
                    .replace(/_/g, "/");
                const json = atob(normalized);
                const claims = JSON.parse(json);
                const sub = Number(claims?.sub);
                if (Number.isSafeInteger(sub) && sub > 0) return String(sub);
            }
        }
    } catch {
        // Ignore malformed localStorage / token payloads.
    }
    return null;
}

function hasIndexedDb() {
    return (
        typeof indexedDB !== "undefined" &&
        indexedDB !== null &&
        typeof indexedDB.open === "function"
    );
}

function openCacheDb() {
    if (!hasIndexedDb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
        try {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    const store = db.createObjectStore(STORE_NAME, {
                        keyPath: "key",
                    });
                    store.createIndex(ACCESSED_INDEX, "lastAccessedAt", {
                        unique: false,
                    });
                }
            };
            request.onsuccess = () => {
                const db = request.result;
                db.onversionchange = () => {
                    db.close();
                    dbPromise = null;
                };
                resolve(db);
            };
            request.onerror = () => {
                dbPromise = null;
                resolve(null);
            };
            request.onblocked = () => {
                resolve(null);
            };
        } catch {
            dbPromise = null;
            resolve(null);
        }
    });
    return dbPromise;
}

function requestToPromise(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function waitForTransaction(tx) {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    });
}

async function pruneIfNeeded(db, incomingSize = 0, limits = CACHE_LIMITS) {
    const now = Date.now();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const index = store.index(ACCESSED_INDEX);
    const records = await requestToPromise(index.getAll());

    let totalBytes = 0;
    const live = [];
    for (const record of records) {
        const expired =
            !record ||
            typeof record.createdAt !== "number" ||
            now - record.createdAt > limits.TTL_MS;
        if (expired) {
            store.delete(record.key);
            continue;
        }
        const size = Number(record.size) || 0;
        totalBytes += size;
        live.push(record);
    }

    // `index.getAll()` is already sorted ascending by `lastAccessedAt` (oldest first).
    let liveCount = live.length;
    for (const record of live) {
        const overBytes =
            totalBytes + incomingSize > limits.MAX_TOTAL_BYTES;
        const overCount = liveCount + (incomingSize > 0 ? 1 : 0) > limits.MAX_ENTRIES;
        if (!overBytes && !overCount) break;
        store.delete(record.key);
        totalBytes -= Number(record.size) || 0;
        liveCount -= 1;
    }

    await waitForTransaction(tx);
}

export function attachmentCacheKey(attachmentId) {
    const userId = resolveCurrentUserId();
    const id = Number(attachmentId);
    if (!userId || !Number.isSafeInteger(id) || id < 1) return null;
    return { key: `u:${userId}:att:${id}`, userId };
}

export function galleryPageCacheKey(conversationId, galleryId, position) {
    const userId = resolveCurrentUserId();
    if (!userId || !conversationId || !galleryId || !position) return null;
    return {
        key: `u:${userId}:gal:${conversationId}:${galleryId}:${position}`,
        userId,
    };
}

export async function readCachedBinary(keyInfo, limits = CACHE_LIMITS) {
    if (!keyInfo?.key) return null;
    const db = await openCacheDb();
    if (!db) return null;
    try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const record = await requestToPromise(store.get(keyInfo.key));
        if (!record) return null;
        const now = Date.now();
        if (
            record.userId !== keyInfo.userId ||
            !(record.bytes instanceof ArrayBuffer) ||
            !record.bytes.byteLength ||
            now - (record.createdAt || 0) > limits.TTL_MS
        ) {
            store.delete(keyInfo.key);
            await waitForTransaction(tx);
            return null;
        }
        record.lastAccessedAt = now;
        store.put(record);
        await waitForTransaction(tx);
        return {
            bytes: record.bytes,
            mimeType: record.mimeType || "application/octet-stream",
        };
    } catch {
        return null;
    }
}

export async function writeCachedBinary(
    keyInfo,
    bytes,
    mimeType = "application/octet-stream",
    limits = CACHE_LIMITS,
) {
    if (!keyInfo?.key || !(bytes instanceof ArrayBuffer)) return false;
    const size = bytes.byteLength;
    if (size <= 0 || size > limits.MAX_ENTRY_BYTES) return false;
    const db = await openCacheDb();
    if (!db) return false;

    const now = Date.now();
    const record = {
        key: keyInfo.key,
        userId: keyInfo.userId,
        mimeType,
        size,
        bytes,
        createdAt: now,
        lastAccessedAt: now,
    };

    const writeOnce = async () => {
        await pruneIfNeeded(db, size, limits);
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(record);
        await waitForTransaction(tx);
    };

    try {
        await writeOnce();
        return true;
    } catch (error) {
        if (error?.name === "QuotaExceededError") {
            try {
                // Evict oldest half and retry once under tight browser storage quotas.
                const tx = db.transaction(STORE_NAME, "readwrite");
                const store = tx.objectStore(STORE_NAME);
                const all = await requestToPromise(
                    store.index(ACCESSED_INDEX).getAll(),
                );
                const dropCount = Math.max(1, Math.ceil(all.length / 2));
                for (let i = 0; i < dropCount; i += 1) {
                    store.delete(all[i].key);
                }
                await waitForTransaction(tx);
                await writeOnce();
                return true;
            } catch {
                return false;
            }
        }
        return false;
    }
}

export async function clearAgentMediaCache() {
    const db = await openCacheDb();
    if (!db) return;
    try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        await waitForTransaction(tx);
    } catch {
        // Ignore cleanup failures.
    }
}

export function resetCacheConnectionForTests() {
    dbPromise = null;
}

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("auth:cleared", () => {
        void clearAgentMediaCache();
    });
}
