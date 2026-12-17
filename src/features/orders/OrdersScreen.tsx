import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Package, Search, UserRound } from '@/ui/icons';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney, monthIn } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { describeStatus, isKnownStatus } from '@/lib/orderStatus';
import { useIsOnline } from '@/lib/queryPersist';
import { useSessionStore } from '@/store/session';
import {
  BrandBackdrop,
  Button,
  GlassIconButton,
  Pulse,
  Segmented,
  OfflineNote,
  Screen,
  SearchField,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  TicketCard,
  fonts,
  glass,
  onDark,
  radii,
  screenPadding,
  spacing,
  useCollapsingTitle,
  useColors,
  useRefreshControl,
  useScreenInsets,
} from '@/ui';

import { isPreparing, orderHref } from './orderActions';
import { TicketExpand, type Rect } from './TicketExpand';
import {
  groupByMonth,
  matchesSearch,
  orderFilter,
  useOrders,
  type Order,
  type OrderFilter,
} from './useOrders';

const FILTERS: OrderFilter[] = ['active', 'delivered', 'cancelled'];

/** Строка виртуализированного списка: билеты, заголовки месяцев и строки истории — плоским массивом. */
export type OrderListItem =
  | { type: 'ticket'; key: string; order: Order; first: boolean }
  | { type: 'month'; key: string; date: string; filter: OrderFilter }
  | { type: 'row'; key: string; order: Order; first: boolean }
  | { type: 'notFound'; key: 'notFound' };

type MonthGroup = ReturnType<typeof groupByMonth>[number];

function monthItems(groups: MonthGroup[], filter: OrderFilter, prefix: string): OrderListItem[] {
  return groups.flatMap((g): OrderListItem[] => [
    { type: 'month', key: `${prefix}-${g.key}`, date: g.date, filter },
    ...g.items.map((order, i): OrderListItem => ({
      type: 'row',
      key: `${prefix}-${order.draft_id}`,
      order,
      first: i === 0,
    })),
  ]);
}

/**
 * Что показать под фильтрами. Активные — билетами, история — по месяцам; под активными без поиска —
 * последний месяц доставленных.
 */
export function buildOrderListItems(
  visible: Order[],
  filter: OrderFilter,
  query: string,
  recentDelivered: MonthGroup | undefined,
): OrderListItem[] {
  if (visible.length === 0) return [{ type: 'notFound', key: 'notFound' }];
  const items: OrderListItem[] =
    filter === 'active'
      ? visible.map((order, i) => ({
          type: 'ticket',
          key: `ticket-${order.draft_id}`,
          order,
          first: i === 0,
        }))
      : monthItems(groupByMonth(visible), filter, filter);
  if (filter === 'active' && !query && recentDelivered) {
    items.push(...monthItems([recentDelivered], 'delivered', 'recent'));
  }
  return items;
}

/**
 * Заказы (DESIGN-TZ 6.10).
 *   largeTitle «Заказы» (при прокрутке — стеклянная шапка) · поиск · чипы «Активные · N / Доставлены / Отменены»
 *   активные — TicketCard; доставленные и отменённые — строки по месяцам
 *   нажатие на билет — раскрытие в трекинг; пусто — OpenBox и «Рассчитать доставку»; гость — «Войти»
 */
