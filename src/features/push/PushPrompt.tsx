import { Bell } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { Button, Text, radii, spacing, useColors } from '@/ui';

import { enablePush, usePushPermission } from './push';

/**
 * Предложение включить уведомления — в момент, когда клиенту понятно, зачем они (ТЗ 11):
 *  • place="orderPlaced" — после оформления заказа; «Не сейчас» скрывает его насовсем;
 *  • place="notifications" — на вкладке «Уведомления», пока уведомления выключены.
 * Системный диалог появляется только по кнопке. Если система его больше не покажет
 * (клиент уже отказал), кнопка ведёт в настройки телефона.
 */
export function PushPrompt({
  place,
  style,
}: {
  place: 'orderPlaced' | 'notifications';
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const dismissed = useSettingsStore((s) => s.pushPromptDismissed);
  const dismiss = useSettingsStore((s) => s.dismissPushPrompt);
  const { permission, setPermission } = usePushPermission();
  const [busy, setBusy] = useState(false);

  if (!signedIn || !permission || permission.status === 'granted') return null;
  if (place === 'orderPlaced' && dismissed) return null;

  const blocked = permission.status === 'denied' && !permission.canAskAgain;
  const enable = async () => {
    haptics.select();
    setBusy(true);
    try {
      setPermission(await enablePush());
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[styles.card, { backgroundColor: colors.accentTint }, style]}
      accessibilityRole="summary"
    >
      <View style={styles.head}>
        <Bell color={colors.text} size={22} strokeWidth={1.8} />
        <Text variant="heading" style={styles.title}>
          {t('notifications.pushTitle')}
        </Text>
      </View>
      <Text tone="muted">
        {blocked ? t('notifications.pushDeniedText') : t('notifications.pushText')}
      </Text>
      <View style={styles.actions}>
        <Button
          title={blocked ? t('notifications.pushSettings') : t('notifications.pushEnable')}
          loading={busy}
          onPress={() => void enable()}
        />
        {place === 'orderPlaced' ? (
          <Button variant="ghost" title={t('notifications.pushLater')} onPress={dismiss} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.card, padding: spacing.md, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { flex: 1 },
  actions: { gap: spacing.xxs, marginTop: spacing.xs },
});
