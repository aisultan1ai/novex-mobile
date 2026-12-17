import type { LucideIcon } from 'lucide-react-native';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { haptics } from '@/lib/haptics';

import { Text } from './Text';
import { useColors } from './theme';
import { fonts, radii, sizes, spacing } from './tokens';
import { usePressScale } from './usePressScale';

export type ButtonVariant =
  'primary' | 'secondary' | 'ghost' | 'destructive' | 'danger' | 'onBrand' | 'glass';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  /**
   * primary — синий градиент со свечением; secondary — светло-синяя пилюля; ghost — только текст;
   * destructive — серая пилюля с красным текстом; danger — красная заливка (подтверждение отмены);
   * onBrand — белая на синей шапке; glass — полупрозрачная белая на синей шапке.
   */
  variant?: ButtonVariant;
  /** large — 56 pt (онбординг, «Заказ оформлен»). */
  size?: 'default' | 'large';
  icon?: LucideIcon;
  /** Иконка справа от подписи: «Далее ›». */
  trailingIcon?: LucideIcon;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  title,
  variant = 'primary',
  size = 'default',
  icon: Icon,
  trailingIcon: Trailing,
  loading = false,
  disabled,
  style,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const colors = useColors();
  const press = usePressScale();
  const inactive = disabled || loading;

  const textColor = {
    primary: colors.onPrimary,
    secondary: colors.onSelected,
    ghost: colors.text,
    destructive: colors.danger,
    danger: '#FFFFFF',
    onBrand: colors.primary,
    glass: '#FFFFFF',
  }[variant];
  const background = (pressed: boolean) =>
    ({
      primary: pressed ? colors.primaryPressed : colors.primary,
      secondary: colors.selectedFill,
      ghost: 'transparent',
      destructive: colors.subtle,
      danger: pressed ? '#C23332' : '#D93B3A',
      onBrand: '#FFFFFF',
      glass: pressed ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.18)',
    })[variant];
  const glow =
    variant === 'primary'
      ? colors.primaryGlow
      : variant === 'danger'
        ? 'rgba(217,59,58,0.3)'
        : variant === 'onBrand'
          ? 'rgba(16,30,90,0.25)'
          : undefined;

  return (
    <Animated.View
      style={[
        press.style,
        // Неактивная кнопка полупрозрачна: без подложки сквозь неё виден список под футером.
        inactive && variant === 'primary'
          ? [styles.backing, { backgroundColor: colors.card }]
          : null,
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: !!inactive, busy: loading }}
        disabled={inactive}
        onPressIn={(e) => {
          press.onPressIn();
          // Лёгкий толчок на главных действиях (макет F6 «Тактильность»).
          if (variant === 'primary' || variant === 'onBrand' || variant === 'danger')
            haptics.tick();
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          press.onPressOut();
          onPressOut?.(e);
        }}
        style={({ pressed }) => [
          styles.base,
          {
            minHeight:
              variant === 'ghost'
                ? sizes.hitTarget
                : size === 'large'
                  ? sizes.buttonHeightLarge
                  : sizes.buttonHeight,
            backgroundColor: background(pressed),
            borderWidth: variant === 'glass' ? StyleSheet.hairlineWidth : 0,
            borderColor: 'rgba(255,255,255,0.35)',
            boxShadow: glow && !inactive ? `0 10px 24px ${glow}` : undefined,
          },
          inactive && styles.inactive,
        ]}
        {...rest}
      >
        {variant === 'primary' ? (
          <Gradient top={colors.primaryTop} bottom={colors.primary} />
        ) : null}
        {loading ? (
          <ActivityIndicator color={textColor} />
        ) : (
          <View style={styles.content}>
            {Icon ? <Icon color={textColor} size={20} strokeWidth={1.75} /> : null}
            <Text
              variant="bodyStrong"
              style={[styles.label, { color: textColor, fontFamily: fonts.extrabold }]}
              numberOfLines={2}
            >
              {title}
            </Text>
            {Trailing ? <Trailing color={textColor} size={18} strokeWidth={2.6} /> : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Мягкий вертикальный градиент главной кнопки — светлее сверху, «выпуклая» кнопка. */
function Gradient({ top, bottom }: { top: string; bottom: string }) {
  return (
    <View style={styles.gradient} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="btn" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#btn)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  backing: { borderRadius: radii.button },
  gradient: { ...StyleSheet.absoluteFill, borderRadius: radii.button, overflow: 'hidden' },
  base: {
    borderRadius: radii.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { textAlign: 'center', flexShrink: 1 },
  inactive: { opacity: 0.45 },
});
