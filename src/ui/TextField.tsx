import type { LucideIcon } from 'lucide-react-native';
import {
  createContext,
  forwardRef,
  useContext,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { Text } from './Text';
import { useColors } from './theme';
import { fonts, radii, sizes, spacing } from './tokens';

/** Фон, на котором лежат поля внутри (белый лист входа) — чтобы не передавать каждому полю. */
export const FieldSurface = createContext<string | undefined>(undefined);

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /**
   * outlined — плашка с подписью над значением и синей рамкой при фокусе (основные поля, макеты F);
   * filled — плашка: подпись слева, значение справа (вес, места) (DESIGN-TZ 4).
   */
  variant?: 'outlined' | 'filled';
  /** Текст ошибки уже на языке пользователя. */
  error?: string;
  hint?: string;
  /** Иконка или кнопка справа внутри поля. */
  accessory?: ReactNode;
  /** Иконка в плитке слева (поля входа, трек-номер). */
  icon?: LucideIcon;
  /**
   * Фон, на котором лежит поле. На белом листе (card) поле серое, на сером фоне экрана — белое
   * с мягкой тенью.
   */
  labelBackground?: string;
  /** В ряду из нескольких полей — { flex: 1 }. В колонке не задавать: поле схлопнется до нуля. */
  containerStyle?: StyleProp<ViewStyle>;
}

export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(
  function TextField(
    {
      label,
      variant = 'outlined',
      error,
      hint,
      accessory,
      icon: Icon,
      labelBackground,
      containerStyle,
      onFocus,
      onBlur,
      ...input
    },
    ref,
  ) {
    const colors = useColors();
    const surface = useContext(FieldSurface);
    const [focused, setFocused] = useState(false);

    const handlers = {
      onFocus: (e: Parameters<NonNullable<TextInputProps['onFocus']>>[0]) => {
        setFocused(true);
        onFocus?.(e);
      },
      onBlur: (e: Parameters<NonNullable<TextInputProps['onBlur']>>[0]) => {
        setFocused(false);
        onBlur?.(e);
      },
    };

    const message = error ? (
      <Text
        variant="caption"
        style={[styles.message, { color: colors.danger }]}
        accessibilityLiveRegion="polite"
      >
        {error}
      </Text>
    ) : hint ? (
      <Text variant="caption" tone="muted" style={styles.message}>
        {hint}
      </Text>
    ) : null;

    if (variant === 'filled') {
      return (
        <View style={containerStyle}>
          <View
            style={[
              styles.filled,
              { backgroundColor: colors.card },
              (focused || error) && {
                borderWidth: 1.5,
                borderColor: error ? colors.danger : colors.accent,
              },
            ]}
          >
            <Text variant="label" tone="muted" numberOfLines={2} style={styles.filledLabel}>
              {label}
            </Text>
            <TextInput
              ref={ref}
              accessibilityLabel={label}
              accessibilityHint={error ?? hint}
              placeholderTextColor={colors.textSubtle}
              selectionColor={colors.accent}
              style={[styles.filledInput, { color: colors.text }]}
              {...handlers}
              {...input}
            />
          </View>
          {message}
        </View>
      );
    }

    const onCard = (labelBackground ?? surface) === colors.card;
    const borderColor = error ? colors.danger : focused ? colors.accent : 'transparent';
    const fill = focused ? colors.card : onCard ? colors.background : colors.card;

    return (
      <View style={containerStyle}>
        <View
          style={[
            styles.outlined,
            {
              borderColor,
              backgroundColor: fill,
              boxShadow: focused
                ? `0 6px 18px ${colors.accentGlow}`
                : onCard
                  ? undefined
                  : '0 1px 2px rgba(20,24,40,0.04), 0 8px 24px rgba(20,24,40,0.06)',
            },
          ]}
        >
          {Icon ? (
            <View
              style={[
                styles.iconTile,
                {
                  backgroundColor: focused
                    ? colors.accent
                    : onCard
                      ? colors.card
                      : colors.selectedFill,
                },
              ]}
            >
              <Icon color={focused ? '#FFFFFF' : colors.accent} size={18} strokeWidth={2.1} />
            </View>
          ) : null}
          <View style={styles.column}>
            <Text
              variant="caption"
              numberOfLines={1}
              style={{
                color: error ? colors.danger : focused ? colors.accent : colors.textMuted,
                fontFamily: fonts.bold,
              }}
            >
              {label}
            </Text>
            <TextInput
              ref={ref}
              accessibilityLabel={label}
              accessibilityHint={error ?? hint}
              placeholderTextColor={colors.textSubtle}
              selectionColor={colors.accent}
              style={[styles.outlinedInput, { color: colors.text }]}
              {...handlers}
              {...input}
            />
          </View>
          {accessory}
        </View>
        {message}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  outlined: {
    minHeight: 60,
    borderRadius: 18,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: 12,
    paddingRight: spacing.xxs,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  column: { flex: 1, paddingVertical: 8 },
  outlinedInput: {
    minHeight: 26,
    fontFamily: fonts.semibold,
    fontSize: 16,
    paddingVertical: 0,
    // Android добавляет полю свои 4 dp слева — значение съезжало относительно подписи.
    paddingLeft: 0,
    paddingRight: spacing.sm,
    marginTop: 1,
  },
  filled: {
    minHeight: 52,
    borderRadius: radii.tile,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  filledLabel: { flexShrink: 1 },
  filledInput: {
    flex: 1,
    minWidth: 48,
    minHeight: sizes.hitTarget,
    textAlign: 'right',
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  message: { marginTop: spacing.xxs },
});
