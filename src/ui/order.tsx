import type { ReactNode } from 'react'
import { ActionSheetIOS, Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native'
import type { RiderOrder, RiderOrderBase } from '@/lib/rider/types'
import { ltr } from '@/lib/bidi'
import { isReady, mapsUrl, minutesSince, type MapsApp } from '~/logic/orders'
import { useApp } from '~/state/app'
import { serverNow } from '~/state/store'
import { Icon, styles as kit, T, type IconName } from '~/ui/kit'
import { color, space } from '~/ui/theme'
import type { Translate } from '~/texts'

export const numberOf = (order: { number: string }): string => ltr(`#${order.number}`)

export function Chip({ text, tone = 'muted', icon }: { text: string; tone?: 'muted' | 'accentText' | 'warning' | 'danger'; icon?: IconName }) {
  const background = { muted: color.raised, accentText: color.noticeBg, warning: color.warningBg, danger: color.dangerBg }[tone]
  return (
    <View style={[styles.chip, { backgroundColor: background }]}>
      {icon && <Icon name={icon} size={15} tone={tone} />}
      <T kind="small" tone={tone} bold>{text}</T>
    </View>
  )
}

/** Numero, da quanto aspetta il cliente e a che punto è l'ordine. */
export function OrderHead({ order, waiting }: { order: RiderOrderBase & { pickedUpAt?: string | null }; waiting?: boolean }) {
  const { t } = useApp()
  const minutes = minutesSince(order.createdAt, serverNow())
  const state = order.pickedUpAt ? 'onTheWay' : isReady(order.status) ? 'ready' : 'kitchen'
  return (
    <View style={[kit.row, styles.wrap]}>
      <T kind="label" style={kit.number}>{numberOf(order)}</T>
      <T kind="small" tone={minutes > 30 ? 'warning' : 'muted'} style={kit.number}>{t('order.minutes', { n: ltr(String(minutes)) })}</T>
      <View style={styles.chips}>
        {waiting && <Chip text={t('order.waiting')} tone="warning" icon="cloud-offline-outline" />}
        <Chip text={t(`order.${state}`)} tone={state === 'kitchen' ? 'muted' : 'accentText'} />
      </View>
    </View>
  )
}

/** Quanto incassare: la cosa che non deve sfuggire. In grande, etichetta e importo stanno su due righe. */
export function CashLine({ order, big }: { order: RiderOrderBase & { payment?: RiderOrder['payment'] }; big?: boolean }) {
  const { t, money } = useApp()
  const kind = big ? 'big' : 'label'
  if (order.payment === 'unpaid_online') return <T kind={kind} tone="danger">{t('cash.unpaidOnline')}</T>
  if (big && order.cashDue > 0) {
    return (
      <View accessible accessibilityLabel={t('cash.collect', { amount: money(order.cashDue) })}>
        <T kind="small" tone="muted">{t('cash.due')}</T>
        <T kind="big" style={kit.number}>{money(order.cashDue)}</T>
      </View>
    )
  }
  return order.cashDue > 0
    ? <T kind={kind} style={kit.number}>{t('cash.collect', { amount: money(order.cashDue) })}</T>
    : <T kind={kind} tone="accentText">{t('cash.paid')}</T>
}

/** Una consegna dell'elenco: le sue si aprono toccando la scheda. */
export function OrderCard({ order, address, waiting, onPress, children }: {
  order: RiderOrderBase & { pickedUpAt?: string | null; payment?: RiderOrder['payment']; problem?: RiderOrder['problem'] }
  address?: string; waiting?: boolean; onPress?: () => void; children?: ReactNode
}) {
  const { t } = useApp()
  const pieces = t('order.pieces', { n: ltr(String(order.pieces)) })
  const body = (
    <>
      <OrderHead order={order} waiting={waiting} />
      <T kind="heading">{order.area ?? t('order.noArea')}</T>
      <T kind="small" tone="muted">{t('order.pickupAt', { branch: order.branch.name })} · {pieces}</T>
      {order.problem && <Chip text={t(`problem.${knownProblem(order.problem.code)}`)} tone="danger" icon="alert-circle-outline" />}
      <CashLine order={order} />
      {address ? <T kind="small" tone="muted" numberOfLines={2}>{address}</T> : null}
    </>
  )
  return (
    <View style={styles.card}>
      {onPress
        ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.body, pressed && kit.pressed]}>{body}</Pressable>
        : <View accessible style={styles.body}>{body}</View>}
      {children}
    </View>
  )
}

export const knownProblem = (code: string): string => (['no_answer', 'wrong_address', 'refused'].includes(code) ? code : 'other')

const failed = (t: Translate) => () => Alert.alert(t('order.cannotOpen'))

/** Chiama: con più numeri chiede quale. */
export function callPhone(phones: readonly string[], t: Translate): void {
  const dial = (phone: string) => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(failed(t))
  if (phones.length < 2) return phones[0] ? dial(phones[0]) : undefined
  choose(t('order.callWhich'), phones.map((p) => ({ text: ltr(p), run: () => dial(p) })), t)
}

export function navigateTo(place: string, t: Translate): void {
  const apps: [MapsApp, string][] = [['google', 'Google Maps'], ...(Platform.OS === 'ios' ? [['apple', 'Apple Maps'] as [MapsApp, string]] : []), ['waze', 'Waze']]
  choose(t('order.navigateWith'), apps.map(([app, name]) => ({ text: name, run: () => void Linking.openURL(mapsUrl(app, place)).catch(failed(t)) })), t)
}

function choose(title: string, options: { text: string; run: () => void }[], t: Translate): void {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options.map((o) => o.text), t('common.cancel')], cancelButtonIndex: options.length, userInterfaceStyle: 'dark' },
      (i) => options[i]?.run()
    )
  } else {
    // Tre bottoni è il massimo di un avviso Android
    Alert.alert(title, undefined, options.slice(0, 3).map((o) => ({ text: o.text, onPress: o.run })), { cancelable: true })
  }
}

const styles = StyleSheet.create({
  wrap: { flexWrap: 'wrap', rowGap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginStart: 'auto' },
  chip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xs, borderRadius: 999, paddingHorizontal: space.m, paddingVertical: 3 },
  card: { backgroundColor: color.surface, borderRadius: 14, overflow: 'hidden' },
  body: { padding: space.l, gap: 6 },
})
