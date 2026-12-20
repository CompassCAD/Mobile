import { Pressable, StyleSheet, View } from 'react-native'
import { Arc, Line, Point, Polygon, Picture, Label, Shape } from '@/editor/engine/Component'
import type { GraphicsRenderer } from '@/editor/engine/Engine'
import { defaultLayerId, isWritableLayer } from '@/editor/engine/DrawingLayers'
import EmptyIcon from '@/assets/icons/unselected-state.svg'
import { Caption, Field, NumericField, Section, Toggle } from './Controls'
import { componentIcons } from './ToolDefinitions'
import { getLocaleKey } from './locale'

const t = (key: string) => getLocaleKey('editor.inspector.' + key)

export function SelectionLayer({ renderer, selection, choose }: {
  renderer: GraphicsRenderer
  selection: number[]
  choose: (items: { label: string; action: () => void }[]) => void
}) {
  'use no memo'
  const logic = renderer.logicDisplay
  if (!logic?.layers || !selection.length) return null
  const id = logic.components[selection[0]].layerId ?? defaultLayerId
  const mixed = selection.some(index => (logic.components[index].layerId ?? defaultLayerId) !== id)
  return <Pressable accessibilityRole="button" accessibilityLabel={t('layers.assignSelection')} disabled={!renderer.canManageDrawingLayers}
    style={styles.layerPicker} onPress={() => choose(logic.layers!.items.filter(isWritableLayer).map(layer => ({
      label: layer.name, action: () => renderer.moveSelectionToDrawingLayer(layer.id)
    })))}>
    <Caption muted>{t('menu.layers')}</Caption>
    <Caption>{mixed ? t('layers.mixedLayers') : logic.getLayer(id)?.name ?? id} ▾</Caption>
  </Pressable>
}

export default function InspectorProperties({ renderer, selection, groupName, choose, refresh }: {
  renderer: GraphicsRenderer; selection: number[]; groupName?: string
  choose: Parameters<typeof SelectionLayer>[0]['choose']
  refresh: () => void
}) {
  'use no memo'
  const logic = renderer.logicDisplay!
  if (!selection.length) {
    return <View style={styles.empty}>
      <EmptyIcon width={56} height={56} />
      <Caption muted center>{t('properties.selectComponent')}</Caption>
    </View>
  }
  if (selection.length > 1) {
    const bounds = renderer.getSelectionBounds()
    return <View style={styles.content}>
      <Caption>{groupName ?? selection.length + ' objects selected'}</Caption>
      <SelectionLayer renderer={renderer} selection={selection} choose={choose} />
      {bounds && <Section title={t('properties.geometry')}>
        <View style={styles.row}>
          <NumericField label="X" value={bounds.minX} commit={value => renderer.moveSelection(value - bounds.minX, 0)} />
          <NumericField label="Y" value={bounds.minY} commit={value => renderer.moveSelection(0, value - bounds.minY)} />
        </View>
        <Caption muted>{t('general.size')} · {+(bounds.maxX - bounds.minX).toFixed(2)} × {+(bounds.maxY - bounds.minY).toFixed(2)}</Caption>
        <NumericField label={t('general.scale')} value={1} min={0.001} max={1000} commit={value => renderer.scaleSelection(value)} />
      </Section>}
    </View>
  }

  const index = selection[0]
  const component = logic.components[index]
  if (!component) return null
  const Icon = componentIcons[component.type]
  const disabled = renderer.readonly || !logic.canEditLayer(component) || renderer.isEditing
  function change(key: string, value: string | number | boolean) {
    if (disabled || renderer.logicDisplay !== logic || logic.components[index] !== component ||
        !renderer.getSelection().includes(index) || !logic.canEditLayer(component) || Reflect.get(component, key) === value) return
    Object.assign(component, { [key]: value })
    if (key === 'active' && value === false) renderer.setSelection([])
    renderer.saveState()
    refresh()
  }

  const fields = (label: string, key: string, value: number, min?: number, max?: number) =>
    <NumericField label={label} value={value} commit={number => change(key, number)} min={min} max={max} disabled={disabled} />
  const color = (label: string, key: string, value: string) =>
    <Field label={label} value={value} swatch={value} commit={text => change(key, text.trim())}
      valid={text => /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(text.trim())} disabled={disabled} />

  return <View style={styles.content}>
    <View style={styles.row}>
      {Icon && <Icon width={24} height={24} />}
      <Field label={t('general.name')} value={component.name} commit={name => change('name', name)} disabled={disabled} />
      <Toggle label={t('general.active')} value={component.active} change={value => change('active', value)} disabled={disabled} />
    </View>
    <SelectionLayer renderer={renderer} selection={selection} choose={choose} />
    <Section title={t('properties.geometry')}>
      {(component instanceof Line || component instanceof Arc) && <>
        <Caption muted>{t('general.position')}</Caption>
        <View style={styles.row}>
          {fields('X', 'x1', component.x1)}{fields('Y', 'y1', component.y1)}
        </View>
        <Caption muted>{t('general.size')}</Caption>
        <View style={styles.row}>
          <NumericField label={t('general.width')} value={component.x2 - component.x1} disabled={disabled}
            commit={value => change('x2', component.x1 + value)} />
          <NumericField label={t('general.height')} value={component.y2 - component.y1} disabled={disabled}
            commit={value => change('y2', component.y1 + value)} />
        </View>
        {component instanceof Arc && <>
          <Caption muted>{t('general.coverage')}</Caption>
          <View style={styles.row}>{fields('X', 'x3', component.x3)}{fields('Y', 'y3', component.y3)}</View>
        </>}
      </>}
      {(component instanceof Point || component instanceof Shape) && <>
        <Caption muted>{t('general.position')}</Caption>
        <View style={styles.row}>{fields('X', 'x', component.x)}{fields('Y', 'y', component.y)}</View>
      </>}
      <View style={styles.row}>
        {fields(t('general.radius'), 'radius', component.radius, 0)}
        {fields(t('general.rotation') + ' °', 'rotation', component.rotation)}
      </View>
    </Section>
    <Section title={t('properties.appearance')}>
      {color(t(component instanceof Polygon ? 'polygon.fillColor' : 'general.color'), 'color', component.color)}
      {component instanceof Polygon && <>
        {color(t('polygon.strokeColor'), 'strokeColor', component.strokeColor)}
        <Toggle label={t('polygon.enableStroke')} value={component.enableStroke} disabled={disabled}
          change={value => change('enableStroke', value)} />
      </>}
      {fields(t('general.opacity') + ' %', 'opacity', component.opacity, 0, 100)}
    </Section>
    {component instanceof Label && <Section title={t('text.heading')}>
      <Field label={t('text.text')} value={component.text} commit={value => change('text', value)} disabled={disabled} />
      {fields(t('text.fontSize'), 'fontSize', component.fontSize, 0.01)}
    </Section>}
    {component instanceof Picture && <Section title={t('picture.heading')}>
      <Field label="Image URL" value={component.pictureSource} commit={value => change('pictureSource', value)} disabled={disabled} />
      {fields(t('general.scale'), 'imageScale', component.imageScale ?? 1, 0.001)}
    </Section>}
    {component instanceof Shape && <Section title={t('general.shapeGroup')}>
      <Caption>{t('general.children')} · {component.components.length}</Caption>
    </Section>}
  </View>
}

const styles = StyleSheet.create({
  content: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  empty: { flex: 1, minHeight: 128, justifyContent: 'center', alignItems: 'center', gap: 10 },
  layerPicker: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8,
    gap: 8, borderColor: '#444', borderWidth: 1, borderRadius: 7, backgroundColor: '#282828' }
})
