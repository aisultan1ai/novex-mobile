import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import { MapPin, Plus } from '@/ui/icons';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import type { components } from '@/api/schema';
import { toAddressLines } from '@/features/address/parseAddress';
import { PartyStep } from '@/features/checkout/PartyStep';
import { emptyParty, partySchema, type PartyFormValues } from '@/features/checkout/checkoutForm';
import { formatPhone, isValidTaxId } from '@/lib/format';
import { onInvalidForm } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  Button,
  ListGroup,
  ListRow,
  RequestError,
  Sheet,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  TextField,
  radii,
  screenPadding,
  spacing,
  useRefreshControl,
} from '@/ui';

import { SubScreen } from './SubScreen';
import { useAddressBook } from './useProfile';
import { useAddAddress, useDeleteAddress } from './useProfileMutations';

type AddressEntry = components['schemas']['AddressEntryResponse'];

/** В книге ИИН/БИН необязателен: у получателя его часто нет на момент записи. */
const bookEntrySchema = partySchema.extend({
  taxId: z
    .string()
    .trim()
    .refine((v) => v === '' || isValidTaxId(v), 'validation.taxId'),
});

export const addressLine = (a: Pick<AddressEntry, 'city' | 'address_line1' | 'address_line2'>) =>
  [a.city, a.address_line1, a.address_line2].filter(Boolean).join(', ');

export function AddressBookScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const book = useAddressBook(signedIn);
  const refreshControl = useRefreshControl(book.refetch);
  const remove = useDeleteAddress();
  const [selected, setSelected] = useState<AddressEntry | null>(null);
  if (!signedIn) return <Redirect href="/sign-in" />;

  const confirmDelete = async () => {
    if (!selected) return;
    try {
      await remove.mutateAsync(selected.id);
      haptics.success();
      setSelected(null);
    } catch {
      haptics.error();
    }
  };

  return (
    <SubScreen
      title={t('profile.addressBook')}
      refreshControl={refreshControl}
      footer={
        <View style={styles.footer}>
          <Button
            variant="secondary"
            icon={Plus}
            title={t('profile.addressAdd')}
            onPress={() => router.push('/profile/address-new')}
          />
        </View>
      }
    >
      {book.isPending ? (
        <SkeletonGroup label={t('common.loading')}>
          <Skeleton height={64} radius={radii.tile} />
          <Skeleton height={64} radius={radii.tile} />
        </SkeletonGroup>
      ) : !book.data ? (
        <StateView kind="error" error={book.error} onRetry={() => void book.refetch()} />
      ) : book.data.length === 0 ? (
        <StateView
          kind="empty"
          title={t('profile.addressEmpty')}
          text={t('profile.addressEmptyText')}
        />
      ) : (
        <ListGroup>
          {book.data.map((a) => (
            <ListRow
              key={a.id}
              icon={MapPin}
              title={a.label || a.full_name}
              value={a.city}
              onPress={() => setSelected(a)}
            />
          ))}
        </ListGroup>
      )}

      <Sheet
        visible={selected !== null}
        onClose={() => setSelected(null)}
        title={selected ? selected.label || selected.full_name : ''}
        message={
          selected
            ? [
                selected.label ? selected.full_name : null,
                formatPhone(selected.phone),
                addressLine(selected),
              ]
                .filter(Boolean)
                .join('\n')
            : undefined
        }
        closeLabel={t('common.close')}
      >
        <Button
          variant="destructive"
          title={t('profile.addressDelete')}
          loading={remove.isPending}
          style={styles.flex}
          onPress={() => void confirmDelete()}
        />
      </Sheet>
      <RequestError error={remove.error} />
    </SubScreen>
  );
}

export function AddressNewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const add = useAddAddress();
  const [label, setLabel] = useState('');
  const form = useForm<PartyFormValues>({
    resolver: zodResolver(bookEntrySchema),
    defaultValues: emptyParty(''),
  });
  if (!signedIn) return <Redirect href="/sign-in" />;

  const save = form.handleSubmit(async (v) => {
    try {
      await add.mutateAsync({
        label: label.trim() || null,
        full_name: v.fullName.trim(),
        phone: formatPhone(v.phone),
        tax_id: v.taxId.trim() || null,
        country: 'KZ',
        city: v.city.trim(),
        ...toAddressLines(v),
        postal_code: v.postalCode.trim() || null,
        is_default: false,
      });
      haptics.success();
      router.back();
    } catch {
      haptics.error();
    }
  }, onInvalidForm);

  return (
    <SubScreen
      title={t('profile.addressNew')}
      footer={
        <View style={styles.footer}>
          <Button title={t('profile.save')} loading={add.isPending} onPress={() => void save()} />
        </View>
      }
    >
      <TextField
        label={t('profile.addressLabel')}
        placeholder={t('profile.addressLabelHint')}
        value={label}
        onChangeText={setLabel}
        maxLength={100}
      />
      <PartyStep form={form} addresses={[]} cityLocked={false} showSaveToBook={false} />
      <Text variant="label" tone="muted">
        {t('profile.addressTaxIdHint')}
      </Text>
      <RequestError error={add.error} />
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
  flex: { flex: 1 },
});
