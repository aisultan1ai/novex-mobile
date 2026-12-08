import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { orderKeys } from '@/features/orders/useOrders';
import type { ProofFile } from '@/lib/proofImage';

export type OrderDraft = components['schemas']['OrderDraftResponse'];
export type ShipmentDetails = components['schemas']['UpdateShipmentDetailsRequest'];
export type BankDetails = components['schemas']['BankTransferDetails'];

export const checkoutKeys = {
  draft: (id: number) => ['orders', 'draft', id] as const,
  payment: (id: number) => ['payments', 'transfer', id] as const,
};

/** Пока чек на проверке, статус заказа перечитываем раз в 15 с (только на открытом экране оплаты). */
const REVIEW_POLL_MS = 15_000;

/**
 * Черновик заказа: данные отправления, цена, статус оформления.
 * `pollReview` — опрашивать, пока статус payment_under_review. Решение оператора по чеку видно по
 * статусу заказа (paid… или payment_rejected) — это значения из схемы, в отличие от статуса платежа.
 */
export function useDraft(draftId: number, { pollReview = false }: { pollReview?: boolean } = {}) {
  return useQuery({
    queryKey: checkoutKeys.draft(draftId),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/orders/drafts/{draft_id}', { params: { path: { draft_id: draftId } } }),
      ),
    enabled: Number.isFinite(draftId),
    refetchInterval: (query) =>
      pollReview && query.state.data?.status === 'payment_under_review' ? REVIEW_POLL_MS : false,
  });
}

/**
 * «К оплате»: сохранить данные отправления (статус → shipment_details_completed),
 * затем перевести заказ к оплате (→ ready_for_checkout). Цена CSE фиксируется на первом шаге.
 */
export function useSubmitShipment(draftId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: ShipmentDetails) => {
      await unwrap(
        api.PATCH('/api/v1/orders/drafts/{draft_id}/shipment', {
          params: { path: { draft_id: draftId } },
          body,
        }),
      );
      return unwrap(
        api.POST('/api/v1/orders/drafts/{draft_id}/checkout', {
          params: { path: { draft_id: draftId } },
        }),
      );
    },
    onSuccess: (draft) => {
      queryClient.setQueryData(checkoutKeys.draft(draftId), draft);
      void queryClient.invalidateQueries({ queryKey: orderKeys.list });
    },
  });
}

export type Pvz = components['schemas']['PvzItem'];

/** Пункты выдачи CSE в городе (сдать посылку самому или забрать её). Список меняется редко. */
export function usePvzList(city: string, enabled: boolean) {
  return useQuery({
    queryKey: ['cse', 'pvz', city] as const,
    queryFn: () => unwrap(api.GET('/api/v1/carriers/cse/pvz', { params: { query: { city } } })),
    enabled: enabled && city.length > 0,
    staleTime: 60 * 60_000,
  });
}

/** Пересчёт цены CSE («было → стало») при смене страховки и объявленной ценности. */
export function useCseRecalc(draftId: number) {
  return useMutation({
    mutationFn: (body: components['schemas']['CseRecalcRequest']) =>
      unwrap(
        api.POST('/api/v1/orders/drafts/{draft_id}/cse-recalc', {
          params: { path: { draft_id: draftId } },
          body,
        }),
      ),
  });
}

/**
 * Реквизиты для перевода. Запрос идемпотентный: повторный вызов для заказа, который уже ждёт оплаты,
 * возвращает тот же платёж — так же делает сайт при возврате на страницу оплаты.
 */
export function useBankTransfer(draftId: number, enabled: boolean) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: checkoutKeys.payment(draftId),
    queryFn: async () => {
      const data = await unwrap(
        api.POST('/api/v1/payments/orders/{draft_id}/initiate-bank-transfer', {
          params: { path: { draft_id: draftId } },
        }),
      );
      void queryClient.invalidateQueries({ queryKey: checkoutKeys.draft(draftId) });
      return data;
    },
    enabled,
    staleTime: Infinity,
  });
}

export type { ProofFile };

/** Загрузка чека (фото или PDF), multipart. */
export function useUploadProof(draftId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, file }: { paymentId: number; file: ProofFile }) => {
      const form = new FormData();
      form.append('payment_id', String(paymentId));
      // React Native отправляет файл по uri; тип в DOM-описании FormData этого не знает.
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as never);
      return unwrap(
        api.POST('/api/v1/payments/orders/{draft_id}/upload-proof', {
          params: { path: { draft_id: draftId } },
          body: { payment_id: paymentId, file: file.name },
          bodySerializer: () => form,
        }),
      );
    },
    // Ждём свежий статус (payment_under_review), чтобы экран сразу показал «чек на проверке».
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: orderKeys.list });
      await queryClient.invalidateQueries({ queryKey: checkoutKeys.draft(draftId) });
    },
  });
}

/** Оплата по договору (постоплата): заказ сразу уходит перевозчику. */
export function usePayByContract(draftId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/payments/orders/{draft_id}/pay-by-contract', {
          params: { path: { draft_id: draftId } },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: checkoutKeys.draft(draftId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.list });
    },
  });
}
