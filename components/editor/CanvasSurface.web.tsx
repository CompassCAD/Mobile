import { useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { CanvasSurfaceProps } from './CanvasSurface'
import type { Context2DLike, RenderBackend } from '@/editor/render/Context2DLike'

function browserBackend(canvas: HTMLCanvasElement): RenderBackend {
  const raw = canvas.getContext('2d', { alpha: false })
  if (!raw) throw new Error('Canvas 2D is unavailable')
  const ctx = new Proxy(raw, {
    get(target, key) {
      if (key === 'stroke') return (path?: Parameters<Context2DLike['stroke']>[0]) => {
        if (path) { target.beginPath(); path.replay(target) }
        target.stroke()
      }
      if (key === 'drawImage') return (image: Parameters<Context2DLike['drawImage']>[0], x: number, y: number, w: number, h: number) => {
        target.drawImage(image.handle as CanvasImageSource, x, y, w, h)
      }
      const value = Reflect.get(target, key, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
    set(target, key, value) { return Reflect.set(target, key, value, target) }
  }) as unknown as Context2DLike

  let scale = 1
  return {
    kind: 'canvas2d', ctx,
    resize(width, height, pixelRatio) {
      scale = pixelRatio
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
    },
    beginFrame() { raw.resetTransform(); raw.scale(scale, scale) },
    endFrame() { raw.restore() },
    async loadImage(url) {
      const image = new Image()
      image.crossOrigin = 'anonymous'
      image.src = url
      await image.decode()
      return { naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, handle: image }
    },
    dispose() {}
  }
}

export default function CanvasSurface({ boot, pointer, touch, wide, onContextMenu }: CanvasSurfaceProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const mouse = useRef<{ id: number; button: number } | null>(null)

  useLayoutEffect(() => {
    const active = fingers.current
    function cancel() {
      if (active.size || mouse.current !== null) touch.current?.cancel()
      active.clear()
      mouse.current = null
      pointer.current?.cancel()
    }
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [pointer, touch, wide])
  useLayoutEffect(() => {
    const node = canvas.current!
    boot(browserBackend(node), async draw => { draw(); return node.toDataURL('image/jpeg', 0.8) })
  }, [boot])

  useLayoutEffect(() => {
    if (!wide) return
    const node = canvas.current!
    function wheel(event: WheelEvent) {
      event.preventDefault()
      const rect = node.getBoundingClientRect()
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
      pointer.current?.wheel({ x: event.clientX - rect.left, y: event.clientY - rect.top }, event.deltaY * multiplier, event.ctrlKey)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [pointer, wide])

  function local(node: HTMLCanvasElement, x: number, y: number) {
    const rect = node.getBoundingClientRect()
    return { x: x - rect.left, y: y - rect.top }
  }

  function handlePointer(event: ReactPointerEvent<HTMLCanvasElement>, phase: 'down' | 'move' | 'up' | 'cancel') {
    const node = event.currentTarget
    const id = event.pointerId
    const point = local(node, event.clientX, event.clientY)
    const active = fingers.current

    if (event.pointerType === 'touch') {
      if (phase === 'down') {
        if (mouse.current !== null) return
        node.setPointerCapture(id)
        active.set(id, point)
        touch.current?.start([...active.values()])
      } else if (active.has(id)) {
        if (phase === 'move') {
          active.set(id, point)
          touch.current?.move([...active.values()])
        } else {
          active.delete(id)
          if (phase === 'cancel') touch.current?.cancel(active.size)
          else touch.current?.end(point, active.size)
        }
      }
      return
    }
    if (active.size) return
    let button = event.button
    if (phase === 'down') {
      if (event.button > 1 || mouse.current !== null) return
      event.preventDefault()
      node.focus()
      node.setPointerCapture(id)
      mouse.current = { id, button }
    } else if (phase === 'up' || phase === 'cancel') {
      if (mouse.current?.id !== id) return
      button = mouse.current.button
      mouse.current = null
    }
    if (wide) {
      const input = pointer.current
      if (phase === 'cancel') input?.cancel()
      else input?.[phase]({ ...point, button, shiftKey: event.shiftKey })
      if (input) node.style.cursor = input.cursor
    } else {
      if (phase === 'down') touch.current?.start([point])
      if (phase === 'move' && mouse.current?.id === id) touch.current?.move([point])
      if (phase === 'up') touch.current?.end(point, 0)
      if (phase === 'cancel') touch.current?.cancel()
    }
  }

  return <canvas ref={canvas} aria-label="Drawing canvas" tabIndex={0}
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', outline: 'none' }}
    onPointerDown={event => handlePointer(event, 'down')}
    onPointerMove={event => handlePointer(event, 'move')}
    onPointerUp={event => handlePointer(event, 'up')}
    onPointerLeave={() => pointer.current?.leave()}
    onPointerCancel={event => handlePointer(event, 'cancel')}
    onLostPointerCapture={event => handlePointer(event, 'cancel')}
    onContextMenu={event => {
      event.preventDefault()
      if (wide && !fingers.current.size && mouse.current === null) onContextMenu(local(event.currentTarget, event.clientX, event.clientY))
    }}
  />
}
