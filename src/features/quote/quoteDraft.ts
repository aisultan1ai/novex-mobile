import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { defaultQuoteForm, type QuoteFormValues } from './quoteForm';

interface QuoteDraftState {
  /** Последние параметры расчёта: возвращаясь на вкладку, клиент видит свою форму, а не пустую. */
  form: QuoteFormValues;
  /**
   * Счётчик подстановок извне («Повторить заказ»): главная уже открыта и сама форму из
   * хранилища не перечитывает — по смене счётчика она подставляет новые значения.
   */
  prefillKey: number;
  save: (form: QuoteFormValues) => void;
  prefill: (form: QuoteFormValues) => void;
}

export const useQuoteDraft = create<QuoteDraftState>()(
  persist(
    (set) => ({
      form: defaultQuoteForm,
      prefillKey: 0,
      save: (form) => set({ form }),
      prefill: (form) => set((s) => ({ form, prefillKey: s.prefillKey + 1 })),
    }),
    {
      name: 'novex.quoteDraft',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ form }) => ({ form }),
    },
  ),
);
