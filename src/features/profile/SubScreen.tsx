import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { FlowHeader } from '@/features/checkout/components';
import { Screen, spacing, useScreenInsets } from '@/ui';

/** Экран раздела профиля: «назад» с заголовком, прокрутка, главная кнопка внизу. */
export function SubScreen({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const router = useRouter();
  const insets = useScreenInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <Screen footer={footer}>
      <FlowHeader title={title} onBack={back} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
});
