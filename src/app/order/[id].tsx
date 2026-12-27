import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { RiderOrder, RiderOrderView } from '@/lib/rider/types'
import { ltr } from '@/lib/bidi'
import { clockTime, isReady, readyTogether } from '~/logic/orders'
import { useApp } from '~/state/app'
import { seenAssignment } from '~/state/store'
import { act, loadOrder, release } from '~/state/work'
import { Button, Card, Empty, Loading, Notice, styles as kit, T } from '~/ui/kit'
import { callPhone, CashLine, knownProblem, navigateTo, numberOf, OrderHead } from '~/ui/order'
import { Notices } from '~/ui/page'
import { color, space } from '~/ui/theme'
import { useToast } from '~/ui/toast'

/** Una consegna: le sue dall'elenco, sempre aggiornate; le altre (consegnate, passate, annullate) si chiedono al server. */
export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t, view } = useApp()
  const mine = view?.mine.find((o) => o.id === id)
  const [other, setOther] = useState<{ order: RiderOrderView | null; failed: boolean } | null>(null)
  const latest = useRef(0)
  const load = useCallback(async () => {
    const asked = ++latest.current
    const { body, ok } = await loadOrder(id)
    if (asked === latest.current) setOther({ order: ok ? body : null, failed: !ok })
  }, [id])
  const listed = mine !== undefined
  const done = view?.done.some((o) => o.id === id) ?? false
  // Uscita dall'elenco mentre la si guardava: si rilegge per dire che fine ha fatto
  useEffect(() => {
    if (!listed) void load()
  }, [listed, done, load])

  const order = mine ?? other?.order
  return (
    <View style={kit.screen}>
      <Stack.Screen options={{ title: order ? numberOf(order) : '' }} />
      {mine ? <Mine order={mine} waiting={view!.waiting.has(id)} />
        : !other ? <Loading label={t('common.loading')} />
        : other.failed || !other.order ? (
          <Empty icon="cloud-offline-outline" title={t('order.notLoaded')}><Button label={t('common.retry')} onPress={() => { setOther(null); void load() }} /></Empty>
        ) : <Other order={other.order} waiting={view?.waiting.has(id) ?? false} />}
    </View>
  )
}

function Mine({ order, waiting }: { order: RiderOrder; waiting: boolean }) {
  const { t, errorText, view, money } = useApp()
  const router = useRouter()
  const toast = useToast()
  const { bottom } = useSafeAreaInsets()
  const [releasing, setReleasing] = useState(false)
  const picked = order.pickedUpAt !== null
  useEffect(() => seenAssignment(order.id), [order.id])

  const leave = (orders: RiderOrder[]) => {
    for (const o of orders) void act(o, { kind: 'pickup' })
    toast(t(orders.length > 1 ? 'order.leftWithMany' : 'order.left', { n: ltr(String(orders.length)) }))
  }
  const onPickup = () => {
    const together = readyTogether(order, view?.mine ?? [])
    const cancel = { text: t('common.cancel'), style: 'cancel' as const }
    if (!isReady(order.status)) {
      return Alert.alert(t('order.notReadyTitle'), t('order.notReadyText'), [cancel, { text: t('order.haveIt'), onPress: () => leave([order]) }])
    }
    if (together.length === 0) return leave([order])
    const numbers = [order, ...together].map(numberOf).join(', ')
    Alert.alert(t('order.togetherTitle'), t('order.togetherText', { numbers }), [
      { text: t('order.togetherAll', { n: ltr(String(together.length + 1)) }), onPress: () => leave([order, ...together]) },
      { text: t('order.togetherOne'), onPress: () => leave([order]) },
      cancel,
    ])
  }
  const onRelease = () =>
    Alert.alert(t('order.releaseTitle'), t('order.releaseText'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('order.releaseConfirm'),
        style: 'destructive',
        onPress: () => {
          setReleasing(true)
          void release(order).then((result) => {
            setReleasing(false)
            if (!result.ok) return toast(errorText(result.error), 'danger')
            toast(t('order.released'))
            if (router.canGoBack()) router.back()
          })
        },
      },
    ])
  return (
    <>
      <ScrollView contentContainerStyle={styles.page}>
        <Notices />
        {order.restaurantNote && !order.problem && <Notice text={t('order.restaurantSays', { note: order.restaurantNote.text })} />}
        {order.problem && (
          <Notice tone="danger" text={t('order.problemSent', { problem: t(`problem.${knownProblem(order.problem.code)}`), time: ltr(clockTime(order.problem.at)) })} />
        )}
        <Details order={order} waiting={waiting} />
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: Math.max(bottom, space.m) }]}>
        {picked ? (
          <>
            <Button label={t(order.cashDue > 0 ? 'order.deliverCash' : 'order.deliver', { amount: money(order.cashDue) })} icon="checkmark" onPress={() => router.push({ pathname: '/deliver/[id]', params: { id: order.id } })} />
            {!order.problem && <Button kind="plain" icon="alert-circle-outline" label={t('order.problem')} onPress={() => router.push({ pathname: '/problem/[id]', params: { id: order.id } })} style={styles.second} />}
          </>
        ) : (
          <>
            <Button label={t('order.pickup')} icon="bicycle" disabled={releasing} onPress={onPickup} />
            <Button kind="plain" label={t('order.release')} busy={releasing} onPress={onRelease} style={styles.second} />
          </>
        )}
      </View>
    </>
  )
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <View><T kind="small" tone="muted">{label}</T><T selectable>{children}</T></View>
)

