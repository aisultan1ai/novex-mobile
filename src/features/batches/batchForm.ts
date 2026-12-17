import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { components } from '@/api/schema';
import { toAddressLines } from '@/features/address/parseAddress';
import type { PartyFormValues } from '@/features/checkout/checkoutForm';
import { SIZE_PRESETS, toNumber, type SizePreset } from '@/features/quote/quoteForm';
import { formatPhone } from '@/lib/format';
import { useSessionStore } from '@/store/session';

import { batchDraftStorage } from './batchDraftStorage';
import type { BatchCreateRequest, BatchQuoteRequest, BatchQuoteResult } from './useBatches';

type PartyInput = components['schemas']['ShipmentPartyInput'];
type RateQuote = components['schemas']['RateQuoteItem'];

/** Ограничение API: до 50 получателей в одном пакете. */
export const BATCH_MAX_ROWS = 50;

/** Посылка одного получателя: размер пресетом (габариты — типовые коробки), вес, места, вложение. */
export const parcelSchema = z.object({
  size: z.enum(['S', 'M', 'L']),
  weightKg: z
    .string()
    .refine((v) => toNumber(v) > 0, 'quote.errors.weight')
    .refine((v) => !(toNumber(v) > 1000), 'quote.errors.weightMax'),
  quantity: z
    .string()
    .refine((v) => toNumber(v) > 0, 'quote.errors.quantity')
    .refine((v) => Number.isInteger(toNumber(v)), 'quote.errors.quantityInt')
    .refine((v) => !(toNumber(v) > 999), 'quote.errors.quantityMax'),
  contents: z.string().trim().min(1, 'validation.contentsRequired').max(255, 'validation.tooLong'),
});
export type ParcelValues = z.infer<typeof parcelSchema>;

export const emptyParcel = (size: SizePreset = 'M'): ParcelValues => ({
  size,
  weightKg: SIZE_PRESETS[size].weightKg,
  quantity: '1',
  contents: '',
});

export interface BatchRow {
  /** Ключ строки в списке (индексы сдвигаются при удалении). */
  key: string;
  recipient: PartyFormValues;
  parcel: ParcelValues;
}

export const toPartyInput = (p: PartyFormValues): PartyInput => ({
  full_name: p.fullName.trim(),
  phone: formatPhone(p.phone),
  tax_id: p.taxId.trim(),
  country: 'KZ',
  city: p.city.trim(),
  ...toAddressLines(p),
  postal_code: p.postalCode.trim() || null,
  save_to_address_book: false,
});

const dims = (size: SizePreset) => {
  const d = SIZE_PRESETS[size];
  return {
    width_cm: toNumber(d.widthCm),
    height_cm: toNumber(d.heightCm),
    depth_cm: toNumber(d.depthCm),
  };
};

export function toBatchQuoteRequest(fromCity: string, rows: BatchRow[]): BatchQuoteRequest {
  return {
    from_city: fromCity,
    shipment_type: 'parcel',
    rows: rows.map((r) => ({
      to_city: r.recipient.city.trim(),
      weight_kg: toNumber(r.parcel.weightKg),
      quantity: toNumber(r.parcel.quantity),
      ...dims(r.parcel.size),
    })),
  };
}

/** Самый дешёвый тариф строки — выбран по умолчанию. */
export function cheapestQuote(quotes: RateQuote[]): RateQuote | undefined {
  return quotes
    .filter((q) => q.id != null)
    .reduce<RateQuote | undefined>(
      (best, q) => (!best || Number(q.price) < Number(best.price) ? q : best),
      undefined,
    );
}

/** Выбранный тариф строки: явный выбор клиента или самый дешёвый. */
export function chosenQuote(
  result: BatchQuoteResult | undefined,
  choice: number | undefined,
): RateQuote | undefined {
  if (!result) return undefined;
  return result.quotes?.find((q) => q.id === choice) ?? cheapestQuote(result.quotes ?? []);
}

/** Перевозчики, у которых есть тариф для каждой строки: ими можно отправить весь пакет. */
export function commonCarriers(results: BatchQuoteResult[]): { code: string; name: string }[] {
  const names = new Map<string, string>();
  for (const q of results[0]?.quotes ?? []) names.set(q.carrier_code, q.carrier_name);
  return [...names]
    .filter(([code]) =>
      results.every((r) => r.quotes?.some((q) => q.carrier_code === code && q.id != null)),
    )
    .map(([code, name]) => ({ code, name }));
}

/** «Один перевозчик» (ТЗ 6.4.9): в каждой строке — самый дешёвый его тариф. null — самый дешёвый из всех. */
export function choicesFor(
  results: BatchQuoteResult[],
  carrier: string | null,
): Record<number, number | undefined> {
  if (carrier === null) return {};
  return Object.fromEntries(
    results.map((r) => [
      r.index,
      cheapestQuote((r.quotes ?? []).filter((q) => q.carrier_code === carrier))?.id ?? undefined,
    ]),
  );
}

