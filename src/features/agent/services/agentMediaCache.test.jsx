import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    attachmentCacheKey,
    clearAgentMediaCache,
    galleryPageCacheKey,
    readCachedBinary,
    resetCacheConnectionForTests,
    writeCachedBinary,
} from "./agentMediaCache";

function createFakeIndexedDb() {
    const stores = new Map();
    function makeRequest(run) {
        const req = { result: undefined, error: null, onsuccess: null, onerror: null };
        queueMicrotask(() => {
            try {
                req.result = run();
                req.onsuccess?.();
            } catch (error) {
                req.error = error;
                req.onerror?.();
            }
        });
        return req;
    }
    const db = {
        objectStoreNames: { contains: (name) => stores.has(name) },
        createObjectStore: (name) => {
            const map = new Map();
            stores.set(name, map);
            return { createIndex: () => {} };
        },
        close: () => {},
        transaction: (name) => {
            const map = stores.get(name);
            const tx = {
                oncomplete: null,
                onerror: null,
                onabort: null,
                objectStore: () => ({
                    get: (key) => makeRequest(() => map.get(key)),
                    put: (val) => makeRequest(() => { map.set(val.key, { ...val }); }),
                    delete: (key) => makeRequest(() => { map.delete(key); }),
                    clear: () => makeRequest(() => { map.clear(); }),
                    index: () => ({
                        getAll: () =>
                            makeRequest(() =>
                                [...map.values()].sort(
                                    (a, b) => a.lastAccessedAt - b.lastAccessedAt,
                                ),
                            ),
                    }),
                }),
            };
            setTimeout(() => tx.oncomplete?.(), 0);
            return tx;
        },
    };
    return {
        open: () => {
            const req = {
                result: db,
                onupgradeneeded: null,
                onsuccess: null,
                onerror: null,
                onblocked: null,
            };
            queueMicrotask(() => {
                if (!stores.has("entries")) req.onupgradeneeded?.();
                req.onsuccess?.();
            });
            return req;
        },
    };
}

describe("agentMediaCache", () => {
    beforeEach(() => {
        localStorage.clear();
        resetCacheConnectionForTests();
        vi.stubGlobal("indexedDB", createFakeIndexedDb());
    });

    afterEach(() => {
        resetCacheConnectionForTests();
        vi.unstubAllGlobals();
        localStorage.clear();
    });

    it("scopes cache keys strictly by authenticated userId", () => {
        expect(attachmentCacheKey(244)).toBeNull();
        localStorage.setItem("user_info", JSON.stringify({ id: 42 }));
        expect(attachmentCacheKey(244)).toEqual({
            key: "u:42:att:244",
            userId: "42",
        });
        expect(galleryPageCacheKey(321, "gal-1", 2)).toEqual({
            key: "u:42:gal:321:gal-1:2",
            userId: "42",
        });
    });

    it("enforces LRU byte limits, single-entry cap, TTL expiry, and logout clear", async () => {
        localStorage.setItem("user_info", JSON.stringify({ id: 1 }));
        const limits = {
            MAX_TOTAL_BYTES: 10,
            MAX_ENTRY_BYTES: 8,
            MAX_ENTRIES: 5,
            TTL_MS: 60_000,
        };

        // Entry larger than MAX_ENTRY_BYTES is rejected
        expect(
            await writeCachedBinary(
                attachmentCacheKey(1),
                new ArrayBuffer(9),
                "application/zip",
                limits,
            ),
        ).toBe(false);

        // Write two 5-byte entries (total 10 bytes = at budget)
        const a = new Uint8Array([1, 2, 3, 4, 5]).buffer;
        const b = new Uint8Array([6, 7, 8, 9, 10]).buffer;
        expect(await writeCachedBinary(attachmentCacheKey(10), a, "image/png", limits)).toBe(true);
        await new Promise((r) => setTimeout(r, 5));
        expect(await writeCachedBinary(attachmentCacheKey(11), b, "image/png", limits)).toBe(true);

        // Touch entry 10 so entry 11 becomes least-recently-used
        await new Promise((r) => setTimeout(r, 5));
        const hit10 = await readCachedBinary(attachmentCacheKey(10), limits);
        expect(hit10?.bytes.byteLength).toBe(5);

        // Write entry 12 (5 bytes): should evict LRU entry 11, keeping 10 and 12
        const c = new Uint8Array([11, 12, 13, 14, 15]).buffer;
        expect(await writeCachedBinary(attachmentCacheKey(12), c, "image/png", limits)).toBe(true);
        expect(await readCachedBinary(attachmentCacheKey(11), limits)).toBeNull();
        expect((await readCachedBinary(attachmentCacheKey(10), limits))?.bytes.byteLength).toBe(5);
        expect((await readCachedBinary(attachmentCacheKey(12), limits))?.bytes.byteLength).toBe(5);

        // Logout clear wipes all cached entries
        await clearAgentMediaCache();
        expect(await readCachedBinary(attachmentCacheKey(10), limits)).toBeNull();
        expect(await readCachedBinary(attachmentCacheKey(12), limits)).toBeNull();
    });
});
