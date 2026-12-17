import { useNavigation, useRoute, useRouter, useIsFocused } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, Eye, EyeOff, X, Lock } from '@/ui/icons';
import { forwardRef, useCallback, useState, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BrandBackdrop,
  BrandPanel,
  FieldSurface,
  GlassIconButton,
  Screen,
  Text,
  TextField,
  Wordmark,
  fonts,
  onDark,
  sizes,
  spacing,
  useColors,
  useScreenInsets,
  type LucideIconLike,
  type TextFieldProps,
} from '@/ui';

// Общие части экранов группы (auth): вход, регистрация, восстановление и подтверждение.
// Группа открывается одним модальным окном поверх приложения (app/_layout.tsx).
// Вид (макеты F1): синяя шапка с градиентом и светящейся линией, стеклянная кнопка «назад / закрыть»,
// заголовок белым; форма — на белом листе, который выезжает снизу.

/** Экран группы: синий фон на весь экран, футер с кнопками лежит на белом листе. */
export function AuthScreen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const colors = useColors();
  const focused = useIsFocused();
  return (
    <Screen
      // Под кнопкой — белый, как лист: с открытой клавиатурой не проступает синяя полоса.
      footer={footer ? <View style={{ backgroundColor: colors.card }}>{footer}</View> : undefined}
      padded={false}
      edges={[]}
      background={colors.brand}
    >
      {focused ? <StatusBar style="light" /> : null}
      <BrandBackdrop arcY={130} />
      {children}
    </Screen>
  );
}

/** Закрыть всё окно входа; если его открыли ссылкой и закрывать некуда — на главную. */
export function useCloseAuth() {
  const navigation = useNavigation();
  const router = useRouter();
  return useCallback(() => {
    const parent = navigation.getParent();
    if (parent?.canGoBack()) parent.goBack();
    else router.replace('/');
  }, [navigation, router]);
}

/** К экрану входа: вернуться, если он прямо под текущим, иначе открыть его вместо текущего. */
export function useBackToSignIn() {
  const navigation = useNavigation();
  const routeKey = useRoute().key;
  const router = useRouter();
  return useCallback(() => {
    const routes = navigation.getState()?.routes ?? [];
    const position = routes.findIndex((r) => r.key === routeKey);
    if (position > 0 && routes[position - 1]?.name === 'sign-in') router.back();
    else router.replace('/sign-in');
  }, [navigation, routeKey, router]);
}

/** Верх экрана: «Назад» внутри окна, «Закрыть» — на его первом экране; по центру «novex.». */
export function AuthTopBar() {
  const { t } = useTranslation();
  const safe = useSafeAreaInsets();
  const router = useRouter();
  const close = useCloseAuth();
  // Положение экрана в стеке окна не меняется, пока экран открыт.
  const routeKey = useRoute().key;
  const position = useNavigationState((s) => s.routes.findIndex((r) => r.key === routeKey));
  const nested = position > 0;

  return (
    <View style={[styles.top, { paddingTop: safe.top + spacing.xs }]}>
      <GlassIconButton
        icon={nested ? ChevronLeft : X}
        iconSize={nested ? 24 : 20}
        strokeWidth={nested ? 2.4 : 2.6}
        accessibilityLabel={nested ? t('common.back') : t('common.close')}
        onPress={nested ? () => router.back() : close}
      />
      <Wordmark size={20} onDark />
      <View style={styles.spacer} />
    </View>
  );
}

/** Заголовок и пояснение экрана — белым на синем. */
export function AuthHeading({ title, text }: { title: string; text?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={styles.headingText}>{text}</Text> : null}
    </View>
  );
}

/** Белый лист с формой: поля поднимаются над клавиатурой, снизу — место под футер. */
export function AuthScroll({ children }: { children: ReactNode }) {
  const insets = useScreenInsets();
  const colors = useColors();
  return (
    <FieldSurface.Provider value={colors.card}>
      <BrandPanel style={styles.panel}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {children}
        </ScrollView>
      </BrandPanel>
    </FieldSurface.Provider>
  );
}

/** Иконка-плитка в листе: «письмо отправлено», «готово», «ссылка устарела». */
export function AuthBadge({
  icon: Icon,
  tone = 'accent',
}: {
  icon: LucideIconLike;
  tone?: 'accent' | 'success' | 'danger';
}) {
  const colors = useColors();
  const color =
    tone === 'success' ? colors.status.success : tone === 'danger' ? colors.danger : colors.accent;
  const bg =
    tone === 'success'
      ? colors.successTint
      : tone === 'danger'
        ? colors.dangerTint
        : colors.selectedFill;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Icon color={color} size={28} strokeWidth={2} />
    </View>
  );
}

/** Поле пароля с кнопкой «Показать». */
export const PasswordField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(
  function PasswordField(props, ref) {
    const { t } = useTranslation();
    const colors = useColors();
    const [shown, setShown] = useState(false);
    const Icon = shown ? EyeOff : Eye;
    return (
      <TextField
        ref={ref}
        autoCapitalize="none"
        autoCorrect={false}
        icon={Lock}
        {...props}
        secureTextEntry={!shown}
        accessory={
          <Pressable
            onPress={() => setShown((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={shown ? t('auth.hidePassword') : t('auth.showPassword')}
            style={styles.icon}
          >
            <Icon color={colors.textSubtle} size={20} strokeWidth={1.9} />
          </Pressable>
        }
      />
    );
  },
);

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  spacer: { width: 44 },
  icon: {
    width: sizes.hitTarget,
    height: sizes.hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.8,
    color: onDark.text,
  },
  headingText: {
    marginTop: spacing.xs,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
    color: onDark.textSecondary,
  },
  panel: { flex: 1, marginTop: spacing.lg },
  content: { gap: spacing.md, paddingHorizontal: 20, paddingTop: spacing.lg },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
