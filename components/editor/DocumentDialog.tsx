import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { measurementUnits, paperSizes, validateDocumentProperties, type DocumentProperties } from '@/editor/engine/DocumentProperties'
import { Caption, Field, NumericField, Section, Toggle } from './Controls'
import { getLocaleKey } from './locale'
import { panelStyle } from './Inspector'

const t = (key: string) => getLocaleKey('documentProperties.' + key)
const papers = [...Object.keys(paperSizes), 'custom'] as DocumentProperties['paper'][]

function Options<T extends string>({ label, options, value, change }: {
  label: string; options: readonly T[]; value: T; change: (value: T) => void
}) {
  return <View style={styles.options}>
    <Caption muted>{label}</Caption>
    <View style={styles.wrap}>
      {options.map(option => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: value === option }}
        onPress={() => change(option)} style={[styles.button, value === option && styles.selected]}>
        <Caption>{['infinite', 'paper', 'portrait', 'landscape', 'custom'].includes(option) ? t(option === 'paper' ? 'paperCanvas' : option) : option}</Caption>
      </Pressable>)}
    </View>
  </View>
}

export default function DocumentDialog({ initial, close, apply }: {
  initial: DocumentProperties; close: () => void; apply: (properties: DocumentProperties) => void
}) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  function set<K extends keyof DocumentProperties>(key: K, value: DocumentProperties[K]) {
    setDraft(previous => ({ ...previous, [key]: value }))
    setError('')
  }

  return <Modal visible transparent animationType="fade" onRequestClose={close}>
    <View style={styles.backdrop}>
      <View style={[panelStyle, styles.dialog]} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={styles.title}>{t('title')}</Text>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.fields} keyboardShouldPersistTaps="never">
          <Section title={'General'}>
            {(['name', 'author', 'project', 'revision', 'description'] as const).map(key =>
              <Field key={key} label={t(key)} value={draft[key]} commit={value => set(key, value)} />)}
          </Section>
          <Section title={'Paper & canvas'}>
            <Options label={t('canvas')} options={['infinite', 'paper']} value={draft.canvas} change={value => set('canvas', value)} />
            {draft.canvas === 'paper' && <>
              <Options label={t('paper')} options={papers} value={draft.paper} change={value => set('paper', value)} />
              <Options label={t('orientation')} options={['portrait', 'landscape']} value={draft.orientation} change={value => set('orientation', value)} />
              {draft.paper === 'custom' && <View style={styles.fieldsRow}>
                <NumericField label={t('startWidth')} value={draft.widthMm} min={0.001} commit={value => set('widthMm', value)} />
                <NumericField label={t('startHeight')} value={draft.heightMm} min={0.001} commit={value => set('heightMm', value)} />
              </View>}
              <NumericField label={t('marginMm')} value={draft.marginMm} min={0} commit={value => set('marginMm', value)} />
              <View style={styles.fieldsRow}>
                <NumericField label="Paper scale numerator" value={draft.scaleNumerator} min={0.001} commit={value => set('scaleNumerator', value)} />
                <NumericField label="Paper scale denominator" value={draft.scaleDenominator} min={0.001} commit={value => set('scaleDenominator', value)} />
              </View>
              <Toggle label={t('showPaper')} value={draft.showPaper} change={value => set('showPaper', value)} />
              <Toggle label={t('showTitleBlock')} value={draft.showTitleBlock} change={value => set('showTitleBlock', value)} />
            </>}
          </Section>
          <Section title={'Measurements'}>
            <Options label={t('measurementUnit')} options={Object.keys(measurementUnits) as DocumentProperties['measurementUnit'][]}
              value={draft.measurementUnit} change={value => set('measurementUnit', value)} />
            <Options label={t('measurementPrecision')} options={['0', '1', '2', '3', '4', '5', '6']}
              value={String(draft.measurementPrecision)} change={value => set('measurementPrecision', Number(value))} />
          </Section>
        </ScrollView>
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" onPress={close} style={styles.button}><Caption>Cancel</Caption></Pressable>
          <Pressable accessibilityRole="button" style={[styles.button, styles.selected]} onPress={() => {
            try { apply(validateDocumentProperties(draft)) }
            catch (error) { setError(error instanceof Error ? error.message : String(error)) }
          }}><Caption>Apply</Caption></Pressable>
        </View>
      </View>
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0009', padding: 20 },
  dialog: { width: '100%', maxWidth: 540, maxHeight: '90%', padding: 16, gap: 12 },
  title: { color: '#efefef', fontFamily: 'Bricolage', fontSize: 23 },
  scroll: { flexShrink: 1 },
  fields: { gap: 14, paddingBottom: 6 },
  options: { gap: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  fieldsRow: { flexDirection: 'row', gap: 8 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  button: { borderRadius: 7, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#353535' },
  selected: { backgroundColor: '#0080ff' },
  error: { color: '#ff8989' }
})
