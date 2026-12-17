import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { LucideIcon } from 'lucide-react-native';
import { CalendarClock, Copy, FileText, RotateCcw, Share2, Star, XCircle } from '@/ui/icons';
import { useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/errors';
import { config } from '@/config';
import { PICKUP_SLOTS, isoDay, pickupDays } from '@/features/checkout/checkoutForm';
import { checkoutKeys, useDraft } from '@/features/checkout/useCheckout';
import { tariffTitle } from '@/features/quote/components/TariffCard';
import { useQuoteDraft } from '@/features/quote/quoteDraft';
import { shipmentStage } from '@/features/home/useActiveShipment';
import {
  HERO_OVERLAP,
  TRACKING_HERO_HEIGHT,
  TrackingHero,
} from '@/features/tracking/components/TrackingHero';
import { phaseOf } from '@/features/tracking/liveState';
import { TrackingHeader } from '@/features/tracking/TrackingScreen';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { describeStatus, isKnownStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  BrandPanel,
  Button,
  Chip,
  RequestError,
  Screen,
  Sheet,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  TextField,
  Timeline,
  fonts,
  radii,
  screenPadding,
  sizes,
  spacing,
  useColors,
  useRefreshControl,
  type TimelineItem,
} from '@/ui';

import {
  CANCEL_REASONS,
  canReschedule,
  canReview,
  cancelMode,
  hasLabel,
  isClosed,
  isPreparing,
  needsPayment,
  orderEta,
  repeatQuoteForm,
  type CancelReason,
  type OrderEta,
} from './orderActions';
import {
  useCancelOrder,
  useCreateReview,
  useOrderTracking,
  useReschedulePickup,
  useReview,
  useShareLabel,
} from './useOrderDetail';
import type { Order } from './useOrders';

const COLLAPSE_AT = 300;

/**
 * Экран заказа (ТЗ 6.4.7): схема маршрута, статус, трек-номер с копированием, плановая дата,
 * таймлайн событий, забор курьером («Перенести», CSE), заявка на отмену, отзыв после доставки и
 * действия: накладная PDF, поделиться, повторить, отменить.
 */
export function OrderScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id);
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const order = useDraft(id);

  if (!signedIn) return <Redirect href="/sign-in" />;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/orders'));

  // Сохранённый заказ показываем и без сети; ошибка — только когда показать нечего.
  if (!order.data) {
    return (
      <Screen
        padded={false}
        edges={[]}
        overlay={<TrackingHeader collapsed={false} onLight title="" onBack={back} />}
      >
        {!order.isError ? (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={TRACKING_HERO_HEIGHT} radius={0} />
            <View style={styles.skeletonSheet}>
              <Skeleton height={120} radius={radii.card} />
              <Skeleton height={72} radius={radii.tile} />
            </View>
          </SkeletonGroup>
        ) : (
          <View style={styles.state}>
            {order.error instanceof ApiError && order.error.status === 404 ? (
              <StateView kind="empty" title={t('order.notFound')} text={t('order.notFoundText')} />
            ) : (
              <StateView kind="error" error={order.error} onRetry={() => void order.refetch()} />
            )}
          </View>
        )}
      </Screen>
    );
  }

  // Черновик ещё оформляется — его место в оформлении.
  if (isPreparing(order.data.status)) {
    return <Redirect href={{ pathname: '/checkout/[draftId]', params: { draftId: String(id) } }} />;
  }

  return <OrderView order={order.data} onBack={back} />;
}

export const statusTitle = (status: string, t: TFunction) =>
  isKnownStatus(status)
    ? t(`orderStatus.${status}`)
    : t(`statusGroup.${describeStatus(status).group}`);

const etaLabel = (eta: NonNullable<OrderEta>, t: TFunction) =>
  ({
    delivered: t('tracking.delivered'),
    expected: t('tracking.expectedDelivery'),
    overdue: t('tracking.plannedDate'),
    term: t('tracking.deliveryTerm'),
  })[eta.kind];

const etaValue = (eta: NonNullable<OrderEta>, t: TFunction, locale: 'ru' | 'kk') => {
  if (eta.kind !== 'term') return formatDate(eta.date, locale);
  return eta.min === eta.max
    ? t('tariffs.days', { n: eta.max })
    : t('tariffs.daysRange', { min: eta.min, max: eta.max });
};

const stamp = (iso: string, locale: 'ru' | 'kk') =>
  `${formatDate(iso, locale)}, ${formatTime(iso)}`;

