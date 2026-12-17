import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@/lib/haptics';
import { useSettingsStore } from '@/store/settings';
import {
  Button,
  Text,
  Wordmark,
  fonts,
  onDark,
  onboarding,
  screenPadding,
  spacing,
  typography,
} from '@/ui';

const SLIDES = [
  { key: 'slide1', image: require('../../../assets/onboarding/slide-1.jpg') },
  { key: 'slide2', image: require('../../../assets/onboarding/slide-2.jpg') },
  { key: 'slide3', image: require('../../../assets/onboarding/slide-3.jpg') },
] as const;

/** Фон студийных фото — экран продолжает его ниже картинки. */
const BACKDROP = onboarding.backdrop;
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
/** Картинка занимает верх экрана, но оставляет место под текст и кнопку на невысоких экранах. */
const TEXT_AND_CTA = 330;

/** Смена слайда: текст выезжает снизу. */
const textIn: EntryExitAnimationFunction = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateY: 24 }] },
    animations: {
      opacity: withTiming(1, { duration: 420, easing: EASE }),
      transform: [{ translateY: withTiming(0, { duration: 420, easing: EASE }) }],
    },
  };
};

/**
 * Онбординг (макет F1, стиль A): студийное фото во всю ширину, плавно уходящее в синий фон,
 * медленно «дышит» (zoom 1 → 1.07). Ниже — заголовок, текст, точки и белая кнопка «Далее / Начать».
 * Сверху «novex.» и «Пропустить». Язык выбирается в профиле — на онбординге переключателя нет.
 */
export function OnboardingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const safe = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const setSeen = useSettingsStore((s) => s.setOnboardingSeen);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;
  const slide = SLIDES[index]!;

  const finish = () => {
    haptics.success();
    setSeen();
    router.replace('/');
  };
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, next));
    if (clamped === index) return;
    haptics.select();
    setIndex(clamped);
  };

  const swipe = usePanGesture({
    activeOffsetX: [-16, 16],
    failOffsetY: [-20, 20],
    onDeactivate: (e) => {
      'worklet';
      if (e.translationX < -48) scheduleOnRN(go, index + 1);
      else if (e.translationX > 48) scheduleOnRN(go, index - 1);
    },
  });

  const imageH = Math.max(260, Math.min(width * 1.12, height - safe.bottom - TEXT_AND_CTA));

  return (
    <View style={[styles.root, { paddingBottom: safe.bottom + spacing.lg }]}>
      <StatusBar style="light" />
      <GestureDetector gesture={swipe}>
        <View style={styles.body}>
          <View
            style={[styles.photo, { height: imageH }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Animated.View
              key={slide.key}
              entering={reduceMotion ? undefined : FadeIn.duration(450)}
              style={StyleSheet.absoluteFill}
            >
              <BreathingImage source={slide.image} still={reduceMotion} />
            </Animated.View>
            {/* Остальные фото уже декодированы: при перелистывании не мелькает пустой фон. */}
            {SLIDES.filter((x) => x.key !== slide.key).map((x) => (
              <Image key={x.key} source={x.image} style={styles.preload} />
            ))}
            {/* Низ фото растворяется в фоне экрана. */}
            <Svg style={StyleSheet.absoluteFill} width="100%" height={imageH} pointerEvents="none">
              <Defs>
                <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0.62" stopColor={BACKDROP} stopOpacity={0} />
                  <Stop offset="0.96" stopColor={BACKDROP} stopOpacity={1} />
                  <Stop offset="1" stopColor={BACKDROP} stopOpacity={1} />
                </LinearGradient>
                <LinearGradient id="top" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={onboarding.shade} stopOpacity={0.45} />
                  <Stop offset="0.25" stopColor={onboarding.shade} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#top)" />
              <Rect width="100%" height="100%" fill="url(#fade)" />
            </Svg>
            {/* Высота дробная, Svg не дотягивает до края на доли пикселя — закрываем стык. */}
            <View style={styles.seam} />
          </View>

          <View style={[styles.topBar, { top: safe.top + spacing.xs }]}>
            <Wordmark size={24} onDark />
            {!last ? (
              <Pressable
                onPress={finish}
                accessibilityRole="button"
                hitSlop={8}
                style={styles.skip}
              >
                <Text style={styles.skipText}>{t('onboarding.skip')}</Text>
              </Pressable>
            ) : null}
          </View>

          <Animated.View
            key={slide.key}
            entering={reduceMotion ? undefined : textIn}
            style={styles.text}
          >
            <Text style={styles.title} accessibilityRole="header">
              {t(`onboarding.${slide.key}.title`)}
            </Text>
            <Text style={styles.subtitle}>{t(`onboarding.${slide.key}.text`)}</Text>
          </Animated.View>
        </View>
      </GestureDetector>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <Dot
              key={s.key}
              active={i === index}
              label={t('onboarding.slide', { n: i + 1 })}
              onPress={() => go(i)}
            />
          ))}
        </View>
        <Button
          variant="onBrand"
          trailingIcon={ChevronRight}
          title={last ? t('onboarding.start') : t('onboarding.next')}
          onPress={() => (last ? finish() : go(index + 1))}
          style={styles.cta}
        />
      </View>
    </View>
  );
}

/** Фото медленно приближается и отдаляется — экран не выглядит статичной картинкой. */
function BreathingImage({ source, still }: { source: number; still: boolean }) {
  const zoom = useSharedValue(1);
  useEffect(() => {
    if (still) return;
    zoom.set(
      withRepeat(
        withTiming(1.07, { duration: 9000, easing: Easing.bezier(0.42, 0, 0.58, 1) }),
        -1,
        true,
      ),
    );
  }, [still, zoom]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: zoom.get() }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {/* Размер — явно: с одним absoluteFill картинка берёт свои 780×780 и обрезается. */}
      <Image source={source} style={styles.image} resizeMode="cover" />
    </Animated.View>
  );
}

/** Точка прогресса: активная вытягивается в пилюлю. */
function Dot({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const reduceMotion = useReducedMotion();
  const w = useSharedValue(active ? 22 : 7);
  useEffect(() => {
    const to = active ? 22 : 7;
    w.set(reduceMotion ? to : withTiming(to, { duration: 300, easing: EASE }));
  }, [active, reduceMotion, w]);
  const style = useAnimatedStyle(() => ({ width: w.get() }));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={{ top: 16, bottom: 16, left: 4, right: 4 }}
    >
      <Animated.View
        style={[
          styles.dot,
          { backgroundColor: active ? onDark.text : 'rgba(255,255,255,0.4)' },
          style,
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BACKDROP },
  body: { flex: 1 },
  photo: { width: '100%', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  seam: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: BACKDROP,
  },
  preload: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  topBar: {
    position: 'absolute',
    left: spacing.lg - 4,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  skip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  skipText: { fontFamily: fonts.bold, fontSize: 14, color: onDark.text },
  text: { paddingHorizontal: spacing.lg, marginTop: -spacing.lg },
  title: {
    ...typography.hero,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.8,
    color: onDark.text,
  },
  subtitle: {
    marginTop: 12,
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 23,
    color: onDark.textSecondary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenPadding + 4,
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 7, borderRadius: 4 },
  cta: { minWidth: 136 },
});
