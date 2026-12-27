import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { ltr } from '@/lib/bidi'
import { useApp } from '~/state/app'
import { take } from '~/state/work'
import { Button, Empty, styles as kit, T } from '~/ui/kit'
import { OrderCard } from '~/ui/order'
import { ListPage, TabTitle } from '~/ui/page'
import { color, space } from '~/ui/theme'
import { useToast } from '~/ui/toast'

export default function Deliveries() {
  const { t, errorText, data, view } = useApp()
  const router = useRouter()
  const toast = useToast()
  const [chosen, setChosen] = useState<'free' | 'mine' | null>(null)
  const [taking, setTaking] = useState<string | null>(null)
  // Finché non sceglie: le sue, se ne ha
  const tab = chosen ?? (view?.mine.length ? 'mine' : 'free')

  const onTake = async (id: string) => {
    if (taking) return
    setTaking(id)
    const result = await take(id)
    setTaking(null)
    if (!result.ok) return toast(errorText(result.error), 'danger')
    setChosen('mine')
    toast(t('order.taken'))
  }
  const noBranch = data?.rider.branches.length === 0
  return (
    <View style={kit.screen}>
      <TabTitle title={t('tabs.deliveries')} />
      <View style={styles.tabs} accessibilityRole="tablist">
        {(['free', 'mine'] as const).map((name) => (
          <Pressable
            key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }} onPress={() => setChosen(name)}
            style={({ pressed }) => [styles.tab, tab === name && styles.tabOn, pressed && kit.pressed]}
          >
            <T kind="label" tone={tab === name ? 'onAccent' : 'muted'}>{t(`list.${name}`)} {ltr(String(view?.[name].length ?? 0))}</T>
          </Pressable>
        ))}
      </View>
      <ListPage>
        {view && tab === 'free' && view.free.map((order) => (
          <OrderCard key={order.id} order={order}>
            <Button label={t('order.take')} busy={taking === order.id} disabled={taking !== null} onPress={() => void onTake(order.id)} style={styles.take} />
          </OrderCard>
        ))}
        {view && tab === 'mine' && view.mine.map((order) => (
          <OrderCard key={order.id} order={order} waiting={view.waiting.has(order.id)} onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })}>
            <T kind="small" tone="muted" numberOfLines={2} style={styles.address}>{order.address.map((l) => l.value).join(', ')}</T>
          </OrderCard>
        ))}
        {view && view[tab].length === 0 && (
          tab === 'free'
            ? <Empty icon={noBranch ? 'storefront-outline' : 'bicycle-outline'} title={t(noBranch ? 'list.noBranch' : 'list.noFree')} text={t(noBranch ? 'list.noBranchText' : 'list.noFreeText')} />
            : <Empty icon="cube-outline" title={t('list.noMine')} text={t('list.noMineText')} />
        )}
      </ListPage>
    </View>
  )
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', marginHorizontal: space.l, marginTop: space.s, padding: 4, gap: 4, borderRadius: 14, backgroundColor: color.surface },
  tab: { flex: 1, minHeight: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: color.accent },
  take: { margin: space.l, marginTop: 0 },
  address: { paddingHorizontal: space.l, paddingBottom: space.l, marginTop: -space.s },
})
