// Usage: bun scripts/sync-engine.mjs /path/to/NextDesktop
// Re-imports the upstream engine and re-applies the mobile seams. Re-run after every upstream merge.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { portDocumentEngine } from './port-document-engine.mjs'
import { join } from 'node:path'

const up = process.argv[2]
if (!up) { console.error('usage: bun scripts/sync-engine.mjs <NextDesktop checkout>'); process.exit(1) }
const src = join(up, 'src/renderer/src/engine')
const dst = join(import.meta.dirname, '../editor/engine')
mkdirSync(join(dst, 'fontobene'), { recursive: true })
for (const f of ['Logic.ts', 'Types.ts', 'CacheDatas.ts', 'Input.ts', 'DrawingLayers.ts', 'Selection.ts'])
  copyFileSync(join(src, f), join(dst, f))
for (const f of ['ansifont.bene', 'ansifont-beta-cjk.bene', 'newstroke.bene'])
  copyFileSync(join(src, 'fontobene', f), join(dst, 'fontobene', f))

const rep = (s, a, b, label) => {
  const out = typeof a === 'string' ? s.split(a).join(b) : s.replace(a, b)
  if (out === s) console.warn('[sync] no match for:', label ?? String(a).slice(0, 60))
  return out
}

writeFileSync(join(dst, 'Component.ts'), readFileSync(join(src, 'Component.ts'), 'utf8')
  .replace('    declare layerId?: string;', '    layerId?: string;'))

// The old standalone parser is kept for source compatibility without a Node-only import.
const parser = readFileSync(join(src, 'fontobene/FontobeneParser.ts'), 'utf8')
writeFileSync(join(dst, 'fontobene/FontobeneParser.ts'), rep(parser,
  /    private async fetchSource\([\s\S]*?\n    \}/, `    private async fetchSource(source: string): Promise<string> {
        const response = await fetch(source);
        if (!response.ok) throw new Error(\`Could not load font (\${response.status})\`);
        return response.text();
    }`))

// ---- Derakuma: accept a resolver in addition to a URL ----
let d = readFileSync(join(src, 'fontobene/Derakuma.ts'), 'utf8')
d = rep(d, 'private async load(source: string, loadMethod: FontLoadMethod | string): Promise<void> {\n    const rawContent = await this.fetchBeneFile(source, loadMethod);',
  'private async load(source: BeneSource, loadMethod: FontLoadMethod | string): Promise<void> {\n    const rawContent = typeof source === \'function\' ? await source() : await this.fetchBeneFile(source, loadMethod);', 'derakuma load')
d = rep(d, 'constructor(source: string, loadMethod', 'constructor(source: BeneSource, loadMethod', 'derakuma ctor')
d = rep(d, 'export class DerakumaParser {', '/** A URL to fetch, or an async function that returns the raw .bene text (used on React Native). */\nexport type BeneSource = string | (() => Promise<string>)\n\nexport class DerakumaParser {', 'derakuma type')
writeFileSync(join(dst, 'fontobene/Derakuma.ts'), d)

// ---- Engine ----
writeFileSync(join(dst, 'MeasurementAnnotation.ts'), readFileSync(join(src, '../utils/MeasurementAnnotation.ts'), 'utf8')
  .replace('./SettingsOptions', './DocumentProperties'))
