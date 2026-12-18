// The engine copies serialized drawing records, including on JS runtimes without structuredClone.
export function cloneDrawingData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

let sequence = 0
export function createDrawingId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `drawing-${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2)}`
}
