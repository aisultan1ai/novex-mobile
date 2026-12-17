import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { parseApiDate } from '@/lib/format';
import { describeStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';

export type Order = components['schemas']['OrderDraftResponse'];
export type OrderPage = components['schemas']['OrderDraftListResponse'];
export type OrderFilter = 'active' | 'delivered' | 'cancelled';

export const orderKeys = {
  /** Префикс всего, что касается заказов: инвалидация списка, черновиков и трекинга. */
  list: ['orders'] as const,
  /** Страницы списка заказов. */
  pages: ['orders', 'pages'] as const,
};

/** Максимум, который отдаёт сервер за запрос (GET /orders, size ≤ 100). */
export const ORDERS_PAGE_SIZE = 100;

/** Загруженные заказы одним списком, свежие первыми. */
export interface OrderList {
  items: Order[];
  /** Сколько заказов всего у клиента (по данным первой страницы). */
  total: number;
}

/**
 * Страницы → один список. Между загрузками страниц может появиться новый заказ, и тогда
 * последний заказ страницы попадёт и на следующую — такие повторы отбрасываем.
 */
export function flattenOrderPages(data: InfiniteData<OrderPage, number>): OrderList {
  const seen = new Set<number>();
  const items: Order[] = [];
  for (const page of data.pages) {
    for (const order of page.items) {
      if (seen.has(order.draft_id)) continue;
      seen.add(order.draft_id);
      items.push(order);
    }
  }
  return { items, total: data.pages[0]?.total ?? items.length };
}

export function nextOrdersPage(last: OrderPage): number | undefined {
  return last.page < last.pages ? last.page + 1 : undefined;
}

/**
 * Заказы клиента по страницам, свежие первыми. Первая страница — сразу, следующие — при прокрутке
 * до конца списка (или при поиске, см. OrdersScreen). Потребителям отдаётся плоский `data.items`.
 */
export function useOrders() {
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  return useInfiniteQuery({
    queryKey: orderKeys.pages,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/orders', {
          params: { query: { page: pageParam, size: ORDERS_PAGE_SIZE } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextOrdersPage,
    select: flattenOrderPages,
    enabled: signedIn,
  });
}

/** Куда попадает заказ во вкладках «Активные / Доставлены / Отменены». */
export function orderFilter(order: Pick<Order, 'status'>): OrderFilter {
  const { group } = describeStatus(order.status);
  if (group === 'delivered') return 'delivered';
  if (group === 'cancelled' || order.status === 'returned') return 'cancelled';
  return 'active';
}

/** Поиск по трек-номеру, получателю и городам; регистр не важен. */
export function matchesSearch(order: Order, query: string): boolean {
  const q = query.trim().toLocaleLowerCase('ru');
  if (!q) return true;
  return [
    order.tracking_number,
    order.recipient?.full_name,
    order.from_city_snapshot,
    order.to_city_snapshot,
    String(order.draft_id),
  ].some((v) => v?.toLocaleLowerCase('ru').includes(q));
}

/** Доставленные/отменённые — по месяцам, свежие первыми. */
export function groupByMonth(orders: Order[]): { key: string; date: string; items: Order[] }[] {
  const groups = new Map<string, { key: string; date: string; items: Order[] }>();
  for (const order of [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const d = parseApiDate(order.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!groups.has(key)) groups.set(key, { key, date: order.created_at, items: [] });
    groups.get(key)!.items.push(order);
  }
  return [...groups.values()];
}
