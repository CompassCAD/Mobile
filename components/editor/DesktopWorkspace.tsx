import BackIcon from '@/assets/icons/back.svg'
import ArrowLeftIcon from '@/assets/icons/arrow-left.svg'
import DropdownIcon from '@/assets/icons/dropdown.svg'
import ClearIcon from '@/assets/icons/close.svg'
import CopyIcon from '@/assets/icons/copy.svg'
import DeleteIcon from '@/assets/icons/delete.svg'
import PropertiesIcon from '@/assets/icons/docproperties.svg'
import BackOrderIcon from '@/assets/icons/downlayer.svg'
import GroupIcon from '@/assets/icons/group.svg'
import MeasureIcon from '@/assets/icons/measure.svg'
import MenuIcon from '@/assets/icons/menu.svg'
import NewIcon from '@/assets/icons/newLogic.svg'
import OpenIcon from '@/assets/icons/openLogic.svg'
import PasteIcon from '@/assets/icons/paste.svg'
import RedoIcon from '@/assets/icons/redo.svg'
import SaveAsIcon from '@/assets/icons/saveas.svg'
import SaveIcon from '@/assets/icons/saveLogic.svg'
import SelectAllIcon from '@/assets/icons/selectall.svg'
import SettingsIcon from '@/assets/icons/settings.svg'
import SnapOffIcon from '@/assets/icons/snap.svg'
import SnapOnIcon from '@/assets/icons/snapped.svg'
import UndoIcon from '@/assets/icons/undo.svg'
import UngroupIcon from '@/assets/icons/ungroup.svg'
import FrontIcon from '@/assets/icons/uplayer.svg'
import ZoomInIcon from '@/assets/icons/zoomin.svg'
import ZoomOutIcon from '@/assets/icons/zoomout.svg'
import { formatMeasurement, resolveUnit } from '@/editor/engine/DocumentProperties'
import { drawingProperties } from '@/editor/engine/DrawingDocument'
import type { GraphicsRenderer } from '@/editor/engine/Engine'
import type { TouchPoint } from '@/editor/input/TouchInput'
import { useEffect, useState } from 'react'
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Caption, IconButton, NumericField, Toggle } from './Controls'
import DocumentDialog from './DocumentDialog'
import Inspector, { panelStyle, type InspectorAction } from './Inspector'
import { getLocaleKey } from './locale'
import { tabletTools, tools } from './ToolDefinitions'

export const DESKTOP_BAR_HEIGHT = 56
export { WIDE_EDITOR_WIDTH } from './layout'
const OFFSET = 15
/** Touch-first sizing for the top bar and tool rail (tablets are driven by fingers/Pencil, not a mouse). */
const BAR_BUTTON = 44
const BAR_ICON = 22
const RAIL_BUTTON = 32
const RAIL_ICON = 20
/** The tablet bar shows no design name; it is edited from Document properties. Flip to show it again. */
const SHOW_BAR_TITLE = false

interface Menu {
  items: InspectorAction[]
  point?: TouchPoint
}

