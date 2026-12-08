import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useSessionStore } from '@/store/session';

import type { CheckoutStep, DetailsFormValues, PartyFormValues } from './checkoutForm';

/** Незаконченное оформление живёт неделю — дальше черновик, скорее всего, брошен. */
export const PROGRESS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** ИИН/БИН на устройстве не храним: он подставится из профиля или адресной книги заново. */
export type SavedParty = Omit<PartyFormValues, 'taxId'>;

export interface CheckoutProgress {
  step: CheckoutStep;
  sender: SavedParty;
  recipient: SavedParty;
  details: DetailsFormValues;
  savedAt: number;
}

interface CheckoutProgressState {
  byDraft: Record<string, CheckoutProgress>;
  save: (
    draftId: number,
    progress: {
      step: CheckoutStep;
      sender: PartyFormValues;
      recipient: PartyFormValues;
      details: DetailsFormValues;
    },
  ) => void;
  clear: (draftId: number) => void;
  clearAll: () => void;
}

const withoutTaxId = ({ taxId: _taxId, ...rest }: PartyFormValues): SavedParty => rest;

/** Убрать записи старше недели. */
const fresh = (byDraft: Record<string, CheckoutProgress>, now: number) =>
  Object.fromEntries(Object.entries(byDraft).filter(([, p]) => now - p.savedAt < PROGRESS_TTL_MS));

/**
 * Введённое в оформлении (ТЗ 6.4.5 «черновик сохраняется»). Сервер принимает данные отправления
 * только целиком, на последнем шаге, поэтому промежуточные шаги храним на устройстве.
 */
export const useCheckoutProgress = create<CheckoutProgressState>()(
  persist(
    (set) => ({
      byDraft: {},
      save: (draftId, progress) =>
        set((s) => {
          const now = Date.now();
          return {
            byDraft: {
              ...fresh(s.byDraft, now),
              [draftId]: {
                ...progress,
                sender: withoutTaxId(progress.sender),
                recipient: withoutTaxId(progress.recipient),
                savedAt: now,
              },
            },
          };
        }),
      clear: (draftId) =>
        set((s) => {
          const { [draftId]: _removed, ...rest } = s.byDraft;
          return { byDraft: rest };
        }),
      clearAll: () => set({ byDraft: {} }),
    }),
    {
      name: 'novex.checkoutProgress',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ byDraft }) => ({ byDraft }),
    },
  ),
);

/** Сохранённый прогресс черновика, если он не устарел. */
export function savedProgress(draftId: number, now = Date.now()): CheckoutProgress | null {
  const p = useCheckoutProgress.getState().byDraft[draftId];
  return p && now - p.savedAt < PROGRESS_TTL_MS ? p : null;
}

// Выход из аккаунта — чужие адреса и телефоны на устройстве не оставляем.
useSessionStore.subscribe((s) => {
  if (s.status === 'signedOut') useCheckoutProgress.getState().clearAll();
});

const subscribeHydration = (onChange: () => void) =>
  useCheckoutProgress.persist.onFinishHydration(() => onChange());
const isHydrated = () => useCheckoutProgress.persist.hasHydrated();

/** Прогресс прочитан из хранилища — до этого формы заполнять рано. */
export function useCheckoutProgressHydrated(): boolean {
  return useSyncExternalStore(subscribeHydration, isHydrated, isHydrated);
}