const desktopEngine = readFileSync(join(src, 'Engine.ts'), 'utf8').replaceAll('\r\n', '\n')
let e = desktopEngine
e = rep(e, /import (\w+) from '\.\.\/assets\/cursors\/[\w-]+\.svg'\n/g, "const $1 = ''\n", 'cursor imports')
e = rep(e, "import { callTextPrompt } from '@renderer/components/TextPrompt'", "import { callTextPrompt } from '../platform/TextPrompt'")
e = rep(e, "import { fonts, fontPreference, numberPreference, preference } from '../utils/Preferences'",
  `import { AnsiFont } from '../platform/FontAssets'
import { PixelRatio } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import type { RenderSurface } from '../platform/RenderSurface'
import { BatchPath, type Context2DLike, type BackendImage } from '../render/Context2DLike'
import { cloneDrawingData, createDrawingId } from './DrawingData'`)
e = rep(e, "import { numericPreference } from '../utils/Preferences'\n", '')
e = rep(e, "import { drawMcpCursors } from './McpCursors'\n", '')
e = rep(e, /^  mcpAgents: .*\n/m, '')
e = rep(e, /^    if \(this.context\) drawMcpCursors.*\n/m, '')
e = rep(e, '../locales/Locale', '../../components/editor/locale')
e = rep(e, '../utils/MeasurementAnnotation', './MeasurementAnnotation')
e = rep(e, '../utils/SettingsOptions', './DocumentProperties')
e = rep(e, 'fonts[fontPreference()].source', 'AnsiFont')
e = rep(e, '    this.applyPreferences()\n    this._WARNING', '    this._WARNING')
e = rep(e, /^ +window.dispatchEvent\(new Event\('line-drawn'\)\)\n/m, '')
e = rep(e, 'structuredClone(', 'cloneDrawingData(')
e = rep(e, 'crypto.randomUUID()', 'createDrawingId()')
e = rep(e, /^ +ctx\.setLineDash\(.*\n/gm, '')
e = rep(e, 'if (this.mode === this.modes.Select) { this.setSelection([index]); return }',
  'if (this.mode === this.modes.Select) { this.setSelection([index], this.desktopSelection); return }')
e = rep(e, '          const text = await callTextPrompt', '          const x = this.getCursorXLocal(), y = this.getCursorYLocal()\n          const text = await callTextPrompt')
e = rep(e, '          const url = await callTextPrompt', '          const x = this.getCursorXLocal(), y = this.getCursorYLocal()\n          const url = await callTextPrompt')
e = rep(e, 'if (text && this.logicDisplay?.addComponent(\n            new Label(this.temporaryPoints[0]!, this.temporaryPoints[1]!, text, this.fontSize)', 'if (!this.disposed && text && this.logicDisplay?.addComponent(\n            new Label(x, y, text, this.fontSize)')
e = rep(e, 'if (url && this.logicDisplay?.addComponent(\n            new Picture(this.temporaryPoints[0]!, this.temporaryPoints[1]!, url)', 'if (!this.disposed && url && this.logicDisplay?.addComponent(\n            new Picture(x, y, url)')
e = rep(e, '  selectionExpandsGroups = true', '  desktopSelection = false\n  selectionExpandsGroups = true')
e = rep(e, 'if (this.mode === this.modes.Select && !this.readonly && this.selectionAction(e, action)) return',
  'if (this.desktopSelection && this.mode === this.modes.Select && !this.readonly && this.selectionAction(e, action)) return')
e = rep(e, '    this.logicDisplay = new LogicDisplay()', '    this.logicDisplay = new LogicDisplay()\n    this.logicDisplay.layers = defaultDrawingLayers()')
e = rep(e, "import { isDevModeEnabled } from '../exports'", "// engine debug overlay is desktop-layout only; opt in with globalThis.__CCAD_ENGINE_DEBUG__ = true\nconst isDevModeEnabled = (): boolean => !!(globalThis as any).__CCAD_ENGINE_DEBUG__")
e = rep(e, 'let fps = 0\n', 'let fps = 0\nexport const __setFps = (v: number): void => {\n  fps = v\n}\n')
e = rep(e, 'HTMLCanvasElement | null', 'RenderSurface | null')
e = rep(e, 'CanvasRenderingContext2D | null', 'Context2DLike | null')
e = rep(e, "Path2D", 'BatchPath')
e = rep(e, 'lineJoin: CanvasLineJoin', "lineJoin: 'miter' | 'round' | 'bevel'")
e = rep(e, 'HTMLImageElement', 'BackendImage')
e = rep(e, /window\.devicePixelRatio/g, 'PixelRatio.get()')
e = rep(e, 'const drawDebugLine = (y, text) =>', 'const drawDebugLine = (y: number, text: string) =>', 'implicit any 2')
e = rep(e, '    if ((indexes.length || box) && this.context) {',
  '    if (this.desktopSelection && (indexes.length || box) && this.context) {')
e = rep(e, '    this.zoom = this.targetZoom = this.clampZoom(this.targetZoom)\n    this.updateCamera()',
  '    const previousZoom = this.zoom\n    this.zoom = this.targetZoom = this.clampZoom(this.targetZoom)\n    this.updateCamera()')
e = rep(e, '    if (this.onZoomUpdate) {\n      this.onZoomUpdate()',
  '    if (this.onZoomUpdate && previousZoom !== this.zoom) {\n      this.onZoomUpdate()')
e = rep(e, '  updateCamera() {', `  centerCamera(x = 0, y = 0): void {
    this.camX = -x
    this.camY = -y
    this.markDirty('center camera')
  }

  updateCanvasSettings(settings: Partial<Pick<GraphicsRenderer,
    'gridSpacing' | 'showGrid' | 'showOrigin' | 'showRules' | 'snap'>>): void {
    Object.assign(this, settings)
    this.markDirty('canvas preference')
  }

  updateCamera() {`)
// images
e = rep(e, /const img = new Image\(\)\n\s*img\.crossOrigin = 'anonymous'\n\s*img\.src = basedURL\n\s*img\.onerror = \(\) => \{\n\s*this\.imageCache\.set\(basedURL, 'ERROR'\)\n\s*\}\n\s*img\.onload = \(\) => \{\n\s*this\.imageCache\.set\(basedURL, img\)\n\s*this\._isQuadtreeDirty = true\n\s*this\.markDirty\('picture dimensions resolved'\)\n\s*\}/,
  `this.imageCache.set(basedURL, 'ERROR') // placeholder while loading: avoids duplicate loads
      this.displayRef!
        .loadImage(basedURL)
        .then((img) => {
          this.imageCache.set(basedURL, img)
          this._isQuadtreeDirty = true
          this.markDirty('picture dimensions resolved')
        })
        .catch(() => this.imageCache.set(basedURL, 'ERROR'))`, 'drawPicture')
// clipboard
e = rep(e, 'await navigator.clipboard.writeText(this._copiableDebugStrings)', 'await Clipboard.setStringAsync(this._copiableDebugStrings)')
e = rep(e, /  get hasClipboard\(\): boolean \{[\s\S]*?\n  \}/, '  get hasClipboard(): boolean { return true }')
e = rep(e, 'window.api.copyComponents(JSON.stringify(copies))',
  "void Clipboard.setStringAsync(JSON.stringify({ format: 'CompassCAD.Components', components: copies })).catch(error => this.cleanLog(error))")
e = rep(e, /  pasteSelection\(\): void \{[\s\S]*?\n  \}/, `  async pasteSelection(): Promise<void> {
    if (this.readonly || this.isEditing || !this.logicDisplay?.canDrawOnActiveLayer) return
    const logic = this.logicDisplay
    const x = this.getCursorXLocal(), y = this.getCursorYLocal()
    try {
      const source = await Clipboard.getStringAsync()
      if (!source || this.disposed || this.logicDisplay !== logic || this.isEditing || !logic.canDrawOnActiveLayer) return
      let data
      try { data = JSON.parse(source) } catch { /* Ordinary text */ }
      if (data?.format !== 'CompassCAD.Components') {
        if (logic.addComponent(new Label(x, y, source))) this.saveState()
        return
      }
      if (!isComponentList(data.components) || !data.components.length) return
      const count = source === this.lastPasteSource ? this.pasteCount + 1 : 1
      const delta = count * this.gridSpacing
      this.insertCopies(data.components, delta, delta, false)
      this.lastPasteSource = source
      this.pasteCount = count
    } catch (error) { this.cleanLog(error) }
  }`)
e = rep(e, /  private _arraybuf2b64\([\s\S]*?\n  rotateSelected\(\)/, '  rotateSelected()')
// size badge: vector text (no fillText dependence, identical on both backends)
e = rep(e, 'private _measureTextCached(text: string): number {',
  `private _vectorTextWidth(text: string, size: number): number {
    const glyphs = this._getSpacedGlyphs(text)
    if (!glyphs) return text.length * size * 5
    let minX = Infinity, maxX = -Infinity
    for (const g of glyphs) for (const c of g.commands) { if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x }
    return maxX >= minX ? (maxX - minX) * size : 0
  }

  private _measureTextCached(text: string): number {`, 'vtw')
e = rep(e, 'this._measureTextCached(displayText)', 'this._vectorTextWidth(displayText, 1.6)')
e = rep(e, /this\.context\.fillStyle = '#fff'\n\s*this\.context\.textBaseline = 'middle'\n\s*this\.context\.textAlign = 'center'\n\s*const secondDummyLine = component as Line\n\s*this\.context\.fillText\(\n\s*displayText,\n\s*\(\(secondDummyLine\.x2 - secondDummyLine\.x1\) \/ 2 \+ secondDummyLine\.x1 \+ this\.cOutX\) \*\n\s*this\.zoom,\n\s*boxY \+ 15\n\s*\)/,
  `this.drawRawFontobeneAtLocation(
        (((component as Line).x2 - (component as Line).x1) / 2 + (component as Line).x1 + this.cOutX) * this.zoom,
        boxY + 12.5,
        displayText,
        '#ffffff',
        1.6,
        1.2,
        1,
        0,
        'center',
        'middle'
      )`, 'badge text')
// ---- RangeError hardening + lifecycle ----
e = rep(e, "    this.undoStack.push(this.logicDisplay?.snapshot() ?? '[]')", `    try {
      this.undoStack.push(this.logicDisplay?.snapshot() ?? '[]')
    } catch (err) {
      if (!(err instanceof RangeError)) throw err
      this.undoStack.length = 0
    }
    let undoChars = 0
    for (const state of this.undoStack) undoChars += state.length
    while (this.undoStack.length > 1 && undoChars > 24_000_000) undoChars -= this.undoStack.shift()!.length`, 'saveState')
e = rep(e, '  getDistance(x1: number, y1: number, x2: number, y2: number): number {',
`  disposed = false
  /** Releases everything the engine holds. Stop the render loop first. */
  dispose(): void {
    this.disposed = true
    this.undoStack = []
    this.redoStack = []
    this.imageCache.clear()
    this._pathBatches.clear()
    this._quadtree = null
    this.handles = []
    this.onComponentChangeCallback = null
    this.onComponentArrayChanged = null
    this.onModeChange = null
    this.onZoomUpdate = null
    this.displayRef?.backend.dispose()
    this.context = null
    this.displayRef = null
  }
  getDistance(x1: number, y1: number, x2: number, y2: number): number {`, 'dispose')
e = rep(e, '  update() {\n    if (!this._dirty) {', '  update() {\n    if (this.disposed || !this.displayRef) return\n    if (!this._dirty) {', 'update guard')
e = rep(e, '    this._dirty = false\n    const canvasRect = this.displayRef!.getBoundingClientRect()', '    this._dirty = false\n    this.displayRef!.backend.beginFrame()\n    const canvasRect = this.displayRef!.getBoundingClientRect()', 'beginFrame')
e = rep(e, '    //this.fontobeneTest();\n    // Useful event handlers for later on ;)', '    this.displayRef?.backend.endFrame()\n    // Useful event handlers for later on ;)', 'endFrame')
// input: replace DOM wiring with the touch adapter
const idx = e.indexOf('export const InitializeInstance')
if (idx < 0) throw new Error('InitializeInstance not found')
e = e.slice(0, idx) + "export { InitializeInstance } from '../input/TouchInput'\n"
e = '// @generated by scripts/sync-engine.mjs from CompassCAD/NextDesktop. Do not edit by hand: edit the script.\n// @ts-nocheck-free\n' + e
e = e.replace('// @ts-nocheck-free\n', '')
writeFileSync(join(dst, 'Engine.ts'), portDocumentEngine(e, desktopEngine))
console.log('[sync] engine synced')
