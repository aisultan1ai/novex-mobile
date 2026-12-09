import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Package, ScanLine } from '@/ui/icons';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { AuthHeading, AuthScreen, AuthScroll } from '@/features/auth/AuthChrome';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate } from '@/lib/format';
import { fieldError, onInvalidForm } from '@/lib/forms';
import {
  Button,
  GlassIconButton,
  StatusDot,
  Text,
  TextField,
  fonts,
  screenPadding,
  spacing,
  useColors,
} from '@/ui';

import type { ShipmentLiveState } from './liveState';
import { useTrackedShipments } from './trackedShipments';
import { normalizeTrackingNumber } from './usePublicTracking';

const schema = z.object({
  number: z
    .string()
    .transform(normalizeTrackingNumber)
    .pipe(z.string().min(4, 'tracking.errors.empty').max(64, 'tracking.errors.empty')),
});

/**
 * «Отследить по номеру» — экран стека (/track), без входа. Открывается с главной и из заказов.
 *   синяя шапка: «назад», «Где моя посылка?» · белый лист: поле трек-номера со сканером, подсказка
 *   «Недавние» — строки 64 pt: номер, статус точкой и текстом (без сети тоже видны)
 *   футер: «Отследить»
 * Справа в поле — сканер штрихкода с этикетки (/scan).
 */
export function TrackScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const safe = useSafeAreaInsets();
  const params = useLocalSearchParams<{ number?: string }>();
  const recent = useTrackedShipments((s) => s.recent);
  const byNumber = useTrackedShipments((s) => s.byNumber);

  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { number: params.number ?? '' },
  });

  const open = (number: string) =>
    router.push({ pathname: '/tracking/[number]', params: { number } });
  const submit = form.handleSubmit(({ number }) => open(number), onInvalidForm);

  return (
    <AuthScreen
      footer={
        <View style={styles.footer}>
          <Button title={t('tabs.track')} onPress={() => void submit()} />
        </View>
      }
    >
      <View style={[styles.top, { paddingTop: safe.top + spacing.xs }]}>
        <GlassIconButton
          icon={ChevronLeft}
          iconSize={24}
          strokeWidth={2.4}
          accessibilityLabel={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </View>
      <AuthHeading title={t('tracking.title')} text={t('tracking.subtitle')} />
      <AuthScroll>
        <Controller
          control={form.control}
          name="number"
          render={({ field, fieldState }) => (
            <TextField
              ref={field.ref}
              label={t('tracking.numberLabel')}
              icon={Package}
              placeholder={t('tracking.numberPlaceholder')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldError(t, fieldState.error)}
              hint={fieldState.error ? undefined : t('tracking.hint')}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus={!params.number && recent.length === 0}
              returnKeyType="search"
              onSubmitEditing={() => void submit()}
              accessory={
                <Pressable
                  onPress={() => router.push('/scan')}
                  accessibilityRole="button"
                  accessibilityLabel={t('scan.open')}
                  hitSlop={spacing.xs}
                  style={({ pressed }) => [
                    styles.scan,
                    { backgroundColor: colors.selectedFill },
                    pressed && styles.pressed,
                  ]}
                >
                  <ScanLine color={colors.onSelected} size={22} strokeWidth={2.2} />
                </Pressable>
              }
            />
          )}
        />

        {recent.length > 0 ? (
          <View>
            <Text accessibilityRole="header" tone="muted" style={styles.recentTitle}>
              {t('tracking.recent')}
            </Text>
            {recent.map((number) => {
              const item = byNumber[number];
              return item ? (
                <RecentRow key={number} number={number} item={item} onPress={() => open(number)} />
              ) : null;
            })}
          </View>
        ) : null}
      </AuthScroll>
    </AuthScreen>
  );
}

function RecentRow({
  number,
  item,
  onPress,
}: {
  number: string;
  item: ShipmentLiveState;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  // «Жолда · Балқаш» — где посылка сейчас; доставленная — дата вручения.
  const meta = item.deliveredAt
    ? formatDate(item.deliveredAt, locale)
    : item.lastEvent?.location
      ? cityLabel(item.lastEvent.location, locale)
      : cityLabel(item.toCity, locale);
  const label = t(`statusGroup.${item.group}`);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${number}, ${label}, ${meta}`}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.line },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowText} importantForAccessibility="no-hide-descendants">
        <Text style={styles.number} numberOfLines={1}>
          {number}
        </Text>
        <StatusDot status={item.status} label={label} meta={meta} size={7} />
      </View>
      <ChevronRight color={colors.text} size={20} strokeWidth={1.75} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', paddingHorizontal: spacing.md },
  scan: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  recentTitle: { marginTop: spacing.sm, fontFamily: fonts.bold, fontSize: 13 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: 1,
  },
  rowText: { flex: 1, gap: 2, paddingVertical: spacing.xs },
  number: { fontFamily: fonts.extrabold, fontSize: 16, letterSpacing: 0.32 },
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
  flex: { flex: 1 },
});
