import { useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native'
import type { GraphicsRenderer } from '@/editor/engine/Engine'
import { defaultLayerId, isWritableLayer } from '@/editor/engine/DrawingLayers'
import { selectHierarchyIndexes } from '@/editor/engine/Selection'
import { callTextPrompt } from '@/editor/platform/TextPrompt'
import PropertiesIcon from '@/assets/icons/properties.svg'
import HierarchyIcon from '@/assets/icons/hierarchy.svg'
import LayersIcon from '@/assets/icons/uplayer.svg'
import CollapseIcon from '@/assets/icons/collapse-right.svg'
import EmptyIcon from '@/assets/icons/no-hierarchy.svg'
import SearchIcon from '@/assets/icons/search.svg'
import DropdownIcon from '@/assets/icons/dropdown.svg'
import UpIcon from '@/assets/icons/arrow-up.svg'
import DownIcon from '@/assets/icons/arrow-down.svg'
import ShowIcon from '@/assets/icons/show.svg'
import HideIcon from '@/assets/icons/hide.svg'
import LockIcon from '@/assets/icons/lock.svg'
import UnlockIcon from '@/assets/icons/unlock.svg'
import TrashIcon from '@/assets/icons/trash.svg'
import MenuIcon from '@/assets/icons/menu.svg'
import TextIcon from '@/assets/icons/text.svg'
import { Caption, IconButton, type Icon } from './Controls'
import InspectorProperties, { SelectionLayer } from './InspectorProperties'
import { componentIcons } from './ToolDefinitions'
import { getLocaleKey } from './locale'
import ReorderRow from './ReorderRow'

export type InspectorAction = {
  label: string; action: () => void; icon?: Icon; disabled?: boolean; shortcut?: string
}
type Choose = (items: InspectorAction[]) => void
const t = (key: string) => getLocaleKey('editor.inspector.' + key)

function Hierarchy({ renderer, selection, choose, editActions }: {
  renderer: GraphicsRenderer; selection: number[]; choose: Choose; editActions: () => InspectorAction[]
}) {
  'use no memo'

  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<string[]>([])
  const anchor = useRef<string | null>(null)
  const logic = renderer.logicDisplay!
  const rows: { key: string; label: string; indexes: number[]; groupId?: string; parent?: string }[] = []
  const groups = new Map<string, (typeof rows)[number]>()
  const indexes = logic.components.map((_, index) => index).reverse()
    .sort((a, b) => logic.getLayerPaintIndex(logic.components[b].layerId) - logic.getLayerPaintIndex(logic.components[a].layerId))

  for (const index of indexes) {
    const component = logic.components[index]
    if (component.groupId) {
      const id = component.groupId
      if (!groups.has(id)) {
        const group = { key: 'group:' + id, label: component.groupName || t('general.group'), indexes: [], groupId: id }
        rows.push(group)
        groups.set(id, group)
      }
      groups.get(id)!.indexes.push(index)
    } else rows.push({ key: 'object:' + index, label: component.name, indexes: [index] })
  }

  const term = query.trim().toLowerCase()
  const visible = rows.flatMap<(typeof rows)[number]>(row => {
    const matches = row.label.toLowerCase().includes(term)
    if (!row.groupId) return matches ? [row] : []
    const children = row.indexes.flatMap(index => {
      const label = logic.components[index].name
      return matches || label.toLowerCase().includes(term)
        ? [{ key: 'object:' + index, label, indexes: [index], parent: row.groupId }]
        : []
    })
    if (!matches && !children.length) return []
    return collapsed.includes(row.groupId) && !term ? [row] : [row, ...children]
  })

  function select(row: (typeof rows)[number], event?: GestureResponderEvent) {
    const modifiers = event?.nativeEvent as ({ shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } | undefined)
    const next = selectHierarchyIndexes(visible, row.key, anchor.current, renderer.getSelection(),
      !!modifiers?.shiftKey, !!(modifiers?.ctrlKey || modifiers?.metaKey))
    if (!modifiers?.shiftKey) anchor.current = row.key
    if (renderer.mode !== renderer.modes.Select) renderer.setMode(renderer.modes.Select)
    renderer.setSelection(next, false)
  }

  function center() {
    const bounds = renderer.getSelectionBounds()
    if (!bounds) return
    renderer.centerCamera((bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2)
  }

  function openMenu(row: (typeof rows)[number]) {
    if (!row.indexes.every(index => renderer.getSelection().includes(index))) select(row)
    choose([
      { label: 'Center on selection', action: center, icon: SearchIcon },
      ...(row.groupId ? [{ label: 'Rename group', icon: TextIcon, action: async () => {
        const id = row.groupId!
        const name = await callTextPrompt(t('general.groupName'), row.label)
        if (name !== null && !renderer.disposed && renderer.logicDisplay === logic) renderer.renameGroup(id, name)
      } }] : []),
      ...editActions()
    ])
  }

  return <>
    <View style={styles.search}>
      <SearchIcon width={19} height={19} />
      <TextInput accessibilityLabel={t('properties.searchInHierarchy')} placeholder={t('properties.searchInHierarchy')}
        placeholderTextColor="#929292" style={styles.searchInput} value={query} onChangeText={setQuery} />
    </View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
      {!visible.length && <View style={styles.empty}>
        <EmptyIcon width={56} height={56} />
        <Caption muted>{term ? 'No matching objects' : t('properties.nothingOnHierarchy')}</Caption>
      </View>}
      {visible.map(row => {
        const index = row.indexes[0]
        const selectable = row.indexes.filter(i => logic.canSelect(logic.components[i]))
        const selected = selectable.length > 0 && selectable.every(i => selection.includes(i))
        const Icon = row.groupId ? HierarchyIcon : componentIcons[logic.components[index].type]
        const reorderable = selectable.length === row.indexes.length && !renderer.readonly && !renderer.isEditing
        return <ReorderRow key={row.key} list="hierarchy" id={row.key} disabled={!reorderable}
          onContextMenu={selectable.length ? () => openMenu(row) : undefined}
          onDoubleClick={selectable.length ? () => { select(row); center() } : undefined}
          onDrop={(source, above) => {
            const from = visible.find(item => item.key === source)
            if (!from || from.parent !== row.parent || !from.indexes.every(i =>
                logic.canSelect(logic.components[i]) && logic.components[i].layerId === logic.components[index].layerId) ||
                !row.indexes.every(i => logic.components[i].layerId === logic.components[index].layerId)) return
            renderer.reorderLayers(above ? Math.max(...row.indexes) + 1 : Math.min(...row.indexes), from.indexes)
          }}>
          <View style={[styles.row, row.parent && styles.child, selected && styles.selected]}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled: !selectable.length }}
            disabled={!selectable.length} onPress={event => select(row, event)} onLongPress={() => openMenu(row)}
            style={[styles.rowMain, !selectable.length && styles.dim]}>
            {Icon && <Icon width={18} height={18} />}
            <Text numberOfLines={1} style={styles.label}>{row.label}</Text>
          </Pressable>
          {!!selectable.length && <IconButton icon={MenuIcon} label={'Actions for ' + row.label} size={29} action={() => openMenu(row)} />}
          {!!row.groupId && <IconButton icon={DropdownIcon} label={t('general.toggleGroup')} size={29}
            rotate={!collapsed.includes(row.groupId)} action={() => {
              const id = row.groupId!
              setCollapsed(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id])
            }} />}
          </View>
        </ReorderRow>
      })}
    </ScrollView>
  </>
}

