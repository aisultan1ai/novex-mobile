import type { LucideIcon } from 'lucide-react-native';
import { Check, Truck } from '@/ui/icons';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useScreenFocused } from './screenFocus';
import { Text } from './Text';
import { useColors } from './theme';
import { brandGradient, fonts, onDark } from './tokens';
import { usePressScale } from './usePressScale';

// «Синий» стиль макетов F: фирменный градиент со светящейся дугой, стеклянные кнопки на нём,
// белый лист со скруглённым верхом и живой маршрут с грузовиком.

const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

export interface BrandBackdropProps {
  /** Высота синей зоны; без неё — на весь родитель. */
  height?: number;
  /** Где проходит светящаяся дуга (от верха), pt. */
  arcY?: number;
  style?: StyleProp<ViewStyle>;
}

/** Фирменный фон: радиальный градиент (светлее справа сверху) и тонкая светящаяся линия. */
export function BrandBackdrop({ height, arcY = 220, style }: BrandBackdropProps) {
  const { width } = useWindowDimensions();
  // Размер — явно и с key: на Android Svg с «100%» не перерисовывается, когда шапка подрастает
  // (загрузился заказ), и белый текст оставался на белом.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const arc = `M-20 ${arcY} C ${width * 0.23} ${arcY - 90}, ${width * 0.56} ${arcY + 40}, ${width + 30} ${arcY - 140}`;
  return (
    <View
      pointerEvents="none"
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (size?.width !== w || size.height !== h) setSize({ width: w, height: h });
      }}
      style={[
        StyleSheet.absoluteFill,
        styles.backdrop,
        height ? { bottom: undefined, height } : null,
        style,
      ]}
    >
      <Svg
        key={size ? `${size.width}x${size.height}` : 'auto'}
        width={size?.width ?? '100%'}
        height={size?.height ?? '100%'}
      >
        <Defs>
          <RadialGradient id="brand" cx="85%" cy="0%" rx="120%" ry="70%" fx="85%" fy="0%">
            <Stop offset="0" stopColor={brandGradient.light} />
            <Stop offset="0.5" stopColor={brandGradient.mid} />
            <Stop offset="1" stopColor={brandGradient.deep} />
          </RadialGradient>
          {/* Слева, где текст, линия невидима и проявляется к правому краю. */}
          <LinearGradient id="arc" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={width} y2="0">
            <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#brand)" />
        {/* Свечение — широкая полупрозрачная линия под тонкой. */}
        <Path d={arc} fill="none" stroke="url(#arc)" strokeOpacity={0.12} strokeWidth={8} />
        <Path d={arc} fill="none" stroke="url(#arc)" strokeOpacity={0.55} strokeWidth={1.5} />
      </Svg>
    </View>
  );
}

export interface GlassIconButtonProps {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress?: () => void;
  /** Точка «есть новое» в углу. */
  badge?: boolean;
  iconSize?: number;
  strokeWidth?: number;
}

/** Круглая полупрозрачная кнопка на синем: «назад», «закрыть», «поделиться», колокольчик. */
export function GlassIconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  badge = false,
  iconSize = 22,
  strokeWidth = 2.2,
}: GlassIconButtonProps) {
  const press = usePressScale();
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        hitSlop={4}
        style={styles.glassButton}
      >
        <Icon color="#FFFFFF" size={iconSize} strokeWidth={strokeWidth} />
        {badge ? <View style={styles.badge} /> : null}
      </Pressable>
    </Animated.View>
  );
}

/** Полупрозрачная пилюля статуса на синем: «В пути», «Доставлен». */
export function BrandPill({ children }: { children: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

export interface BrandPanelProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Белый лист со скруглённым верхом, «выезжает» снизу при открытии экрана. */
export function BrandPanel({ children, style }: BrandPanelProps) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(420).delay(80)}
      style={[styles.panel, { backgroundColor: colors.card }, style]}
    >
      {children}
    </Animated.View>
  );
}

/** Сколько раз пульсирует кольцо после открытия экрана: дольше — только лишний расход батареи. */
const PULSES = 6;

/**
 * Пульсирующее кольцо — «живая» текущая точка на маршруте и в истории доставки.
 * Работает только на открытом экране и затихает через несколько секунд.
 */
export function Pulse({ size, color }: { size: number; color: string }) {
  const reduceMotion = useReducedMotion();
  const focused = useScreenFocused();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || !focused) return;
    t.set(0);
    t.set(
      withRepeat(
        withTiming(1, { duration: 2000, easing: Easing.bezier(0.25, 0.46, 0.45, 0.94) }),
        PULSES,
      ),
    );
    return () => cancelAnimation(t);
  }, [reduceMotion, focused, t]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - t.get()),
    transform: [{ scale: 0.9 + t.get() * 1.4 }],
  }));
  if (reduceMotion) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', width: size, height: size, borderRadius: size / 2 },
        { backgroundColor: color },
        style,
      ]}
    />
  );
}