export function OrdersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const orders = useOrders();
  const online = useIsOnline();
  const refreshControl = useRefreshControl(orders.refetch, { onBrand: true });
  const safe = useSafeAreaInsets();
  const header = useCollapsingTitle(t('tabs.orders'), 90, safe.top);
  const focused = useIsFocused();
  const [filter, setFilter] = useState<OrderFilter>('active');
  const [query, setQuery] = useState('');
  const [expand, setExpand] = useState<{ rect: Rect; order: Order } | null>(null);

  const all = useMemo(() => orders.data?.items ?? [], [orders.data]);
  const counts = useMemo(() => {
    const c: Record<OrderFilter, number> = { active: 0, delivered: 0, cancelled: 0 };
    for (const o of all) c[orderFilter(o)] += 1;
    return c;
  }, [all]);
  const visible = useMemo(
    () => all.filter((o) => orderFilter(o) === filter && matchesSearch(o, query)),
    [all, filter, query],
  );
  const recentDelivered = useMemo(
    () => groupByMonth(all.filter((o) => orderFilter(o) === 'delivered'))[0],
    [all],
  );

  // Черновик — в оформление, остальное — на экран заказа (накладная, отмена, отзыв…).
  const openOrder = useCallback((order: Order) => router.push(orderHref(order)), [router]);

  const colors = useColors();
  const onTicket = useCallback(
    (order: Order, e: GestureResponderEvent) => {
      haptics.select();
      const target = e.currentTarget as unknown as ComponentRef<typeof View> | null;
      // «Билет → схема» — только для экрана заказа: у него сверху та же схема маршрута.
      if (reduceMotion || isPreparing(order.status) || !target?.measureInWindow) {
        openOrder(order);
        return;
      }
      target.measureInWindow((x, y, width, height) =>
        setExpand({ rect: { x, y, width, height }, order }),
      );
    },
    [reduceMotion, openOrder],
  );

  const finishExpand = useCallback(() => {
    if (!expand) return;
    openOrder(expand.order);
    setTimeout(() => setExpand(null), 120);
  }, [expand, openOrder]);

  // Следующие страницы: при прокрутке до конца списка; при поиске — сами, пока не найдём
  // или не кончатся заказы (искать можно только среди загруженных).
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = orders;
  const searching = query.trim().length > 0;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  useEffect(() => {
    if (searching && visible.length === 0 && !orders.isError) loadMore();
  }, [searching, visible.length, orders.isError, loadMore]);
  const searchingOlder = searching && visible.length === 0 && hasNextPage && !orders.isError;

  const ready = signedIn && !orders.isPending && !!orders.data && all.length > 0;
  const items = useMemo(
    () =>
      ready && !searchingOlder ? buildOrderListItems(visible, filter, query, recentDelivered) : [],
    [ready, searchingOlder, visible, filter, query, recentDelivered],
  );
  const footer =
    ready && (isFetchingNextPage || searchingOlder) ? (
      <LoadingMore label={searchingOlder ? t('orders.searchingOlder') : t('common.loading')} />
    ) : null;

  let body: ReactNode;
  let search: ReactNode = null;
  let blank: ReactNode = null;
  if (!signedIn) {
    blank = (
      <EmptyOrders
        title={t('orders.guestTitle')}
        text={t('orders.guestText')}
        primary={{ title: t('auth.signIn'), onPress: () => router.push('/sign-in') }}
        secondary={{ title: t('orders.haveTrackNumber'), onPress: () => router.push('/track') }}
        corner={
          <GlassIconButton
            icon={UserRound}
            accessibilityLabel={t('auth.signIn')}
            onPress={() => router.push('/sign-in')}
          />
        }
      />
    );
  } else if (orders.isPending) {
    body = (
      <SkeletonGroup label={t('common.loading')}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={124} radius={radii.card} />
        ))}
      </SkeletonGroup>
    );
  } else if (orders.isError && !orders.data) {
    body = <StateView kind="error" error={orders.error} onRetry={() => void orders.refetch()} />;
  } else if (all.length === 0) {
    blank = (
      <EmptyOrders
        title={t('orders.emptyTitle')}
        text={t('orders.emptyText')}
        primary={{ title: t('orders.calculate'), onPress: () => router.push('/') }}
        secondary={{ title: t('orders.haveTrackNumber'), onPress: () => router.push('/track') }}
      />
    );
  } else {
    search = (
      <SearchField
        onBrand
        label={t('orders.search')}
        placeholder={t('orders.search')}
        value={query}
        onChangeText={setQuery}
      />
    );
    body = (
      <>
        <Segmented
          items={FILTERS.map((f) => ({
            value: f,
            label:
              f === 'active' && counts.active > 0
                ? `${t('orders.filters.active')} · ${counts.active}`
                : t(`orders.filters.${f}`),
          }))}
          value={filter}
          onChange={(f) => {
            haptics.select();
            setFilter(f);
          }}
        />
      </>
    );
  }

  const renderItem = useCallback<ListRenderItem<OrderListItem>>(
    ({ item }) => {
      switch (item.type) {
        case 'ticket':
          return (
            <View style={item.first ? styles.firstTicket : styles.ticket}>
              <OrderTicket order={item.order} onPress={(e) => onTicket(item.order, e)} />
            </View>
          );
        case 'month':
          return <MonthHeading date={item.date} filter={item.filter} />;
        case 'row':
          return <OrderRow order={item.order} first={item.first} onPress={openOrder} />;
        case 'notFound':
          return (
            <View style={styles.notFound}>
              <StateView kind="empty" title={t('orders.nothingFound')} />
              {/* Не нашли среди своих — возможно, это чужой трек-номер: отследим без входа. */}
              {query.trim().length >= 4 ? (
                <Button
                  variant="secondary"
                  title={t('orders.trackNumber', { number: query.trim().toUpperCase() })}
                  onPress={() =>
                    router.push({
                      pathname: '/tracking/[number]',
                      params: { number: query.trim() },
                    })
                  }
                />
              ) : null}
            </View>
          );
      }
    },
    [onTicket, openOrder, query, router, t],
  );

  if (blank) {
    return (
      <Screen withTabBar padded={false} edges={[]} background={colors.brand}>
        {focused ? <StatusBar style="light" /> : null}
        {blank}
      </Screen>
    );
  }

  return (
    <Screen withTabBar padded={false} edges={[]} overlay={header.overlay}>
      {focused ? <StatusBar style={header.collapsed ? 'auto' : 'light'} /> : null}
      <OrdersList
        items={items}
        renderItem={renderItem}
        onScroll={header.onScroll}
        refreshControl={signedIn ? refreshControl : undefined}
        onEndReached={loadMore}
        footer={footer}
        header={
          <View style={styles.header}>
            <View style={[styles.brand, { paddingTop: safe.top + spacing.sm }]}>
              <View style={[styles.overscroll, { backgroundColor: colors.brand }]} />
              <BrandBackdrop arcY={130} style={styles.brandBg} />
              <Text style={styles.brandTitle} accessibilityRole="header">
                {t('tabs.orders')}
              </Text>
              {search}
            </View>
            {signedIn && orders.data && (!online || orders.isRefetchError) ? (
              <OfflineNote updatedAt={orders.dataUpdatedAt} offline={!online} />
            ) : null}
            {body}
          </View>
        }
      />
      <TicketExpand from={expand?.rect ?? null} onDone={finishExpand} />
    </Screen>
  );
}

