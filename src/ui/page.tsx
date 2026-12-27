import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useCallback, useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ltr } from '@/lib/bidi'
import { clockTime } from '~/logic/orders'
import { useApp } from '~/state/app'
import { dismissNotice } from '~/state/store'
import { tick } from '~/state/work'
import { Button, Empty, Loading, Notice, styles as kit, T } from '~/ui/kit'
import { color, space } from '~/ui/theme'

/** Titolo di una scheda, sotto la barra di stato. */
export function TabTitle({ title, children }: { title: string; children?: ReactNode }) {
  const { top } = useSafeAreaInsets()
  return (
    <View style={[styles.head, { paddingTop: top + space.s }]}>
      <T kind="title" style={kit.grow} accessibilityRole="header">{title}</T>
      {children}
    </View>
  )
}

/** Rete assente, azioni da inviare e avvisi su singole consegne. */
export function Notices() {
  const { t, errorText, offline, unsent, readAt, data, notices } = useApp()
  return (
    <>
      {offline && data && <Notice tone="warning" text={t('offline.showing', { time: ltr(clockTime(new Date(readAt).toISOString())) })} />}
      {unsent > 0 && <Notice tone="warning" text={t('offline.unsent', { n: ltr(String(unsent)) })} />}
      {notices.map((n) => (
        <Notice
          key={n.id} tone={n.tone} onClose={() => dismissNotice(n.id)} closeLabel={t('common.close')}
          text={[t(n.text, n.vars && { ...n.vars, number: ltr(`#${n.vars.number}`) }), n.error && errorText(n.error)].filter(Boolean).join(' ')}
        />
      ))}
    </>
  )
}

/** Una schermata dell'elenco: si aggiorna tirandola giù; senza dati dice perché. */
export function ListPage({ children }: { children: ReactNode }) {
  const { t, data, offline } = useApp()
  const [pulling, setPulling] = useState(false)
  const update = useCallback(() => {
    setPulling(true)
    void tick().finally(() => setPulling(false))
  }, [])
  if (!data) {
    return offline ? (
      <Empty icon="cloud-offline-outline" title={t('offline.title')} text={t('offline.text')}>
        <Button label={t('common.retry')} busy={pulling} onPress={update} />
      </Empty>
    ) : <Loading label={t('common.loading')} />
  }
  return (
    <ScrollView
      style={kit.screen} contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={update} tintColor={color.accent} colors={[color.accent]} progressBackgroundColor={color.surface} />}
    >
      <Notices />
      {children}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingBottom: space.s },
  list: { padding: space.l, gap: space.m, paddingBottom: space.xl * 2, flexGrow: 1 },
})
