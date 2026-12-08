import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { Button, Logo, Screen, Text, screenPadding, spacing } from '@/ui';

import { appVersion, isOutdated, useAppRequirements } from './appConfig';

/** «Обновите приложение»: версия ниже минимальной, назад не уйти — экран заменяет всё приложение. */
export function UpdateScreen({ storeUrl }: { storeUrl: string | null }) {
  const { t } = useTranslation();
  return (
    <Screen
      footer={
        storeUrl ? (
          <View style={styles.footer}>
            <Button
              size="large"
              title={t('appUpdate.update')}
              onPress={() => void Linking.openURL(storeUrl)}
            />
          </View>
        ) : undefined
      }
    >
      <View style={styles.center}>
        <Logo />
        <Text variant="title" style={styles.text} accessibilityRole="header">
          {t('appUpdate.title')}
        </Text>
        <Text tone="muted" style={styles.text}>
          {t('appUpdate.text')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('appUpdate.version', { version: appVersion })}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  text: { textAlign: 'center' },
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
});

/** Пока версия не проверена — показываем приложение: проверка не должна задерживать старт. */
export function UpdateGate({ children }: { children: ReactNode }) {
  const requirements = useAppRequirements().data;
  if (isOutdated(requirements)) return <UpdateScreen storeUrl={requirements?.storeUrl ?? null} />;
  return children;
}
