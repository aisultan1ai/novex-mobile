import type { BottomTabBarProps } from 'expo-router/tabs';
import type { LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';

import { GlassSurface } from './glass/GlassSurface';
import { TAB_BAR_FLOAT_GAP } from './tabBarInset';
import { Text } from './Text';
import { useColors, useIsDark } from './theme';
import { fonts, motion, shadows, sizes } from './tokens';

export interface TabBarItem {
  icon: LucideIcon;
  /** Подпись под иконкой; она же — для экранного диктора. */
  label: string;
  /** Подпись для диктора, если отличается от видимой («Уведомления, есть новые»). */
  accessibilityLabel?: string;
  /** Точка «новое» (непрочитанные уведомления). */
  dot?: boolean;
}

export interface TabBarProps extends BottomTabBarProps {
  items: Record<string, TabBarItem>;
}

const ANDROID = Platform.OS === 'android';

/**
 * Таб-бар (DESIGN.md): четыре вкладки с подписями, активная — пилюля-индикатор под иконкой.
 * Один компонент на обе платформы; iOS — плавающая стеклянная панель, Android — на всю ширину (M3).
 * Лежит поверх экранов (position: absolute): экраны дают снизу отступ useTabBarInset().
 */
export function TabBar({ state, emitter, navigateToTab, insets, items }: TabBarProps) {
  const tabs = state.routes.map((route, index) => {
    const item = items[route.name];
    if (!item) return null;
    const focused = index === state.index;
    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) {
        haptics.select();
        navigateToTab(route.key);
      }
    };
    const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });
    return (
      <TabButton
        key={route.key}
        item={item}
        focused={focused}
        onPress={onPress}
        onLongPress={onLongPress}
      />
    );
  });

  if (ANDROID) {
    return (
      <View style={[styles.androidWrap, { height: sizes.navBarAndroid + insets.bottom }]}>
        <GlassSurface style={[styles.androidBar, { paddingBottom: insets.bottom }]}>
          <View style={[styles.row, { height: sizes.navBarAndroid }]} accessibilityRole="tablist">
            {tabs}
          </View>
        </GlassSurface>
      </View>
    );
  }

  return (
    <View
      pointerEvents="box-none"
      style={[styles.iosWrap, { bottom: insets.bottom + TAB_BAR_FLOAT_GAP }]}
    >
      <View style={styles.iosShadow}>
        <GlassSurface style={styles.iosBar}>
          <View style={[styles.row, { height: sizes.navBar }]} accessibilityRole="tablist">
            {tabs}
          </View>
        </GlassSurface>
      </View>
    </View>
  );
}

function TabButton({
  item,
  focused,
  onPress,
  onLongPress,
}: {
  item: TabBarItem;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const colors = useColors();
  const isDark = useIsDark();
  const reduceMotion = useReducedMotion();
  const Icon = item.icon;
  const on = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    const to = focused ? 1 : 0;
    on.set(
      reduceMotion
        ? to
        : withTiming(to, { duration: motion.normal, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }),
    );
  }, [focused, reduceMotion, on]);

  // Пилюля «вырастает» из центра — тот же жест, что у M3 navigation bar.
  const pill = useAnimatedStyle(() => ({
    opacity: on.get(),
    transform: [{ scaleX: 0.6 + 0.4 * on.get() }],
  }));

  // Светлая тема: navy-пилюля и белая иконка; тёмная — cyan-тинт и светлая иконка.
  const pillColor = isDark ? colors.accentTintStrong : colors.strong;
  const iconColor = focused ? (isDark ? colors.text : colors.onStrong) : colors.iconInactive;
  const labelColor = focused ? colors.strong : colors.textMuted;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={item.accessibilityLabel ?? item.label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.button}
    >
      <View style={styles.indicator}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.pill, { backgroundColor: pillColor }, pill]}
        />
        <Icon color={iconColor} size={sizes.tabIcon} strokeWidth={focused ? 2 : 1.75} />
        {item.dot ? (
          <View
            style={[styles.dot, { backgroundColor: colors.accent, borderColor: colors.card }]}
          />
        ) : null}
      </View>
      <Text
        style={[styles.label, { color: labelColor }, focused && styles.labelActive]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        importantForAccessibility="no"
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iosWrap: { position: 'absolute', left: 16, right: 16 },
  iosShadow: { borderRadius: 28, boxShadow: shadows.floating },
  iosBar: { borderRadius: 28 },
  androidWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  androidBar: {
    flex: 1,
    borderRadius: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  button: {
    flex: 1,
    minHeight: sizes.hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  indicator: {
    width: 56,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: { borderRadius: 15 },
  label: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14 },
  labelActive: { fontFamily: fonts.semibold },
  dot: {
    position: 'absolute',
    top: 3,
    right: 14,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
  },
});
