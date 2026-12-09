import type { BottomTabBarProps } from 'expo-router/tabs';
import type { LucideIcon } from 'lucide-react-native';
import { Search } from '@/ui/icons';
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
import { useColors } from './theme';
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
  /** Круглая стеклянная кнопка поиска справа от капсулы (как вкладка «Поиск» в iOS 26). */
  search?: { label: string; onPress: () => void };
}

const ANDROID = Platform.OS === 'android';
/** Высота строки вкладок iOS и диаметр кнопки поиска. */
const BAR = sizes.navBar;

/**
 * Таб-бар (направление E). iOS — плавающая стеклянная капсула, у активной вкладки — мягкая
 * подложка во всю высоту; справа отдельная круглая кнопка поиска. Android — панель на всю ширину
 * с пилюлей-индикатором под иконкой (M3). Лежит поверх экранов: экраны дают отступ useTabBarInset().
 */
export function TabBar({ state, emitter, navigateToTab, insets, items, search }: TabBarProps) {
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
      <View style={[styles.iosShadow, styles.flex]}>
        <GlassSurface style={styles.iosBar}>
          <View style={[styles.row, styles.iosRow]} accessibilityRole="tablist">
            {tabs}
          </View>
        </GlassSurface>
      </View>
      {search ? <SearchButton {...search} /> : null}
    </View>
  );
}

function SearchButton({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <View style={styles.iosShadow}>
      <GlassSurface interactive style={styles.search}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => {
            haptics.select();
            onPress();
          }}
          style={({ pressed }) => [styles.searchHit, pressed && styles.pressed]}
        >
          <Search color={colors.text} size={24} strokeWidth={2.2} />
        </Pressable>
      </GlassSurface>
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

  // Подложка «вырастает» из центра — на iOS во всю кнопку, на Android пилюлей под иконкой (M3).
  const fill = useAnimatedStyle(() => ({
    opacity: on.get(),
    transform: [{ scaleX: 0.7 + 0.3 * on.get() }],
  }));

  const color = focused ? colors.text : colors.iconInactive;
  const icon = (
    <View style={ANDROID ? styles.indicator : styles.iconBox}>
      {ANDROID ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.androidPill,
            { backgroundColor: colors.selectedFill },
            fill,
          ]}
        />
      ) : null}
      <Icon color={color} size={24} strokeWidth={focused ? 2.2 : 1.9} />
      {item.dot ? (
        <View style={[styles.dot, { backgroundColor: colors.accent, borderColor: colors.card }]} />
      ) : null}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={item.accessibilityLabel ?? item.label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.button}
    >
      {ANDROID ? null : (
        <Animated.View style={[styles.iosFill, { backgroundColor: colors.selectedFill }, fill]} />
      )}
      {icon}
      <Text
        style={[styles.label, { color }, focused && styles.labelActive]}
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
  flex: { flex: 1 },
  iosWrap: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', gap: 10 },
  iosShadow: { borderRadius: BAR / 2, boxShadow: shadows.floating },
  iosBar: { borderRadius: BAR / 2 },
  iosRow: { height: BAR, paddingHorizontal: 5 },
  iosFill: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 0,
    right: 0,
    borderRadius: (BAR - 10) / 2,
  },
  search: { width: BAR, height: BAR, borderRadius: BAR / 2 },
  searchHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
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
    alignSelf: 'stretch',
    minHeight: sizes.hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconBox: { width: 30, height: 26, alignItems: 'center', justifyContent: 'center' },
  indicator: {
    width: 56,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  androidPill: { borderRadius: 15 },
  label: { fontFamily: fonts.semibold, fontSize: 10, lineHeight: 13 },
  labelActive: { fontFamily: fonts.bold },
  dot: {
    position: 'absolute',
    top: 0,
    right: ANDROID ? 14 : 0,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
  },
  pressed: { opacity: 0.7 },
});