export interface RouteProgressProps {
  /** Этап 1…4: оформлен → у перевозчика → в пути → у получателя. */
  stage: number;
  /** Подписи под шкалой: откуда, середина (текущий этап или транзит), куда. */
  labels: [string, string, string];
  /** Проблема с доставкой — грузовик красным. */
  problem?: boolean;
  /** На белом фоне — синие линии вместо белых. */
  onLight?: boolean;
  accessibilityLabel?: string;
}

const HEAD = 34;

/**
 * Живой маршрут: заполненная линия «дорастает» до текущего этапа при открытии, в текущей точке —
 * грузовик с пульсом; на последнем этапе — галочка.
 */
export function RouteProgress({
  stage,
  labels,
  problem = false,
  onLight = false,
  accessibilityLabel,
}: RouteProgressProps) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const current = Math.min(Math.max(stage, 1), 4);
  const target = (current - 1) / 3;
  const fill = useSharedValue(reduceMotion ? target : 0);
  const pop = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      fill.set(target);
      pop.set(1);
      return;
    }
    fill.set(withDelay(200, withTiming(target, { duration: 1100, easing: EASE })));
    pop.set(
      withDelay(
        500,
        withSequence(
          withTiming(1.15, { duration: 330, easing: EASE }),
          withTiming(1, { duration: 200 }),
        ),
      ),
    );
  }, [target, reduceMotion, fill, pop]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  const headStyle = useAnimatedStyle(() => ({
    left: `${fill.get() * 100}%`,
    opacity: Math.min(1, pop.get() * 1.5),
    transform: [{ scale: pop.get() }],
  }));

  const fg = onLight ? colors.accent : '#FFFFFF';
  const base = onLight ? colors.line : 'rgba(255,255,255,0.28)';
  const done = current >= 4;
  const headBg = problem ? colors.status.danger : done && onLight ? colors.status.success : fg;
  const headFg = onLight || problem ? '#FFFFFF' : done ? colors.status.success : colors.accent;
  const Icon = done ? Check : Truck;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? labels[1]}
      accessibilityValue={{ min: 1, max: 4, now: current }}
    >
      <View style={styles.track}>
        <View style={[styles.line, { backgroundColor: base }]} />
        <Animated.View style={[styles.fill, { backgroundColor: fg }, fillStyle]} />
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.stop,
              {
                left: `${(i / 3) * 100}%`,
                backgroundColor: i < current ? fg : onLight ? colors.card : brandGradient.mid,
                borderColor: i < current ? fg : base,
              },
            ]}
          />
        ))}
        <Animated.View style={[styles.head, headStyle]}>
          {!done ? (
            <Pulse size={HEAD} color={onLight ? colors.accentGlow : 'rgba(255,255,255,0.5)'} />
          ) : null}
          <View style={[styles.headCircle, { backgroundColor: headBg }]}>
            <Icon color={headFg} size={18} strokeWidth={done ? 3 : 2.2} />
          </View>
        </Animated.View>
      </View>
      <View style={styles.labels} importantForAccessibility="no-hide-descendants">
        {labels.map((l, i) => (
          <Text
            key={i}
            numberOfLines={2}
            style={[
              styles.label,
              { color: onLight ? colors.textMuted : onDark.textSecondary },
              i === 1 && styles.center,
              i === 2 && styles.right,
            ]}
          >
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: brandGradient.deep, overflow: 'hidden' },
  glassButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  badge: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FF6B5A',
    borderWidth: 1.5,
    borderColor: brandGradient.mid,
  },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
    maxWidth: '100%',
  },
  pillText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: '#FFFFFF' },
  panel: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    boxShadow: '0 -12px 40px rgba(16,30,90,0.22)',
  },
  track: { height: HEAD, marginHorizontal: HEAD / 2, justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2 },
  fill: { position: 'absolute', left: 0, height: 4, borderRadius: 2 },
  stop: {
    position: 'absolute',
    width: 10,
    height: 10,
    marginLeft: -5,
    borderRadius: 5,
    borderWidth: 2,
  },
  head: {
    position: 'absolute',
    width: HEAD,
    height: HEAD,
    marginLeft: -HEAD / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headCircle: {
    width: HEAD,
    height: HEAD,
    borderRadius: HEAD / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(16,30,90,0.3)',
  },
  labels: { flexDirection: 'row', marginTop: 8, gap: 8 },
  label: { flex: 1, fontFamily: fonts.bold, fontSize: 12 },
  center: { flex: 1.7, textAlign: 'center' },
  right: { textAlign: 'right' },
});