function Details({ order, waiting }: { order: RiderOrder; waiting?: boolean }) {
  const { t, data } = useApp()
  const branch = data?.rider.branches.find((b) => b.id === order.branch.id)
  const { phones, name } = order.customer
  return (
    <>
      <OrderHead order={order} waiting={waiting} />
      <Card>
        <CashLine order={order} big />
        {order.payment === 'unpaid_online' && <T kind="small" tone="muted">{t('cash.unpaidOnlineText')}</T>}
      </Card>
      <Card>
        <T kind="heading" accessibilityRole="header">{name ?? t('order.noName')}</T>
        {order.area && <Line label={t('order.area')}>{order.area}</Line>}
        {order.address.map((line) => <Line key={line.key} label={line.label}>{line.value}</Line>)}
        {order.address.length === 0 && <T tone="danger">{t('order.noAddress')}</T>}
        {order.notes && <Notice text={t('order.notes', { note: order.notes })} />}
        <View style={styles.pair}>
          <Button kind="outline" icon="call-outline" label={t('order.call')} disabled={phones.length === 0} onPress={() => callPhone(phones, t)} style={kit.grow} />
          <Button kind="outline" icon="navigate-outline" label={t('order.navigate')} disabled={!order.mapQuery} onPress={() => navigateTo(order.mapQuery, t)} style={kit.grow} />
        </View>
      </Card>
      <Card>
        <View style={kit.row}>
          <View style={kit.grow}>
            <T kind="label">{t('order.pickupAt', { branch: order.branch.name })}</T>
            {branch?.address && <T kind="small" tone="muted">{branch.address}</T>}
          </View>
          {branch?.phone && <Button kind="plain" icon="call-outline" label={t('order.callBranch')} onPress={() => callPhone([branch.phone!], t)} style={styles.small} />}
        </View>
        {order.lines.map((line) => (
          <View key={line.id} style={styles.line}>
            <T kind="label" style={[kit.number, styles.quantity]}>{ltr(`${line.quantity}×`)}</T>
            <View style={kit.grow}>
              <T>{[line.name, line.variant].filter(Boolean).join(', ')}</T>
              {line.options.length > 0 && <T kind="small" tone="muted">{line.options.join(', ')}</T>}
              {line.notes && <T kind="small" tone="warning">{line.notes}</T>}
              {line.gift && <T kind="small" tone="accentText">{t('order.gift')}</T>}
            </View>
          </View>
        ))}
      </Card>
    </>
  )
}

function Other({ order, waiting }: { order: RiderOrderView; waiting: boolean }) {
  const { t, money, notices } = useApp()
  /** L'avviso su questo ordine dice già che cosa è successo */
  const told = notices.some((n) => n.id === `order:${order.id}`)
  const why = order.access === 'full' ? (order.deliveredAt ? 'delivered' : null) : order.why
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Notices />
      {why && !waiting && !told && (
        <Notice
          tone={why === 'delivered' ? 'info' : 'danger'}
          text={why === 'delivered' && order.deliveredAt ? t('order.deliveredAt', { time: ltr(clockTime(order.deliveredAt)) }) : t(`order.why_${why}`)}
        />
      )}
      {order.collected && (
        <Card>
          <T kind="small" tone="muted">{t('order.collected')}</T>
          <T kind="big" style={kit.number}>{money(order.collected.amount)}</T>
          {order.collected.amount < order.collected.due && <T kind="small" tone="warning">{t('done.due', { amount: money(order.collected.due) })}</T>}
          {order.collected.toCheck && <T kind="small" tone="warning">{t('done.toCheck')}</T>}
        </Card>
      )}
      {order.access === 'full' ? <Details order={{ ...order, cashDue: 0, payment: 'paid' }} /> : <T tone="muted">{t('order.dataGone')}</T>}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  page: { padding: space.l, gap: space.m, paddingBottom: space.xl },
  bar: { paddingHorizontal: space.l, paddingTop: space.m, backgroundColor: color.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  second: { minHeight: 48, paddingVertical: space.s },
  pair: { flexDirection: 'row', gap: space.m },
  small: { minHeight: 44, paddingHorizontal: space.s, paddingVertical: space.xs },
  line: { flexDirection: 'row', gap: space.m, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line, paddingTop: space.m },
  quantity: { minWidth: 32 },
})
