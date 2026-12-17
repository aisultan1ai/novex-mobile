import type { Href } from 'expo-router';

import { isCse } from '@/features/checkout/checkoutForm';
import { defaultQuoteForm, type QuoteFormValues } from '@/features/quote/quoteForm';
import { parseApiDate } from '@/lib/format';
import { describeStatus } from '@/lib/orderStatus';

import type { Order } from './useOrders';

/** Заказ ещё оформляется (черновик): открываем сразу оформление, а не карточку заказа. */
export const isPreparing = (status: string) => describeStatus(status).group === 'preparing';

/**
 * Куда ведёт нажатие на заказ (список, главная, уведомления): черновик — в оформление,
 * всё остальное — на экран заказа.
 */
export function orderHref(order: { draft_id: number; status: string }): Href {
  return isPreparing(order.status)
    ? { pathname: '/checkout/[draftId]', params: { draftId: String(order.draft_id) } }
    : { pathname: '/order/[id]', params: { id: String(order.draft_id) } };
}

/** Деньги ещё не ушли (или чек не проверен) — отмена сразу; после оплаты — через возврат. */
export type CancelMode = 'immediate' | 'refund';

const CLOSED_GROUPS = ['delivered', 'cancelled', 'return', 'problem'];

/**
 * Можно ли отменить и как (ТЗ 6.4.8). Бэкенд решает окончательно — здесь только чтобы не
 * показывать кнопку там, где отмена заведомо невозможна: доставлен, отменён, возврат, уже в пути
 * у получателя, или заявка уже подана.
 */
export function cancelMode(order: Order): CancelMode | null {
  if (order.cancellation_request && order.cancellation_request.status === 'pending') return null;
  const { group } = describeStatus(order.status);
  if (CLOSED_GROUPS.includes(group)) return null;
  if (order.status === 'out_for_delivery' || order.status === 'arrived') return null;
  return group === 'preparing' || group === 'awaitingPayment' ? 'immediate' : 'refund';
}

/** Перенос забора — только CSE и только пока курьер ещё не забрал посылку. */
export function canReschedule(order: Order): boolean {
  if (!isCse(order.carrier_code_snapshot) || !order.pickup_requested) return false;
  const { group } = describeStatus(order.status);
  return group === 'handover' || order.status === 'sent_to_carrier';
}

/** Накладная есть, когда заказ передан перевозчику (появился трек-номер). */
export function hasLabel(order: Order): boolean {
  if (!order.tracking_number) return false;
  const { group } = describeStatus(order.status);
  return group !== 'cancelled' && group !== 'preparing' && group !== 'awaitingPayment';
}

/** Отменён или возвращается: до получателя посылка не едет. */
export const isClosed = (status: string) => {
  const { group } = describeStatus(status);
  return group === 'cancelled' || group === 'return';
};

/**
 * Что сказать о сроке в шапке заказа:
 *   delivered — доставлен (дата известна); expected — едет, дата впереди; overdue — плановая дата прошла;
 *   term — ещё не передан перевозчику, известен только срок в днях; null — говорить нечего.
 */
export type OrderEta =
  | { kind: 'delivered' | 'expected' | 'overdue'; date: Date }
  | { kind: 'term'; min: number; max: number }
  | null;

export function orderEta(
  order: Pick<Order, 'status' | 'created_at' | 'eta_days_min_snapshot' | 'eta_days_max_snapshot'>,
  deliveredAt: string | null,
  now: Date = new Date(),
): OrderEta {
  if (isClosed(order.status)) return null;
  if (deliveredAt) return { kind: 'delivered', date: parseApiDate(deliveredAt) };
  const { group } = describeStatus(order.status);
  if (group === 'delivered') return null;
  if (group === 'inTransit' || group === 'handover' || group === 'problem') {
    const date = parseApiDate(order.created_at);
    date.setDate(date.getDate() + order.eta_days_max_snapshot);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);
    return { kind: endOfDay < now ? 'overdue' : 'expected', date };
  }
  return { kind: 'term', min: order.eta_days_min_snapshot, max: order.eta_days_max_snapshot };
}

export const canReview = (order: Order) => order.status === 'delivered';

/** Нужна оплата (или идёт проверка чека) — главная кнопка ведёт на экран оплаты. */
export function needsPayment(order: Order): boolean {
  const { group } = describeStatus(order.status);
  return group === 'awaitingPayment' || group === 'paymentReview';
}

const decimal = (v: string | number | null | undefined) =>
  v == null || v === '' ? '' : String(Number(v)).replace('.', ',');

/**
 * «Повторить заказ»: маршрут, тип и параметры первой посылки → форма расчёта на главной.
 * Количество мест — сумма по посылкам заказа.
 */
export function repeatQuoteForm(order: Order): QuoteFormValues {
  const first = order.packages[0];
  const quantity = order.packages.reduce((sum, p) => sum + (p.quantity || 0), 0) || 1;
  return {
    ...defaultQuoteForm,
    fromCity: order.from_city_snapshot,
    toCity: order.to_city_snapshot,
    shipmentType: order.shipment_type_snapshot === 'document' ? 'document' : 'parcel',
    weightKg: decimal(first?.weight_kg) || defaultQuoteForm.weightKg,
    quantity: String(quantity),
    widthCm: decimal(first?.width_cm) || defaultQuoteForm.widthCm,
    heightCm: decimal(first?.height_cm) || defaultQuoteForm.heightCm,
    depthCm: decimal(first?.depth_cm) || defaultQuoteForm.depthCm,
  };
}

/** Причины отмены — чипы; «Другое» открывает поле для своего текста. */
export const CANCEL_REASONS = [
  'changedMind',
  'wrongData',
  'tooLong',
  'foundCheaper',
  'other',
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
