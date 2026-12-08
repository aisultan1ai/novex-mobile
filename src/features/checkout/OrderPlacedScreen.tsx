import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PushPrompt } from '@/features/push/PushPrompt';
import { Button, Screen, Text, spacing, useColors } from '@/ui';
import { SuccessIllustration } from '@/ui/illustrations';

import { useDraft } from './useCheckout';

/**
 * «Заказ оформлен»: иллюстрация с галочкой (один «прыжок»), что будет дальше, трек-номер,
 * если перевозчик его уже выдал. По договору — «передаём перевозчику», после чека — «оплата подтверждена».
 */
export function OrderPlacedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const params = useLocalSearchParams<{ draftId: string; mode?: string }>();
  const draft = useDraft(Number(params.draftId)).data;
  const number = draft?.tracking_number ?? null;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {number ? (
            <Button
              size="large"
              title={t('success.track')}
              onPress={() => router.replace({ pathname: '/tracking/[number]', params: { number } })}
            />
          ) : (
            <Button
              size="large"
              title={t('success.orders')}
              onPress={() => router.replace('/orders')}
            />
          )}
          <Button variant="ghost" title={t('notFound.home')} onPress={() => router.replace('/')} />
        </View>
      }
    >
      <View style={styles.body}>
        <SuccessIllustration />
        <Text variant="hero" accessibilityRole="header" style={styles.title}>
          {t('success.title')}
        </Text>
        <Text tone="muted" style={styles.text}>
          {params.mode === 'contract' ? t('success.contractText') : t('success.text')}
        </Text>
        {number ? (
          <Text style={styles.number}>
            {t('success.trackNumber')}{' '}
            <Text style={[styles.numberValue, { color: colors.strong }]} selectable>
              {number}
            </Text>
          </Text>
        ) : null}
        <PushPrompt place="orderPlaced" style={styles.prompt} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: spacing.md, paddingBottom: spacing.xxl },
  title: { marginTop: spacing.md },
  text: { fontSize: 17, lineHeight: 24 },
  number: { fontSize: 15 },
  numberValue: { fontFamily: 'Inter_700Bold', letterSpacing: 0.3 },
  prompt: { marginTop: spacing.md },
  footer: { paddingHorizontal: 20, gap: spacing.xxs, paddingTop: spacing.sm },
});
