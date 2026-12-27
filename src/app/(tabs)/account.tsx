import Constants from 'expo-constants'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { ltr } from '@/lib/bidi'
import { useApp } from '~/state/app'
import { signOut } from '~/state/session'
import { Button, Card, Notice, styles as kit, T } from '~/ui/kit'
import { LanguageList } from '~/ui/language'
import { TabTitle } from '~/ui/page'

export default function Account() {
  const { t, data, unsent } = useApp()
  const [leaving, setLeaving] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const rider = data?.rider
  return (
    <View style={kit.screen}>
      <TabTitle title={t('tabs.account')} />
      <ScrollView contentContainerStyle={kit.page}>
        <Card>
          {rider && <T kind="heading">{[rider.firstName, rider.lastName].filter(Boolean).join(' ')}</T>}
          {rider && (
            <View>
              <T kind="small" tone="muted">{t('account.branches')}</T>
              <T>{rider.branches.map((b) => b.name).join(', ') || t('account.noBranches')}</T>
            </View>
          )}
          {blocked && unsent > 0 && <Notice tone="warning" text={t('account.unsent', { n: ltr(String(unsent)) })} />}
          <Button
            kind="outline" icon="log-out-outline" label={t('account.signOut')} busy={leaving}
            onPress={() => {
              setLeaving(true)
              void signOut().then((out) => {
                setBlocked(!out)
                setLeaving(false)
              })
            }}
          />
        </Card>
        <LanguageList />
        <T kind="small" tone="muted" style={kit.centered}>{ltr(`v${Constants.expoConfig?.version ?? ''}`)}</T>
      </ScrollView>
    </View>
  )
}