function OrderTicket({
  order,
  onPress,
}: {
  order: Order;
  onPress: (e: GestureResponderEvent) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const from = cityLabel(order.from_city_snapshot, locale);
  const to = cityLabel(order.to_city_snapshot, locale);
  const status = isKnownStatus(order.status)
    ? t(`orderStatus.${order.status}`)
    : t(`statusGroup.${describeStatus(order.status).group}`);
  const date = formatDate(order.created_at, locale);
  const price = formatMoney(order.price_snapshot);
  return (
    <TicketCard
      from={order.from_city_snapshot}
      to={order.to_city_snapshot}
      citiesLabel={`${from} → ${to}`}
      status={order.status}
      statusLabel={status}
      date={date}
      carrierCode={order.carrier_code_snapshot}
      carrierName={order.carrier_name_snapshot}
      price={price}
      onPress={onPress}
      accessibilityLabel={[
        `${from} — ${to}`,
        status,
        date,
        order.carrier_name_snapshot,
        price,
      ].join(', ')}
    />
  );
}

function MonthHeading({ date, filter }: { date: string; filter: OrderFilter }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const raw =
    filter === 'delivered'
      ? t('orders.deliveredIn', { month: monthIn(date, locale) })
      : t('orders.cancelledIn', { month: monthIn(date, locale) });
  // В казахском заголовок начинается с месяца («қазанда жеткізілді») — первая буква заглавная.
  const heading = raw.charAt(0).toLocaleUpperCase(locale) + raw.slice(1);
  return (
    <Text variant="section" accessibilityRole="header" style={styles.month}>
      {heading}
    </Text>
  );
}

function OrderRow({
  order,
  first,
  onPress,
}: {
  order: Order;
  first: boolean;
  onPress: (order: Order) => void;
}) {
  const colors = useColors();
  const locale = useLocale();
  const route = `${cityLabel(order.from_city_snapshot, locale)} → ${cityLabel(order.to_city_snapshot, locale)}`;
  const meta = `${formatDate(order.created_at, locale)} · ${order.carrier_name_snapshot}`;
  const price = formatMoney(order.price_snapshot);
  return (
    <Pressable
      onPress={() => onPress(order)}
      accessibilityRole="button"
      accessibilityLabel={`${route}, ${meta}, ${price}`}
      style={({ pressed }) => [
        styles.row,
        first && styles.firstRow,
        { borderBottomColor: colors.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {route}
        </Text>
        <Text variant="label" tone="muted" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Text style={styles.rowTitle}>{price}</Text>
    </Pressable>
  );
}

/** Гость или ещё нет заказов (макет «Посылки · гость»): весь экран синий, коробка «парит» в волнах. */
function EmptyOrders({
  title,
  text,
  primary,
  secondary,
  corner,
}: {
  title: string;
  text: string;
  primary: { title: string; onPress: () => void };
  secondary: { title: string; onPress: () => void };
  corner?: ReactNode;
}) {
  const { t } = useTranslation();
  const safe = useSafeAreaInsets();
  const insets = useScreenInsets();
  return (
    <View style={styles.empty}>
      <BrandBackdrop arcY={150} />
      <View style={[styles.emptyTop, { paddingTop: safe.top + spacing.sm }]}>
        <Text style={styles.brandTitle} accessibilityRole="header">
          {t('tabs.orders')}
        </Text>
        {corner}
      </View>
      <View style={styles.emptyCenter}>
        <View style={styles.emptyBox}>
          <Pulse size={120} color={onDark.track} />
          <View style={styles.emptyTile}>
            <Package color={onDark.text} size={56} strokeWidth={1.6} />
          </View>
        </View>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptyText}>{text}</Text>
      </View>
      <View style={[styles.emptyActions, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Button variant="onBrand" title={primary.title} onPress={primary.onPress} />
        <Button variant="glass" icon={Search} title={secondary.title} onPress={secondary.onPress} />
      </View>
    </View>
  );
}

/** Индикатор под списком, пока грузится следующая страница. */
function LoadingMore({ label }: { label: string }) {
  const colors = useColors();
  return (
    <View style={styles.loadingMore} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.textMuted} accessibilityLabel={label} />
      <Text variant="label" tone="muted">
        {label}
      </Text>
    </View>
  );
}

/** Отдельный компонент: useScreenInsets читает контекст, который создаёт Screen. */
function OrdersList({
  items,
  renderItem,
  header,
  footer,
  onScroll,
  onEndReached,
  refreshControl,
}: {
  items: OrderListItem[];
  renderItem: ListRenderItem<OrderListItem>;
  header: ReactElement;
  footer: ReactElement | null;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onEndReached: () => void;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const insets = useScreenInsets();
  return (
    <FlashList
      data={items}
      renderItem={renderItem}
      keyExtractor={keyOf}
      getItemType={typeOf}
      // Элемент, а не компонент: поле поиска не пересоздаётся и не теряет фокус при вводе.
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      // Следующая страница — за полэкрана до конца, чтобы прокрутка не упиралась в ожидание.
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      onScroll={onScroll}
      // Свой RefreshControl: у FlashList из коробки нет белого индикатора для синей шапки.
      overrideProps={refreshControl ? { refreshControl } : undefined}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingHorizontal: screenPadding,
        paddingBottom: insets.bottom + spacing.md,
      }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    />
  );
}

const keyOf = (item: OrderListItem) => item.key;
const typeOf = (item: OrderListItem) => item.type;

const styles = StyleSheet.create({
  // Отступы повторяют прежнюю вёрстку: между блоками шапки 14, до первого билета 18, между билетами 12,
  // перед заголовком месяца 30, под ним 4.
  header: { gap: spacing.md - 2 },
  brand: {
    marginHorizontal: -screenPadding,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  brandBg: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  brandTitle: {
    paddingLeft: spacing.xxs,
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    color: onDark.text,
  },
  notFound: { gap: spacing.sm, paddingTop: spacing.md - 2 },
  firstTicket: { paddingTop: spacing.md - 2 + spacing.xxs },
  ticket: { paddingTop: spacing.sm },
  month: { paddingTop: spacing.md - 2 + spacing.md },
  firstRow: { marginTop: spacing.xxs },
  loadingMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.lg,
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
  },
  rowText: { flex: 1, paddingVertical: spacing.xs },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.7 },
  empty: { flex: 1 },
  emptyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: screenPadding - spacing.xxs,
    paddingRight: spacing.md,
  },
  emptyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  emptyBox: {
    width: 120,
    height: 120,
    marginBottom: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTile: {
    width: 120,
    height: 120,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  emptyTitle: {
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: onDark.text,
  },
  emptyText: {
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 22,
    color: onDark.textSecondary,
  },
  emptyActions: { paddingHorizontal: spacing.md, gap: 10 },
});
