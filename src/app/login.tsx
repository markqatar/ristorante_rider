import { useRef, useState } from 'react'
import { ScrollView, type TextInputInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '~/state/app'
import { signIn } from '~/state/session'
import { Button, Field, Notice, styles as kit, T } from '~/ui/kit'
import { LanguageList } from '~/ui/language'
import { space } from '~/ui/theme'

export default function Login() {
  const { t, ended, unsentBy } = useApp()
  const { top } = useSafeAreaInsets()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const passwordField = useRef<TextInputInstance>(null)
  const [busy, setBusy] = useState(false)
  /** Chiave e variabili, non il testo: cambiando lingua cambia anche l'errore */
  const [error, setError] = useState<{ key: string; minutes: number } | null>(null)

  /** Dalla tastiera arriva il testo del campo: «Vai» può precedere l'aggiornamento dell'ultima lettera */
  const submit = async (typed = password) => {
    if (busy) return
    if (login.trim().length < 3 || !typed) return setError({ key: 'login.missing', minutes: 0 })
    setBusy(true)
    setError(null)
    const result = await signIn(login, typed)
    // Entrando questa schermata sparisce da sola
    if (result.ok) return
    setBusy(false)
    const known = ['invalid_credentials', 'too_many_attempts', 'email_needed', 'offline']
    setError({ key: `login.${known.includes(result.error) ? result.error : 'failed'}`, minutes: result.minutes })
  }
  return (
    <ScrollView
      style={kit.screen} contentContainerStyle={[kit.page, { paddingTop: top + space.xl * 2 }]}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
    >
      <T kind="title" accessibilityRole="header">{t('login.title')}</T>
      {ended && <Notice text={t('login.ended')} />}
      {unsentBy.length > 0 && <Notice tone="warning" text={t('login.unsent', { names: unsentBy.join(', ') })} />}
      <Field
        label={t('login.login')} value={login} onChangeText={setLogin}
        keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next"
        submitBehavior="submit" onSubmitEditing={() => passwordField.current?.focus()}
      />
      <Field
        ref={passwordField} label={t('login.password')} value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={(event) => void submit(event.nativeEvent.text)}
      />
      {error && <Notice tone="danger" text={t(error.key, { minutes: error.minutes })} />}
      <Button label={t(busy ? 'login.entering' : 'login.enter')} busy={busy} onPress={() => void submit()} />
      <T kind="small" tone="muted" style={kit.centered}>{t('login.help')}</T>
      <LanguageList />
    </ScrollView>
  )
}
