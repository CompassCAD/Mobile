import type { RecentDesign } from './DrawingFiles'
import { createDrawingId } from '@/editor/engine/DrawingData'

type StoredDrawing = RecentDesign & { name: string; source: string }
const listeners = new Set<() => void>()
let database: Promise<IDBDatabase> | undefined

function openDatabase() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('CompassCAD.Designs', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('drawings', { keyPath: 'uri' })
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => { db.close(); database = undefined }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
    }).catch(error => { database = undefined; throw error })
  }
  return database
}

async function access<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('drawings', mode)
    const request = use(transaction.objectStore('drawings'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = () => reject(transaction.error ?? request.error ?? new Error('Drawing storage transaction aborted'))
  })
}

export function subscribeRecentDesigns(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function refreshRecents() { listeners.forEach(listener => listener()) }

export async function recentDesigns(limit?: number): Promise<RecentDesign[]> {
  const drawings = await access<StoredDrawing[]>('readonly', store => store.getAll())
  return drawings.sort((a, b) => b.modified - a.modified).slice(0, limit)
    .map(({ uri, title, modified, preview, previewModified }) => ({ uri, title, modified, preview, previewModified }))
}

export async function readSavedDrawing(uri: string) {
  const record = await access<StoredDrawing | undefined>('readonly', store => store.get(uri))
  if (!record) throw new Error('The saved drawing could not be found')
  return { name: record.name, source: record.source }
}

export async function pickDrawing(): Promise<{ name: string; source: string } | null> {
  const file = await new Promise<globalThis.File | null>(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.cnext,application/json'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
  return file && { name: file.name, source: await file.text() }
}

export function downloadDrawing(source: string, name: string, type: string) {
  const uri = URL.createObjectURL(new Blob([source], { type }))
  const link = document.createElement('a')
  link.href = uri
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(uri), 30000)
}

export async function saveDrawingCopy(source: string, name: string) {
  downloadDrawing(source, name, 'application/json')
  return { name, uri: '' }
}

export async function saveDesign(source: string, title: string, destination: string | null) {
  const previous = destination ? await access<StoredDrawing | undefined>('readonly', store => store.get(destination)) : undefined
  const uri = previous?.uri ?? createDrawingId()
  const base = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 60) || 'New Design'
  const name = previous?.name ?? base + '.cnext'
  await access('readwrite', store => store.put({ ...previous, uri, title, name, source, modified: Date.now() }))
  refreshRecents()
  return { name, uri }
}

export async function saveDrawingPreview(uri: string, snapshot: string) {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('drawings', 'readwrite')
    const store = transaction.objectStore('drawings')
    const request = store.get(uri)
    request.onsuccess = () => {
      if (request.result) store.put({ ...request.result, preview: snapshot, previewModified: Date.now() })
    }
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Could not save drawing preview'))
  })
  refreshRecents()
}
