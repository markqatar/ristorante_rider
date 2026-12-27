import Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps, ReactNode, Ref } from 'react'
import {
  ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputInstance, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native'
import { color, isRtl, space, TAP } from '~/ui/theme'

export type IconName = ComponentProps<typeof Ionicons>['name']

const kinds = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '700' },
  label: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 17 },
  big: { fontSize: 30, fontWeight: '700' },
  small: { fontSize: 15 },
})

export interface TProps extends TextProps {
  kind?: keyof typeof kinds
  tone?: 'text' | 'muted' | 'accentText' | 'danger' | 'warning' | 'onAccent'
  bold?: boolean
}

export function T({ kind = 'body', tone = 'text', bold, style, ...props }: TProps) {
  return <Text {...props} style={[styles.text, kinds[kind], { color: color[tone] }, bold && styles.bold, style]} />
}

export function Icon({ name, size = 22, tone = 'text', flip }: { name: IconName; size?: number; tone?: keyof typeof color; flip?: boolean }) {
  // Le frecce seguono il verso di lettura
  return <Ionicons aria-hidden name={name} size={size} color={color[tone]} style={flip && isRtl ? styles.flipped : undefined} />
}

export function Button({
  label, onPress, kind = 'primary', busy, disabled, icon, style,
}: {
  label: string
  onPress: () => void
  kind?: 'primary' | 'outline' | 'plain'
  busy?: boolean
  disabled?: boolean
  icon?: IconName
  style?: StyleProp<ViewStyle>
}) {
  const tone = kind === 'primary' ? 'onAccent' : 'accentText'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, kind === 'primary' && styles.primary, kind === 'outline' && styles.outline,
        disabled && styles.dimmed, pressed && styles.pressed, style,
      ]}
    >
      {busy ? <ActivityIndicator color={color[tone]} /> : icon ? <Icon name={icon} size={20} tone={tone} /> : null}
      <T kind="label" tone={tone} style={styles.centered}>{label}</T>
    </Pressable>
  )
}

export function IconButton({ name, label, onPress, disabled, tone = 'accentText', flip }: {
  name: IconName; label: string; onPress: () => void; disabled?: boolean; tone?: keyof typeof color; flip?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.iconButton, disabled && styles.dimmed, pressed && styles.pressed]}
    >
      <Icon name={name} size={24} tone={tone} flip={flip} />
    </Pressable>
  )
}

export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[styles.card, style]}>{children}</View>

export function Notice({ text, tone = 'info', onClose, closeLabel }: { text: string; tone?: 'info' | 'danger' | 'warning'; onClose?: () => void; closeLabel?: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.notice, tone === 'danger' && styles.noticeDanger, tone === 'warning' && styles.noticeWarning]}>
      <T kind="small" style={styles.grow}>{text}</T>
      {onClose && <IconButton name="close" label={closeLabel ?? ''} onPress={onClose} tone="text" />}
    </View>
  )
}

/** Una scelta fra più d'una. */
export function Choice({ label, checked, disabled, onPress }: { label: string; checked: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked, disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.choice, disabled && styles.dimmed, pressed && styles.pressed]}
    >
      <View style={[styles.mark, checked && styles.markOn]}>{checked && <Ionicons name="ellipse" size={9} color={color.onAccent} />}</View>
      <T bold={checked} style={styles.grow}>{label}</T>
    </Pressable>
  )
}

export function Field({ label, required, error, multiline, style, ...input }: TextInputProps & { label: string; required?: boolean; error?: boolean; ref?: Ref<TextInputInstance> }) {
  return (
    <View style={styles.field}>
      <T kind="small" tone={error ? 'danger' : 'muted'}>{label}{required ? ' *' : ''}</T>
      <TextInput
        {...input}
        accessibilityLabel={label}
        multiline={multiline}
        placeholderTextColor={color.border}
        selectionColor={color.accent}
        keyboardAppearance="dark"
        style={[styles.input, multiline && styles.inputTall, error && styles.inputError, style]}
      />
    </View>
  )
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={52} tone="border" />
      <T kind="heading" style={styles.centered} accessibilityRole="header">{title}</T>
      {text ? <T tone="muted" style={styles.centered}>{text}</T> : null}
      {children}
    </View>
  )
}

export const Loading = ({ label }: { label: string }) => (
  <View style={styles.empty}><ActivityIndicator size="large" color={color.accent} accessibilityLabel={label} /></View>
)

export const styles = StyleSheet.create({
  // Con l'app da destra a sinistra anche un nome in caratteri latini si allinea a destra
  text: { writingDirection: isRtl ? 'rtl' : 'ltr', textAlign: 'left' } as TextStyle,
  bold: { fontWeight: '600' },
  centered: { textAlign: 'center' },
  number: { fontVariant: ['tabular-nums'] },
  flipped: { transform: [{ scaleX: -1 }] },
  grow: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  screen: { flex: 1, backgroundColor: color.bg },
  page: { padding: space.l, gap: space.l, paddingBottom: space.xl * 2 },
  button: { minHeight: 56, borderRadius: 12, paddingHorizontal: space.l, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
  primary: { backgroundColor: color.accent },
  outline: { borderWidth: 1, borderColor: color.accent },
  dimmed: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  iconButton: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: color.surface, borderRadius: 14, padding: space.l, gap: space.m },
  notice: { backgroundColor: color.noticeBg, borderRadius: 12, paddingVertical: space.s, paddingHorizontal: space.m, minHeight: TAP, flexDirection: 'row', alignItems: 'center', gap: space.s },
  noticeDanger: { backgroundColor: color.dangerBg },
  noticeWarning: { backgroundColor: color.warningBg },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48, paddingVertical: space.s },
  mark: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: color.border, alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: color.accent, borderColor: color.accent },
  field: { gap: space.xs },
  input: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: color.border, backgroundColor: color.bg, color: color.text, paddingHorizontal: space.m, paddingVertical: 10, fontSize: 16, textAlign: isRtl ? 'right' : 'left' },
  inputTall: { minHeight: 84, textAlignVertical: 'top' },
  inputError: { borderColor: color.danger },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.m, minHeight: 300 },
})
