import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { PixelRatio, StyleSheet, View, type GestureResponderEvent, type PointerEvent } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import Canvas from 'react-native-canvas'
import { Canvas2DBackend } from '@/editor/render/Canvas2DBackend'
import { GLESBackend } from '@/editor/render/GLESBackend'
import type { RenderBackend } from '@/editor/render/Context2DLike'
import type { TouchInput, TouchPoint } from '@/editor/input/TouchInput'
import type { PointerInput } from '@/editor/input/PointerInput'

export interface CanvasSurfaceProps {
  width: number
  height: number
  wide: boolean
  preferCanvas: boolean
  boot: (backend: RenderBackend, snapshot: (draw: () => void) => Promise<string>) => void
  touch: Readonly<{ current: TouchInput | null }>
  pointer: Readonly<{ current: PointerInput | null }>
  onContextMenu: (point: TouchPoint) => void
}

function touches(event: GestureResponderEvent): TouchPoint[] {
  return event.nativeEvent.touches.map(touch => ({ x: touch.locationX, y: touch.locationY }))
}

export default function CanvasSurface({ width, height, preferCanvas, wide, boot, touch, pointer, onContextMenu }: CanvasSurfaceProps) {
  const [fallback, setFallback] = useState(preferCanvas)
  const canvas = useRef<Canvas | null>(null)
  const fingers = useRef(new Map<number, TouchPoint>())
  const size = useRef({ width, height })
  useLayoutEffect(() => {
    size.current = { width, height }
    if (canvas.current) {
      canvas.current.width = width
      canvas.current.height = height
    }
  }, [width, height])

  useLayoutEffect(() => {
    const points = fingers.current
    const input = touch.current
    return () => { points.clear(); input?.end(null, 0) }
  }, [touch, wide])

  const glReady = useCallback((gl: ExpoWebGLRenderingContext) => {
    try {
      const backend = new GLESBackend(gl, size.current.width, size.current.height, PixelRatio.get())
      boot(backend, draw => backend.captureCover(draw))
    } catch (error) {
      console.warn('[editor] GLES backend failed, falling back to Canvas2D:', error)
      setFallback(true)
    }
  }, [boot])

  const canvasReady = useCallback((node: Canvas | null) => {
    if (!node || node === canvas.current) return
    canvas.current = node
    node.width = size.current.width
    node.height = size.current.height
    boot(new Canvas2DBackend(node, node.width, node.height), async draw => {
      draw()
      return (await node.toDataURL('image/jpeg', 0.8)).replace(/^"|"$/g, '')
    })
  }, [boot])

  function handlePointer(event: PointerEvent, action: 'down' | 'move' | 'up' | 'cancel') {
    const e = event.nativeEvent
    const point = { x: e.offsetX, y: e.offsetY, button: e.button, shiftKey: e.shiftKey }
    if (e.pointerType === 'touch') {
      const points = fingers.current
      if (action === 'down') {
        points.set(e.pointerId, point)
        touch.current?.start([...points.values()])
      } else if (action === 'move' && points.has(e.pointerId)) {
        points.set(e.pointerId, point)
        touch.current?.move([...points.values()])
      } else if (action === 'up' || action === 'cancel') {
        points.delete(e.pointerId)
        touch.current?.end(action === 'up' ? point : null, points.size)
      }
      return
    }
    if (action === 'cancel') pointer.current?.cancel()
    else if (action === 'down' && e.button === 2) onContextMenu(point)
    else if (e.button <= 1 || action === 'move') pointer.current?.[action](point)
  }

  return <>
    {fallback
      ? <Canvas ref={canvasReady} style={StyleSheet.absoluteFill} />
      : <GLView style={StyleSheet.absoluteFill} onContextCreate={glReady} />}
    <View
      style={StyleSheet.absoluteFill}
      onPointerDown={wide ? event => handlePointer(event, 'down') : undefined}
      onPointerMove={wide ? event => handlePointer(event, 'move') : undefined}
      onPointerUp={wide ? event => handlePointer(event, 'up') : undefined}
      onPointerLeave={wide ? event => {
        if (event.nativeEvent.pointerType === 'mouse') pointer.current?.cancel()
      } : undefined}
      onPointerCancel={wide ? event => handlePointer(event, 'cancel') : undefined}
      onStartShouldSetResponder={() => !wide}
      onResponderGrant={event => touch.current?.start(touches(event))}
      onResponderMove={event => touch.current?.move(touches(event))}
      onResponderRelease={event => {
        const last = event.nativeEvent.changedTouches[0]
        touch.current?.end(last ? { x: last.locationX, y: last.locationY } : null, event.nativeEvent.touches.length)
      }}
      onResponderTerminate={() => touch.current?.end(null, 0)}
    />
  </>
}
