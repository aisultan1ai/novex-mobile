import * as Clipboard from 'expo-clipboard';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, ChevronLeft, Copy, Share2 } from '@/ui/icons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/errors';
import { config } from '@/config';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { shipmentStage } from '@/features/home/useActiveShipment';
import { isKnownStatus } from '@/lib/orderStatus';
import {
  BrandPanel,
  Button,
  GlassIconButton,
  GlassSurface,
  Screen,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  Timeline,
  fonts,
  lightColors,
  motion,
  radii,
  screenPadding,
  sizes,
  spacing,
  useColors,
  useRefreshControl,
  useIsDark,
  type TimelineItem,
} from '@/ui';

import { HERO_OVERLAP, TRACKING_HERO_HEIGHT, TrackingHero } from './components/TrackingHero';
import type { ShipmentLiveState } from './liveState';
import { normalizeTrackingNumber, usePublicTracking } from './usePublicTracking';

/** После этой прокрутки шапка становится светлым стеклом с заголовком (DESIGN-TZ 6.8). */
const COLLAPSE_AT = 300;

/**
 * Трекинг (DESIGN-TZ 6.8) — и для своих заказов, и публичный по ссылке /tracking/{номер} без входа.
 *
 *   ScrollView
 *   ├── TrackingHero — синяя шапка: маршрут, статус, срок крупно, шкала этапов
 *   └── содержимое на сером фоне
 *       ├── StatTile «Трек-номер» (нажатие = копировать) · StatTile «Перевозчик»
 *       ├── «Статус доставки» — Timeline из событий
 *       └── «Поделиться трекингом»
 *   overlay: «назад» — стекло на синей шапке, после 300 pt шапка светлая с «{статус} · {дата}»
 *
 * «Позвонить» не показываем: в публичном трекинге телефона курьера нет.
 */
export function TrackingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ number: string }>();
  const number = normalizeTrackingNumber(params.number ?? '');
  const { query, state, events, isStale } = usePublicTracking(number);
  const refreshControl = useRefreshControl(query.refetch, { onBrand: true });
  const [collapsed, setCollapsed] = useState(false);
  const focused = useIsFocused();
  const locale = useLocale();

  const close = () => (router.canGoBack() ? router.back() : router.replace('/track'));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = e.nativeEvent.contentOffset.y > COLLAPSE_AT;
    if (next !== collapsed) setCollapsed(next);
  };

  const notFound = query.error instanceof ApiError && query.error.status === 404;
  const headerTitle = state
    ? [
        isKnownStatus(state.status)
          ? t(`orderStatus.${state.status}`)
          : t(`statusGroup.${state.group}`),
        state.deliveredAt || state.etaTo
          ? formatDate((state.deliveredAt ?? state.etaTo)!, locale)
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <Screen
      padded={false}
      edges={[]}
      overlay={
        <TrackingHeader
          collapsed={collapsed && !!state}
          onLight={!state}
          title={headerTitle}
          onBack={close}
        />
      }
    >
      {focused ? <StatusBar style={collapsed || !state ? 'auto' : 'light'} /> : null}
      {state ? (
        <ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          contentContainerStyle={styles.scroll}
        >
          <StateHero state={state} />
          <TrackingSheet number={number} state={state} events={events} isStale={isStale} />
        </ScrollView>
      ) : query.isPending ? (
        <SkeletonGroup label={t('common.loading')}>
          <Skeleton height={TRACKING_HERO_HEIGHT} radius={0} />
          <View style={styles.skeletonSheet}>
            <Skeleton height={120} radius={radii.card} />
            <Skeleton height={72} radius={radii.tile} />
            <Skeleton width="60%" height={18} />
          </View>
        </SkeletonGroup>
      ) : (
        <View style={styles.state}>
          {notFound ? (
            <StateView
              kind="empty"
              title={t('tracking.notFound')}
              text={t('tracking.notFoundText')}
            />
          ) : (
            <StateView kind="error" error={query.error} onRetry={() => void query.refetch()} />
          )}
        </View>
      )}
    </Screen>
  );
}

