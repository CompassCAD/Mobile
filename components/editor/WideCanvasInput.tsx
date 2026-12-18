import { useRef } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import {
  GestureDetector, GestureHandlerRootView, MouseButton, PointerType,
  useHoverGesture, usePanGesture, useSimultaneousGestures
} from 'react-native-gesture-handler'
import type { GestureTouchEvent } from 'react-native-gesture-handler'
import type { CanvasSurfaceProps } from './CanvasSurface'

type InputProps = Pick<CanvasSurfaceProps, 'touch' | 'pointer' | 'onContextMenu'>

export default function WideCanvasInput({ touch, pointer, onContextMenu }: InputProps) {
  const fingers = useRef(new Map<number, { x: number; y: number }>())

  function touchEvent(event: GestureTouchEvent, phase: 'down' | 'move' | 'up' | 'cancel') {
    const active = fingers.current
    if (phase === 'cancel') {
      active.clear()
      touch.current?.cancel()
      return
    }
    for (const point of event.changedTouches) {
      if (phase === 'up') active.delete(point.id)
      else if (phase === 'down' || active.has(point.id)) active.set(point.id, { x: point.x, y: point.y })
    }
    if (phase === 'down') {
      pointer.current?.cancel()
      touch.current?.start([...active.values()])
    } else if (phase === 'move') {
      touch.current?.move([...active.values()])
    } else {
      touch.current?.end(event.changedTouches[0] ?? null, active.size)
    }
  }

  function mouseEvent(event: GestureTouchEvent, phase: 'down' | 'move' | 'up' | 'cancel', button: 0 | 1) {
    if (event.pointerType !== PointerType.MOUSE || fingers.current.size) return
    if (phase === 'cancel') {
      pointer.current?.cancel()
      return
    }
    const point = event.changedTouches[0]
    if (point) pointer.current?.[phase]({ x: point.x, y: point.y, button })
  }

  function primary(event: GestureTouchEvent, phase: 'down' | 'move' | 'up' | 'cancel') {
    if (event.pointerType === PointerType.MOUSE) mouseEvent(event, phase, 0)
    else touchEvent(event, phase)
  }

  const left = usePanGesture({
    minDistance: 0, mouseButton: MouseButton.LEFT, runOnJS: true, shouldCancelWhenOutside: false,
    onTouchesDown: event => primary(event, 'down'),
    onTouchesMove: event => primary(event, 'move'),
    onTouchesUp: event => primary(event, 'up'),
    onTouchesCancel: event => primary(event, 'cancel')
  })
  // Native gesture-handler's mouse-button filter is available on Android.
  const middle = usePanGesture({
    enabled: Platform.OS === 'android', minDistance: 0, mouseButton: MouseButton.MIDDLE,
    runOnJS: true, shouldCancelWhenOutside: false,
    onTouchesDown: event => mouseEvent(event, 'down', 1),
    onTouchesMove: event => mouseEvent(event, 'move', 1),
    onTouchesUp: event => mouseEvent(event, 'up', 1),
    onTouchesCancel: event => mouseEvent(event, 'cancel', 1)
  })
  const right = usePanGesture({
    enabled: Platform.OS === 'android', minDistance: 0, mouseButton: MouseButton.RIGHT, runOnJS: true,
    onTouchesDown: event => {
      const point = event.changedTouches[0]
      if (event.pointerType === PointerType.MOUSE && point && !fingers.current.size) onContextMenu(point)
    }
  })
  const hover = useHoverGesture({
    runOnJS: true,
    onActivate: event => { if (!fingers.current.size) pointer.current?.move(event) },
    onUpdate: event => { if (!fingers.current.size) pointer.current?.move(event) },
    onDeactivate: () => pointer.current?.leave()
  })
  const gesture = useSimultaneousGestures(left, middle, right, hover)

  return <GestureHandlerRootView style={StyleSheet.absoluteFill}>
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={StyleSheet.absoluteFill} />
    </GestureDetector>
  </GestureHandlerRootView>
}
