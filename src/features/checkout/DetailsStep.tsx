import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useLocale } from '@/i18n/useLocale';
import { formatDate } from '@/lib/format';
import { fieldError } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { Chip, Text, TextField, screenPadding, spacing, useColors } from '@/ui';

import { PICKUP_SLOTS, isoDay, pickupDays, type DetailsFormValues } from './checkoutForm';
import { ToggleRow } from './components';

const WEEKDAYS = {
  ru: ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'],
  kk: ['жс', 'дс', 'сс', 'ср', 'бс', 'жм', 'сн'],
} as const;

/**
 * Детали отправления: вложение, объявленная ценность, услуги (строки с переключателем)
 * и вызов курьера к отправителю — дата и окно чипами (только Azimuth и CSE).
 */
export function DetailsStep({
  form,
  pickup,
}: {
  form: UseFormReturn<DetailsFormValues>;
  /** Перевозчик умеет забирать посылку курьером. */
  pickup: boolean;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  const { control, formState, setValue } = form;
  const err = (name: keyof DetailsFormValues) => fieldError(t, formState.errors[name]);
  const [pickupRequested, pickupDate, pickupSlot] = useWatch({
    control,
    name: ['pickupRequested', 'pickupDate', 'pickupSlot'],
  });
  const opts = { shouldDirty: true, shouldValidate: formState.isSubmitted };

  return (
    <View style={styles.root}>
      <Controller
        control={control}
        name="contents"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('checkout.contents')}
            placeholder={t('checkout.contentsPlaceholder')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err('contents')}
            maxLength={255}
          />
        )}
      />
      <Controller
        control={control}
        name="declaredValue"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('checkout.declaredValue')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err('declaredValue')}
            hint={err('declaredValue') ? undefined : t('checkout.declaredValueHint')}
            keyboardType="decimal-pad"
            maxLength={12}
          />
        )}
      />

      <View>
        <Text variant="section" accessibilityRole="header" style={styles.section}>
          {t('checkout.extras')}
        </Text>
        <Controller
          control={control}
          name="insurance"
          render={({ field }) => (
            <ToggleRow
              title={t('checkout.insurance')}
              hint={t('checkout.insuranceHint')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={control}
          name="fragile"
          render={({ field }) => (
            <ToggleRow
              title={t('checkout.fragile')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={control}
          name="callBeforeDelivery"
          render={({ field }) => (
            <ToggleRow
              title={t('checkout.callBeforeDelivery')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        {pickup ? (
          <Controller
            control={control}
            name="pickupRequested"
            render={({ field }) => (
              <ToggleRow
                title={t('checkout.pickup')}
                hint={t('checkout.pickupHint')}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        ) : null}
      </View>

      {pickup && pickupRequested ? (
        <View style={styles.pickup}>
          <Text variant="bodyStrong">{t('checkout.pickupDate')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.scroll}
            contentContainerStyle={styles.chips}
            accessibilityRole="radiogroup"
          >
            {pickupDays().map((d) => {
              const value = isoDay(d);
              return (
                <Chip
                  key={value}
                  variant="outline"
                  label={`${WEEKDAYS[locale][d.getDay()]}, ${formatDate(d, locale)}`}
                  selected={pickupDate === value}
                  onPress={() => {
                    haptics.select();
                    setValue('pickupDate', value, opts);
                  }}
                />
              );
            })}
          </ScrollView>
          {err('pickupDate') ? (
            <Text variant="caption" style={{ color: colors.danger }}>
              {err('pickupDate')}
            </Text>
          ) : null}

          <Text variant="bodyStrong" style={styles.slotTitle}>
            {t('checkout.pickupSlot')}
          </Text>
          <View style={styles.slots} accessibilityRole="radiogroup">
            {PICKUP_SLOTS.map((slot) => (
              <Chip
                key={slot}
                variant="outline"
                stretch
                label={slot.replace('-', '–')}
                selected={pickupSlot === slot}
                onPress={() => {
                  haptics.select();
                  setValue('pickupSlot', slot, opts);
                }}
              />
            ))}
          </View>
          {err('pickupSlot') ? (
            <Text variant="caption" style={{ color: colors.danger }}>
              {err('pickupSlot')}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  section: { marginTop: spacing.xs, marginBottom: spacing.xxs },
  pickup: { gap: spacing.xs },
  scroll: { marginHorizontal: -screenPadding },
  chips: { gap: spacing.xs, paddingHorizontal: screenPadding },
  slotTitle: { marginTop: spacing.xs },
  slots: { flexDirection: 'row', gap: spacing.xs },
});
