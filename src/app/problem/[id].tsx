import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { DELIVERY_PROBLEMS } from '@/lib/rider/types'
import { useApp } from '~/state/app'
import { act } from '~/state/work'
import { Button, Choice, Empty, Field, Notice, styles as kit, T } from '~/ui/kit'
import { numberOf } from '~/ui/order'
import { useToast } from '~/ui/toast'

export default function ProblemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { t, view } = useApp()
  const router = useRouter()
  const toast = useToast()
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const order = view?.mine.find((o) => o.id === id)
  if (!order) return <Empty icon="alert-circle-outline" title={t('order.why_passed')}><Button label={t('common.close')} onPress={() => router.back()} /></Empty>
  const missing = !reason ? 'reason' : reason === 'other' && !note.trim() ? 'note' : null
  const submit = () => {
    if (!reason || missing) return setTried(true)
    void act(order, { kind: 'problem', reason, note: note.trim() || null })
    toast(t('problem.sent'))
    router.back()
  }
  return (
    <ScrollView style={kit.screen} contentContainerStyle={kit.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <T kind="heading">{numberOf(order)}{order.customer.name ? ` · ${order.customer.name}` : ''}</T>
      <View>{DELIVERY_PROBLEMS.map((code) => <Choice key={code} label={t(`problem.${code}`)} checked={reason === code} onPress={() => setReason(code)} />)}</View>
      <Field label={t('common.note')} required={reason === 'other'} value={note} onChangeText={setNote} maxLength={500} multiline error={tried && missing === 'note'} />
      {tried && missing && <Notice tone="danger" text={t(`problem.${missing}Needed`)} />}
      <T kind="small" tone="muted">{t('problem.stays')}</T>
      <Button label={t('problem.send')} icon="alert-circle-outline" onPress={submit} />
    </ScrollView>
  )
}
