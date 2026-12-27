import type { ExpoConfig } from 'expo/config'

// Nome, identificativi e icona sono provvisori: quelli definitivi arrivano con gli account degli store.
const config: ExpoConfig = {
  name: 'Rider',
  slug: 'ristorante-rider',
  scheme: 'ristoranterider',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#17191b',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'com.restaurant.rider',
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: 'com.restaurant.rider',
    adaptiveIcon: { foregroundImage: './assets/icon-foreground.png', backgroundColor: '#17191b' },
  },
  plugins: [
    'expo-router',
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-font',
    'expo-status-bar',
    ['expo-localization', { supportsRTL: true, supportedLocales: ['it', 'en', 'ar'] }],
    ['expo-splash-screen', { backgroundColor: '#17191b', image: './assets/splash.png', imageWidth: 140 }],
  ],
  experiments: { typedRoutes: true },
}

export default config