function OrderView({ order, onBack }: { order: Order; onBack: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const locale = useLocale();
  const safe = useSafeAreaInsets();
  const [collapsed, setCollapsed] = useState(false);
  // Светлые значки — только пока экран сверху: иначе они остаются на белой «Оплате».
  const focused = useIsFocused();
  const [sheet, setSheet] = useState<'cancel' | 'reschedule' | null>(null);
  const [copied, setCopied] = useState(false);

  const tracking = useOrderTracking(order.draft_id, !!order.tracking_number);
  const queryClient = useQueryClient();
  // Заказ и его история лежат под общим корнем 'orders'.
  const refreshControl = useRefreshControl(
    () =>
      Promise.all([
        queryClient.refetchQueries({ queryKey: checkoutKeys.draft(order.draft_id) }),
        order.tracking_number ? tracking.refetch() : null,
      ]),
    { onBrand: true },
  );
  const label = useShareLabel(order.draft_id);
  const prefill = useQuoteDraft((s) => s.prefill);

  const { group } = describeStatus(order.status);
  const title = statusTitle(order.status, t);
  const mode = cancelMode(order);
  const events = tracking.data?.events;

  const deliveredAt = useMemo(
    () => events?.find((e) => e.status === 'delivered')?.occurred_at ?? null,
    [events],
  );
  const eta = orderEta(order, deliveredAt);
  const closed = isClosed(order.status);
  // Заказ закрыт без трек-номера — «появится после передачи» про него уже неправда.
  const awaitsNumber = !order.tracking_number && !closed && group !== 'delivered';
  // Перевозчик посылку уже принял, а номер ещё не прислал.
  const numberPending = group === 'inTransit' || group === 'problem';
  const noNumberText = numberPending ? t('order.numberPending') : t('order.noTrackNumber');
  const stage = shipmentStage(phaseOf(order.status), order.status);

  const items = useMemo<TimelineItem[]>(() => {
    const sorted = [...(events ?? [])].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    return sorted.map((e, i) => ({
      key: `${e.id}`,
      title: e.description || statusTitle(e.status, t),
      meta: [e.location ? cityLabel(e.location, locale) : null, stamp(e.occurred_at, locale)]
        .filter(Boolean)
        .join(' · '),
      current: i === 0,
    }));
  }, [events, t, locale]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = e.nativeEvent.contentOffset.y > COLLAPSE_AT;
    if (next !== collapsed) setCollapsed(next);
  };

  const copy = async () => {
    if (!order.tracking_number) return;
    await Clipboard.setStringAsync(order.tracking_number);
    haptics.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const share = () => {
    const number = order.tracking_number!;
    const url = config.webUrl ? `${config.webUrl}/tracking/${encodeURIComponent(number)}` : null;
    void Share.share({
      message: url
        ? t('tracking.shareWithLink', { number, url })
        : t('tracking.shareNumber', { number }),
    });
  };

  const repeat = () => {
    haptics.select();
    prefill(repeatQuoteForm(order));
    router.navigate('/');
  };

  const actions: {
    key: string;
    title: string;
    icon: LucideIcon;
    onPress: () => void;
    destructive?: boolean;
  }[] = [];
  if (hasLabel(order)) {
    actions.push({
      key: 'label',
      title: label.isPending ? t('order.labelLoading') : t('order.label'),
      icon: FileText,
      onPress: () => {
        if (!label.isPending) label.mutate();
      },
    });
  }
  if (order.tracking_number) {
    actions.push({ key: 'share', title: t('tracking.shareCta'), icon: Share2, onPress: share });
  }
  actions.push({ key: 'repeat', title: t('order.repeat'), icon: RotateCcw, onPress: repeat });
  if (mode) {
    actions.push({
      key: 'cancel',
      title: t('order.cancel'),
      icon: XCircle,
      destructive: true,
      onPress: () => setSheet('cancel'),
    });
  }

  return (
    <Screen
      padded={false}
      edges={[]}
      overlay={<TrackingHeader collapsed={collapsed} title={title} onBack={onBack} />}
    >
      {focused ? <StatusBar style={collapsed ? 'auto' : 'light'} /> : null}
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        // Короткий заказ (отменён) — белый лист всё равно до низа экрана.
        contentContainerStyle={styles.scroll}
      >
        <TrackingHero
          title={`${cityLabel(order.from_city_snapshot, locale)} → ${cityLabel(order.to_city_snapshot, locale)}`}
          status={title}
          subtitle={[order.tracking_number, order.carrier_name_snapshot]
            .filter(Boolean)
            .join(' · ')}
          eta={eta && { label: etaLabel(eta, t), value: etaValue(eta, t, locale) }}
          showRoute={!closed}
          stage={stage}
          problem={group === 'problem'}
          fromLabel={cityLabel(order.from_city_snapshot, locale)}
          toLabel={cityLabel(order.to_city_snapshot, locale)}
          stageLabel={t(`home.stage${stage}` as 'home.stage1')}
        />
        <BrandPanel style={[styles.sheet, { paddingBottom: safe.bottom + spacing.xl }]}>
          <View style={styles.summaryRow}>
            <Text variant="label" tone="muted" style={styles.flex} numberOfLines={1}>
              {tariffTitle({
                carrier_name: order.carrier_name_snapshot,
                tariff_name: order.tariff_name_snapshot,
              } as Parameters<typeof tariffTitle>[0])}
            </Text>
            <Text style={styles.price}>{formatMoney(order.price_snapshot)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text tone="muted" style={styles.flex}>
              {t('order.created')}
            </Text>
            <Text style={styles.value}>{formatDate(order.created_at, locale)}</Text>
          </View>
          {order.tracking_number || awaitsNumber ? (
            <Pressable
              disabled={!order.tracking_number}
              onPress={() => void copy()}
              accessibilityRole="button"
              accessibilityLabel={
                order.tracking_number
                  ? t('tracking.copyNumber', { number: order.tracking_number })
                  : noNumberText
              }
              style={({ pressed }) => [
                styles.trackRow,
                { backgroundColor: colors.background },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.flex}>
                <Text variant="label" tone="muted">
                  {t('tracking.trackNumber')}
                </Text>
                <Text style={styles.trackValue} numberOfLines={order.tracking_number ? 1 : 2}>
                  {copied ? t('common.copied') : (order.tracking_number ?? noNumberText)}
                </Text>
              </View>
              {order.tracking_number ? (
                <Copy color={colors.accent} size={20} strokeWidth={2.2} />
              ) : null}
            </Pressable>
          ) : null}

          {needsPayment(order) ? (
            <Button
              title={group === 'paymentReview' ? t('order.paymentStatus') : t('order.pay')}
              onPress={() =>
                router.push({
                  pathname: '/payment/[draftId]',
                  params: { draftId: String(order.draft_id) },
                })
              }
              style={styles.block}
            />
          ) : null}

          {order.pickup_requested ? (
            <PickupBlock order={order} onReschedule={() => setSheet('reschedule')} />
          ) : null}

          {order.cancellation_request ? (
            <CancellationBlock request={order.cancellation_request} />
          ) : null}

          {order.tracking_number || awaitsNumber ? (
            <Text variant="section" accessibilityRole="header" style={styles.sectionTitle}>
              {t('tracking.history')}
            </Text>
          ) : null}
          {!order.tracking_number ? (
            awaitsNumber ? (
              <Text tone="muted">
                {numberPending ? t('order.historyPending') : t('order.historyLater')}
              </Text>
            ) : null
          ) : tracking.isPending ? (
            <SkeletonGroup label={t('common.loading')}>
              <Skeleton height={48} />
              <Skeleton height={48} />
            </SkeletonGroup>
          ) : tracking.isError && !tracking.data ? (
            <StateView
              kind="error"
              error={tracking.error}
              onRetry={() => void tracking.refetch()}
            />
          ) : items.length > 0 ? (
            <Timeline items={items} accessibilityLabel={t('tracking.history')} />
          ) : (
            <Text tone="muted">{t('tracking.historyEmpty')}</Text>
          )}

          {canReview(order) ? <ReviewBlock orderId={order.draft_id} /> : null}

          <View style={styles.actionTiles}>
            {actions
              .filter((a) => !a.destructive)
              .map((a) => (
                <ActionTile key={a.key} title={a.title} icon={a.icon} onPress={a.onPress} />
              ))}
          </View>
          <RequestError error={label.error} />
          {actions
            .filter((a) => a.destructive)
            .map((a) => (
              <Pressable
                key={a.key}
                onPress={a.onPress}
                accessibilityRole="button"
                hitSlop={8}
                style={({ pressed }) => [styles.cancelLink, pressed && styles.pressed]}
              >
                <Text style={[styles.cancelText, { color: colors.danger }]}>{a.title}</Text>
              </Pressable>
            ))}
        </BrandPanel>
      </ScrollView>

      {mode ? (
        <CancelSheet
          order={order}
          mode={mode}
          visible={sheet === 'cancel'}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {canReschedule(order) ? (
        <RescheduleSheet
          order={order}
          visible={sheet === 'reschedule'}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </Screen>
  );
}

/** Плитка быстрого действия под заказом: «Накладная», «Поделиться», «Повторить». */
function ActionTile({
  title,
  icon: Icon,
  onPress,
}: {
  title: string;
  icon: LucideIcon;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        haptics.select();
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.actionTile,
        { backgroundColor: colors.selectedFill },
        pressed && styles.pressed,
      ]}
    >
      <Icon color={colors.onSelected} size={22} strokeWidth={2} />
      <Text style={[styles.actionTitle, { color: colors.onSelected }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

function PickupBlock({ order, onReschedule }: { order: Order; onReschedule: () => void }) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  const when = order.pickup_date
    ? t('checkout.pickupSummary', {
        date: formatDate(new Date(`${order.pickup_date}T12:00:00`), locale),
        slot: (order.pickup_time_slot ?? '').replace('-', '–'),
      })
    : t('order.pickupNoDate');
  return (
    <View style={[styles.infoCard, { backgroundColor: colors.subtle }]}>
      <CalendarClock color={colors.strong} size={22} strokeWidth={1.75} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">{t('order.pickupTitle')}</Text>
        <Text variant="label" tone="muted">
          {when}
        </Text>
        {order.pickup_error ? (
          <Text variant="label" style={{ color: colors.danger }}>
            {order.pickup_error}
          </Text>
        ) : null}
        {canReschedule(order) ? (
          <Button
            variant="secondary"
            title={t('order.reschedule')}
            onPress={onReschedule}
            style={styles.inlineButton}
          />
        ) : null}
      </View>
    </View>
  );
}

function CancellationBlock({ request }: { request: NonNullable<Order['cancellation_request']> }) {
  const { t } = useTranslation();
  const colors = useColors();
  const pending = request.status === 'pending';
  return (
    <View
      style={[styles.infoCard, { backgroundColor: pending ? colors.accentTint : colors.subtle }]}
      accessibilityLiveRegion="polite"
    >
      <XCircle color={colors.strong} size={22} strokeWidth={1.75} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">
          {pending ? t('order.cancelPendingTitle') : t('order.cancelResolvedTitle')}
        </Text>
        <Text variant="label" tone="muted">
          {pending
            ? t('order.cancelPendingText')
            : t('order.cancelReason', { reason: request.reason })}
        </Text>
        {request.carrier_response ? (
          <Text variant="label">
            {t('order.cancelAnswer', { answer: request.carrier_response })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function ReviewBlock({ orderId }: { orderId: number }) {
  const { t } = useTranslation();
  const colors = useColors();
  const review = useReview(orderId, true);
  const create = useCreateReview(orderId);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  if (review.isPending) return null;
  const saved = review.data;
  const shown = saved ? saved.rating : rating;

  const submit = async () => {
    if (!rating) return;
    try {
      await create.mutateAsync({ rating, comment: comment.trim() || null });
      haptics.success();
    } catch {
      haptics.error();
    }
  };

  return (
    <View style={[styles.reviewCard, { backgroundColor: colors.background }]}>
      <Text variant="section" accessibilityRole="header">
        {saved ? t('order.reviewThanks') : t('order.reviewTitle')}
      </Text>
      <View
        style={styles.stars}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: 0, max: 5, now: shown }}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            disabled={!!saved}
            onPress={() => {
              haptics.select();
              setRating(n);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('order.stars', { n })}
            accessibilityState={{ selected: n <= shown }}
            hitSlop={4}
            style={styles.star}
          >
            <Star
              size={38}
              strokeWidth={1.75}
              color={n <= shown ? colors.status.transit : colors.iconInactive}
              fill={n <= shown ? colors.status.transit : 'transparent'}
            />
          </Pressable>
        ))}
      </View>
      {saved ? (
        saved.comment ? (
          <Text tone="muted">{saved.comment}</Text>
        ) : null
      ) : (
        <>
          <TextField
            label={t('order.reviewComment')}
            value={comment}
            onChangeText={setComment}
            multiline
            maxLength={1000}
          />
          <RequestError error={create.error} />
          <Button
            title={t('order.reviewSend')}
            disabled={!rating}
            loading={create.isPending}
            onPress={() => void submit()}
          />
        </>
      )}
    </View>
  );
}

function CancelSheet({
  order,
  mode,
  visible,
  onClose,
}: {
  order: Order;
  mode: 'immediate' | 'refund';
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const cancel = useCancelOrder(order.draft_id);
  const [reason, setReason] = useState<CancelReason | null>(null);
  const [other, setOther] = useState('');
  const others = order.group_pickup_order_ids.filter((id) => id !== order.draft_id);

  const text = reason === 'other' ? other.trim() : reason ? t(`order.reasons.${reason}`) : '';
  const message = [
    mode === 'immediate' ? t('order.cancelImmediate') : t('order.cancelRefund'),
    others.length > 0 ? t('order.cancelGroup', { count: others.length }) : null,
  ]
    .filter(Boolean)
    .join('\n\n');

  const submit = async () => {
    if (!text) return;
    try {
      await cancel.mutateAsync(text);
      haptics.success();
      onClose();
    } catch {
      haptics.error();
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('order.cancelTitle')}
      message={message}
      closeLabel={t('common.close')}
    >
      <View style={styles.sheetColumn}>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {CANCEL_REASONS.map((r) => (
            <Chip
              key={r}
              label={t(`order.reasons.${r}`)}
              selected={reason === r}
              variant="outline"
              onPress={() => setReason(r)}
            />
          ))}
        </View>
        {reason === 'other' ? (
          <TextField
            label={t('order.reasonOther')}
            value={other}
            onChangeText={setOther}
            maxLength={500}
            multiline
          />
        ) : null}
        <RequestError error={cancel.error} />
        <Button
          variant="danger"
          title={t('order.cancelConfirm')}
          disabled={!text}
          loading={cancel.isPending}
          onPress={() => void submit()}
        />
      </View>
    </Sheet>
  );
}

function RescheduleSheet({
  order,
  visible,
  onClose,
}: {
  order: Order;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const reschedule = useReschedulePickup(order.draft_id);
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState(order.pickup_time_slot ?? '');

  const submit = async () => {
    if (!date || !slot) return;
    try {
      await reschedule.mutateAsync({ pickup_date: date, pickup_time_slot: slot });
      haptics.success();
      onClose();
    } catch {
      haptics.error();
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('order.rescheduleTitle')}
      closeLabel={t('common.close')}
    >
      <View style={styles.sheetColumn}>
        <Text variant="bodyStrong">{t('checkout.pickupDate')}</Text>
        <View style={styles.chips}>
          {pickupDays().map((d) => {
            const value = isoDay(d);
            return (
              <Chip
                key={value}
                label={formatDate(d, locale)}
                selected={date === value}
                variant="outline"
                onPress={() => setDate(value)}
              />
            );
          })}
        </View>
        <Text variant="bodyStrong">{t('checkout.pickupSlot')}</Text>
        <View style={styles.chips}>
          {PICKUP_SLOTS.map((s) => (
            <Chip
              key={s}
              label={s.replace('-', '–')}
              selected={slot === s}
              variant="outline"
              onPress={() => setSlot(s)}
            />
          ))}
        </View>
        <RequestError error={reschedule.error} />
        <Button
          title={t('order.rescheduleConfirm')}
          disabled={!date || !slot}
          loading={reschedule.isPending}
          onPress={() => void submit()}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  state: { flex: 1, paddingHorizontal: screenPadding, justifyContent: 'center' },
  skeletonSheet: { padding: screenPadding, gap: spacing.sm },
  sheet: { flexGrow: 1, marginTop: -HERO_OVERLAP, padding: 20, gap: spacing.xs },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  price: { fontFamily: fonts.display, fontSize: 20, fontVariant: ['tabular-nums'] },
  value: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  flex: { flex: 1, gap: 2 },
  trackRow: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
  },
  trackValue: { fontFamily: fonts.extrabold, fontSize: 15, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  actionTiles: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.lg },
  actionTile: {
    flex: 1,
    height: 76,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  actionTitle: { fontFamily: fonts.bold, fontSize: 13 },
  cancelLink: { alignSelf: 'center', marginTop: spacing.md, paddingVertical: spacing.xs },
  cancelText: { fontFamily: fonts.bold, fontSize: 15 },
  block: { marginTop: spacing.md, gap: spacing.xs },
  infoCard: {
    marginTop: spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.card,
    alignItems: 'flex-start',
  },
  inlineButton: { alignSelf: 'flex-start', marginTop: spacing.xs },
  sectionTitle: {
    marginTop: spacing.lg,
    marginBottom: 14,
    fontFamily: fonts.display,
    fontSize: 18,
  },
  reviewCard: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: 20,
    gap: spacing.sm,
  },
  stars: { flexDirection: 'row', gap: spacing.xxs },
  star: {
    width: sizes.hitTarget,
    height: sizes.hitTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetColumn: { flex: 1, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
