import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { fieldError } from '@/lib/forms';
import { TextField, spacing } from '@/ui';

import type { QuoteFormValues } from '../quoteForm';

type NumericField = 'weightKg' | 'quantity' | 'widthCm' | 'heightCm' | 'depthCm';

// Серые плашки «подпись слева, значение справа» — одинаково на iOS и Android (DESIGN.md).
const VARIANT = 'filled';

/** Вес и места; свои габариты — по запросу или если размер не из S/M/L. */
export function ParcelFields({
  form,
  showDims,
}: {
  form: UseFormReturn<QuoteFormValues>;
  showDims: boolean;
}) {
  const { t } = useTranslation();

  // Габариты — три поля в ряд: подпись над значением, сбоку «Ширина, см» не помещается.
  const field = (
    name: NumericField,
    label: string,
    {
      decimal = true,
      variant = VARIANT,
    }: { decimal?: boolean; variant?: 'filled' | 'outlined' } = {},
  ) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field: f, fieldState }) => (
        <TextField
          ref={f.ref}
          variant={variant}
          label={label}
          value={f.value}
          onChangeText={f.onChange}
          onBlur={f.onBlur}
          error={fieldError(t, fieldState.error)}
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          maxLength={7}
          returnKeyType="done"
          containerStyle={styles.field}
        />
      )}
    />
  );

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {field('weightKg', t('quote.weight'))}
        {field('quantity', t('quote.quantity'), { decimal: false })}
      </View>
      {showDims ? (
        <View style={styles.row}>
          {field('widthCm', t('quote.width'), { variant: 'outlined' })}
          {field('heightCm', t('quote.height'), { variant: 'outlined' })}
          {field('depthCm', t('quote.depth'), { variant: 'outlined' })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.xs },
  field: { flex: 1 },
});
