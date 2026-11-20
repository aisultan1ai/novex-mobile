import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLocale } from '@/i18n/useLocale';
import { formatDate, formatMoney } from '@/lib/format';
import {
  CarrierLogo,
  SelectableCard,
  Text,
  fonts,
  radii,
  spacing,
  typography,
  useColors,
} from '@/ui';

import type { RateQuote, TariffBadges } from '../tariffs';

export interface TariffCardProps {
  quote: RateQuote;
  badges: TariffBadges;
  selected: boolean;
  onSelect: () => void;
  /** «Сегодня» для расчёта даты доставки (тесты). */
  now?: Date;
}

/** «CSE Экспресс»: название перевозчика + тариф, без повтора, если тариф уже начинается с него. */
export function tariffTitle(q: RateQuote) {
  return q.tariff_name.toLowerCase().startsWith(q.carrier_name.toLowerCase())
    ? q.tariff_name
    : `${q.carrier_name} ${q.tariff_name}`;
}

/** Крайняя дата доставки по сроку перевозчика, если отправить сегодня. */
export function deliveryBy(q: Pick<RateQuote, 'eta_days_max'>, now: Date = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + q.eta_days_max);
  return d;
}

/**
 * Тариф (DESIGN.md) — одинаково на iOS и Android. Карточка выбора: логотип 48, название,
 * «до 22 ноября · 2–3 дн.», бейджи-пилюли (видны всегда), цена справа внизу 20 pt navy.
 * Выбранная — cyan-рамка и галочка в правом верхнем углу.
 */
export function TariffCard({ quote, badges, selected, onSelect, now }: TariffCardProps) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  const title = tariffTitle(quote);
  const price = formatMoney(quote.price);
  const days =
    quote.eta_days_min === quote.eta_days_max
      ? t('tariffs.days', { n: quote.eta_days_max })
      : t('tariffs.daysRange', { min: quote.eta_days_min, max: quote.eta_days_max });
  const by = t('tariffs.deliveryBy', { date: formatDate(deliveryBy(quote, now), locale) });
  const pills = [
    badges.cheapest ? { key: 'cheap', label: t('tariffs.cheapest'), bg: colors.accentTint } : null,
    badges.fastest ? { key: 'fast', label: t('tariffs.fastest'), bg: colors.subtle } : null,
  ].filter((p) => p !== null);
  const a11y = [title, price, by, days, ...pills.map((p) => p.label)].join(', ');

  return (
    <SelectableCard
      selected={selected}
      onPress={onSelect}
      disabled={quote.id == null}
      accessibilityLabel={a11y}
      style={styles.card}
    >
      <View style={styles.row} importantForAccessibility="no-hide-descendants">
        <CarrierLogo code={quote.carrier_code} name={quote.carrier_name} size={48} />
        <View style={styles.texts}>
          <Text style={styles.name} numberOfLines={2}>
            {title}
          </Text>
          <Text variant="label" tone="muted" numberOfLines={1}>
            {by} · {days}
          </Text>
        </View>
      </View>

      <View style={styles.bottom} importantForAccessibility="no-hide-descendants">
        <View style={styles.pills}>
          {pills.map((p) => (
            <View key={p.key} style={[styles.pill, { backgroundColor: p.bg }]}>
              <Text style={[styles.pillText, { color: colors.strong }]} numberOfLines={1}>
                {p.label}
              </Text>
            </View>
          ))}
        </View>
        <Text style={[styles.price, { color: colors.strong }]} numberOfLines={1}>
          {price}
        </Text>
      </View>
    </SelectableCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: 28 },
  texts: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21 },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  pills: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 60 },
  pill: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  price: { ...typography.price, fontSize: 21, lineHeight: 26 },
});
