import { WifiOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useColors } from './theme';
import { radii, spacing } from './tokens';

/** «Обновлено N минут назад» в словах: минуты, часы или дата со временем. */
export function useUpdatedAgo(updatedAt: number): string {
  const { t, i18n } = useTranslation();
  // Подпись живая: раз в минуту пересчитываем «N минут назад».
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const minutes = Math.max(0, Math.floor((now - updatedAt) / 60_000));
  if (minutes < 1) return t('offline.justNow');
  if (minutes < 60) return t('offline.minutesAgo', { n: minutes });
  if (minutes < 24 * 60) return t('offline.hoursAgo', { n: Math.floor(minutes / 60) });
  return new Date(updatedAt).toLocaleString(i18n.language === 'kk' ? 'kk-KZ' : 'ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Плашка над списком, когда показаны сохранённые данные: нет сети или обновить не удалось. */
export function OfflineNote({ updatedAt, offline }: { updatedAt: number; offline: boolean }) {
  const { t } = useTranslation();
  const colors = useColors();
  const ago = useUpdatedAgo(updatedAt);
  return (
    <View
      style={[styles.box, { backgroundColor: colors.subtle }]}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
    >
      <WifiOff color={colors.textMuted} size={18} strokeWidth={1.75} />
      <Text variant="label" tone="muted" style={styles.text}>
        {t(offline ? 'offline.noNetwork' : 'offline.refreshFailed')} ·{' '}
        {t('offline.updated', { time: ago })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.tile,
  },
  text: { flex: 1 },
});
