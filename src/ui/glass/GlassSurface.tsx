import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useIsDark } from '../theme';
import { glass, type GlassVariant } from '../tokens';

import { useActiveBlurTarget, useBlurTargetScope, type BlurTargetRef } from './blurTarget';
import { useReduceTransparency } from './useReduceTransparency';

export interface GlassSurfaceProps {
  children?: ReactNode;
  /** auto — светлое или тёмное стекло по теме; onDark — поверх королевской синей зоны. */
  variant?: GlassVariant | 'auto';
  /** Тонкая рамка по краю (по умолчанию есть). У нативного Liquid Glass край рисует система. */
  bordered?: boolean;
  /** Нативное стекло реагирует на касание (кнопки): подсвечивается и «пружинит». */
  interactive?: boolean;
  /** Явная цель размытия для Android; иначе — из окружения (экран или активная вкладка). */
  blurTarget?: BlurTargetRef | null;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
}

/** iOS 26+ (Liquid Glass). Проверка один раз; без нативного модуля (старая сборка) — false. */
const LIQUID_GLASS = (() => {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
})();

/**
 * Стекло (направление E). Три уровня:
 * 1. iOS 26+ — нативный GlassView (Liquid Glass): преломление, блики, реакция на касание.
 * 2. iOS до 26 и Android с BlurTargetView — BlurView с токенами glass.*.
 * 3. «Уменьшить прозрачность» или на Android нечего размывать — полупрозрачная заливка.
 * Скругление задаётся через style.borderRadius — overflow: 'hidden' добавляется здесь.
 */
export function GlassSurface({
  children,
  variant = 'auto',
  bordered = true,
  interactive = false,
  blurTarget,
  style,
  pointerEvents,
}: GlassSurfaceProps) {
  const isDark = useIsDark();
  const reduceTransparency = useReduceTransparency();
  const scope = useBlurTargetScope();
  const activeTarget = useActiveBlurTarget((s) => s.target);

  const tokens = glass[variant === 'auto' ? (isDark ? 'dark' : 'light') : variant];
  const border = bordered
    ? { borderWidth: StyleSheet.hairlineWidth, borderColor: tokens.border }
    : null;

  if (LIQUID_GLASS && !reduceTransparency) {
    const onDark = variant === 'onDark';
    return (
      <GlassView
        pointerEvents={pointerEvents}
        glassEffectStyle={onDark ? 'clear' : 'regular'}
        colorScheme={onDark ? 'dark' : isDark ? 'dark' : 'light'}
        tintColor={onDark ? tokens.overlay : undefined}
        isInteractive={interactive}
        style={[styles.clip, style]}
      >
        {children}
      </GlassView>
    );
  }

  const androidTarget =
    blurTarget ?? scope.target ?? (scope.insideTarget ? null : activeTarget) ?? null;
  const canBlur =
    !reduceTransparency && (Platform.OS !== 'android' || (androidTarget && !scope.insideTarget));

  if (!canBlur) {
    return (
      <View
        pointerEvents={pointerEvents}
        style={[styles.clip, { backgroundColor: tokens.fallback }, border, style]}
      >
        {children}
      </View>
    );
  }

  return (
    <BlurView
      pointerEvents={pointerEvents}
      tint={tokens.tint}
      intensity={tokens.intensity}
      blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined}
      blurTarget={Platform.OS === 'android' ? (androidTarget ?? undefined) : undefined}
      style={[styles.clip, border, style]}
    >
      {/* Молочный слой поверх размытия — стекло E светлее и плотнее «голого» блюра. */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: tokens.overlay }]}
      />
      {children}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
