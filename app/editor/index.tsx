import { ThemedText } from '@/components/themed-text'
import { Colors } from '@/constants/theme'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import {
  Alert, BackHandler, Keyboard, Modal, PixelRatio, Platform, Pressable, ScrollView, StyleSheet,
  TextInput, useWindowDimensions, View
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GraphicsRenderer, InitializeInstance } from '@/editor/engine/Engine'
import { TouchInput, TouchPoint } from '@/editor/input/TouchInput'
import { drawingSession } from '@/components/DrawingSession'
import { callTextPrompt, registerTextPrompt } from '@/editor/platform/TextPrompt'
import { defaultDocumentProperties, encodeDocument } from '@/editor/engine/DocumentProperties'
import { RenderSurface } from '@/editor/platform/RenderSurface'
import { RenderBackend } from '@/editor/render/Context2DLike'
import { PointerInput } from '@/editor/input/PointerInput'
import CanvasSurface from '@/components/editor/CanvasSurface'
import DesktopWorkspace, { DESKTOP_BAR_HEIGHT } from '@/components/editor/DesktopWorkspace'
import { isTabletLayout } from '@/components/editor/layout'
import { tools } from '@/components/editor/ToolDefinitions'
import { pickDrawing, saveDrawingCopy, saveDesign, saveDrawingPreview } from '@/components/DrawingFiles'
import { confirmDrawingReplacement } from '@/components/confirmDrawingReplacement'

import Animated from 'react-native-reanimated'
import { menuEntrance } from '@/components/menuEntrance'
import MenuIcon from '../../assets/icons/menu.svg'
import UndoIcon from '../../assets/icons/undo.svg'
import RedoIcon from '../../assets/icons/redo.svg'
import SaveIcon from '../../assets/icons/saveLogic.svg'
import BackIcon from '../../assets/icons/back.svg'

const HEADER_HEIGHT = 56
const TOOLBAR_HEIGHT = 64
const TOOLBAR_MARGIN = 12