function workspaceActions(r: GraphicsRenderer | null): InspectorAction[] {
  if (!r) return []
  const selection = r.getSelection()
  const editable = !r.readonly && !r.isEditing
  return [
    { label: getLocaleKey('workflow.copy'), icon: CopyIcon, action: () => r.copySelection(), shortcut: 'Ctrl+C', disabled: r.isEditing || !selection.length },
    { label: getLocaleKey('workflow.paste'), icon: PasteIcon, action: () => { void r.pasteSelection() }, shortcut: 'Ctrl+V', disabled: !editable },
    { label: getLocaleKey('workflow.duplicate'), icon: CopyIcon, action: () => r.duplicateSelection(), shortcut: 'Ctrl+D', disabled: !editable || !selection.length },
    ...(r.isEditing ? [{ label: getLocaleKey('contextMenu.cancel'), icon: ClearIcon, action: () => r.cancelEditing(), shortcut: 'Esc' }] : []),
    { label: 'Undo', icon: UndoIcon, action: r.undo, shortcut: 'Ctrl+Z', disabled: !editable || r.undoStack.length < 2 },
    { label: 'Redo', icon: RedoIcon, action: r.redo, shortcut: 'Ctrl+Y', disabled: !editable || !r.redoStack.length },
    { label: getLocaleKey('contextMenu.selectAll'), icon: SelectAllIcon, action: () => r.selectAll(), shortcut: 'Ctrl+A' },
    { label: getLocaleKey('contextMenu.clear'), icon: ClearIcon, action: () => r.setSelection([]), disabled: !selection.length },
    { label: getLocaleKey('contextMenu.group'), icon: GroupIcon, action: () => r.groupSelection(), shortcut: 'Ctrl+G', disabled: !editable || selection.length < 2 },
    { label: getLocaleKey('contextMenu.ungroup'), icon: UngroupIcon, action: () => r.groupSelection(true), shortcut: 'Ctrl+Shift+G',
      disabled: !editable || !selection.some(index => r.logicDisplay?.components[index].groupId) },
    { label: getLocaleKey('contextMenu.bringToFront'), icon: FrontIcon, action: () => r.reorderLayers('front'), shortcut: '[', disabled: !editable || !selection.length },
    { label: getLocaleKey('contextMenu.sendToBack'), icon: BackOrderIcon, action: () => r.reorderLayers('back'), shortcut: ']', disabled: !editable || !selection.length },
    { label: getLocaleKey('contextMenu.delete'), icon: DeleteIcon, action: () => r.deleteSelection(), shortcut: 'Delete', disabled: !editable || !selection.length }
  ]
}

interface WorkspaceProps {
  renderer: GraphicsRenderer | null
  width: number
  height: number
  insets: { top: number; right: number; bottom: number; left: number }
  title: string
  active: string
  saving: boolean
  promptOpen: boolean
  contextPoint: TouchPoint | null
  dismissContext: () => void
  actions: { back: () => void; newDesign: () => void; open: () => void; save: () => void; saveAs: () => void }
  setMode: (mode: string) => void
  changeTitle: (name: string) => void
  refresh: () => void
  notify: (message: string) => void
}