function Layers({ renderer, selection, choose, notify }: {
  renderer: GraphicsRenderer; selection: number[]; choose: Choose; notify: (text: string) => void
}) {
  'use no memo'

  const logic = renderer.logicDisplay!
  const layers = logic.layers
  const editable = renderer.canManageDrawingLayers
  if (!layers) return null
  return <>
    <View style={styles.row}>
      <Caption>{t('menu.layers')}</Caption>
      <Pressable accessibilityRole="button" style={styles.add} disabled={!editable} onPress={() => {
        const prefix = t('layers.newLayer')
        let n = 1
        while (logic.layers!.items.some(layer => layer.name.toUpperCase() === (prefix + ' ' + n).toUpperCase())) n++
        renderer.addDrawingLayer(prefix + ' ' + n)
      }}><Caption>＋ {t('layers.add')}</Caption></Pressable>
    </View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
      {[...layers.items].reverse().map((layer, index) => {
        const active = layers.activeId === layer.id
        const position = layers.items.length - 1 - index
        const builtIn = layer.id === defaultLayerId
        const canRemove = !builtIn && !layer.locked &&
          (isWritableLayer(logic.getLayer()!) || !logic.components.some(component => component.layerId === layer.id))
        const rename = async () => {
          const name = await callTextPrompt(t('layers.name'), layer.name)
          if (name !== null && !renderer.disposed && renderer.logicDisplay === logic &&
              !renderer.updateDrawingLayer(layer.id, { name })) notify(t('layers.invalidName'))
        }
        return <ReorderRow key={layer.id} list="layers" id={layer.id} disabled={!editable}
          onDoubleClick={editable && !builtIn ? rename : undefined}
          onDrop={(source, above) => renderer.reorderDrawingLayer(source, position + Number(above))}>
          <View style={[styles.layer, active && styles.selected]}>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} style={styles.rowMain}
              disabled={!editable || !isWritableLayer(layer)} onPress={() => renderer.setActiveDrawingLayer(layer.id)}>
              <LayersIcon width={18} height={18} />
              <Text numberOfLines={1} style={styles.label}>{layer.name}</Text>
            </Pressable>
            <IconButton icon={layer.visible ? ShowIcon : HideIcon} label={(layer.visible ? 'Hide ' : 'Show ') + layer.name}
              size={29} disabled={!editable} action={() => renderer.updateDrawingLayer(layer.id, { visible: !layer.visible })} />
            <IconButton icon={layer.locked ? LockIcon : UnlockIcon} label={(layer.locked ? 'Unlock ' : 'Lock ') + layer.name}
              size={29} disabled={!editable} action={() => renderer.updateDrawingLayer(layer.id, { locked: !layer.locked })} />
            <IconButton icon={MenuIcon} label={'Actions for layer ' + layer.name} size={29} disabled={!editable} action={() => choose([
              { label: 'Rename layer', icon: TextIcon, action: rename, disabled: builtIn },
              { label: 'Move layer up', icon: UpIcon, action: () => renderer.reorderDrawingLayer(layer.id, position + 2), disabled: index === 0 },
              { label: 'Move layer down', icon: DownIcon, action: () => renderer.reorderDrawingLayer(layer.id, position - 1), disabled: index === layers.items.length - 1 },
              { label: t('layers.removeNamedLayer').replace('{layer}', layer.name), icon: TrashIcon,
                action: () => renderer.removeDrawingLayer(layer.id), disabled: !canRemove }
            ])} />
          </View>
          </View>
        </ReorderRow>
      })}
    </ScrollView>
    <SelectionLayer renderer={renderer} selection={selection} choose={choose} />
  </>
}

