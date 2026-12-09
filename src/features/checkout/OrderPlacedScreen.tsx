import * as Clipboard from 'expo-clipboard';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, Copy, Truck } from '@/ui/icons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { PushPrompt } from '@/features/push/PushPrompt';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { haptics } from '@/lib/haptics';
import {
  BrandBackdrop,
  Button,
  Pulse,
  Screen,
  Text,
  confetti,
  fonts,
  onDark,
  spacing,
  useColors,
  useScreenInsets,
} from '@/ui';

import { useDraft } from './useCheckout';

/**
 * «Заказ оформлен» (макет F3): синий экран, конфетти падает один раз, белая галочка «выпрыгивает»
 * с пульсом, ниже — билет заказа (маршрут, перевозчик, трек-номер с копированием).
 * По договору — «сумма войдёт в акт», после чека — «передаём перевозчику».
 */
export function OrderPlacedScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const locale = useLocale();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const params = useLocalSearchParams<{ draftId: string; mode?: string }>();
  const draft = useDraft(Number(params.draftId)).data;
  const number = draft?.tracking_number ?? null;

  useEffect(() => {
    haptics.success();
  }, []);

  return (
    <Screen
      background={colors.brand}
      footer={
        <View style={styles.footer}>
          {number ? (
            <Button
              variant="onBrand"
              size="large"
              title={t('success.track')}
              onPress={() => router.replace({ pathname: '/tracking/[number]', params: { number } })}
            />
          ) : (
            <Button
              variant="onBrand"
              size="large"
              title={t('success.orders')}
              onPress={() => router.replace('/orders')}
            />
          )}
          <Button variant="glass" title={t('notFound.home')} onPress={() => router.replace('/')} />
        </View>
      }
    >
      {focused ? <StatusBar style="light" /> : null}
      <BrandBackdrop arcY={300} style={styles.backdrop} />
      {reduceMotion ? null : <Confetti />}
      <SuccessScroll>
        <Animated.View
          entering={reduceMotion ? undefined : ZoomIn.duration(450).delay(150)}
          style={styles.checkWrap}
        >
          <Pulse size={112} color="rgba(255,255,255,0.45)" />
          <View style={styles.check}>
            <Check color={colors.brand} size={56} strokeWidth={3} />
          </View>
        </Animated.View>

        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(420).delay(350)}
          style={styles.texts}
        >
          <Text style={styles.title} accessibilityRole="header">
            {t('success.title').replace('\n', ' ')}
          </Text>
          <Text style={styles.text}>
            {params.mode === 'contract' ? t('success.contractText') : t('success.text')}
          </Text>
        </Animated.View>

        {draft ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.duration(480).delay(650)}
            style={[styles.ticket, { backgroundColor: colors.card }]}
          >
            <View style={styles.ticketTop}>
              <Text variant="label" tone="muted" numberOfLines={1}>
                {[draft.carrier_name_snapshot, draft.tariff_name_snapshot]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <View style={styles.route}>
                <Text style={styles.city} numberOfLines={1}>
                  {cityLabel(draft.from_city_snapshot, locale)}
                </Text>
                <Truck color={colors.accent} size={24} strokeWidth={2} />
                <Text style={[styles.city, styles.cityRight]} numberOfLines={1}>
                  {cityLabel(draft.to_city_snapshot, locale)}
                </Text>
              </View>
            </View>
            {number ? (
              <>
                <View style={[styles.perforation, { borderColor: colors.line }]} />
                <View style={[styles.notch, styles.notchLeft, { backgroundColor: colors.brand }]} />
                <View
                  style={[styles.notch, styles.notchRight, { backgroundColor: colors.brand }]}
                />
                <TrackNumber number={number} />
              </>
            ) : null}
          </Animated.View>
        ) : null}

        <PushPrompt place="orderPlaced" onBrand />
      </SuccessScroll>
    </Screen>
  );
}

