import { Chunk } from '../types';

const DB_NAME = 'RAGVectorStore';
const DB_VERSION = 2; // Version incremented to trigger schema update
const STORE_NAME = 'chunks';
const CACHE_STORE_NAME = 'embeddingCache'; // New store for caching

let dbPromise: Promise<IDBDatabase> | null = null;

const getDb = (): Promise<IDBDatabase> => {
    if (dbPromise) {
        return dbPromise;
    }
    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
        request.onupgradeneeded = (event) => {
            const db = (event.target as IDBOpenDBRequest).result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                store.createIndex('sourceSetId', 'sourceSetId', { unique: false });
                store.createIndex('sourceFileId', 'sourceFileId', { unique: false });
            }
            if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
                db.createObjectStore(CACHE_STORE_NAME, { keyPath: 'fileHash' });
            }
        };
    });
    return dbPromise;
};

export const getEmbeddingCache = async (fileHash: string): Promise<{ chunks: string[], vectors: number[][] } | null> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(CACHE_STORE_NAME, 'readonly');
        const store = transaction.objectStore(CACHE_STORE_NAME);
        const request = store.get(fileHash);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            resolve(request.result ? { chunks: request.result.chunks, vectors: request.result.vectors } : null);
        };
    });
};

export const setEmbeddingCache = async (fileHash: string, data: { chunks: string[], vectors: number[][] }): Promise<void> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(CACHE_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(CACHE_STORE_NAME);
        store.put({ fileHash, ...data });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};


export const addChunksWithVectors = async (chunks: (Chunk & { vector: number[] })[]): Promise<void> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        chunks.forEach(chunk => store.put(chunk));
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

const cosineSimilarity = (vecA: number[], vecB: number[]): number => {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

export const findSimilarChunks = async (sourceSetId: string, queryVector: number[], topK: number): Promise<Chunk[]> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const index = store.index('sourceSetId');
        const request = index.getAll(sourceSetId);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const allChunks = request.result as (Chunk & { vector: number[] })[];
            if (!allChunks || allChunks.length === 0) {
                return resolve([]);
            }
            const similarities = allChunks.map(chunk => ({
                chunk,
                similarity: cosineSimilarity(queryVector, chunk.vector)
            }));
            
            similarities.sort((a, b) => b.similarity - a.similarity);

            const topChunks = similarities.slice(0, topK).map(s => s.chunk);
            resolve(topChunks);
        };
    });
};

export const deleteChunksBySourceSetId = async (sourceSetId: string): Promise<void> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const index = store.index('sourceSetId');
        const request = index.openCursor(IDBKeyRange.only(sourceSetId));

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const cursor = request.result;
            if (cursor) {
                cursor.delete();
                cursor.continue();
            } else {
                resolve();
            }
        };
    });
};

export const deleteChunksBySourceFileId = async (sourceFileId: string): Promise<void> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const index = store.index('sourceFileId');
        const request = index.openCursor(IDBKeyRange.only(sourceFileId));
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const cursor = request.result;
            if (cursor) {
                cursor.delete();
                cursor.continue();
            } else {
                resolve();
            }
        };
    });
};