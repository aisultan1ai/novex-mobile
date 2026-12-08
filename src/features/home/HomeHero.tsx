import { useRouter } from 'expo-router';
import { ChevronRight, Search } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  firstName,
  isCompanyProfile,
  parseContract,
  useContract,
  useProfile,
} from '@/features/profile/useProfile';
import { useLocale } from '@/i18n/useLocale';
import { formatDate, formatMoney, partOfDay } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { describeStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  RouteCodes,
  StatusDot,
  Text,
  Wordmark,
  fonts,
  radii,
  screenPadding,
  sizes,
  spacing,
  useColors,
} from '@/ui';

import { orderHref } from '@/features/orders/orderActions';
import { shipmentStage, useActiveShipment, type ActiveShipment } from './useActiveShipment';

/** Насколько белый лист расчёта наезжает на navy-шапку. */
export const HERO_OVERLAP = 24;

/**
 * Фирменная зона главной (DESIGN.md): словесный знак, приветствие по времени суток, карточка
 * активной посылки со шкалой этапов (или поле «Отследить по трек-номеру»), сводка договора у компаний.
 */
export function HomeHero() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const profile = useProfile().data;
  const company = signedIn && isCompanyProfile(profile);
  const contract = parseContract(useContract(company).data);
  const { shipment, more } = useActiveShipment();
  const name = firstName(profile?.full_name);

  return (
    <View
      style={[styles.root, { backgroundColor: colors.brand, paddingTop: insets.top + spacing.xs }]}
    >
      {/* Navy над краем при оттягивании списка вниз — без белой щели над шапкой. */}
      <View style={[styles.overscroll, { backgroundColor: colors.brand }]} />

      <View style={styles.top}>
        <Wordmark size={22} onDark />
      </View>

      <Text style={[styles.greeting, { color: colors.onBrand }]} accessibilityRole="header">
        {t(`home.${partOfDay()}`)}
        {name ? `, ${name}` : ''}
      </Text>

      {company && contract?.number ? (
        <Pressable
          onPress={() => router.push('/profile')}
          accessibilityRole="button"
          style={styles.contract}
        >
          <Text variant="label" style={{ color: colors.onBrandMuted }} numberOfLines={1}>
            {t('home.contractDebt')}{' '}
            <Text style={[styles.contractValue, { color: colors.onBrand }]}>
              {formatMoney(contract.debt)}
            </Text>
          </Text>
        </Pressable>
      ) : null}

      {shipment ? (
        <ShipmentCard
          shipment={shipment}
          more={more}
          onMore={() => router.push('/orders')}
          onPress={() => {
            haptics.select();
            // Свой заказ — экран заказа (или оформление черновика); отслеживаемый по номеру — трекинг.
            if (shipment.draftId != null) {
              router.push(orderHref({ draft_id: shipment.draftId, status: shipment.status }));
            } else if (shipment.trackingNumber) {
              router.push({
                pathname: '/tracking/[number]',
                params: { number: shipment.trackingNumber },
              });
            }
          }}
        />
      ) : null}

      <Pressable
        onPress={() => router.push('/track')}
        accessibilityRole="button"
        accessibilityLabel={t('home.trackCta')}
        style={({ pressed }) => [
          styles.track,
          { backgroundColor: colors.brandRaised, borderColor: colors.brandLine },
          pressed && styles.pressed,
        ]}
      >
        <Search color={colors.onBrandMuted} size={20} strokeWidth={1.75} />
        <Text style={[styles.trackText, { color: colors.onBrandMuted }]} numberOfLines={1}>
          {shipment ? t('home.trackAnother') : t('home.trackCta')}
        </Text>
      </Pressable>
    </View>
  );
}

function ShipmentCard({
  shipment,
  more,
  onPress,
  onMore,
}: {
  shipment: ActiveShipment;
  more: number;
  onPress: () => void;
  onMore: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  const stage = shipmentStage(shipment.phase, shipment.status);
  const { group } = describeStatus(shipment.status);
  const problem = shipment.phase === 'problem';
  const awaiting = group === 'awaitingPayment' || group === 'preparing';
  const meta = shipment.etaTo
    ? t('home.expected', { date: formatDate(shipment.etaTo, locale) })
    : undefined;
  const stages = [t('home.stage1'), t('home.stage2'), t('home.stage3'), t('home.stage4')];

  return (
    <View style={[styles.card, { backgroundColor: colors.brandRaised }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityHint={awaiting ? t('home.continueHint') : t('home.openTracking')}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
      >
        <View style={styles.cardHead}>
          <Text variant="label" style={{ color: colors.onBrandMuted }} numberOfLines={1}>
            {[shipment.carrierName, shipment.trackingNumber].filter(Boolean).join(' · ')}
          </Text>
          <ChevronRight color={colors.onBrandMuted} size={18} strokeWidth={1.75} />
        </View>

        <RouteCodes from={shipment.from} to={shipment.to} size="md" arrow onBrand />

        <StatusDot status={shipment.status} meta={meta} onBrand />

        <View
          style={styles.stages}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={stages[stage - 1]}
          accessibilityValue={{ min: 1, max: 4, now: stage }}
        >
          {stages.map((label, i) => (
            <View
              key={label}
              style={[
                styles.stage,
                {
                  backgroundColor:
                    i < stage
                      ? problem && i === stage - 1
                        ? colors.status.danger
                        : colors.accent
                      : colors.brandLine,
                },
              ]}
            />
          ))}
        </View>
        <Text variant="caption" style={{ color: colors.onBrandMuted }} numberOfLines={1}>
          {stages[stage - 1]}
        </Text>
      </Pressable>

      {more > 0 ? (
        <Pressable
          onPress={onMore}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.more,
            { borderTopColor: colors.brandLine },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.moreText, { color: colors.onBrand }]}>
            {t('home.moreActive', { count: more })}
          </Text>
          <ChevronRight color={colors.onBrand} size={18} strokeWidth={1.75} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: screenPadding,
    paddingBottom: HERO_OVERLAP + spacing.lg,
    gap: spacing.md,
  },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  top: { minHeight: sizes.hitTarget, flexDirection: 'row', alignItems: 'center' },
  greeting: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
  },
  contract: { marginTop: -spacing.xs },
  contractValue: { fontFamily: fonts.displaySemibold, fontVariant: ['tabular-nums'] },
  card: { borderRadius: radii.card, overflow: 'hidden' },
  cardBody: { padding: spacing.md, gap: spacing.sm },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stages: { flexDirection: 'row', gap: 4, marginTop: spacing.xxs },
  stage: { flex: 1, height: 4, borderRadius: 2 },
  more: {
    minHeight: sizes.hitTarget + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  moreText: { fontFamily: fonts.semibold, fontSize: 15 },
  track: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  trackText: { flex: 1, fontFamily: fonts.medium, fontSize: 15 },
  pressed: { opacity: 0.8 },
});