function SuccessScroll({ children }: { children: ReactNode }) {
  const insets = useScreenInsets();
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

function TrackNumber({ number }: { number: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(number);
    haptics.select();
    setCopied(true);
  };
  return (
    <View style={styles.ticketBottom}>
      <View style={styles.flex}>
        <Text variant="label" tone="muted">
          {t('success.trackNumber')}
        </Text>
        <Text style={styles.number} selectable numberOfLines={1}>
          {number}
        </Text>
      </View>
      <Pressable
        onPress={() => void copy()}
        accessibilityRole="button"
        accessibilityLabel={copied ? t('common.copied') : t('common.copy')}
        style={[styles.copy, { backgroundColor: colors.selectedFill }]}
        hitSlop={4}
      >
        {copied ? (
          <Check color={colors.onSelected} size={20} strokeWidth={2.6} />
        ) : (
          <Copy color={colors.onSelected} size={20} strokeWidth={2} />
        )}
      </Pressable>
    </View>
  );
}

const PIECES = 36;
const EASE_FALL = Easing.bezier(0.25, 0.6, 0.4, 1);

/** Детерминированный «случайный» разброс: конфетти одинаковое от запуска к запуску. */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Конфетти: падает один раз за ~3 с, поверх фона и под содержимым; касания проходят сквозь. */
function Confetti() {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        left: rnd(i, 1) * width,
        size: 6 + Math.round(rnd(i, 2) * 6),
        long: rnd(i, 3) > 0.5,
        round: rnd(i, 8) > 0.7,
        drift: (rnd(i, 4) - 0.5) * 160,
        spin: (rnd(i, 5) - 0.5) * 1080,
        delay: rnd(i, 6) * 900,
        duration: 2200 + rnd(i, 7) * 1400,
        color: confetti[i % confetti.length]!,
      })),
    [width],
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Piece key={i} {...p} fall={height + 40} />
      ))}
    </View>
  );
}

function Piece({
  left,
  size,
  long,
  round,
  drift,
  spin,
  delay,
  duration,
  color,
  fall,
}: {
  left: number;
  size: number;
  long: boolean;
  round: boolean;
  drift: number;
  spin: number;
  delay: number;
  duration: number;
  color: string;
  fall: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration, easing: EASE_FALL })));
  }, [t, delay, duration]);
  const style = useAnimatedStyle(() => ({
    opacity: t.get() === 0 ? 0 : 1 - Math.max(0, t.get() - 0.8) * 5,
    transform: [
      { translateY: -20 + t.get() * fall },
      { translateX: t.get() * drift },
      { rotate: `${t.get() * spin}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 0,
          left,
          width: size,
          height: long ? size * 2.2 : size,
          borderRadius: round ? size / 2 : 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  backdrop: { top: -100 },
  content: { gap: spacing.lg, paddingTop: spacing.xl, alignItems: 'stretch' },
  checkWrap: {
    alignSelf: 'center',
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onDark.text,
    boxShadow: '0 18px 40px rgba(0,0,0,0.25)',
  },
  texts: { gap: spacing.xs, paddingHorizontal: spacing.sm },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.8,
    textAlign: 'center',
    color: onDark.text,
  },
  text: {
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    color: onDark.textSecondary,
  },
  ticket: { borderRadius: 28, overflow: 'hidden', boxShadow: '0 24px 50px rgba(0,0,0,0.25)' },
  ticketTop: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16, gap: spacing.sm },
  route: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  city: { flex: 1, fontFamily: fonts.display, fontSize: 24, lineHeight: 30 },
  cityRight: { textAlign: 'right' },
  perforation: { marginHorizontal: 22, borderTopWidth: 2, borderStyle: 'dashed' },
  notch: { position: 'absolute', width: 24, height: 24, borderRadius: 12 },
  notchLeft: { left: -12, bottom: 70 },
  notchRight: { right: -12, bottom: 70 },
  ticketBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
  },
  flex: { flex: 1 },
  number: { fontFamily: fonts.display, fontSize: 18, letterSpacing: 0.3 },
  copy: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 20, gap: spacing.xs, paddingTop: spacing.sm },
});