function TrackingSheet({
  number,
  state,
  events,
  isStale,
}: {
  number: string;
  state: ShipmentLiveState;
  events:
    | { status: string; description: string | null; location: string | null; occurred_at: string }[]
    | null;
  isStale: boolean;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const safe = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);

  const items = useMemo<TimelineItem[]>(() => {
    const sorted = [...(events ?? [])].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    return sorted.map((e, i) => ({
      key: `${e.occurred_at}-${i}`,
      title: e.description || (isKnownStatus(e.status) ? t(`orderStatus.${e.status}`) : e.status),
      meta: [e.location ? cityLabel(e.location, locale) : null, stamp(e.occurred_at, locale)]
        .filter(Boolean)
        .join(' · '),
      current: i === 0,
    }));
  }, [events, t, locale]);

  const copy = async () => {
    await Clipboard.setStringAsync(number);
    haptics.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const share = () => {
    const url = config.webUrl ? `${config.webUrl}/tracking/${encodeURIComponent(number)}` : null;
    void Share.share({
      message: url
        ? t('tracking.shareWithLink', { number, url })
        : t('tracking.shareNumber', { number }),
    });
  };

  return (
    <BrandPanel style={[styles.sheet, { paddingBottom: safe.bottom + spacing.lg }]}>
      <View>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {t('tracking.history')}
        </Text>
        {items.length > 0 ? (
          <Timeline items={items} accessibilityLabel={t('tracking.history')} />
        ) : (
          <Text tone="muted">
            {events ? t('tracking.historyEmpty') : t('tracking.historyOffline')}
          </Text>
        )}
      </View>

      {isStale ? (
        <Text variant="caption" tone="muted" style={styles.stale}>
          {t('tracking.updatedAgo', { minutes: minutesSince(state.fetchedAt) })}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Button
          variant="secondary"
          icon={Copy}
          title={copied ? t('common.copied') : t('tracking.trackNumber')}
          accessibilityLabel={t('tracking.copyNumber', { number })}
          onPress={() => void copy()}
          style={styles.flex}
        />
        <Button
          icon={Share2}
          title={t('tracking.shareCta')}
          onPress={share}
          style={styles.shareBtn}
        />
      </View>
    </BrandPanel>
  );
}

/** Синяя шапка трекинга из состояния отправления. */
function StateHero({ state }: { state: ShipmentLiveState }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const stage = shipmentStage(state.phase, state.status);
  const eta = state.deliveredAt
    ? formatDate(state.deliveredAt, locale)
    : state.etaFrom && state.etaTo
      ? range(state.etaFrom, state.etaTo, locale)
      : null;
  const closed = state.phase === 'closed';
  return (
    <TrackingHero
      title={`${cityLabel(state.fromCity, locale)} → ${cityLabel(state.toCity, locale)}`}
      status={
        isKnownStatus(state.status)
          ? t(`orderStatus.${state.status}`)
          : t(`statusGroup.${state.group}`)
      }
      subtitle={[state.trackingNumber, state.carrierName].filter(Boolean).join(' · ')}
      eta={
        eta && !closed
          ? {
              label: state.deliveredAt ? t('tracking.delivered') : t('tracking.expectedDelivery'),
              value: eta,
            }
          : null
      }
      showRoute={!closed}
      stage={stage}
      problem={state.phase === 'problem'}
      fromLabel={cityLabel(state.fromCity, locale)}
      toLabel={cityLabel(state.toCity, locale)}
      stageLabel={t(`home.stage${stage}` as 'home.stage1')}
    />
  );
}

export function TrackingHeader({
  collapsed,
  onLight: lightScreen = false,
  title,
  onBack,
}: {
  collapsed: boolean;
  /** Синей шапки нет (загрузка, ошибка): белая кнопка «назад» на светлом фоне не видна. */
  onLight?: boolean;
  title: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const isDark = useIsDark();
  const safe = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(collapsed ? 1 : 0);

  useEffect(() => {
    const to = collapsed ? 1 : 0;
    progress.set(reduceMotion ? to : withTiming(to, { duration: motion.slow }));
  }, [collapsed, reduceMotion, progress]);

  const barStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const onLight = collapsed || lightScreen;
  const iconColor = onLight ? colors.text : lightColors.onStrong;

  return (
    <View style={[styles.header, { paddingTop: safe.top }]} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, barStyle]} pointerEvents="none">
        <GlassSurface variant={isDark ? 'dark' : 'light'} style={styles.headerGlass} />
      </Animated.View>
      <View style={styles.headerRow} pointerEvents="box-none">
        {onLight ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            style={[styles.round, { backgroundColor: colors.divider }]}
          >
            <ArrowLeft color={iconColor} size={22} strokeWidth={2} />
          </Pressable>
        ) : (
          <GlassIconButton
            icon={ChevronLeft}
            accessibilityLabel={t('common.back')}
            onPress={onBack}
            iconSize={24}
            strokeWidth={2.4}
          />
        )}
        <Text
          style={[styles.headerTitle, { opacity: collapsed ? 1 : 0 }]}
          numberOfLines={1}
          accessibilityElementsHidden={!collapsed}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

const stamp = (iso: string, locale: 'ru' | 'kk') =>
  `${formatDate(iso, locale)}, ${formatTime(iso)}`;

function range(fromIso: string, toIso: string, locale: 'ru' | 'kk') {
  const from = formatDate(fromIso, locale);
  const to = formatDate(toIso, locale);
  return from === to ? to : `${from} – ${to}`;
}

const minutesSince = (iso: string) =>
  Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000));

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  state: { flex: 1, paddingHorizontal: screenPadding, justifyContent: 'center' },
  skeletonSheet: { padding: screenPadding, gap: spacing.sm },
  sheet: { flexGrow: 1, marginTop: -HERO_OVERLAP, padding: 20 },
  sectionTitle: { marginBottom: 14, fontFamily: fonts.display, fontSize: 18 },
  stale: { marginTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xl },
  flex: { flex: 1 },
  shareBtn: { flex: 1.4 },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerGlass: { flex: 1, borderRadius: 0 },
  headerRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xxs,
  },
  round: {
    width: sizes.hitTarget,
    height: sizes.hitTarget,
    borderRadius: sizes.hitTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundInner: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontFamily: fonts.semibold, fontSize: 16 },
});
