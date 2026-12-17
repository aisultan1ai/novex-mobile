import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { LucideIcon } from 'lucide-react-native';
import { CircleAlert, CircleCheck, CreditCard, FileText, Truck } from '@/ui/icons';
import { useCallback, useMemo, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type RefreshControlProps,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { orderHref } from '@/features/orders/orderActions';
import { PushPrompt } from '@/features/push/PushPrompt';
import { useOrders } from '@/features/orders/useOrders';
import { useLocale } from '@/i18n/useLocale';
import { formatDate, formatTime, parseApiDate } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  BrandTabHeader,
  Button,
  Screen,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  fonts,
  onDark,
  screenPadding,
  spacing,
  useCollapsingTitle,
  useColors,
  useRefreshControl,
  useScreenInsets,
  type ColorScheme,
} from '@/ui';

import { useMarkAllRead, useMarkRead, useNotifications } from './useNotifications';

type Notification = components['schemas']['NotificationResponse'];

/** Строка виртуализированного списка: заголовок дня или уведомление. */
export type NotificationListItem =
  { type: 'day'; key: string; title: string } | { type: 'note'; key: string; item: Notification };

/**
 * Иконка и тинт круга по типу уведомления (DESIGN-TZ 6.11). Бэкенд шлёт статусы заказов одним типом
 * order_status без кода статуса, поэтому красный/зелёный — только когда тип говорит об этом явно.
 */
function visual(type: string, colors: ColorScheme): { icon: LucideIcon; tint: string } {
  if (/fail|reject|cancel|problem/i.test(type))
    return { icon: CircleAlert, tint: colors.dangerTint };
  if (/deliver/i.test(type)) return { icon: CircleCheck, tint: colors.successTint };
  if (/pay/i.test(type)) return { icon: CreditCard, tint: colors.accentTint };
  if (/proof|document|batch/i.test(type)) return { icon: FileText, tint: colors.accentTint };
  return { icon: Truck, tint: colors.accentTint };
}

/** Ссылки бэкенда ведут на страницы сайта — переводим в экраны приложения. */
function orderIdFromLink(link: string | null): number | null {
  if (!link) return null;
  const m = link.match(/\/dashboard\/orders\/(\d+)/) ?? link.match(/[?&]draftId=(\d+)/);
  return m ? Number(m[1]) : null;
}

/**
 * Уведомления (DESIGN-TZ 6.11): largeTitle + «Прочитать все», секции «Сегодня / Вчера / дата»,
 * строки — круг 46 с иконкой, заголовок, текст в одну строку, время, cyan-точка непрочитанного.
 */
export function NotificationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useLocale();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const safe = useSafeAreaInsets();
  const focused = useIsFocused();
  const header = useCollapsingTitle(t('tabs.notifications'), 90, safe.top);
  const list = useNotifications();
  const refreshControl = useRefreshControl(list.refetch, { onBrand: true });
  const orders = useOrders().data?.items;
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const ready = signedIn && items.length > 0;
  const rows = useMemo(
    () => (ready ? flattenDays(groupByDay(items, locale, t)) : []),
    [ready, items, locale, t],
  );

  const { mutate: markOneRead } = markRead;
  const open = useCallback(
    (n: Notification) => {
      haptics.select();
      if (!n.is_read) markOneRead(n.id);
      const id = orderIdFromLink(n.link_url ?? null);
      if (id == null) return;
      // Заказа нет в загруженном списке — экран заказа сам отправит черновик в оформление.
      const order = orders?.find((o) => o.draft_id === id);
      router.push(
        order ? orderHref(order) : { pathname: '/order/[id]', params: { id: String(id) } },
      );
    },
    [markOneRead, orders, router],
  );

  const renderItem = useCallback<ListRenderItem<NotificationListItem>>(
    ({ item }) =>
      item.type === 'day' ? (
        <Text variant="label" tone="muted" style={styles.sectionTitle} accessibilityRole="header">
          {item.title}
        </Text>
      ) : (
        <NotificationRow item={item.item} onPress={() => open(item.item)} />
      ),
    [open],
  );

  let body: ReactNode = null;
  if (!signedIn) {
    body = (
      <View style={styles.guest}>
        <StateView
          kind="empty"
          title={t('notifications.guestTitle')}
          text={t('notifications.guestText')}
        />
        <Button title={t('auth.signIn')} onPress={() => router.push('/sign-in')} />
      </View>
    );
  } else if (list.isPending) {
    body = (
      <SkeletonGroup label={t('common.loading')}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={60} />
        ))}
      </SkeletonGroup>
    );
  } else if (list.isError && !list.data) {
    body = <StateView kind="error" error={list.error} onRetry={() => void list.refetch()} />;
  } else if (items.length === 0) {
    body = (
      <StateView
        kind="empty"
        title={t('notifications.emptyTitle')}
        text={t('notifications.emptyText')}
      />
    );
  }

  const unread = list.data?.unread_count ?? 0;

  return (
    <Screen withTabBar padded={false} edges={[]} overlay={header.overlay}>
      {focused ? <StatusBar style={header.collapsed ? 'auto' : 'light'} /> : null}
      <NotificationsList
        rows={rows}
        renderItem={renderItem}
        onScroll={header.onScroll}
        refreshControl={signedIn ? refreshControl : undefined}
        header={
          <View>
            <BrandTabHeader
              title={t('tabs.notifications')}
              right={
                signedIn && unread > 0 ? (
                  <Pressable
                    onPress={() => markAll.mutate()}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.markAll, pressed && styles.pressed]}
                  >
                    <Text style={styles.markAllText}>{t('notifications.markAllRead')}</Text>
                  </Pressable>
                ) : undefined
              }
            >
              <PushPrompt place="notifications" onBrand />
            </BrandTabHeader>
            {body}
          </View>
        }
      />
    </Screen>
  );
}

