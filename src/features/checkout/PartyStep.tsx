import { BookUser } from 'lucide-react-native';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { AddressFields } from '@/features/address/AddressFields';
import type { AddressFormValues } from '@/features/address/addressForm';
import { formatPhone } from '@/lib/format';
import { fieldError } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { Chip, Text, TextField, screenPadding, spacing } from '@/ui';

import { partyFromSaved, type PartyFormValues } from './checkoutForm';
import { ToggleRow } from './components';

type AddressEntry = components['schemas']['AddressEntryResponse'];

/**
 * Отправитель или получатель: адресная книга (чипы), имя, телефон, ИИН/БИН, адрес по полям
 * со Smart Paste. Город задан маршрутом расчёта и не меняется.
 */
export function PartyStep({
  form,
  addresses,
  cityLocked = true,
  showSaveToBook = true,
}: {
  form: UseFormReturn<PartyFormValues>;
  addresses: AddressEntry[];
  /** В оформлении город задан маршрутом; в адресной книге — выбирается. */
  cityLocked?: boolean;
  /** «Сохранить в адресную книгу» — не нужен, когда запись и так создаётся в книге. */
  showSaveToBook?: boolean;
}) {
  const { t } = useTranslation();
  const { control, formState, getValues, reset } = form;
  const err = (name: keyof PartyFormValues) => fieldError(t, formState.errors[name]);

  return (
    <View style={styles.root}>
      {addresses.length > 0 ? (
        <View style={styles.book}>
          <Text variant="label" tone="muted">
            {t('checkout.fromBook')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bookScroll}
            contentContainerStyle={styles.bookRow}
          >
            {addresses.map((a) => (
              <Chip
                key={a.id}
                height={36}
                icon={BookUser}
                label={a.label || a.full_name}
                onPress={() => {
                  haptics.select();
                  reset(partyFromSaved(a, getValues('city')), { keepDefaultValues: true });
                }}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <Controller
        control={control}
        name="fullName"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('checkout.fullName')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err('fullName')}
            autoCapitalize="words"
            textContentType="name"
            autoComplete="name"
          />
        )}
      />
      <Controller
        control={control}
        name="phone"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('checkout.phone')}
            placeholder="+7 701 000 00 00"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={() => {
              field.onChange(formatPhone(field.value));
              field.onBlur();
            }}
            error={err('phone')}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
          />
        )}
      />
      <Controller
        control={control}
        name="taxId"
        render={({ field }) => (
          <TextField
            ref={field.ref}
            label={t('checkout.taxId')}
            value={field.value}
            onChangeText={(v) => field.onChange(v.replace(/\D/g, ''))}
            onBlur={field.onBlur}
            error={err('taxId')}
            hint={err('taxId') ? undefined : t('checkout.taxIdHint')}
            keyboardType="number-pad"
            maxLength={12}
          />
        )}
      />

      <AddressFields
        form={form as unknown as UseFormReturn<AddressFormValues>}
        cityLocked={cityLocked}
        onPhone={(phone) => form.setValue('phone', formatPhone(phone), { shouldDirty: true })}
      />

      {showSaveToBook ? (
        <Controller
          control={control}
          name="saveToBook"
          render={({ field }) => (
            <ToggleRow
              title={t('checkout.saveToBook')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  book: { gap: spacing.xs },
  bookScroll: { marginHorizontal: -screenPadding },
  bookRow: { gap: spacing.xs, paddingHorizontal: screenPadding },
});
