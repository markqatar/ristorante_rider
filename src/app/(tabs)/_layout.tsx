import { Tabs } from 'expo-router/js-tabs'
import { useApp } from '~/state/app'
import { Icon, type IconName } from '~/ui/kit'
import { color } from '~/ui/theme'

const icon = (name: string) =>
  function TabIcon({ focused, size }: { focused: boolean; size: number }) {
    return <Icon name={(focused ? name : `${name}-outline`) as IconName} size={size} tone={focused ? 'accentText' : 'muted'} />
  }

export default function TabsLayout() {
  const { t, view } = useApp()
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.accentText,
        tabBarInactiveTintColor: color.muted,
        tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.line },
        tabBarBadgeStyle: { backgroundColor: color.accent, color: color.onAccent },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.deliveries'), tabBarAccessibilityLabel: t('tabs.deliveries'), tabBarIcon: icon('bicycle'), tabBarBadge: view?.mine.length || undefined }} />
      <Tabs.Screen name="done" options={{ title: t('tabs.done'), tabBarAccessibilityLabel: t('tabs.done'), tabBarIcon: icon('checkmark-done-circle') }} />
      <Tabs.Screen name="account" options={{ title: t('tabs.account'), tabBarAccessibilityLabel: t('tabs.account'), tabBarIcon: icon('person') }} />
    </Tabs>
  )
}
