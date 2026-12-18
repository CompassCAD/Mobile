type Handler = (message: string, resolve: (v: string | null) => void, initial?: string) => void
let handler: Handler | null = null
/** EditorView registers a React modal here; the engine just awaits the promise. */
export const registerTextPrompt = (h: Handler | null) => { handler = h }
export const callTextPrompt = (message: string, initial = ''): Promise<string | null> =>
  new Promise((resolve) => {
    if (!handler) { console.warn('[TextPrompt] no handler mounted'); resolve(null); return }
    handler(message, resolve, initial)
  })
export const prompt = callTextPrompt
