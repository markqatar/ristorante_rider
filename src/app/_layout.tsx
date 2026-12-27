import { DarkTheme, Stack, ThemeProvider, useRouter } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AppProvider, useApp } from '~/state/app'
import { IconButton } from '~/ui/kit'
import { ToastProvider } from '~/ui/toast'
import { color } from '~/ui/theme'

void SplashScreen.preventAutoHideAsync()

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, primary: color.accentText, background: color.bg, card: color.bg, text: color.text, border: color.line },
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <ThemeProvider value={theme}>
        <AppProvider>
          <ToastProvider><Screens /></ToastProvider>
        </AppProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}

/** Su una schermata sopra le altre: si chiude anche senza trascinarla giù */
function Close() {
  const { t } = useApp()
  const router = useRouter()
  return <IconButton name="close" label={t('common.close')} onPress={() => router.back()} tone="text" />
}
const modal = { presentation: 'modal', headerLeft: () => <Close /> } as const

function Screens() {
  const { t, phase } = useApp()
  const starting = phase === 'starting'
  useEffect(() => {
    if (!starting) void SplashScreen.hideAsync()
  }, [starting])
  // Finché non si sa chi usa l'app resta l'immagine di partenza
  if (starting) return null
  return (
    // Uno sfondo pieno: con quello trasparente di iOS 26 il contenuto comincia sotto la barra
    <Stack screenOptions={{ headerStyle: { backgroundColor: color.bg }, headerTransparent: false, headerTintColor: color.accentText, headerTitleStyle: { color: color.text }, headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false }}>
      <Stack.Protected guard={phase === 'in'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="order/[id]" options={{ title: '' }} />
        <Stack.Screen name="deliver/[id]" options={{ ...modal, title: t('deliver.title') }} />
        <Stack.Screen name="problem/[id]" options={{ ...modal, title: t('problem.title') }} />
      </Stack.Protected>
      <Stack.Protected guard={phase === 'out'}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  )
}