export default function DesktopWorkspace({ renderer: r, width, height, insets, title, active, saving, promptOpen,
  contextPoint, dismissContext, actions, setMode, changeTitle, refresh, notify }: WorkspaceProps) {
  'use no memo'
  const [menu, setMenu] = useState<Menu | null>(null)
  const [dialog, setDialog] = useState<'properties' | 'settings' | 'shortcuts' | null>(null)
  const [gridX, setGridX] = useState(325)
  const context = contextPoint && { point: contextPoint, items: workspaceActions(r) }
  const open = context || menu
  const barBottom = insets.top + DESKTOP_BAR_HEIGHT
  const menuVisible = !!open
  useEffect(() => {
    if (!menuVisible || Platform.OS !== 'web') return
    const previous = document.activeElement
    const first = document.querySelector<HTMLElement>('#desktop-editor-menu [role="menuitem"]:not([aria-disabled="true"])')
    first?.focus()
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [menuVisible])
  const choose = (items: InspectorAction[]) => setMenu({ items, point: { x: width - Math.max(260, width * 0.23) - OFFSET, y: barBottom + 54 } })
  function closeMenu() { dismissContext(); setMenu(null) }

  function preference(settings: Parameters<GraphicsRenderer['updateCanvasSettings']>[0]) {
    r?.updateCanvasSettings(settings)
    refresh()
  }

  function zoom(factor: number) {
    if (!r?.mouse) return
    r.mouse.updateCoords(r.displayWidth / 2, r.displayHeight / 2)
    r.setZoom(factor)
    refresh()
  }

  function fit() {
    if (!r) return
    if (r.documentProperties?.canvas === 'paper') r.fitDocumentPaper()
    else {
      r.centerCamera()
      zoom(1 / r.zoom)
    }
    refresh()
  }

  const toggleSnap = () => { if (r) preference({ snap: !r.snap }) }
  const settings: InspectorAction[] = [
    { label: getLocaleKey('editor.menu.newDesign'), icon: NewIcon, action: actions.newDesign, shortcut: 'Ctrl+N' },
    { label: getLocaleKey('editor.menu.openDesign'), icon: OpenIcon, action: actions.open, shortcut: 'Ctrl+O' },
    { label: getLocaleKey('editor.menu.saveDesign'), icon: SaveIcon, action: actions.save, shortcut: 'Ctrl+S', disabled: saving || !r },
    { label: getLocaleKey('editor.menu.saveAs'), icon: SaveAsIcon, action: actions.saveAs, shortcut: 'Ctrl+Shift+S', disabled: saving || !r },
    { label: getLocaleKey('documentProperties.title'), icon: PropertiesIcon, action: () => setDialog('properties'), disabled: !r },
    { label: getLocaleKey('editor.menu.settings'), icon: SettingsIcon, action: () => setDialog('settings'), disabled: !r },
    { label: getLocaleKey('workflow.shortcuts'), icon: MenuIcon, action: () => setDialog('shortcuts') },
    { label: 'Back to drawings', icon: BackIcon, action: actions.back }
  ]

  useEffect(() => {
    if (Platform.OS !== 'android' || (!menuVisible && !dialog)) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuVisible) closeMenu()
      else setDialog(null)
      return true
    })
    return () => back.remove()
  })

  useEffect(() => {
    if (Platform.OS !== 'web') return
    function keyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || promptOpen) return
      if (event.key === 'Escape' && (open || dialog)) {
        event.preventDefault()
        if (open) closeMenu()
        else setDialog(null)
        return
      }
      if (open && ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
        const items = [...document.querySelectorAll<HTMLElement>('#desktop-editor-menu [role="menuitem"]:not([aria-disabled="true"])')]
        if (!items.length) return
        event.preventDefault()
        const current = items.indexOf(document.activeElement as HTMLElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
          (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
        items[next].focus()
        return
      }
      if (!r || open || dialog || event.altKey ||
          (event.target instanceof HTMLElement && (event.target.matches('input,textarea,select') || event.target.isContentEditable))) return
      const key = event.key.toLowerCase()
      const modified = event.ctrlKey || event.metaKey
      let run: (() => void) | undefined
      if (modified) {
        const bindings: Record<string, () => void> = {
          s: event.shiftKey ? actions.saveAs : actions.save, o: actions.open, n: actions.newDesign,
          z: event.shiftKey ? r.redo : r.undo, y: r.redo, a: () => r.selectAll(),
          g: () => { if (!r.isEditing) r.groupSelection(event.shiftKey) },
          c: () => r.copySelection(), v: () => { void r.pasteSelection() }, d: () => r.duplicateSelection(),
          q: toggleSnap, '+': () => zoom(r.zoomIn), '=': () => zoom(r.zoomIn), '-': () => zoom(r.zoomOut), '0': fit
        }
        run = bindings[key]
      } else {
        const tool = tools.find(tool => tool.shortcut === key)
        if (tool) run = () => setMode(tool.key)
        else run = {
          escape: () => r.cancelEditing(), delete: () => { if (!r.isEditing) r.deleteSelection() },
          r: () => r.rotateSelected(), '[': () => r.reorderLayers('front'), ']': () => r.reorderLayers('back')
        }[key]
      }
      if (!run) return
      event.preventDefault()
      run()
    }
    window.addEventListener('keydown', keyDown)
    return () => window.removeEventListener('keydown', keyDown)
  })

  const zoomReadout = (r?.targetZoom ?? 1).toFixed(2) + 'x'
  const unit = resolveUnit(r?.unitMeasure ?? 'm')
  const spacing = r?.gridSpacing ?? 10
  const format = (grid: number) => formatMeasurement(grid, unit, 4).replace(/(\.\d*?[1-9])0+ |\.0+ /, '$1 ')
  const panelWidth = Math.min(405, Math.max(250, Math.round(width * 0.235)))
  return <>
    <View style={[styles.bar, { height: barBottom, paddingTop: insets.top, paddingLeft: insets.left + 9, paddingRight: insets.right + 9 }]}>
      <IconButton icon={ArrowLeftIcon} label="Back to drawings" action={actions.back} size={BAR_BUTTON} iconSize={BAR_ICON} />
      <IconButton icon={MenuIcon} label="Design menu" size={BAR_BUTTON} iconSize={BAR_ICON}
        action={() => open ? closeMenu() : setMenu({ items: settings, point: { x: insets.left + 47, y: barBottom + 8 } })} />
      <IconButton icon={PropertiesIcon} label={getLocaleKey('documentProperties.title')} size={BAR_BUTTON} iconSize={BAR_ICON}
        disabled={!r} action={() => setDialog('properties')} />
      <IconButton icon={UndoIcon} label="Undo" size={BAR_BUTTON} iconSize={BAR_ICON} disabled={!r || r.undoStack.length < 2} action={() => r?.undo()} />
      <IconButton icon={RedoIcon} label="Redo" size={BAR_BUTTON} iconSize={BAR_ICON} disabled={!r?.redoStack.length} action={() => r?.redo()} />
      <IconButton icon={ZoomInIcon} label="Zoom in" size={BAR_BUTTON} iconSize={BAR_ICON} disabled={!r} action={() => r && zoom(r.zoomIn)} />
      <Pressable accessibilityRole="button" accessibilityLabel="Reset zoom" disabled={!r} onPress={fit} style={styles.zoom}>
        <Text style={styles.zoomValue}>{zoomReadout}</Text>
      </Pressable>
      <IconButton icon={ZoomOutIcon} label="Zoom out" size={BAR_BUTTON} iconSize={BAR_ICON} disabled={!r} action={() => r && zoom(r.zoomOut)} />
      <IconButton icon={r?.snap ? SnapOnIcon : SnapOffIcon} label={r?.snap ? 'Disable snapping' : 'Enable snapping'}
        size={BAR_BUTTON} iconSize={BAR_ICON} active={r?.snap} disabled={!r} action={toggleSnap} />
      <View style={styles.grid} onLayout={event => setGridX(event.nativeEvent.layout.x)}>
        <MeasureIcon width={BAR_ICON} height={BAR_ICON} />
        <Pressable accessibilityRole="button" accessibilityLabel="Grid spacing" disabled={!r} hitSlop={8} onPress={() => {
          if (!r) return
          const measures = [...new Set([1000, 500, 200, 100, 50, 25, 10, 5, 1, spacing])].sort((a, b) => b - a)
          setMenu({ point: { x: gridX, y: barBottom + 6 }, items: measures.map(grid => ({
            label: format(grid), action: () => preference({ gridSpacing: grid })
          })) })
        }} style={styles.gridButton}>
          <Text style={styles.gridText}>{format(spacing)}</Text>
          <DropdownIcon width={18} height={18} />
        </Pressable>
      </View>
      <View style={styles.barTitle}>
        {SHOW_BAR_TITLE && <Pressable accessibilityRole="button" accessibilityLabel="Edit design name"
          onPress={() => { if (r) setDialog('properties') }}><Text numberOfLines={1} style={styles.title}>{title}</Text></Pressable>}
      </View>
    </View>
    <View style={[panelStyle, styles.tools, { top: barBottom + OFFSET, left: insets.left + OFFSET, bottom: insets.bottom + OFFSET }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.toolList}>
        {tabletTools.map(tool => <IconButton key={tool.key} icon={tool.icon} label={getLocaleKey('editor.toolbox.' + tool.locale)}
          size={RAIL_BUTTON} iconSize={RAIL_ICON} hitSlop={8} active={active === tool.key} disabled={!r} action={() => setMode(tool.key)} />)}
      </ScrollView>
    </View>
    <Inspector renderer={r} width={panelWidth} top={barBottom + OFFSET} bottom={insets.bottom + OFFSET}
      right={insets.right + OFFSET} choose={choose} editActions={() => workspaceActions(r)} refresh={refresh} notify={notify} />
    {open && <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close menu" onPress={closeMenu} />
      <View nativeID="desktop-editor-menu" accessibilityRole="menu" style={[panelStyle, styles.menu, {
        left: Math.max(insets.left + 6, Math.min(open.point?.x ?? 50, width - insets.right - 257)),
        top: Math.max(barBottom, Math.min(open.point?.y ?? barBottom, height - insets.bottom - Math.min(408, open.items.length * 36 + 12))),
        maxHeight: Math.max(100, height - barBottom - insets.bottom - 8)
      }]}>
        <ScrollView keyboardShouldPersistTaps="handled">
          {open.items.map(({ label, action, icon: Icon, disabled, shortcut }) =>
            <Pressable key={label} accessibilityRole="menuitem" disabled={disabled} onPress={() => { closeMenu(); action() }}
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed, disabled && styles.disabled]}>
              {Icon && <Icon width={17} height={17} />}
              <View style={styles.menuLabel}><Caption>{label}</Caption></View>
              {shortcut && <Caption muted>{shortcut}</Caption>}
            </Pressable>)}
        </ScrollView>
      </View>
    </View>}
    {dialog === 'properties' && r && <DocumentDialog initial={drawingProperties(r)} close={() => setDialog(null)}
      apply={properties => {
        const fitPaper = properties.canvas === 'paper' && (['canvas', 'paper', 'orientation', 'widthMm',
          'heightMm', 'scaleNumerator', 'scaleDenominator'] as const).some(key => properties[key] !== r.documentProperties?.[key])
        r.setDocumentProperties(properties)
        changeTitle(properties.name)
        if (fitPaper) r.fitDocumentPaper()
        refresh()
        setDialog(null)
      }} />}
    {(dialog === 'settings' || dialog === 'shortcuts') && <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close dialog" onPress={() => setDialog(null)} />
      <View style={[panelStyle, styles.settings, { top: barBottom + 15, left: (width - 360) / 2, maxHeight: height - barBottom - insets.bottom - 30 }]}
        accessibilityViewIsModal>
        <Text style={styles.settingsTitle}>{dialog === 'settings' ? getLocaleKey('editor.menu.settings') : getLocaleKey('workflow.shortcuts')}</Text>
        {dialog === 'settings' && r ? <>
          <Toggle label="Show grid" value={r.showGrid} change={value => preference({ showGrid: value })} />
          <Toggle label="Show origin" value={r.showOrigin} change={value => preference({ showOrigin: value })} />
          <Toggle label="Show cursor guides" value={r.showRules} change={value => preference({ showRules: value })} />
          <Toggle label="Snap to grid" value={r.snap} change={value => preference({ snap: value })} />
          <NumericField label="Grid spacing (cm)" value={r.gridSpacing} min={0.01} max={100000} commit={value => preference({ gridSpacing: value })} />
        </> : <ScrollView style={{ flexShrink: 1 }}>
          {[...tools.map(tool => ({ label: getLocaleKey('editor.toolbox.' + tool.locale), shortcut: tool.shortcut.toUpperCase() })),
            ...workspaceActions(r).filter(item => item.shortcut)].map(item => <View style={styles.menuRow} key={item.label}>
            <View style={styles.menuLabel}><Caption>{item.label}</Caption></View><Caption muted>{item.shortcut}</Caption>
          </View>)}
        </ScrollView>}
        <Pressable accessibilityRole="button" onPress={() => setDialog(null)} style={styles.gridValue}><Caption>Done</Caption></Pressable>
      </View>
    </View>}
  </>
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', zIndex: 4, top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center',
    gap: 8, backgroundColor: '#202020', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#494949' },
  barTitle: { flex: 1, minWidth: 10, alignItems: 'center', paddingHorizontal: 8 },
  title: { fontFamily: 'RadioCanadaBig-Semibold', color: '#efefef', fontSize: 13 },
  grid: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 },
  gridValue: { padding: 6, backgroundColor: '#303030', borderRadius: 6 },
  gridButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  gridText: { color: '#efefef', fontFamily: 'RadioCanadaBig', fontSize: 19 },
  zoom: { minWidth: 64, minHeight: BAR_BUTTON, alignItems: 'center', justifyContent: 'center' },
  zoomValue: { color: '#efefef', fontFamily: 'RadioCanadaBig', fontVariant: ['tabular-nums'], fontSize: 19 },
  tools: { position: 'absolute', zIndex: 3, paddingHorizontal: 7, paddingVertical: 12 },
  toolList: { gap: 16 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 7 },
  menu: { position: 'absolute', width: 250, padding: 5 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36, paddingHorizontal: 8, borderRadius: 7 },
  menuLabel: { flex: 1 },
  pressed: { backgroundColor: '#383838' },
  disabled: { opacity: 0.42 },
  settings: { width: 360, position: 'absolute', padding: 14, gap: 7 },
  settingsTitle: { color: '#efefef', fontFamily: 'Bricolage', fontSize: 22 }
})
