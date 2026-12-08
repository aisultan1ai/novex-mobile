import { CircleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { Text } from './Text';
import { useColors } from './theme';
import { radii, spacing } from './tokens';

/**
 * Ошибка запроса под формой: текст бэкенда как есть, для сети — свой (ТЗ 5.4).
 * Лимит: если сервер объяснил (например, «вход закрыт на 15 мин.»), показываем его текст,
 * иначе — общее «подождите минуту».
 */
export function RequestError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const colors = useColors();
  if (!error) return null;

  const apiError = error instanceof ApiError ? error : null;
  const text =
    apiError?.kind === 'network'
      ? t('state.offlineText')
      : apiError?.kind === 'rate_limit'
        ? apiError.message || t('state.rateLimitText')
        : apiError?.message || t('state.errorText');

  return (
    <View
      accessibilityLiveRegion="assertive"
      style={[styles.box, { backgroundColor: colors.subtle, borderColor: colors.danger }]}
    >
      <CircleAlert color={colors.danger} size={20} strokeWidth={1.75} />
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.input,
    borderWidth: 1,
  },
  text: { flex: 1 },
});
