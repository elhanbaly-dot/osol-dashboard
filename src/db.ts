import { STORAGE_KEYS } from './constants'
import type {
  BranchId,
  DatasetMeta,
  InventoryItem,
  SalesRecord,
  SavedMappingPreset,
  ThemeMode,
  UploadKind,
} from './types'

const DB_NAME = 'osol_pharmacy_dashboard_db'
const DB_VERSION = 1

const STORES = {
  sales: 'sales',
  inventory: 'inventory',
  meta: 'meta',
} as const

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORES.sales)) {
        db.createObjectStore(STORES.sales, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.inventory)) {
        db.createObjectStore(STORES.inventory, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function readAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly')
    const req = tx.objectStore(storeName).getAll()
    req.onsuccess = () => resolve(req.result as T[])
    req.onerror = () => reject(req.error)
  })
}

async function replaceStore<T>(storeName: string, items: T[]): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    const store = tx.objectStore(storeName)
    store.clear()
    for (const item of items) {
      store.put(item)
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function loadPersistedData(): Promise<{
  sales: SalesRecord[]
  inventory: InventoryItem[]
  meta: DatasetMeta | null
}> {
  try {
    const [sales, inventory, metaRows] = await Promise.all([
      readAll<SalesRecord>(STORES.sales),
      readAll<InventoryItem>(STORES.inventory),
      readAll<{ key: string; value: DatasetMeta }>(STORES.meta),
    ])
    const metaRow = metaRows.find((r) => r.key === 'dataset_meta')
    return {
      sales,
      inventory,
      meta: metaRow ? metaRow.value : null,
    }
  } catch {
    return { sales: [], inventory: [], meta: null }
  }
}

export async function savePersistedSales(sales: SalesRecord[], meta: DatasetMeta): Promise<void> {
  await replaceStore(STORES.sales, sales)
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORES.meta, 'readwrite')
    tx.objectStore(STORES.meta).put({ key: 'dataset_meta', value: meta })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function savePersistedInventory(
  inventory: InventoryItem[],
  meta: DatasetMeta,
): Promise<void> {
  await replaceStore(STORES.inventory, inventory)
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORES.meta, 'readwrite')
    tx.objectStore(STORES.meta).put({ key: 'dataset_meta', value: meta })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function savePersistedAll(
  sales: SalesRecord[],
  inventory: InventoryItem[],
  meta: DatasetMeta,
): Promise<void> {
  await Promise.all([
    replaceStore(STORES.sales, sales),
    replaceStore(STORES.inventory, inventory),
    replaceStore(STORES.meta, [{ key: 'dataset_meta', value: meta }]),
  ])
}

export async function clearPersistedAll(): Promise<void> {
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORES.sales, STORES.inventory, STORES.meta], 'readwrite')
    tx.objectStore(STORES.sales).clear()
    tx.objectStore(STORES.inventory).clear()
    tx.objectStore(STORES.meta).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

// LocalStorage Preferences
export function loadTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.theme)
    if (stored === 'dark' || stored === 'light') return stored
  } catch {
    // ignore
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function saveTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, mode)
  } catch {
    // ignore
  }
}

export function loadMappingPresets(): SavedMappingPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.presets)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveMappingPreset(preset: SavedMappingPreset): void {
  try {
    const current = loadMappingPresets().filter(
      (p) => !(p.kind === preset.kind && p.signature === preset.signature),
    )
    current.unshift(preset)
    localStorage.setItem(STORAGE_KEYS.presets, JSON.stringify(current.slice(0, 20)))
  } catch {
    // ignore
  }
}

export function findMappingPreset(kind: UploadKind, signature: string): SavedMappingPreset | null {
  return loadMappingPresets().find((p) => p.kind === kind && p.signature === signature) ?? null
}

export function loadCustomBranchAliases(): Record<string, BranchId> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customBranchAliases)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function saveCustomBranchAliases(aliases: Record<string, BranchId>): void {
  try {
    const merged = { ...loadCustomBranchAliases(), ...aliases }
    localStorage.setItem(STORAGE_KEYS.customBranchAliases, JSON.stringify(merged))
  } catch {
    // ignore
  }
}

export function loadStagnantThreshold(): number {
  try {
    const raw = Number(localStorage.getItem(STORAGE_KEYS.stagnantThreshold))
    if (Number.isFinite(raw) && raw >= 15 && raw <= 365) return raw
  } catch {
    // ignore
  }
  return 60
}

export function saveStagnantThreshold(days: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.stagnantThreshold, String(days))
  } catch {
    // ignore
  }
}
