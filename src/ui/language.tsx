import { useState } from 'react'
import { Alert, I18nManager, View } from 'react-native'
import { useApp } from '~/state/app'
import { changeLanguage } from '~/state/session'
import { isRtlLocale, LANGUAGES, type Locale } from '~/texts'
import { Card, Choice, T } from '~/ui/kit'

/** Cambia lingua; se cambia il verso di lettura chiede prima, perché l'app si riavvia. */
export function LanguageList() {
  const { t, locale } = useApp()
  const [busy, setBusy] = useState(false)
  const change = (next: Locale) => {
    setBusy(true)
    void changeLanguage(next).finally(() => setBusy(false))
  }
  const choose = (next: Locale) => {
    if (next === locale) return
    if (isRtlLocale(next) === I18nManager.isRTL) return change(next)
    Alert.alert(t('language.restartTitle'), t('language.restartText'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('language.restart'), onPress: () => change(next) },
    ])
  }
  return (
    <Card>
      <T kind="label" accessibilityRole="header">{t('language.title')}</T>
      <View>{LANGUAGES.map((l) => <Choice key={l.code} label={l.name} checked={l.code === locale} disabled={busy} onPress={() => choose(l.code)} />)}</View>
    </Card>
  )
}
