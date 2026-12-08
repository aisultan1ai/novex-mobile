import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { checkoutKeys } from '@/features/checkout/useCheckout';

import { orderKeys } from './useOrders';

export type TrackingEvent = components['schemas']['TrackingEventResponse'];
export type Review = components['schemas']['ReviewResponse'];

export const orderDetailKeys = {
  tracking: (id: number) => ['orders', 'tracking', id] as const,
  review: (id: number) => ['orders', 'review', id] as const,
};

/** История статусов заказа от перевозчика (для своих заказов, с входом). */
export function useOrderTracking(orderId: number, enabled = true) {
  return useQuery({
    queryKey: orderDetailKeys.tracking(orderId),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/orders/{draft_id}/tracking', {
          params: { path: { draft_id: orderId } },
        }),
      ),
    enabled: enabled && Number.isFinite(orderId),
  });
}

/** После изменения заказа — перечитать карточку и список. */
function useRefreshOrder(orderId: number) {
  const queryClient = useQueryClient();
  return (order?: components['schemas']['OrderDraftResponse']) => {
    if (order) queryClient.setQueryData(checkoutKeys.draft(orderId), order);
    else void queryClient.invalidateQueries({ queryKey: checkoutKeys.draft(orderId) });
    void queryClient.invalidateQueries({ queryKey: orderKeys.list });
  };
}

/** Отмена с причиной: до оплаты — сразу, после — заявка на возврат (решает администратор). */
export function useCancelOrder(orderId: number) {
  const refresh = useRefreshOrder(orderId);
  return useMutation({
    mutationFn: (reason: string) =>
      unwrap(
        api.POST('/api/v1/orders/{order_id}/cancel', {
          params: { path: { order_id: orderId } },
          body: { reason },
        }),
      ),
    onSuccess: (data) => refresh(data.order),
  });
}

/** Перенос вызова курьера (CSE). */
export function useReschedulePickup(orderId: number) {
  const refresh = useRefreshOrder(orderId);
  return useMutation({
    mutationFn: (body: components['schemas']['ReschedulePickupRequest']) =>
      unwrap(
        api.POST('/api/v1/orders/{draft_id}/reschedule-pickup', {
          params: { path: { draft_id: orderId } },
          body,
        }),
      ),
    onSuccess: (data) => refresh(data.order),
  });
}

/** Свой отзыв о доставке (null — ещё не оставлен). */
export function useReview(orderId: number, enabled: boolean) {
  return useQuery({
    queryKey: orderDetailKeys.review(orderId),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/orders/{order_draft_id}/review', {
          params: { path: { order_draft_id: orderId } },
        }),
      ),
    enabled,
  });
}

export function useCreateReview(orderId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: components['schemas']['ReviewCreate']) =>
      unwrap(
        api.POST('/api/v1/orders/{order_draft_id}/review', {
          params: { path: { order_draft_id: orderId } },
          body,
        }),
      ),
    onSuccess: (review) => queryClient.setQueryData(orderDetailKeys.review(orderId), review),
  });
}

/**
 * Накладная PDF: скачиваем через API-клиент (токен и его обновление — как у всех запросов),
 * кладём во временную папку и открываем системное «Поделиться» — оттуда же «Открыть» и «Печать».
 */
export function useShareLabel(orderId: number) {
  return useMutation({
    mutationFn: async () => {
      const data = await unwrap(
        api.GET('/api/v1/orders/{order_draft_id}/label', {
          params: { path: { order_draft_id: orderId } },
          parseAs: 'arrayBuffer',
        }),
      );
      const file = new File(Paths.cache, `novex-label-${orderId}.pdf`);
      if (file.exists) file.delete();
      file.create();
      await file.write(new Uint8Array(data as ArrayBuffer));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    },
  });
}
