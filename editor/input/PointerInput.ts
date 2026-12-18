import type { GraphicsRenderer } from '../engine/Engine'

export interface CanvasPointer {
  x: number
  y: number
  button?: number
  shiftKey?: boolean
}

export class PointerInput {
  private button: number | undefined

  constructor(private renderer: GraphicsRenderer) {}

  get cursor(): string {
    const { renderer: r } = this
    if (r.camMoving) return 'grabbing'
    if (r.mode === r.modes.Navigate) return 'grab'
    if (r.mode === r.modes.Move) return 'move'
    return r.mode >= r.modes.AddPoint && r.mode <= r.modes.AddBoundbox ? 'crosshair' : 'default'
  }

  private action(point: CanvasPointer, action: number) {
    const { renderer } = this
    renderer.mouse?.updateCoords(point.x, point.y)
    const event = { clientX: point.x, clientY: point.y, shiftKey: !!point.shiftKey } as MouseEvent
    void renderer.performAction(event, action)
  }

  down(point: CanvasPointer) {
    const { renderer: r } = this
    const button = point.button ?? 0
    if (!r.mouse || r.contextMenuOpen || this.button !== undefined || (button !== 0 && button !== 1)) return
    this.button = button
    this.move(point)
    if (this.button === 1) {
      r.camMoving = true
      r.xCNaught = r.getCursorXRaw()
      r.yCNaught = r.getCursorYRaw()
      r.markDirty('pan start')
    } else this.action(point, r.mouseAction.Down)
  }

  move(point: CanvasPointer) {
    const { renderer: r } = this
    if (!r.mouse || r.contextMenuOpen) return
    r.gridPointer = true
    if (this.button === 1) {
      r.mouse.updateCoords(point.x, point.y)
      r.markDirty('pan move')
    } else this.action(point, r.mouseAction.Move)
  }

  up(point: CanvasPointer) {
    const { renderer: r } = this
    if (!r.mouse || this.button === undefined || (point.button !== undefined && point.button !== this.button)) return
    this.move(point)
    if (this.button === 1) {
      r.camMoving = false
      r.camX += r.getCursorXRaw() - r.xCNaught
      r.camY += r.getCursorYRaw() - r.yCNaught
      r.markDirty('pan end')
    } else this.action(point, r.mouseAction.Up)
    this.button = undefined
  }

  cancel() {
    if (this.button === 1) this.renderer.camMoving = false
    else if (this.button === 0) {
      const r = this.renderer
      if (r.mode === r.modes.Navigate) r.camMoving = false
      else if (r.mode === r.modes.Select) r.cancelEditing()
    }
    this.button = undefined
    this.leave()
  }

  leave() {
    this.renderer.gridPointer = false
    this.renderer.markDirty('pointer left')
  }

  wheel(point: CanvasPointer, delta: number, pinch: boolean) {
    const r = this.renderer
    if (!r.mouse || r.contextMenuOpen) return
    r.mouse.updateCoords(point.x, point.y)
    r.setZoom(Math.exp(-Math.max(-150, Math.min(150, delta)) * (pinch ? 0.01 : 0.002)))
  }
}
