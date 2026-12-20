import { useState, type ComponentType, type ReactNode } from 'react'
import { Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import type { SvgProps } from 'react-native-svg'

export type Icon = ComponentType<SvgProps>

export function IconButton({ icon: Icon, label, action, active, disabled, size = 36, rotate = false, iconSize = 18, hitSlop }: {
  icon: Icon
  label: string
  action: () => void
  active?: boolean
  disabled?: boolean
  size?: number
  rotate?: boolean
  iconSize?: number
  hitSlop?: number
}) {
  const [hover, setHover] = useState(false)
  return <Pressable ref={Platform.OS === 'web' ? node =>
    (node as unknown as HTMLElement | null)?.setAttribute('title', label) : undefined}
    accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active, disabled }}
    disabled={disabled} hitSlop={hitSlop} onPress={action} onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
    style={({ pressed }) => [styles.icon, { width: size, height: size }, (hover || pressed) && styles.hover,
      active && styles.active, disabled && styles.disabled]}>
    <Icon width={iconSize} height={iconSize} style={rotate ? { transform: [{ rotate: '180deg' }] } : undefined} />
  </Pressable>
}

export function Caption({ children, muted = false, center = false }: { children: ReactNode; muted?: boolean; center?: boolean }) {
  return <Text style={[styles.caption, muted && styles.muted, center && styles.center]}>{children}</Text>
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    {children}
  </View>
}

export function Field({ label, value, commit, numeric, disabled, valid, swatch }: {
  label: string
  value: string | number
  commit: (value: string) => void
  numeric?: boolean
  disabled?: boolean
  valid?: (text: string) => boolean
  swatch?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return <View style={styles.field}>
    <Caption muted>{label}</Caption>
    <View style={styles.inputRow}>
      {swatch && <View style={[styles.swatch, { backgroundColor: swatch }]} />}
      <TextInput accessibilityLabel={label} value={draft ?? String(value)} editable={!disabled}
        style={styles.input} selectTextOnFocus autoCapitalize="none" autoCorrect={false}
        inputMode={numeric ? 'decimal' : 'text'} returnKeyType="done" submitBehavior="blurAndSubmit"
        onChangeText={setDraft} onBlur={() => {
          const text = draft ?? String(value)
          setDraft(null)
          if (text !== String(value) && (!valid || valid(text))) commit(text)
        }} />
    </View>
  </View>
}

export function NumericField({ min = -1e9, max = 1e9, commit, ...props }: {
  label: string; value: number; commit: (value: number) => void; min?: number; max?: number; disabled?: boolean
}) {
  return <Field {...props} numeric valid={text => {
    const value = Number(text)
    return !!text.trim() && Number.isFinite(value) && value >= min && value <= max
  }} commit={text => commit(Number(text))} />
}

export function Toggle({ label, value, change, disabled }: {
  label: string; value: boolean; change: (value: boolean) => void; disabled?: boolean
}) {
  return <View style={styles.toggle}>
    <Caption>{label}</Caption>
    <Switch accessibilityLabel={label} value={value} onValueChange={change} disabled={disabled}
      trackColor={{ true: '#0080ff', false: '#4b4b4b' }} />
  </View>
}

export const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  hover: { backgroundColor: '#383838' },
  active: { backgroundColor: '#0080ff' },
  disabled: { opacity: 0.4 },
  caption: { fontFamily: 'RadioCanadaBig', color: '#efefef', fontSize: 13, flexShrink: 1 },
  muted: { color: '#a9a9a9' },
  center: { textAlign: 'center', fontSize: 17, lineHeight: 24, paddingHorizontal: 12 },
  section: { borderTopColor: '#3d3d3d', borderTopWidth: 1, paddingTop: 10, gap: 7 },
  sectionTitle: { fontFamily: 'RadioCanadaBig-Bold', color: '#efefef', fontSize: 13 },
  field: { flex: 1, minWidth: 0, gap: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#444', borderRadius: 7, backgroundColor: '#282828' },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 7, paddingVertical: 5, color: '#efefef', fontFamily: 'RadioCanadaBig', fontSize: 13 },
  swatch: { width: 14, height: 14, marginLeft: 7, borderRadius: 3, borderWidth: 1, borderColor: '#696969' },
  toggle: { minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }
})
