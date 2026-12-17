import { useMemo, useState } from 'react';

import { orderFilter, useOrders } from '@/features/orders/useOrders';
import { phaseOf, type LivePhase } from '@/features/tracking/liveState';
import { useTrackedShipments } from '@/features/tracking/trackedShipments';
import { parseApiDate } from '@/lib/format';
import { describeStatus } from '@/lib/orderStatus';

export interface ActiveShipment {
  /** Города как в API (русское value). */
  from: string;
  to: string;
  status: string;
  phase: LivePhase;
  carrierName: string;
  trackingNumber: string | null;
  /** Заказ ещё не передан перевозчику — нажатие ведёт в оформление/оплату. */
  draftId: number | null;
  /** Когда отправлен (дата заказа). */
  sentAt: string | null;
  /** Плановая дата доставки (конец окна перевозчика) — только пока посылка не доставлена. */
  etaTo: string | null;
}

const addDays = (iso: string, days: number) => {
  const d = parseApiDate(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

/** Черновик без данных отправления старше суток считаем брошенным: на главной он только мешает. */
export const STALE_DRAFT_MS = 24 * 60 * 60 * 1000;

const isStaleDraft = (o: { status: string; created_at: string }, now: number) =>
  o.status === 'draft' && now - parseApiDate(o.created_at).getTime() > STALE_DRAFT_MS;

/** Заказ ещё не передан перевозчику — плановой даты доставки у него нет. */
const notShipped = (status: string) => {
  const { group } = describeStatus(status);
  return group === 'preparing' || group === 'awaitingPayment' || group === 'paymentReview';
};

/** Ждёт действия клиента: дооформить или оплатить. Такой заказ важнее посылки в пути. */
const needsAction = (status: string) => {
  const { group } = describeStatus(status);
  return group === 'preparing' || group === 'awaitingPayment';
};

/**
 * Посылка для карточки на главной. Вошедшему — его активные заказы (сначала требующие действия,
 * затем свежие); гостю — недоставленные отправления, которые он отслеживал по номеру.
 */
/** Следующие активные посылки — выглядывают из-под главной карточки на главной. */
export type PeekShipment = Pick<ActiveShipment, 'from' | 'to' | 'status'>;

export function useActiveShipment(): {
  shipment: ActiveShipment | null;
  more: number;
  others: PeekShipment[];
} {
  const orders = useOrders().data?.items;
  const recent = useTrackedShipments((s) => s.recent);
  const byNumber = useTrackedShipments((s) => s.byNumber);
  // Момент открытия главной: для отсева брошенных черновиков точности до минут не нужно.
  const [now] = useState(() => Date.now());

  return useMemo(() => {
    const active = (orders ?? [])
      .filter((o) => orderFilter(o) === 'active' && !isStaleDraft(o, now))
      .sort(
        (a, b) =>
          Number(needsAction(b.status)) - Number(needsAction(a.status)) ||
          b.created_at.localeCompare(a.created_at),
      );
    const first = active[0];
    if (first) {
      const phase = phaseOf(first.status);
      return {
        shipment: {
          from: first.from_city_snapshot,
          to: first.to_city_snapshot,
          status: first.status,
          phase,
          carrierName: first.carrier_name_snapshot,
          trackingNumber: first.tracking_number ?? null,
          draftId: first.draft_id,
          sentAt: first.created_at,
          etaTo:
            phase === 'delivered' || phase === 'closed' || notShipped(first.status)
              ? null
              : addDays(first.created_at, first.eta_days_max_snapshot),
        },
        more: active.length - 1,
        others: active.slice(1, 3).map((o) => ({
          from: o.from_city_snapshot,
          to: o.to_city_snapshot,
          status: o.status,
        })),
      };
    }

    const open = recent
      .map((n) => byNumber[n])
      .filter((s) => s && s.phase !== 'delivered' && s.phase !== 'closed');
    const tracked = open[0];
    if (!tracked) return { shipment: null, more: 0, others: [] };
    return {
      shipment: {
        from: tracked.fromCity,
        to: tracked.toCity,
        status: tracked.status,
        phase: tracked.phase,
        carrierName: tracked.carrierName,
        trackingNumber: tracked.trackingNumber,
        draftId: null,
        sentAt: null,
        etaTo: tracked.etaTo,
      },
      more: open.length - 1,
      others: open
        .slice(1, 3)
        .map((s) => ({ from: s!.fromCity, to: s!.toCity, status: s!.status })),
    };
  }, [orders, recent, byNumber, now]);
}

/** Этап на шкале «оформлен → у перевозчика → в пути → у получателя» (1…4). */
export function shipmentStage(phase: LivePhase, status: string): number {
  if (phase === 'delivered') return 4;
  if (phase === 'outForDelivery' || phase === 'problem') return 3;
  if (phase === 'onTheWay') return status === 'sent_to_carrier' ? 2 : 3;
  return 1;
}
