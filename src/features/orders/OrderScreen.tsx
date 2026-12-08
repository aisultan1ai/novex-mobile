import * as Clipboard from 'expo-clipboard';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  CalendarClock,
  FileText,
  RotateCcw,
  Share2,
  Star,
  XCircle,
  type LucideIcon,
} from 'lucide-react-native';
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

import { config } from '@/config';
import { PICKUP_SLOTS, isoDay, pickupDays } from '@/features/checkout/checkoutForm';
import { useDraft } from '@/features/checkout/useCheckout';
import { tariffTitle } from '@/features/quote/components/TariffCard';
import { useQuoteDraft } from '@/features/quote/quoteDraft';
import { MAP_HEIGHT, TrackingMap } from '@/features/tracking/components/TrackingMap';
import { TrackingHeader } from '@/features/tracking/TrackingScreen';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { describeStatus, isKnownStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  Button,
  Chip,
  ListGroup,
  ListRow,
  RequestError,
  RouteCodes,
  Screen,
  Sheet,
  Skeleton,
  SkeletonGroup,
  StatTile,
  StateView,
  StatusDot,
  Text,
  TextField,
  Timeline,
  fonts,
  radii,
  screenPadding,
  sizes,
  spacing,
  useColors,
  type TimelineItem,
} from '@/ui';

import {
  CANCEL_REASONS,
  canReschedule,
  canReview,
  cancelMode,
  hasLabel,
  isPreparing,
  needsPayment,
  repeatQuoteForm,
  type CancelReason,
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

const COLLAPSE_AT = 380;
const SHEET_OVERLAP = 28;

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
        overlay={<TrackingHeader collapsed={false} title="" onBack={back} />}
      >
        {!order.isError ? (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={MAP_HEIGHT} radius={0} />
            <View style={styles.skeletonSheet}>
              <Skeleton height={120} radius={radii.card} />
              <Skeleton height={72} radius={radii.tile} />
            </View>
          </SkeletonGroup>
        ) : (
          <View style={styles.state}>
            <StateView kind="error" error={order.error} onRetry={() => void order.refetch()} />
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

const stamp = (iso: string, locale: 'ru' | 'kk') =>
  `${formatDate(iso, locale)}, ${formatTime(iso)}`;

const addDays = (iso: string, days: number) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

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
  const expected = deliveredAt
    ? formatDate(deliveredAt, locale)
    : group === 'inTransit' || group === 'handover' || group === 'problem'
      ? t('tracking.until', {
          date: formatDate(addDays(order.created_at, order.eta_days_max_snapshot), locale),
        })
      : '—';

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
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <TrackingMap
          mode={order.status === 'out_for_delivery' ? 'city' : 'intercity'}
          fromLabel={cityLabel(order.from_city_snapshot, locale)}
          toLabel={cityLabel(order.to_city_snapshot, locale)}
          badge={order.status === 'out_for_delivery' ? t('tracking.courierOnTheWay') : undefined}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.background, paddingBottom: safe.bottom + spacing.xl },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.lineStrong }]} />

          <View style={styles.statusRow}>
            <StatusDot status={order.status} label={title} />
          </View>

          <View style={[styles.card, { borderColor: colors.line }]}>
            <RouteCodes
              from={order.from_city_snapshot}
              to={order.to_city_snapshot}
              size="lg"
              arrow
              showCities
              fromCaption={formatDate(order.created_at, locale)}
            />
            <View style={styles.carrierRow}>
              <Text variant="label" tone="muted" style={styles.flex} numberOfLines={1}>
                {tariffTitle({
                  carrier_name: order.carrier_name_snapshot,
                  tariff_name: order.tariff_name_snapshot,
                } as Parameters<typeof tariffTitle>[0])}
              </Text>
              <Text style={[styles.price, { color: colors.strong }]}>
                {formatMoney(order.price_snapshot)}
              </Text>
            </View>
          </View>

          <View style={styles.tiles}>
            <StatTile
              label={t('tracking.trackNumber')}
              value={
                copied ? t('common.copied') : (order.tracking_number ?? t('order.noTrackNumber'))
              }
              onPress={order.tracking_number ? () => void copy() : undefined}
              accessibilityLabel={
                order.tracking_number
                  ? t('tracking.copyNumber', { number: order.tracking_number })
                  : undefined
              }
            />
            <StatTile
              label={deliveredAt ? t('tracking.delivered') : t('tracking.expectedDelivery')}
              value={expected}
              tone="strong"
            />
          </View>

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

          <Text variant="section" accessibilityRole="header" style={styles.sectionTitle}>
            {t('tracking.history')}
          </Text>
          {!order.tracking_number ? (
            <Text tone="muted">{t('order.historyLater')}</Text>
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

          <View style={styles.block}>
            <ListGroup>
              {actions.map((a) => (
                <ListRow
                  key={a.key}
                  title={a.title}
                  icon={a.icon}
                  destructive={a.destructive}
                  onPress={a.onPress}
                />
              ))}
            </ListGroup>
            <RequestError error={label.error} />
          </View>
        </View>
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
    <View style={[styles.reviewCard, { borderColor: colors.line }]}>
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
              size={30}
              strokeWidth={1.75}
              color={n <= shown ? colors.strong : colors.iconInactive}
              fill={n <= shown ? colors.strong : 'transparent'}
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
          variant="destructive"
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
  state: { flex: 1, paddingHorizontal: screenPadding, justifyContent: 'center' },
  skeletonSheet: { padding: screenPadding, gap: spacing.sm },
  sheet: {
    marginTop: -SHEET_OVERLAP,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingTop: 10,
    paddingHorizontal: screenPadding,
  },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
  statusRow: { marginTop: 18 },
  card: {
    marginTop: spacing.sm,
    padding: 18,
    borderRadius: radii.card,
    borderWidth: 1,
    gap: spacing.sm,
  },
  carrierRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  price: { fontFamily: fonts.displaySemibold, fontSize: 18, fontVariant: ['tabular-nums'] },
  flex: { flex: 1, gap: 2 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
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
  sectionTitle: { marginTop: spacing.lg, marginBottom: 14, fontSize: 17 },
  reviewCard: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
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
