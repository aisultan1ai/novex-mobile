import type { components } from '@/api/schema';

import { toNumber } from './quoteForm';

export type RateQuote = components['schemas']['RateQuoteItem'];
export type TariffSort = 'price' | 'eta';

export interface TariffBadges {
  cheapest: boolean;
  fastest: boolean;
}

/** «Дешевле всех» и «Быстрее всех» (ТЗ 6.4.4). Каждый бейдж — только у одного тарифа. */
export function computeBadges(quotes: readonly RateQuote[]): Map<RateQuote, TariffBadges> {
  // Бейдж — одному тарифу: «Дешевле всех» на пяти карточках подряд ничего не говорит.
  // При равной цене выигрывает более быстрый, при равном сроке — более дешёвый.
  const cheapest = sortTariffs(quotes, 'price')[0];
  const fastest = sortTariffs(quotes, 'eta')[0];
  const priceDiffers = quotes.some((q) => toNumber(q.price) !== toNumber(quotes[0]!.price));
  const etaDiffers = quotes.some((q) => q.eta_days_max !== quotes[0]!.eta_days_max);
  const result = new Map<RateQuote, TariffBadges>();
  for (const q of quotes) {
    result.set(q, {
      cheapest: priceDiffers && q === cheapest,
      fastest: etaDiffers && q === fastest,
    });
  }
  return result;
}

export function sortTariffs(quotes: readonly RateQuote[], sort: TariffSort): RateQuote[] {
  const price = (q: RateQuote) => toNumber(q.price);
  return [...quotes].sort((a, b) =>
    sort === 'price'
      ? price(a) - price(b) || a.eta_days_max - b.eta_days_max
      : a.eta_days_max - b.eta_days_max || a.eta_days_min - b.eta_days_min || price(a) - price(b),
  );
}
