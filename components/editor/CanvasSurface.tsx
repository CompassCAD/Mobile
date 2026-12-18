import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { PixelRatio, StyleSheet, View, type GestureResponderEvent } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import Canvas from 'react-native-canvas'
import { Canvas2DBackend } from '@/editor/render/Canvas2DBackend'
import { GLESBackend } from '@/editor/render/GLESBackend'
import type { RenderBackend } from '@/editor/render/Context2DLike'
import type { TouchInput, TouchPoint } from '@/editor/input/TouchInput'
import type { PointerInput } from '@/editor/input/PointerInput'
import WideCanvasInput from './WideCanvasInput'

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
  const size = useRef({ width, height })
  useLayoutEffect(() => {
    size.current = { width, height }
    if (canvas.current) {
      canvas.current.width = width
      canvas.current.height = height
    }
  }, [width, height])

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

  return <>
    {fallback
      ? <Canvas ref={canvasReady} style={StyleSheet.absoluteFill} />
      : <GLView style={StyleSheet.absoluteFill} onContextCreate={glReady} />}
    {wide ? <WideCanvasInput touch={touch} pointer={pointer} onContextMenu={onContextMenu} /> : <View
      style={StyleSheet.absoluteFill}
      onStartShouldSetResponder={() => true}
      onResponderGrant={event => touch.current?.start(touches(event))}
      onResponderMove={event => touch.current?.move(touches(event))}
      onResponderRelease={event => {
        const last = event.nativeEvent.changedTouches[0]
        touch.current?.end(last ? { x: last.locationX, y: last.locationY } : null, event.nativeEvent.touches.length)
      }}
      onResponderTerminate={() => touch.current?.cancel()}
    />}
  </>
}
