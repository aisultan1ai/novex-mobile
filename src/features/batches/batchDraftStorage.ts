import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { StateStorage } from 'zustand/middleware';

/**
 * Хранилище черновика пакета: черновик переживает закрытие приложения, но ИИН/БИН отправителя
 * и получателей не попадают в AsyncStorage (там данные лежат открытым текстом).
 *  • AsyncStorage — всё, кроме ИИН/БИН (поле taxId заменено пустой строкой);
 *  • SecureStore (Keychain / Keystore, шифрование ОС) — только ИИН/БИН массивом по порядку:
 *    [отправитель, получатель 1, получатель 2, …]. Так значение остаётся маленьким (до 51 × 12 цифр)
 *    и укладывается в ограничение SecureStore на размер.
 * Черновик стирается при выходе из аккаунта и после оформления пакета.
 */

const TAX_IDS_KEY = 'novex.batchDraft.taxIds';

interface WithTaxId {
  taxId?: string;
}

interface PersistedDraft {
  state?: {
    sender?: WithTaxId | null;
    rows?: { recipient?: WithTaxId }[];
  };
}

/** Черновик → (черновик без ИИН/БИН, ИИН/БИН по порядку). */
export function splitTaxIds(json: string): { open: string; taxIds: string[] } {
  const draft = JSON.parse(json) as PersistedDraft;
  const state = draft.state ?? {};
  const taxIds = [
    state.sender?.taxId ?? '',
    ...(state.rows ?? []).map((r) => r.recipient?.taxId ?? ''),
  ];
  const strip = <T extends WithTaxId | null | undefined>(p: T): T =>
    p ? ({ ...p, taxId: '' } as T) : p;
  const open: PersistedDraft = {
    ...draft,
    state: {
      ...state,
      sender: strip(state.sender),
      rows: (state.rows ?? []).map((r) => ({ ...r, recipient: strip(r.recipient) })),
    },
  };
  return { open: JSON.stringify(open), taxIds };
}

/** Обратно: ИИН/БИН из SecureStore на свои места. Нет их (стёрли) — поля остаются пустыми. */
export function joinTaxIds(open: string, taxIds: string[]): string {
  const draft = JSON.parse(open) as PersistedDraft;
  const state = draft.state;
  if (!state) return open;
  if (state.sender) state.sender.taxId = taxIds[0] ?? '';
  (state.rows ?? []).forEach((r, i) => {
    if (r.recipient) r.recipient.taxId = taxIds[i + 1] ?? '';
  });
  return JSON.stringify(draft);
}

export const batchDraftStorage: StateStorage = {
  async getItem(name) {
    const open = await AsyncStorage.getItem(name);
    if (!open) return null;
    try {
      const raw = await SecureStore.getItemAsync(TAX_IDS_KEY);
      return joinTaxIds(open, raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return open;
    }
  },
  async setItem(name, value) {
    const { open, taxIds } = splitTaxIds(value);
    await AsyncStorage.setItem(name, open);
    try {
      if (taxIds.some(Boolean)) await SecureStore.setItemAsync(TAX_IDS_KEY, JSON.stringify(taxIds));
      else await SecureStore.deleteItemAsync(TAX_IDS_KEY);
    } catch {
      // Без SecureStore (тесты, web) ИИН/БИН просто не сохраняются — их введут заново.
    }
  },
  async removeItem(name) {
    await AsyncStorage.removeItem(name);
    try {
      await SecureStore.deleteItemAsync(TAX_IDS_KEY);
    } catch {
      // см. выше
    }
  },
};
