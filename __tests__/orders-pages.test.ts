import type { InfiniteData } from '@tanstack/react-query';

import {
  flattenOrderPages,
  nextOrdersPage,
  type Order,
  type OrderPage,
} from '@/features/orders/useOrders';

const order = (id: number) => ({ draft_id: id }) as Order;
const page = (n: number, ids: number[], pages = 3, total = 250): OrderPage => ({
  items: ids.map(order),
  page: n,
  pages,
  size: 100,
  total,
});

test('следующая страница есть, пока не дошли до последней', () => {
  expect(nextOrdersPage(page(1, [1]))).toBe(2);
  expect(nextOrdersPage(page(3, [1]))).toBeUndefined();
  expect(nextOrdersPage(page(1, [], 0, 0))).toBeUndefined();
});

test('страницы склеиваются по порядку, повторы между страницами отбрасываются', () => {
  // Пока листали, появился новый заказ: последний заказ 1-й страницы сдвинулся на 2-ю.
  const data: InfiniteData<OrderPage, number> = {
    pages: [page(1, [10, 9, 8]), page(2, [8, 7, 6])],
    pageParams: [1, 2],
  };
  const list = flattenOrderPages(data);
  expect(list.items.map((o) => o.draft_id)).toEqual([10, 9, 8, 7, 6]);
  expect(list.total).toBe(250);
});