type Tab = 'properties' | 'hierarchy' | 'layers'
const tabs: { key: Tab; icon: Icon }[] = [
  { key: 'properties', icon: PropertiesIcon }, { key: 'hierarchy', icon: HierarchyIcon }, { key: 'layers', icon: LayersIcon }
]

export const panelStyle = {
  backgroundColor: 'rgba(29,29,29,0.94)',
  borderColor: '#636363', borderWidth: StyleSheet.hairlineWidth, borderRadius: 15,
  boxShadow: '0px 0px 13px 3px rgba(0,0,0,0.5)'
} as const

export default function Inspector({ renderer, width, top, bottom, right, choose, editActions, notify, refresh }: {
  renderer: GraphicsRenderer | null; width: number; top: number; bottom: number; right: number; choose: Choose
  editActions: () => InspectorAction[]; notify: (message: string) => void; refresh: () => void
}) {
  'use no memo'

  const [tab, setTab] = useState<Tab>('properties')
  const [collapsed, setCollapsed] = useState(false)
  const selection = renderer?.getSelection() ?? []
  const groupId = renderer?.logicDisplay?.components[selection[0]]?.groupId
  const sameGroup = groupId && selection.every(index => renderer?.logicDisplay?.components[index].groupId === groupId)

  if (collapsed) return <View style={[panelStyle, styles.collapsed, { top, right }]}>
    <IconButton icon={CollapseIcon} label="Show Inspector" action={() => setCollapsed(false)} rotate />
  </View>

  return <View style={[panelStyle, styles.inspector, { width, top, right, bottom }]}>
    <View style={styles.heading}>
      <Text style={styles.title} accessibilityRole="header">{t('header')}</Text>
      <IconButton icon={CollapseIcon} label="Hide Inspector" action={() => setCollapsed(true)} />
    </View>
    {renderer?.logicDisplay && <>
      {tab === 'properties' && <ScrollView style={styles.scroll} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <InspectorProperties key={selection.join(',')} renderer={renderer} selection={selection} choose={choose} refresh={refresh}
          groupName={sameGroup ? renderer.logicDisplay.components[selection[0]].groupName : undefined} />
      </ScrollView>}
      {tab === 'hierarchy' && <Hierarchy renderer={renderer} selection={selection}
        choose={choose} editActions={editActions} />}
      {tab === 'layers' && <Layers renderer={renderer} selection={selection} choose={choose} notify={notify} />}
    </>}
    <View style={styles.tabs}>
      {tabs.map(({ key, icon: Icon }) => <Pressable key={key} accessibilityRole="tab" accessibilityLabel={t('menu.' + key)}
        accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)}
        style={[styles.tab, tab === key && styles.tabActive]}>
        <Icon width={18} height={18} />
        {tab === key && <Text numberOfLines={1} style={styles.label}>{t('menu.' + key)}</Text>}
      </Pressable>)}
    </View>
  </View>
}

