import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Icon, T } from '~/ui/kit'
import { color, space } from '~/ui/theme'

const ToastContext = createContext<(text: string, tone?: 'danger') => void>(() => {})
export const useToast = () => use(ToastContext)

/** Una conferma o un rifiuto, sopra la barra delle schede; anche letti ad alta voce. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; tone?: 'danger' } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { bottom } = useSafeAreaInsets()
  const show = useCallback((text: string, tone?: 'danger') => {
    if (timer.current) clearTimeout(timer.current)
    setToast({ text, tone })
    AccessibilityInfo.announceForAccessibility(text)
    timer.current = setTimeout(() => setToast(null), tone ? 5000 : 2500)
  }, [])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  return (
    <ToastContext value={show}>
      {children}
      {toast && (
        <View pointerEvents="none" style={[styles.place, { bottom: bottom + 64 }]}>
          <View style={styles.toast}><Icon name={toast.tone ? 'alert-circle' : 'checkmark-circle'} size={20} tone={toast.tone ?? 'accentText'} /><T kind="small" style={styles.text}>{toast.text}</T></View>
        </View>
      )}
    </ToastContext>
  )
}

const styles = StyleSheet.create({
  place: { position: 'absolute', start: 0, end: 0, alignItems: 'center', paddingHorizontal: space.l },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: color.raised, borderRadius: 12, paddingVertical: space.m, paddingHorizontal: space.l, borderWidth: 1, borderColor: color.border },
  text: { flexShrink: 1 },
})
