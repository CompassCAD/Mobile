import { useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react'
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

  function mouse(event: ReactPointerEvent<HTMLCanvasElement>, action: 'down' | 'move' | 'up') {
    if (event.pointerType === 'touch') return
    if (action === 'down') {
      if (event.button === 2 || event.button > 2) return
      event.preventDefault()
      event.currentTarget.focus()
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const point = local(event.currentTarget, event.clientX, event.clientY)
    if (wide) {
      pointer.current?.[action]({ ...point, button: event.button, shiftKey: event.shiftKey })
      const input = pointer.current
      const cursor = input?.cursor
      if (cursor) event.currentTarget.style.cursor = cursor
    }
    else if (action === 'down') touch.current?.start([point])
    else if (action === 'move' && event.buttons === 1) touch.current?.move([point])
    else if (action === 'up') touch.current?.end(point, 0)
  }

  function fingers(event: ReactTouchEvent<HTMLCanvasElement>) {
    return Array.from(event.touches, finger => local(event.currentTarget, finger.clientX, finger.clientY))
  }

  return <canvas ref={canvas} aria-label="Drawing canvas" tabIndex={0}
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', outline: 'none' }}
    onPointerDown={event => mouse(event, 'down')}
    onPointerMove={event => mouse(event, 'move')}
    onPointerUp={event => mouse(event, 'up')}
    onPointerLeave={() => pointer.current?.leave()}
    onPointerCancel={event => { if (event.pointerType !== 'touch') pointer.current?.cancel() }}
    onTouchStart={event => touch.current?.start(fingers(event))}
    onTouchMove={event => touch.current?.move(fingers(event))}
    onTouchEnd={event => {
      const finger = event.changedTouches[0]
      touch.current?.end(finger ? local(event.currentTarget, finger.clientX, finger.clientY) : null, event.touches.length)
    }}
    onTouchCancel={() => touch.current?.end(null, 0)}
    onContextMenu={event => {
      event.preventDefault()
      if (wide) onContextMenu(local(event.currentTarget, event.clientX, event.clientY))
    }}
  />
}
