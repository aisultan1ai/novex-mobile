import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { orderKeys } from '@/features/orders/useOrders';

export type OrderDraft = components['schemas']['OrderDraftResponse'];
export type ShipmentDetails = components['schemas']['UpdateShipmentDetailsRequest'];
export type BankDetails = components['schemas']['BankTransferDetails'];

export const checkoutKeys = {
  draft: (id: number) => ['orders', 'draft', id] as const,
  payment: (id: number) => ['payments', 'transfer', id] as const,
  paymentStatus: (id: number) => ['payments', 'status', id] as const,
};

/** Черновик заказа: данные отправления, цена, статус оформления. */
export function useDraft(draftId: number) {
  return useQuery({
    queryKey: checkoutKeys.draft(draftId),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/orders/drafts/{draft_id}', { params: { path: { draft_id: draftId } } }),
      ),
    enabled: Number.isFinite(draftId),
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

const FINAL_PAYMENT = [
  'paid',
  'dispatch_queued',
  'sent_to_carrier',
  'payment_rejected',
  'failed',
  'cancelled',
];

/** Статус платежа, пока чек на проверке: опрос раз в 15 с, только когда экран открыт. */
export function usePaymentStatus(draftId: number, polling: boolean) {
  return useQuery({
    queryKey: checkoutKeys.paymentStatus(draftId),
    queryFn: () =>
      unwrap(
        api.GET('/api/v1/payments/orders/{draft_id}/payment-status', {
          params: { path: { draft_id: draftId } },
        }),
      ),
    enabled: polling,
    // Решение принято (оплачено или отклонено) — опрос больше не нужен.
    refetchInterval: (query) =>
      polling && !FINAL_PAYMENT.includes(query.state.data?.status ?? '') ? 15_000 : false,
  });
}

export interface ProofFile {
  uri: string;
  name: string;
  mimeType: string;
}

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
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: checkoutKeys.draft(draftId) });
      void queryClient.invalidateQueries({ queryKey: checkoutKeys.paymentStatus(draftId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.list });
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
