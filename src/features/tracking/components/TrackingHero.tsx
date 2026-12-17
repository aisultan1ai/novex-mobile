import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BrandBackdrop,
  BrandPill,
  RouteProgress,
  Text,
  fonts,
  onDark,
  spacing,
  useColors,
} from '@/ui';

/** Примерная высота шапки — для скелетона, пока данные грузятся. */
export const TRACKING_HERO_HEIGHT = 380;
/** Строка с кнопкой «назад» (TrackingHeader) поверх шапки. */
const HEADER_ROW = 56;
/** Насколько белый лист под шапкой заходит на её скруглённый низ. */
export const HERO_OVERLAP = 36;

export interface TrackingHeroProps {
  /** «Алматы → Астана». */
  title: string;
  /** Статус в стеклянной пилюле справа. */
  status: string;
  /** «CSE-7K2M9 · CDEK». */
  subtitle?: string;
  /**
   * Крупно под маршрутом: «Ожидаемая доставка · 12 декабря», «Срок доставки · 3–10 дн.».
   * null — сказать нечего (отменён, дата неизвестна): блок не показываем.
   */
  eta: { label: string; value: string } | null;
  /** false — посылка никуда не едет (отменён, возврат): шкалу с грузовиком не показываем. */
  showRoute?: boolean;
  /** Этап 1…4: оформлен → у перевозчика → в пути → у получателя. */
  stage: number;
  /** Проблема с доставкой — текущий этап красным. */
  problem?: boolean;
  fromLabel: string;
  toLabel: string;
  /** Подпись текущего этапа под шкалой. */
  stageLabel: string;
}

/**
 * Шапка трекинга (макет F2, версия 2): синий градиент со светящейся линией и скруглённым низом,
 * маршрут и статус-пилюля, срок крупно и живой маршрут — линия дорастает до текущего этапа,
 * грузовик пульсирует, на доставленном — галочка.
 */
export function TrackingHero({
  title,
  status,
  subtitle,
  eta,
  showRoute = true,
  stage,
  problem = false,
  fromLabel,
  toLabel,
  stageLabel,
}: TrackingHeroProps) {
  const colors = useColors();
  const safe = useSafeAreaInsets();
  const current = Math.min(Math.max(stage, 1), 4);

  return (
    <View style={[styles.root, { paddingTop: safe.top + HEADER_ROW }]}>
      {/* Синий над краем при оттягивании вниз — без серой щели над шапкой. */}
      <View style={[styles.overscroll, { backgroundColor: colors.brand }]} />
      <BrandBackdrop arcY={safe.top + 120} style={styles.backdrop} />

      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {/* Статус — своей строкой: рядом с длинным маршрутом он обрезался. */}
      <View style={styles.statusRow}>
        <BrandPill>{status}</BrandPill>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {eta ? (
        <View style={styles.etaBox} accessible accessibilityLabel={`${eta.label}: ${eta.value}`}>
          <Text style={styles.etaLabel}>{eta.label}</Text>
          <Text style={styles.eta} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {eta.value}
          </Text>
        </View>
      ) : null}

      {showRoute ? (
        <View style={styles.route}>
          <RouteProgress
            stage={current}
            problem={problem}
            labels={[fromLabel, stageLabel, toLabel]}
            accessibilityLabel={stageLabel}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg + HERO_OVERLAP,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
  },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  backdrop: { borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: 4,
  },
  title: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.4,
    color: onDark.text,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingHorizontal: 4,
  },
  subtitle: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    color: onDark.textSecondary,
  },
  etaBox: { marginTop: 18, paddingHorizontal: 4 },
  etaLabel: { fontFamily: fonts.bold, fontSize: 13, color: onDark.textSecondary },
  eta: {
    fontFamily: fonts.display,
    fontSize: 52,
    lineHeight: 58,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
    color: onDark.text,
  },
  route: { marginTop: 18 },
});
