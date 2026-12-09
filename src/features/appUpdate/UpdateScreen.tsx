import { StatusBar } from 'expo-status-bar';
import { Check, Download } from '@/ui/icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BrandBackdrop,
  BrandPanel,
  Button,
  Screen,
  Text,
  Wordmark,
  fonts,
  onDark,
  screenPadding,
  spacing,
  useColors,
} from '@/ui';

import { appVersion, isOutdated, useAppRequirements } from './appConfig';

/**
 * «Обновите приложение» (макет F1): синяя шапка без кнопки «назад» — обновление обязательное,
 * экран заменяет всё приложение. На белом листе — текущая версия и обещание, что данные сохранятся.
 */
export function UpdateScreen({ storeUrl }: { storeUrl: string | null }) {
  const { t } = useTranslation();
  const colors = useColors();
  const safe = useSafeAreaInsets();
  return (
    <Screen
      padded={false}
      edges={[]}
      background={colors.brand}
      footer={
        storeUrl ? (
          <View style={styles.footer}>
            <Button
              icon={Download}
              title={t('appUpdate.update')}
              onPress={() => void Linking.openURL(storeUrl)}
            />
          </View>
        ) : undefined
      }
    >
      <StatusBar style="light" />
      <BrandBackdrop arcY={210} />
      <View style={[styles.top, { paddingTop: safe.top + spacing.sm }]}>
        <Wordmark size={20} onDark />
      </View>
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">
          {t('appUpdate.heroTitle')}
        </Text>
        <Text style={styles.subtitle}>{t('appUpdate.text')}</Text>
      </View>
      <BrandPanel style={styles.panel}>
        <View style={[styles.version, { backgroundColor: colors.selectedFill }]}>
          <Text style={[styles.versionText, { color: colors.onSelected }]}>
            {t('appUpdate.version', { version: appVersion })}
          </Text>
        </View>
        <View style={styles.saved}>
          <Check color={colors.status.success} size={18} strokeWidth={2.6} />
          <Text tone="muted" style={styles.savedText}>
            {t('appUpdate.saved')}
          </Text>
        </View>
      </BrandPanel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center' },
  heading: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.8,
    color: onDark.text,
  },
  subtitle: {
    marginTop: spacing.xs,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
    color: onDark.textSecondary,
  },
  panel: { flex: 1, marginTop: spacing.lg, padding: 20, gap: spacing.md },
  version: { alignSelf: 'flex-start', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  versionText: { fontFamily: fonts.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
  saved: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  savedText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14 },
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
});

/** Пока версия не проверена — показываем приложение: проверка не должна задерживать старт. */
export function UpdateGate({ children }: { children: ReactNode }) {
  const requirements = useAppRequirements().data;
  if (isOutdated(requirements)) return <UpdateScreen storeUrl={requirements?.storeUrl ?? null} />;
  return children;
}