const styles = StyleSheet.create({
  inspector: { position: 'absolute', zIndex: 3, padding: 13, gap: 9 },
  collapsed: { position: 'absolute', zIndex: 3, padding: 4 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: 'Bricolage', color: '#efefef', fontSize: 23 },
  scroll: { flex: 1 },
  list: { gap: 4, flexGrow: 1 },
  empty: { flex: 1, minHeight: 128, gap: 10, alignItems: 'center', justifyContent: 'center', padding: 10 },
  row: { minHeight: 33, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 7 },
  layer: { backgroundColor: '#292929', borderRadius: 7 },
  child: { marginLeft: 14 },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7, paddingVertical: 7, gap: 7 },
  selected: { backgroundColor: '#164d7f' },
  dim: { opacity: 0.55 },
  label: { fontFamily: 'RadioCanadaBig', color: '#efefef', fontSize: 13, flexShrink: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#292929', borderRadius: 7, paddingHorizontal: 7 },
  searchInput: { flex: 1, minWidth: 0, color: '#efefef', fontFamily: 'RadioCanadaBig', fontSize: 13, paddingVertical: 7 },
  add: { backgroundColor: '#353535', padding: 7, borderRadius: 7 },
  tabs: { marginTop: 'auto', flexDirection: 'row', gap: 4 },
  tab: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 36, gap: 6, borderRadius: 8 },
  tabActive: { flex: 1, minWidth: 0, backgroundColor: '#383838' }
})
