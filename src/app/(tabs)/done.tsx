import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { ltr } from '@/lib/bidi'
import { cashByBranch, clockTime } from '~/logic/orders'
import { useApp } from '~/state/app'
import { Card, Empty, styles as kit, T } from '~/ui/kit'
import { Chip, numberOf } from '~/ui/order'
import { ListPage, TabTitle } from '~/ui/page'
import { color, space } from '~/ui/theme'

/** Le consegne di oggi (dalle 6 del mattino) e i contanti presi, per filiale. */
export default function Done() {
  const { t, money, view } = useApp()
  const router = useRouter()
  const totals = view ? cashByBranch(view.done) : []
  return (
    <View style={kit.screen}>
      <TabTitle title={t('done.title')} />
      <ListPage>
        {view && view.done.length === 0 && <Empty icon="checkmark-done-circle-outline" title={t('done.none')} text={t('done.noneText')} />}
        {totals.length > 0 && (
          <Card>
            <T kind="label" accessibilityRole="header">{t('done.cash')}</T>
            {totals.map((b) => (
              <View key={b.id} style={kit.row}>
                <T tone="muted" style={kit.grow}>{b.name}</T>
                <T kind="heading" style={kit.number}>{money(b.amount)}</T>
              </View>
            ))}
          </Card>
        )}
        {view?.done.map((order) => (
          <Pressable
            key={order.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}
            style={({ pressed }) => [styles.row, pressed && kit.pressed]}
          >
            <View style={kit.grow}>
              <T kind="label" style={kit.number}>{numberOf(order)}</T>
              <T kind="small" tone="muted">{[ltr(clockTime(order.deliveredAt)), order.area, order.branch.name].filter(Boolean).join(' · ')}</T>
            </View>
            <View style={styles.end}>
              {order.collected ? <T kind="label" style={kit.number}>{money(order.collected.amount)}</T> : <T kind="small" tone="accentText">{t('cash.paid')}</T>}
              {order.collected && order.collected.amount < order.collected.due && <T kind="small" tone="warning">{t('done.due', { amount: money(order.collected.due) })}</T>}
              {order.collected?.toCheck && <Chip text={t('done.toCheck')} tone="warning" />}
              {view.waiting.has(order.id) && <Chip text={t('order.waiting')} tone="warning" icon="cloud-offline-outline" />}
            </View>
          </Pressable>
        ))}
      </ListPage>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: color.surface, borderRadius: 14, padding: space.l },
  end: { alignItems: 'flex-end', gap: 2 },
})
