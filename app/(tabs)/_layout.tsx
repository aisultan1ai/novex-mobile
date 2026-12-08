import { Redirect, Tabs } from 'expo-router';
import { Bell, House, Package, UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { useHasUnread } from '@/features/notifications/useNotifications';
import { usePushNotifications } from '@/features/push/push';
import { useSettingsHydrated, useSettingsStore } from '@/store/settings';
import { TabBar, type TabBarItem } from '@/ui/TabBar';

/**
 * Нижняя навигация (DESIGN.md): четыре вкладки с подписями. «Отследить по номеру» живёт на главной
 * и в поиске заказов, экран ввода номера — обычный экран стека /track.
 */
export default function TabLayout() {
  const { t } = useTranslation();
  const hasUnread = useHasUnread();
  const hydrated = useSettingsHydrated();
  const onboardingSeen = useSettingsStore((s) => s.onboardingSeen);
  // Внутри навигации: нажатие на push открывает заказ, когда стек уже готов.
  usePushNotifications();

  const items: Record<string, TabBarItem> = {
    index: { icon: House, label: t('tabs.home') },
    orders: { icon: Package, label: t('tabs.orders') },
    notifications: {
      icon: Bell,
      label: t('tabs.notifications'),
      accessibilityLabel: hasUnread ? t('tabs.notificationsUnread') : undefined,
      dot: hasUnread,
    },
    profile: { icon: UserRound, label: t('tabs.profile') },
  };

  // Первый запуск — онбординг; решаем только после чтения настроек из хранилища.
  if (hydrated && !onboardingSeen) return <Redirect href="/onboarding" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} items={items} />}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="orders" options={{ title: t('tabs.orders') }} />
      <Tabs.Screen name="notifications" options={{ title: t('tabs.notifications') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
