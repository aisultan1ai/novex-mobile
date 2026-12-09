import { ArrowUpDown } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { CityPicker } from '@/features/cities/CityPicker';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { haptics } from '@/lib/haptics';
import { GlassSurface, Text, fonts, motion, radii, spacing, useColors } from '@/ui';

export interface RouteCardProps {
  from: string;
  to: string;
  onChangeFrom: (city: string) => void;
  onChangeTo: (city: string) => void;
  onSwap: () => void;
  fromError?: string;
  toError?: string;
}

const ROW = 72;
const GAP = 8;
const SWAP = 48;

/**
 * Маршрут (направление E): две белые карточки «Откуда» и «Куда» с крупным названием города.
 * Стеклянная кнопка между ними меняет города местами, иконка поворачивается на 180° за 250 мс.
 */
export function RouteCard(props: RouteCardProps) {
  const { t } = useTranslation();
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [swapped, setSwapped] = useState(false);
  const angle = useSharedValue(0);

  useEffect(() => {
    const to = swapped ? 180 : 0;
    angle.set(
      reduceMotion
        ? to
        : withTiming(to, { duration: motion.slow, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }),
    );
  }, [swapped, reduceMotion, angle]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));

  return (
    <View>
      <View style={styles.block}>
        <RouteRow
          label={t('quote.from')}
          placeholder={t('quote.fromPlaceholder')}
          city={props.from}
          error={props.fromError}
          onPress={() => setPicking('from')}
        />
        <RouteRow
          label={t('quote.to')}
          placeholder={t('quote.toPlaceholder')}
          city={props.to}
          error={props.toError}
          onPress={() => setPicking('to')}
        />
        <GlassSurface interactive style={styles.swap}>
          <Pressable
            onPress={() => {
              haptics.select();
              setSwapped((s) => !s);
              props.onSwap();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('quote.swap')}
            style={({ pressed }) => [styles.swapHit, pressed && { opacity: 0.7 }]}
          >
            <Animated.View style={iconStyle}>
              <ArrowUpDown color={colors.text} size={20} strokeWidth={2.2} />
            </Animated.View>
          </Pressable>
        </GlassSurface>
      </View>
      {props.fromError || props.toError ? (
        <Text variant="caption" style={[styles.error, { color: colors.danger }]}>
          {props.fromError ?? props.toError}
        </Text>
      ) : null}
      <CityPicker
        visible={picking !== null}
        title={picking === 'to' ? t('quote.to') : t('quote.from')}
        onClose={() => setPicking(null)}
        onSelect={(city) => {
          if (picking === 'from') props.onChangeFrom(city);
          else props.onChangeTo(city);
          setPicking(null);
        }}
      />
    </View>
  );
}

function RouteRow({
  label,
  placeholder,
  city,
  error,
  onPress,
}: {
  label: string;
  placeholder: string;
  city: string;
  error?: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const locale = useLocale();
  const name = city ? cityLabel(city, locale) : '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name || placeholder}`}
      accessibilityHint={error}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.card, borderColor: error ? colors.danger : colors.line },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={styles.texts}>
        <Text style={[styles.label, { color: error ? colors.danger : colors.textMuted }]}>
          {label}
        </Text>
        <Text
          style={[styles.city, { color: name ? colors.text : colors.textSubtle }]}
          numberOfLines={1}
        >
          {name || placeholder}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: GAP },
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: SWAP + 28,
    borderRadius: radii.group,
    borderWidth: StyleSheet.hairlineWidth,
  },
  texts: { flex: 1 },
  label: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  city: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.3 },
  swap: {
    position: 'absolute',
    right: 20,
    top: ROW + GAP / 2 - SWAP / 2,
    width: SWAP,
    height: SWAP,
    borderRadius: SWAP / 2,
  },
  swapHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { marginTop: spacing.xxs },
});