function NotificationRow({ item, onPress }: { item: Notification; onPress: () => void }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { icon: Icon, tint } = visual(item.type, colors);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        item.title,
        item.body,
        formatTime(item.created_at),
        item.is_read ? null : t('notifications.unread'),
      ]
        .filter(Boolean)
        .join(', ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: tint }]}>
        <Icon color={colors.text} size={21} strokeWidth={1.6} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        {item.body ? (
          <Text variant="label" tone="muted" numberOfLines={1}>
            {item.body}
          </Text>
        ) : null}
      </View>
      <View style={styles.meta}>
        <Text variant="caption" tone="muted">
          {formatTime(item.created_at)}
        </Text>
        <View
          style={[styles.dot, { backgroundColor: item.is_read ? 'transparent' : colors.accent }]}
        />
      </View>
    </Pressable>
  );
}

function groupByDay(
  items: Notification[],
  locale: 'ru' | 'kk',
  t: (key: 'notifications.today' | 'notifications.yesterday') => string,
) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const sections = new Map<string, { key: string; title: string; items: Notification[] }>();
  for (const n of [...items].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const d = parseApiDate(n.created_at);
    const key = dayKey(d);
    const title =
      key === dayKey(today)
        ? t('notifications.today')
        : key === dayKey(yesterday)
          ? t('notifications.yesterday')
          : formatDate(d, locale);
    if (!sections.has(key)) sections.set(key, { key, title, items: [] });
    sections.get(key)!.items.push(n);
  }
  return [...sections.values()];
}

export function flattenDays(
  sections: { key: string; title: string; items: Notification[] }[],
): NotificationListItem[] {
  return sections.flatMap((section): NotificationListItem[] => [
    { type: 'day', key: `day-${section.key}`, title: section.title },
    ...section.items.map((item): NotificationListItem => ({
      type: 'note',
      key: `n-${item.id}`,
      item,
    })),
  ]);
}

/** Отдельный компонент: useScreenInsets читает контекст, который создаёт Screen. */
function NotificationsList({
  rows,
  renderItem,
  header,
  onScroll,
  refreshControl,
}: {
  rows: NotificationListItem[];
  renderItem: ListRenderItem<NotificationListItem>;
  header: ReactElement;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const insets = useScreenInsets();
  return (
    <FlashList
      data={rows}
      renderItem={renderItem}
      keyExtractor={keyOf}
      getItemType={typeOf}
      ListHeaderComponent={header}
      onScroll={onScroll}
      // Свой RefreshControl: у FlashList из коробки нет белого индикатора для синей шапки.
      overrideProps={refreshControl ? { refreshControl } : undefined}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingHorizontal: screenPadding,
        paddingBottom: insets.bottom + spacing.md,
      }}
      showsVerticalScrollIndicator={false}
    />
  );
}

const keyOf = (row: NotificationListItem) => row.key;
const typeOf = (row: NotificationListItem) => row.type;

const styles = StyleSheet.create({
  guest: { gap: spacing.md, paddingTop: spacing.xl },
  markAll: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  markAllText: { fontFamily: fonts.bold, fontSize: 14, color: onDark.text },
  // 22 — прежний отступ секции дня сверху.
  sectionTitle: { fontFamily: fonts.semibold, marginTop: 22, marginBottom: spacing.xxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: spacing.sm },
  pressed: { opacity: 0.7 },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 3 },
  title: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, letterSpacing: -0.15 },
  meta: { alignItems: 'flex-end', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
