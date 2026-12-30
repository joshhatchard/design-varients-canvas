/**
 * Tiny key-value store for the web build: IndexedDB when the browser allows it,
 * otherwise an in-memory map (private windows, sandboxed iframes and some
 * embedded previews refuse IndexedDB). In-memory data lasts until the tab closes.
 */
const DB = 'variant'
const STORE = 'kv'

interface Backend {
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  update<T>(key: string, change: (current: T | undefined) => T): Promise<T>
  del(key: string): Promise<void>
  keys(): Promise<string[]>
  readonly persistent: boolean
}

export function memoryBackend(): Backend {
  const map = new Map<string, unknown>()
  return {
    persistent: false,
    get: async <T>(key: string) => structuredClone(map.get(key)) as T | undefined,
    set: async (key, value) => void map.set(key, structuredClone(value)),
    update: async <T>(key: string, change: (current: T | undefined) => T) => {
      const value = change(structuredClone(map.get(key)) as T | undefined)
      map.set(key, structuredClone(value))
      return value
    },
    del: async (key) => void map.delete(key),
    keys: async () => [...map.keys()],
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new Error('IndexedDB blocked'))
    } catch (e) {
      reject(e)
    }
  })
}

function idbBackend(db: IDBDatabase): Backend {
  const tx = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  return {
    persistent: true,
    get: <T>(key: string) => tx<T | undefined>('readonly', (s) => s.get(key)),
    set: (key, value) => tx('readwrite', (s) => s.put(value, key)).then(() => undefined),
    update: <T>(key: string, change: (current: T | undefined) => T) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite')
        const store = transaction.objectStore(STORE)
        const read = store.get(key)
        let value: T
        read.onsuccess = () => {
          try {
            value = change(read.result as T | undefined)
            store.put(value, key)
          } catch (error) {
            reject(error)
            transaction.abort()
          }
        }
        transaction.oncomplete = () => resolve(value)
        transaction.onabort = () => reject(transaction.error ?? new Error('Storage update aborted'))
      }),
    del: (key) => tx('readwrite', (s) => s.delete(key)).then(() => undefined),
    keys: () => tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()).then((k) => k.map(String)),
  }
}

let backend: Promise<Backend> | null = null

function getBackend(): Promise<Backend> {
  if (!backend) {
    backend =
      typeof indexedDB === 'undefined'
        ? Promise.resolve(memoryBackend())
        : openDb().then(idbBackend, (err) => {
            console.warn('IndexedDB unavailable, keeping projects in memory for this tab', err)
            return memoryBackend()
          })
  }
  return backend
}

export const idb = {
  get: async <T>(key: string) => (await getBackend()).get<T>(key),
  set: async (key: string, value: unknown) => (await getBackend()).set(key, value),
  update: async <T>(key: string, change: (current: T | undefined) => T) =>
    (await getBackend()).update(key, change),
  del: async (key: string) => (await getBackend()).del(key),
  keys: async () => (await getBackend()).keys(),
  /** False when projects only live in memory (the tab's storage is blocked). */
  persistent: async () => (await getBackend()).persistent,
}

/** Tests only. */
export function resetIdbForTests(): void {
  backend = null
}
