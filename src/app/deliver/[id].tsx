import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SHORT_REASONS, type RiderOrder } from '@/lib/rider/types'
import { amountPays } from '@/lib/rider/rules'
import { ltr } from '@/lib/bidi'
import { cashProblem, parseAmount } from '~/logic/orders'
import { useApp } from '~/state/app'
import { act } from '~/state/work'
import { Button, Choice, Field, Notice, styles as kit, T } from '~/ui/kit'
import { CashLine, numberOf } from '~/ui/order'
import { useToast } from '~/ui/toast'

export default function DeliverScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { view } = useApp()
  const router = useRouter()
  const order = view?.mine.find((o) => o.id === id)
  const [sent, setSent] = useState(false)
  // Tolta o annullata nel frattempo: la schermata sotto dice perché
  const gone = !order && !sent
  useEffect(() => {
    if (gone && router.canGoBack()) router.back()
  }, [gone, router])
  return order ? <Deliver key={order.id} order={order} onSent={() => setSent(true)} /> : <View style={kit.screen} />
}

function Deliver({ order, onSent }: { order: RiderOrder; onSent: () => void }) {
  const { t, money, data } = useApp()
  const router = useRouter()
  const toast = useToast()
  const due = order.cashDue
  const [text, setText] = useState(due.toFixed(2))
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const amount = parseAmount(text)
  const problem = due > 0 ? cashProblem(due, amount, reason, note) : null
  const short = due > 0 && amount !== null && amount < due && !amountPays(due, amount)

  const submit = () => {
    if (problem) return setTried(true)
    onSent()
    void act(order, {
      kind: 'deliver', amount: due > 0 ? amount : null, reason: short ? reason : null, note: short && note.trim() ? note.trim() : null,
    })
    toast(t('deliver.saved', { number: numberOf(order) }))
    router.dismissTo('/')
  }
  return (
    <ScrollView style={kit.screen} contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <T kind="heading">{numberOf(order)}{order.customer.name ? ` · ${order.customer.name}` : ''}</T>
      <CashLine order={order} big />
      {due > 0 ? (
        <>
          <Field
            label={t('deliver.amount', { currency: ltr(data?.currency ?? '') })} value={text} onChangeText={setText} keyboardType="decimal-pad" selectTextOnFocus
            error={problem === 'amount' || problem === 'over'} style={styles.amount} maxLength={10}
          />
          <T kind="small" tone="muted">{t('deliver.noTip')}</T>
          {problem === 'over' && <Notice tone="danger" text={t('deliver.over', { amount: money(due) })} />}
          {tried && problem === 'amount' && <Notice tone="danger" text={t('deliver.badAmount')} />}
          {short && (
            <View>
              <T kind="label">{t('deliver.whyShort', { amount: money(Math.round((due - (amount ?? 0)) * 100) / 100) })}</T>
              {SHORT_REASONS.map((code) => <Choice key={code} label={t(`deliver.reason_${code}`)} checked={reason === code} onPress={() => setReason(code)} />)}
              <Field label={t('common.note')} required={reason === 'other'} value={note} onChangeText={setNote} maxLength={500} multiline error={tried && problem === 'note'} />
            </View>
          )}
          {tried && (problem === 'reason' || problem === 'note') && <Notice tone="danger" text={t(`deliver.${problem}Needed`)} />}
        </>
      ) : order.payment === 'unpaid_online' ? (
        <Notice tone="danger" text={t('cash.unpaidOnlineText')} />
      ) : (
        <T tone="muted">{t('deliver.nothingToCollect')}</T>
      )}
      <Button label={t(due > 0 ? 'deliver.confirmCash' : 'deliver.confirm')} icon="checkmark" onPress={submit} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  amount: { fontSize: 30, fontWeight: '700', minHeight: 64, textAlign: 'center' },
})
