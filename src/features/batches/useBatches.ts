import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import type { BankDetails, ProofFile } from '@/features/checkout/useCheckout';
import { orderKeys } from '@/features/orders/useOrders';
import { useSessionStore } from '@/store/session';

export type Batch = components['schemas']['BatchResponse'];
export type BatchListItem = components['schemas']['BatchListItem'];
export type BatchQuoteRequest = components['schemas']['BatchQuoteRequest'];
export type BatchQuoteResult = components['schemas']['BatchQuoteRowResult'];
export type BatchCreateRequest = components['schemas']['BatchCreateRequest'];

// Ключи под корнем 'orders': пакеты — те же заказы, и офлайн-кэш (src/lib/queryPersist.ts) их сохранит.
export const batchKeys = {
  list: ['orders', 'batches'] as const,
  detail: (id: number) => ['orders', 'batches', id] as const,
  transfer: (id: number) => ['orders', 'batches', id, 'transfer'] as const,
};

export function useBatches() {
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  return useQuery({
    queryKey: batchKeys.list,
    queryFn: () => unwrap(api.GET('/api/v1/batches')),
    enabled: signedIn,
  });
}

export function useBatch(id: number) {
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  return useQuery({
    queryKey: batchKeys.detail(id),
    queryFn: () =>
      unwrap(api.GET('/api/v1/batches/{batch_id}', { params: { path: { batch_id: id } } })),
    enabled: signedIn && Number.isInteger(id) && id > 0,
  });
}

/** Тарифы для всех строк пакета одним запросом; у строки с ошибкой — `error` вместо тарифов. */
export function useBatchQuote() {
  return useMutation({
    mutationFn: (body: BatchQuoteRequest) => unwrap(api.POST('/api/v1/batches/quote', { body })),
  });
}

export function useCreateBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BatchCreateRequest) => unwrap(api.POST('/api/v1/batches', { body })),
    onSuccess: (batch) => {
      queryClient.setQueryData(batchKeys.detail(batch.id), batch);
      void queryClient.invalidateQueries({ queryKey: batchKeys.list });
      void queryClient.invalidateQueries({ queryKey: orderKeys.list });
    },
  });
}

function useRefreshBatch(id: number) {
  const queryClient = useQueryClient();
  return async () => {
    void queryClient.invalidateQueries({ queryKey: batchKeys.list });
    void queryClient.invalidateQueries({ queryKey: orderKeys.list });
    await queryClient.invalidateQueries({ queryKey: batchKeys.detail(id), exact: true });
  };
}

export function usePayBatchByContract(id: number) {
  const refresh = useRefreshBatch(id);
  return useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/api/v1/batches/{batch_id}/pay-by-contract', {
          params: { path: { batch_id: id } },
        }),
      ),
    onSuccess: refresh,
  });
}

export type BatchTransfer = components['schemas']['BatchBankTransferResponse'];

/**
 * Один перевод за весь пакет: реквизиты во вложенном bank_details, сумма и валюта — сверху.
 * Приводим к форме реквизитов заказа, чтобы показать тем же блоком <Requisites>.
 */
export function toBankDetails(transfer: BatchTransfer): BankDetails {
  return { ...transfer.bank_details, amount: transfer.amount, currency: transfer.currency };
}

/** Повторный вызов для пакета, который уже ждёт оплаты, отдаёт тот же перевод (как у заказа). */
export function useBatchTransfer(id: number, enabled: boolean) {
  return useQuery({
    queryKey: batchKeys.transfer(id),
    queryFn: async () =>
      toBankDetails(
        await unwrap(
          api.POST('/api/v1/batches/{batch_id}/initiate-bank-transfer', {
            params: { path: { batch_id: id } },
          }),
        ),
      ),
    enabled,
    staleTime: Infinity,
  });
}

/** Один чек за весь пакет (фото или PDF), multipart. */
export function useUploadBatchProof(id: number) {
  const refresh = useRefreshBatch(id);
  return useMutation({
    mutationFn: (file: ProofFile) => {
      const form = new FormData();
      // React Native отправляет файл по uri; тип в DOM-описании FormData этого не знает.
      form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as never);
      return unwrap(
        api.POST('/api/v1/batches/{batch_id}/upload-proof', {
          params: { path: { batch_id: id } },
          body: { file: file.name },
          bodySerializer: () => form,
        }),
      );
    },
    onSuccess: refresh,
  });
}
