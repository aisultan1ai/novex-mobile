import { useRouter, type Href } from 'expo-router';
import type { TFunction } from 'i18next';
import type { LucideIcon } from 'lucide-react-native';
import { Layers, ScanLine, Search, UserRound } from '@/ui/icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { orderHref } from '@/features/orders/orderActions';
import {
  firstName,
  initials,
  isCompanyProfile,
  parseContract,
  useContract,
  useProfile,
} from '@/features/profile/useProfile';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney, partOfDay } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { describeStatus, isKnownStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  BrandBackdrop,
  BrandPill,
  RouteProgress,
  Text,
  fonts,
  glass,
  onDark,
  screenPadding,
  spacing,
  useColors,
} from '@/ui';

import { shipmentStage, useActiveShipment, type ActiveShipment } from './useActiveShipment';

const ROUND = 44;

/**
 * Верх главной (макет F2, версия 2): синий градиент со светящейся линией, «Добрый день, Айгерим»
 * и аватар; активная посылка — стеклянная карточка с крупным сроком и живым маршрутом
 * (линия дорастает, грузовик пульсирует); ниже пилюли «Отследить», «Сканер», «Партия».
 */
export function HomeHero({ onHeight }: { onHeight?: (height: number) => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const profile = useProfile().data;
  const company = signedIn && isCompanyProfile(profile);
  const contract = parseContract(useContract(company).data);
  const { shipment, more, others } = useActiveShipment();
  const name = firstName(profile?.full_name);
  const avatar = signedIn ? initials(profile?.full_name, profile?.email) : '';

  const actions: { key: string; icon: LucideIcon; label: string; a11y?: string; href: Href }[] = [
    {
      key: 'track',
      icon: Search,
      label: t('home.actionTrack'),
      a11y: shipment ? t('home.trackAnother') : t('home.trackCta'),
      href: '/track',
    },
    {
      key: 'scan',
      icon: ScanLine,
      label: t('home.actionScan'),
      a11y: t('scan.open'),
      href: '/scan',
    },
  ];
  if (signedIn) {
    actions.push({
      key: 'batch',
      icon: Layers,
      label: t('home.actionBatch'),
      a11y: t('batches.title'),
      href: '/batches',
    });
  }

  const openShipment = (s: ActiveShipment) => {
    haptics.select();
    // Свой заказ — экран заказа (или оформление черновика); отслеживаемый по номеру — трекинг.
    if (s.draftId != null) {
      router.push(orderHref({ draft_id: s.draftId, status: s.status }));
    } else if (s.trackingNumber) {
      router.push({ pathname: '/tracking/[number]', params: { number: s.trackingNumber } });
    }
  };

  return (
    <View
      style={[styles.root, { paddingTop: insets.top + spacing.xs }]}
      onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}
    >
      {/* Синий над краем при оттягивании вниз — без серой щели над шапкой. */}
      <View style={[styles.overscroll, { backgroundColor: colors.brand }]} />
      <BrandBackdrop arcY={150} style={styles.backdrop} />
      <View style={styles.header}>
        <View
          style={styles.greetingBox}
          accessible
          accessibilityRole="header"
          accessibilityLabel={[t(`home.${partOfDay()}`), name].filter(Boolean).join(', ')}
        >
          <Text style={name ? styles.hello : styles.name} numberOfLines={1}>
            {t(`home.${partOfDay()}`)}
            {name ? ',' : ''}
          </Text>
          {name ? (
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => router.push('/profile')}
          accessibilityRole="button"
          accessibilityLabel={t('home.profile')}
          style={({ pressed }) => [styles.avatarCircle, pressed && styles.pressed]}
        >
          {avatar ? (
            <Text style={[styles.avatar, { color: colors.brand }]}>{avatar}</Text>
          ) : (
            <UserRound color={colors.brand} size={21} strokeWidth={2} />
          )}
        </Pressable>
      </View>

      {company && contract?.number ? (
        <Pressable
          onPress={() => router.push('/profile')}
          accessibilityRole="button"
          style={styles.contract}
        >
          <Text variant="label" style={styles.contractLabel} numberOfLines={1}>
            {t('home.contractDebt')}{' '}
            <Text style={styles.contractValue}>{formatMoney(contract.debt)}</Text>
          </Text>
        </Pressable>
      ) : null}

      {shipment ? (
        <ShipmentCard
          shipment={shipment}
          more={more + others.length}
          onPress={() => openShipment(shipment)}
          onMore={() => router.push('/orders')}
        />
      ) : null}

      <View style={styles.actions}>
        {actions.map((a, i) => {
          const primary = i === 0;
          return (
            <Pressable
              key={a.key}
              onPress={() => {
                haptics.select();
                router.push(a.href);
              }}
              accessibilityRole="button"
              accessibilityLabel={a.a11y ?? a.label}
              style={({ pressed }) => [
                styles.action,
                primary ? styles.actionPrimary : styles.actionGlass,
                pressed && styles.pressed,
              ]}
            >
              <a.icon color={primary ? colors.brand : onDark.text} size={18} strokeWidth={2.3} />
              <Text
                style={[styles.actionLabel, { color: primary ? colors.brand : onDark.text }]}
                numberOfLines={1}
                importantForAccessibility="no"
              >
                {a.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function statusText(t: TFunction, status: string) {
  return isKnownStatus(status)
    ? t(`orderStatus.${status}`)
    : t(`statusGroup.${describeStatus(status).group}`);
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
  const locale = useLocale();
  const stage = shipmentStage(shipment.phase, shipment.status);
  const { group } = describeStatus(shipment.status);
  const problem = shipment.phase === 'problem';
  const awaiting = group === 'awaitingPayment' || group === 'preparing';
  // Пока посылка не у перевозчика, крупно — что сделать дальше, а не название этапа.
  const nextStep =
    group === 'awaitingPayment'
      ? t('home.needPay')
      : group === 'preparing'
        ? t('home.needFinish')
        : group === 'paymentReview'
          ? t('home.paymentReview')
          : null;
  const stages = [t('home.stage1'), t('home.stage2'), t('home.stage3'), t('home.stage4')];
  const number = shipment.trackingNumber;

  const eta = shipment.etaTo ? formatDate(shipment.etaTo, locale) : null;
  const from = cityLabel(shipment.from, locale);
  const to = cityLabel(shipment.to, locale);

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityHint={awaiting ? t('home.continueHint') : t('home.openTracking')}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
      >
        <View style={styles.cardHead}>
          <Text style={styles.route} numberOfLines={1}>
            {from} → {to}
          </Text>
        </View>
        <View style={styles.statusRow}>
          <BrandPill>{statusText(t, shipment.status)}</BrandPill>
          <Text style={styles.number} numberOfLines={1}>
            {[number, shipment.carrierName].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View style={styles.etaRow}>
          <Text style={styles.eta} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {eta ?? nextStep ?? stages[stage - 1]}
          </Text>
          {eta ? (
            <Text style={styles.etaLabel} numberOfLines={1}>
              {t('home.eta')}
            </Text>
          ) : null}
        </View>
        <RouteProgress
          stage={stage}
          problem={problem}
          labels={[from, stages[stage - 1] ?? '', to]}
          accessibilityLabel={stages[stage - 1]}
        />
      </Pressable>

      {more > 0 ? (
        <Pressable
          onPress={onMore}
          accessibilityRole="button"
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        >
          <Text style={styles.moreText}>{t('home.moreActive', { count: more })}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    marginBottom: spacing.lg,
    gap: spacing.md,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  overscroll: { position: 'absolute', left: 0, right: 0, top: -1000, height: 1000 },
  backdrop: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingLeft: screenPadding - spacing.md,
  },
  greetingBox: { flex: 1 },
  hello: { fontFamily: fonts.semibold, fontSize: 14, color: onDark.textSecondary },
  name: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.5,
    color: onDark.text,
  },
  avatarCircle: {
    width: ROUND,
    height: ROUND,
    borderRadius: ROUND / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onDark.text,
  },
  avatar: { fontFamily: fonts.display, fontSize: 15 },
  contract: { marginTop: -spacing.xs, paddingLeft: screenPadding - spacing.md },
  contractLabel: { color: onDark.textSecondary },
  contractValue: {
    fontFamily: fonts.displaySemibold,
    fontVariant: ['tabular-nums'],
    color: onDark.text,
  },
  card: {
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  cardBody: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: 14 },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  route: {
    flexShrink: 1,
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 23,
    color: onDark.text,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  number: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    color: onDark.textSecondary,
  },
  etaRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
    marginTop: 12,
    marginBottom: 14,
  },
  eta: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
    color: onDark.text,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  etaLabel: { fontFamily: fonts.semibold, fontSize: 14, color: onDark.textSecondary },
  more: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: glass.onDark.border,
  },
  moreText: { fontFamily: fonts.semibold, fontSize: 15, color: onDark.text },
  actions: { flexDirection: 'row', gap: spacing.xs },
  action: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionPrimary: { backgroundColor: onDark.text, boxShadow: '0 6px 16px rgba(16,30,90,0.2)' },
  actionGlass: {
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  actionLabel: { fontFamily: fonts.extrabold, fontSize: 14 },
  pressed: { opacity: 0.8 },
});