export default function Editor() {
  'use no memo'
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ backend?: string }>()
  const window = useWindowDimensions()
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null)
  const { width, height } = layout ?? window
  // Tablet/desktop only: phones (even landscape) keep the compact editor and never see advanced options.
  const wide = Platform.OS === 'web' ? isTabletLayout(layout?.width ?? 0, 0) : isTabletLayout(window.width, window.height)
  const canvasTop = wide ? insets.top + DESKTOP_BAR_HEIGHT : 0
  const viewH = Math.max(1, height - canvasTop)
  const viewport = useRef({ width, height: viewH, wide })
  const renderer = useRef<GraphicsRenderer | null>(null)
  const stopLoop = useRef<(() => void) | null>(null)
  const touch = useRef<TouchInput | null>(null)
  const pointer = useRef<PointerInput | null>(null)
  const [contextPoint, setContextPoint] = useState<TouchPoint | null>(null)
  const [, refresh] = useReducer(value => value + 1, 0)
  const replacing = useRef(false)
  const activePrompt = useRef<((value: string | null) => void) | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState(drawingSession.title)
  const [ready, setReady] = useState(false)
  const saving = useRef(false)
  const snapshot = useRef<(() => Promise<string>) | null>(null)
  const [savingDesign, setSavingDesign] = useState(false)
  const [active, setActive] = useState<string>('Select')
  const [prompt, setPrompt] = useState<{ message: string } | null>(null)
  const [promptText, setPromptText] = useState('')

  const boot = useCallback((backend: RenderBackend, capture: (draw: () => void) => Promise<string>) => {
    const size = viewport.current
    backend.resize(size.width, size.height, PixelRatio.get())
    let r = renderer.current
    if (r?.displayRef) {
      r.displayRef.backend.dispose()
      r.displayRef.backend = backend
      r.context = backend.ctx
      r.imageCache.clear()
      r.markDirty('replace graphics backend')
    } else {
      r = new GraphicsRenderer(new RenderSurface(backend, size.width, size.height), size.width, size.height)
      renderer.current = r
      r.desktopSelection = size.wide
      touch.current = new TouchInput(r)
      pointer.current = new PointerInput(r)
      const engine = r
      r.onModeChange = () => {
        const key = tools.find(tool => engine.modes[tool.key] === engine.mode)?.key
        if (key) setActive(key)
        refresh()
      }
      r.onComponentChangeCallback = refresh
      r.onComponentArrayChanged = refresh
      r.onZoomUpdate = refresh
      stopLoop.current = InitializeInstance(r)
      drawingSession.restore(r)
      setReady(true)
    }
    const engine = r
    snapshot.current = () => capture(() => {
      engine.markDirty('capture cover')
      engine.update()
    })
  }, [])

  const dismissContext = useCallback(() => {
    if (renderer.current) renderer.current.contextMenuOpen = false
    setContextPoint(null)
  }, [])

  useLayoutEffect(() => {
    viewport.current = { width, height: viewH, wide }
    const r = renderer.current
    const surface = r?.displayRef
    if (!r || !surface) return
    if (r.desktopSelection !== wide) {
      touch.current?.cancel()
      pointer.current?.cancel()
    }
    if (r.desktopSelection && !wide) {
      const index = r.getSelection()[0]
      r.setSelection(index === undefined ? [] : [index], false)
      dismissContext()
    }
    r.desktopSelection = wide
    surface.width = r.displayWidth = width
    surface.height = r.displayHeight = viewH
    surface.backend.resize(width, viewH, PixelRatio.get())
    r.markDirty('resize editor canvas')
  }, [width, viewH, wide, dismissContext])

  const teardown = useCallback(() => {
    snapshot.current = null
    stopLoop.current?.()
    stopLoop.current = null
    touch.current?.dispose()
    touch.current = null
    pointer.current = null
    if (renderer.current) {
      drawingSession.capture(renderer.current)
      renderer.current.dispose()
      renderer.current = null
    }
  }, [])

  useEffect(() => {
    registerTextPrompt((message, resolve, initial) => {
      activePrompt.current?.(null)
      activePrompt.current = resolve
      setPromptText(initial ?? '')
      setPrompt({ message })
    })
    return () => {
      activePrompt.current?.(null)
      activePrompt.current = null
      registerTextPrompt(null)
      teardown()
    }
  }, [teardown])

  const goBack = useCallback(() => {
    teardown()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }, [router, teardown])

  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (contextPoint) dismissContext()
      else if (menuOpen) setMenuOpen(false)
      else goBack()
      return true
    })
    return () => sub.remove()
  }, [contextPoint, dismissContext, goBack, menuOpen])

  function finishPrompt(value: string | null) {
    const resolve = activePrompt.current
    activePrompt.current = null
    setPrompt(null)
    resolve?.(value)
  }

  function openContext(point: TouchPoint) {
    const r = renderer.current
    if (!wide || !r?.mouse) return
    r.mouse.updateCoords(point.x, point.y)
    if (r.mode === r.modes.Select && !r.isEditing) {
      const hit = r.findIntersectionWith(r.getCursorXRaw(), r.getCursorYRaw())
      if (hit !== null && !r.getSelection().includes(hit)) r.setSelection([hit])
    }
    r.contextMenuOpen = true
    setContextPoint({ x: point.x, y: point.y + canvasTop })
  }

  async function replaceDrawing(action: 'open' | 'new') {
    const r = renderer.current
    if (!r || replacing.current || saving.current) return
    replacing.current = true
    try {
      const file = action === 'open' ? await pickDrawing() : null
      if (!file && action === 'open') return
      if (renderer.current !== r) return
      drawingSession.capture(r)
      if (!await confirmDrawingReplacement() || renderer.current !== r) return
      if (file) drawingSession.open(file.name, file.source)
      else drawingSession.newDesign()
      // Start a new document in the existing graphics surface.
      if (!drawingSession.source) r.openDocument(encodeDocument([], { ...defaultDocumentProperties(), name: drawingSession.title }, true))
      drawingSession.restore(r)
      setTitle(drawingSession.title)
      r.setMode(r.modes.Select)
      refresh()
    } catch (error) {
      if (renderer.current === r && !/cancel(?:led|ed)/i.test(String(error))) notify('Could not open drawing', String(error))
    } finally {
      replacing.current = false
    }
  }

  async function saveAs() {
    const r = renderer.current
    if (!r?.logicDisplay || saving.current || replacing.current) return
    saving.current = true
    setSavingDesign(true)
    try {
      const input = await callTextPrompt('Save drawing as', drawingSession.title)
      if (input === null || renderer.current !== r) return
      const name = input.trim().replace(/\.cnext$/i, '')
      if (!name || /[\\/:*?"<>|]/.test(name)) {
        notify('Enter a valid file name')
        return
      }
      drawingSession.capture(r)
      const source = drawingSession.source!
      const file = await saveDrawingCopy(source, name + '.cnext')
      if (renderer.current === r) {
        drawingSession.markSaved(file.name, source, file.uri || drawingSession.destination)
        notify('Design saved', file.name)
      }
    } catch (error) {
      if (!/cancel(?:led|ed)/i.test(String(error))) notify('Could not save design', String(error))
    } finally {
      saving.current = false
      setSavingDesign(false)
    }
  }

  function notify(message: string, details?: string) {
    if (Platform.OS === 'web') setNotice(details ? message + ' · ' + details : message)
    else Alert.alert(message, details)
  }

  async function saveCurrentDesign() {
    const r = renderer.current
    if (!r?.logicDisplay || saving.current || replacing.current) return
    saving.current = true
    setSavingDesign(true)
    setMenuOpen(false)
    try {
      drawingSession.capture(r)
      const source = drawingSession.source!
      const identity = drawingSession.identity
      const cover = (snapshot.current ? snapshot.current() : Promise.reject(new Error('Renderer unavailable')))
        .then(uri => ({ uri }), error => ({ error }))
      const file = await saveDesign(source, drawingSession.title, drawingSession.destination)
      if (drawingSession.identity === identity) drawingSession.markSaved(file.name, source, file.uri)
      try {
        const result = await cover
        if ('error' in result) throw result.error
        await saveDrawingPreview(file.uri, result.uri)
      } catch (error) {
        if (renderer.current === r) notify('Design saved without a new cover', String(error))
        return
      }
      if (renderer.current === r) notify('Design saved', file.name)
    } catch (error) {
      if (!/cancel(?:led|ed)/i.test(String(error))) notify('Could not save design', String(error))
    } finally {
      saving.current = false
      setSavingDesign(false)
    }
  }

  function historyAction(action: 'undo' | 'redo') {
    const r = renderer.current
    if (!r) return
    r.setMode(r.modes.Select)
    r[action]()
    setMenuOpen(false)
  }

  function setMode(key: string) {
    const r = renderer.current
    if (!r || r.modes[key] === undefined) return
    r.setMode(r.modes[key])
    setActive(key)
    r.markDirty('toolbar')
  }

  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(timeout)
  }, [notice])

  return (
    <View style={styles.root} onLayout={event => {
      const { width, height } = event.nativeEvent.layout
      if (width > 0 && height > 0) setLayout(previous => previous?.width === width && previous.height === height ? previous : { width, height })
    }}>
      <View style={[StyleSheet.absoluteFill, { top: canvasTop }]}>
        <CanvasSurface width={width} height={viewH} wide={wide} preferCanvas={params.backend === 'canvas2d'}
          boot={boot} touch={touch} pointer={pointer} onContextMenu={openContext} />
      </View>

      {wide ? <DesktopWorkspace renderer={renderer.current} width={width} height={height} insets={insets}
        title={title} active={active} saving={savingDesign} promptOpen={!!prompt} contextPoint={contextPoint}
        dismissContext={dismissContext} changeTitle={value => {
          if (renderer.current) drawingSession.rename(renderer.current, value)
          setTitle(drawingSession.title)
        }}
        actions={{ back: goBack, open: () => replaceDrawing('open'), newDesign: () => replaceDrawing('new'),
          save: saveCurrentDesign, saveAs }}
        setMode={setMode} refresh={refresh} notify={notify} /> : <>
      <View style={[styles.topbar, { height: insets.top + HEADER_HEIGHT, paddingTop: insets.top }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.topbarButton}>
          <BackIcon width={28} height={28} />
        </Pressable>
        <TextInput accessibilityLabel="Design name" editable={ready} value={title} selectTextOnFocus
          returnKeyType="done" maxLength={10000} style={styles.title}
          onChangeText={value => {
            setTitle(value)
            if (renderer.current) drawingSession.rename(renderer.current, value)
          }}
          onBlur={() => setTitle(drawingSession.title)}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Design menu" accessibilityState={{ expanded: menuOpen }}
          style={styles.topbarButton} onPress={() => { Keyboard.dismiss(); setMenuOpen(!menuOpen) }}>
          <MenuIcon width={28} height={28} />
        </Pressable>
      </View>

      {menuOpen && (
        <View style={[styles.menuOverlay, { top: insets.top + HEADER_HEIGHT }]} accessibilityViewIsModal>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close design menu" onPress={() => setMenuOpen(false)} />
          <Animated.View style={styles.menu} entering={menuEntrance}>
            {[
              { label: 'Undo', Icon: UndoIcon, disabled: (renderer.current?.undoStack.length ?? 0) < 2, press: () => historyAction('undo') },
              { label: 'Redo', Icon: RedoIcon, disabled: !renderer.current?.redoStack.length, press: () => historyAction('redo') },
              { label: 'Save Design', Icon: SaveIcon, disabled: !ready || savingDesign, press: saveCurrentDesign }
            ].map(({ label, Icon, disabled, press }) => (
              <Pressable key={label} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={press}
                style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed, disabled && styles.menuDisabled]}>
                <Icon width={24} height={24} />
                <ThemedText>{label}</ThemedText>
              </Pressable>
            ))}
          </Animated.View>
        </View>
      )}

      <View
        style={[styles.toolbar, { bottom: TOOLBAR_MARGIN + insets.bottom }]}
        onStartShouldSetResponder={() => true}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.toolRow}>
          {tools.map((tool) => {
            const isActive = active === tool.key
            const color = isActive ? '#0080ff' : Colors.dark.text
            return (
              <Pressable
                key={tool.key}
                accessibilityLabel={tool.key}
                style={[styles.tool, isActive && styles.toolActive]}
                onPress={() => setMode(tool.key)}
              >
                <tool.icon width={28} height={28} color={color} />
              </Pressable>
            )
          })}
        </ScrollView>
      </View>

      </>}
      {!!notice && <View style={[styles.notice, { bottom: insets.bottom + (wide ? 24 : 88) }]} pointerEvents="none">
        <ThemedText accessibilityRole="alert">{notice}</ThemedText>
      </View>}
      <Modal visible={!!prompt} transparent animationType="fade" onRequestClose={() => finishPrompt(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modal, wide && styles.wideModal]} accessibilityViewIsModal>
            <ThemedText type="h2">{prompt?.message}</ThemedText>
            <TextInput autoFocus selectTextOnFocus onSubmitEditing={() => finishPrompt(promptText)} value={promptText} onChangeText={setPromptText} style={styles.input} placeholderTextColor="#888" />
            <View style={styles.modalRow}>
              <Pressable onPress={() => finishPrompt(null)}><ThemedText type="default">Cancel</ThemedText></Pressable>
              <Pressable onPress={() => finishPrompt(promptText)}><ThemedText type="default">OK</ThemedText></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1d1d1d' },
  topbar: {
    backgroundColor: Colors.dark.background,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    elevation: 6,
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomColor: Colors.dark.border,
    borderBottomWidth: 0.75,
    boxShadow: '0px 0px 13px 3px rgba(0, 0, 0, 0.5)',
  },
  topbarButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, paddingVertical: 0, textAlign: 'center', color: Colors.dark.text, fontFamily: 'RadioCanadaBig-Bold', fontSize: 18 },
  menuOverlay: { ...StyleSheet.absoluteFill, zIndex: 4, elevation: 8 },
  menu: { position: 'absolute', right: 12, top: 12, padding: 6, backgroundColor: Colors.dark.background,
    borderColor: Colors.dark.border, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, boxShadow: '0 4px 14px #0006' },
  menuItem: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12 },
  menuPressed: { backgroundColor: '#343434' },
  menuDisabled: { opacity: 0.45 },
  toolbar: {
    position: 'absolute',
    left: TOOLBAR_MARGIN,
    right: TOOLBAR_MARGIN,
    height: TOOLBAR_HEIGHT,
    zIndex: 3,
    elevation: 6,
    borderRadius: 18,
    backgroundColor: Colors.dark.background,
    borderColor: Colors.dark.border,
    borderWidth: 0.75,
    justifyContent: 'center',
    boxShadow: '0px 0px 13px 3px rgba(0, 0, 0, 0.5)'
  },
  toolRow: { paddingHorizontal: 8, gap: 6, alignItems: 'center' },
  tool: { padding: 8, borderRadius: 10 },
  toolActive: { backgroundColor: '#0080ff' },
  modalBg: { flex: 1, backgroundColor: '#000a', justifyContent: 'center', padding: 24 },
  notice: { position: 'absolute', alignSelf: 'center', maxWidth: '70%', zIndex: 10, padding: 10, borderRadius: 9, backgroundColor: '#353535' },
  wideModal: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  modal: { backgroundColor: Colors.dark.background, borderRadius: 12, padding: 16, gap: 12 },
  input: { borderWidth: 0.75, borderColor: Colors.dark.border, borderRadius: 8, color: '#fff', padding: 10 },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 24 }
})