/** Итог пакета по выбранным тарифам; строки без тарифа не считаются. */
export function batchTotal(
  results: BatchQuoteResult[],
  choices: Record<number, number | undefined>,
): number {
  return results.reduce((sum, r) => sum + Number(chosenQuote(r, choices[r.index])?.price ?? 0), 0);
}

/** Все строки посчитаны и у каждой есть тариф — пакет можно оформлять. */
export function batchReady(rows: BatchRow[], results: BatchQuoteResult[]): boolean {
  return (
    results.length === rows.length &&
    results.every(
      (r) =>
        !r.error &&
        r.quote_session_id != null &&
        !!r.public_token &&
        !!cheapestQuote(r.quotes ?? []),
    )
  );
}

export function toBatchCreateRequest(
  sender: PartyFormValues,
  rows: BatchRow[],
  results: BatchQuoteResult[],
  choices: Record<number, number | undefined>,
  pdConsent: boolean,
): BatchCreateRequest {
  return {
    mode: 'different',
    sender: toPartyInput(sender),
    pd_consent: pdConsent,
    rows: rows.map((row, index) => {
      const result = results.find((r) => r.index === index);
      const quote = chosenQuote(result, choices[index]);
      if (!result?.quote_session_id || !result.public_token || quote?.id == null) {
        throw new Error(`batch row ${index} has no quote`);
      }
      return {
        quote_session_id: result.quote_session_id,
        public_token: result.public_token,
        rate_quote_id: quote.id,
        recipient: toPartyInput(row.recipient),
        package: {
          description: row.parcel.contents.trim(),
          quantity: toNumber(row.parcel.quantity),
          weight_kg: toNumber(row.parcel.weightKg),
          ...dims(row.parcel.size),
        },
      };
    }),
  };
}

let seq = 0;
const nextKey = () => `row-${Date.now()}-${++seq}`;

interface BatchDraftState {
  sender: PartyFormValues | null;
  rows: BatchRow[];
  setSender: (sender: PartyFormValues) => void;
  saveRow: (row: Omit<BatchRow, 'key'> & { key?: string }) => void;
  /** Строки из Excel — в конец списка, не больше BATCH_MAX_ROWS всего. */
  addRows: (rows: Omit<BatchRow, 'key'>[]) => void;
  removeRow: (key: string) => void;
  reset: () => void;
}

/** Черновик старше недели не восстанавливаем: адреса и тарифы могли устареть. */
const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60_000;

interface PersistedBatchDraft {
  sender: PartyFormValues | null;
  rows: BatchRow[];
  savedAt: number;
}

/**
 * Пакет в работе. Переживает закрытие приложения (собрать 30 получателей за один заход трудно),
 * но ИИН/БИН лежат только в SecureStore — см. batchDraftStorage.ts.
 * Восстанавливается только после входа (skipHydration + rehydrate ниже), стирается при выходе
 * и после оформления пакета (reset). Тарифы в черновик не входят — их пересчитывают заново.
 */
export const useBatchDraft = create<BatchDraftState>()(
  persist(
    (set) => ({
      sender: null,
      rows: [],
      setSender: (sender) => set({ sender }),
      saveRow: ({ key, ...row }) =>
        set((s) =>
          key && s.rows.some((r) => r.key === key)
            ? { rows: s.rows.map((r) => (r.key === key ? { key, ...row } : r)) }
            : { rows: [...s.rows, { key: nextKey(), ...row }] },
        ),
      addRows: (rows) =>
        set((s) => ({
          rows: [...s.rows, ...rows.map((row) => ({ key: nextKey(), ...row }))].slice(
            0,
            BATCH_MAX_ROWS,
          ),
        })),
      removeRow: (key) => set((s) => ({ rows: s.rows.filter((r) => r.key !== key) })),
      reset: () => set({ sender: null, rows: [] }),
    }),
    {
      name: 'novex.batchDraft',
      version: 1,
      storage: createJSONStorage(() => batchDraftStorage),
      skipHydration: true,
      partialize: ({ sender, rows }): PersistedBatchDraft => ({
        sender,
        rows,
        savedAt: Date.now(),
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<PersistedBatchDraft> | undefined;
        if (!p?.savedAt || Date.now() - p.savedAt > DRAFT_MAX_AGE_MS) return current;
        return { ...current, sender: p.sender ?? null, rows: p.rows ?? [] };
      },
    },
  ),
);

useSessionStore.subscribe((s, prev) => {
  if (s.status === prev.status) return;
  if (s.status === 'signedIn') void useBatchDraft.persist.rehydrate();
  if (s.status === 'signedOut') {
    useBatchDraft.getState().reset();
    void useBatchDraft.persist.clearStorage();
  }
});

// Модуль мог загрузиться уже после входа (экраны пакетов открываются не сразу).
if (useSessionStore.getState().status === 'signedIn') void useBatchDraft.persist.rehydrate();
