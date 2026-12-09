import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import { Package, Plus, Trash2 } from '@/ui/icons';
import { useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CheckRow } from '@/features/checkout/components';
import { PartyStep } from '@/features/checkout/PartyStep';
import { emptyParty, partySchema, type PartyFormValues } from '@/features/checkout/checkoutForm';
import { useAddressBook, useProfile } from '@/features/profile/useProfile';
import { SIZE_PRESETS, type SizePreset } from '@/features/quote/quoteForm';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatMoney, formatPhone } from '@/lib/format';
import { fieldError, onInvalidForm } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  BrandFormScreen,
  BrandPill,
  BrandSteps,
  Button,
  Chip,
  ListGroup,
  ListRow,
  RequestError,
  StateView,
  Text,
  TextField,
  radii,
  screenPadding,
  spacing,
  useColors,
} from '@/ui';

import {
  BATCH_MAX_ROWS,
  batchReady,
  batchTotal,
  chosenQuote,
  emptyParcel,
  parcelSchema,
  toBatchCreateRequest,
  toBatchQuoteRequest,
  useBatchDraft,
  type BatchRow,
  type ParcelValues,
} from './batchForm';
import { useBatchQuote, useCreateBatch, type BatchQuoteResult } from './useBatches';

type Step = 'sender' | 'rows' | 'row' | 'review';
const SIZES: SizePreset[] = ['S', 'M', 'L'];

/**
 * «Несколько отправлений» (ТЗ 6.4.7): один отправитель, до 50 получателей, тарифы одним расчётом.
 *   отправитель → получатели (список, добавить/изменить) → расчёт и выбор тарифа по строкам → оформить.
 * Загрузка Excel-шаблона — на сайте: на телефоне его неудобно заполнять.
 */
export function BatchNewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useLocale();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const profile = useProfile().data;
  const addresses = useAddressBook(signedIn).data ?? [];
  const { sender, rows, setSender, saveRow, removeRow, reset } = useBatchDraft();
  const [step, setStep] = useState<Step>(sender ? 'rows' : 'sender');
  const [editing, setEditing] = useState<BatchRow | null>(null);
  const [results, setResults] = useState<BatchQuoteResult[]>([]);
  const [choices, setChoices] = useState<Record<number, number | undefined>>({});
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const quote = useBatchQuote();
  const create = useCreateBatch();

  const senderForm = useForm<PartyFormValues>({
    resolver: zodResolver(partySchema),
    defaultValues: sender ?? {
      ...emptyParty(''),
      fullName: profile?.company_name || profile?.full_name || '',
      phone: profile?.phone ? formatPhone(profile.phone) : '',
      taxId: profile?.tax_id ?? '',
    },
  });

  if (!signedIn) return <Redirect href="/sign-in" />;

  const exit = () => (router.canGoBack() ? router.back() : router.replace('/batches'));
  const back = () => {
    if (step === 'row') setStep('rows');
    else if (step === 'review') setStep('rows');
    else if (step === 'rows') setStep('sender');
    else exit();
  };

  const submitSender = senderForm.handleSubmit((v) => {
    setSender(v);
    setStep('rows');
  }, onInvalidForm);

  const calculate = async () => {
    if (!sender || rows.length === 0) return;
    try {
      const res = await quote.mutateAsync(toBatchQuoteRequest(sender.city.trim(), rows));
      setResults(res.rows);
      setChoices({});
      setStep('review');
    } catch {
      haptics.error();
    }
  };

  const ready = batchReady(rows, results);
  const total = batchTotal(results, choices);

  const submit = async () => {
    if (!sender || !ready) return;
    if (!consent) {
      setConsentError(true);
      haptics.error();
      return;
    }
    try {
      const batch = await create.mutateAsync(
        toBatchCreateRequest(sender, rows, results, choices, consent),
      );
      haptics.success();
      reset();
      router.replace({ pathname: '/batches/[id]', params: { id: String(batch.id) } });
    } catch {
      haptics.error();
    }
  };

  if (step === 'row') {
    return (
      <RowEditor
        row={editing}
        addresses={addresses}
        onBack={() => setStep('rows')}
        onSave={(row) => {
          saveRow(row);
          setResults([]);
          setStep('rows');
        }}
        onDelete={
          editing
            ? () => {
                removeRow(editing.key);
                setResults([]);
                setStep('rows');
              }
            : undefined
        }
      />
    );
  }

  const title = t('batches.newTitle');
  const stepLabel =
    step === 'sender'
      ? t('batches.stepSender')
      : step === 'rows'
        ? t('batches.stepRows')
        : t('batches.stepReview');

  let footer: ReactNode;
  let body: ReactNode;
  if (step === 'sender') {
    footer = <Button title={t('checkout.next')} onPress={() => void submitSender()} />;
    body = (
      <PartyStep
        form={senderForm}
        addresses={addresses}
        cityLocked={false}
        showSaveToBook={false}
      />
    );
  } else if (step === 'rows') {
    footer = (
      <Button
        title={t('batches.calculate', { count: rows.length })}
        disabled={rows.length === 0}
        loading={quote.isPending}
        onPress={() => void calculate()}
      />
    );
    body = (
      <>
        <Text tone="muted">
          {t('batches.from', { city: cityLabel(sender?.city ?? '', locale) || sender?.city || '' })}
        </Text>
        {rows.length === 0 ? (
          <StateView kind="empty" title={t('batches.noRows')} text={t('batches.noRowsText')} />
        ) : (
          <ListGroup>
            {rows.map((r) => (
              <ListRow
                key={r.key}
                icon={Package}
                title={r.recipient.fullName}
                value={`${cityLabel(r.recipient.city, locale) || r.recipient.city} · ${r.parcel.weightKg} ${t('batches.kg')}`}
                onPress={() => {
                  setEditing(r);
                  setStep('row');
                }}
              />
            ))}
          </ListGroup>
        )}
        <Button
          variant="secondary"
          icon={Plus}
          title={t('batches.addRow')}
          disabled={rows.length >= BATCH_MAX_ROWS}
          onPress={() => {
            setEditing(null);
            setStep('row');
          }}
        />
        <Text variant="label" tone="muted">
          {t('batches.limit', { max: BATCH_MAX_ROWS })}
        </Text>
        <RequestError error={quote.error} />
      </>
    );
  } else {
    footer = (
      <Button
        title={t('batches.create', { count: rows.length, total: formatMoney(total) })}
        disabled={!ready}
        loading={create.isPending}
        onPress={() => void submit()}
      />
    );
    body = (
      <>
        {rows.map((r, index) => (
          <ReviewRow
            key={r.key}
            row={r}
            result={results.find((x) => x.index === index)}
            choice={choices[index]}
            onChoose={(id) => setChoices((c) => ({ ...c, [index]: id }))}
            onEdit={() => {
              setEditing(r);
              setStep('row');
            }}
          />
        ))}
        {!ready ? <Text tone="muted">{t('batches.fixErrors')}</Text> : null}
        <CheckRow
          label={t('checkout.pdConsent')}
          checked={consent}
          onChange={(next) => {
            setConsent(next);
            if (next) setConsentError(false);
          }}
          error={consentError ? t('validation.pdConsent') : undefined}
        />
        <RequestError error={create.error} />
      </>
    );
  }

  return (
    <StepLayout
      title={stepLabel}
      subtitle={title}
      current={step === 'sender' ? 1 : step === 'rows' ? 2 : 3}
      onBack={back}
      footer={footer}
    >
      {body}
    </StepLayout>
  );
}

function StepLayout({
  title,
  subtitle,
  current,
  onBack,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  current: number;
  onBack: () => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const labels = [t('batches.stepSender'), t('batches.stepRows'), t('batches.stepReview')];
  return (
    <BrandFormScreen
      title={title}
      subtitle={subtitle}
      onBack={onBack}
      close={current === 1}
      right={<BrandPill>{t('checkout.stepShort', { n: current, total: labels.length })}</BrandPill>}
      hero={<BrandSteps labels={labels} current={current} />}
      footer={<View style={styles.footer}>{footer}</View>}
    >
      {children}
    </BrandFormScreen>
  );
}

function ReviewRow({
  row,
  result,
  choice,
  onChoose,
  onEdit,
}: {
  row: BatchRow;
  result: BatchQuoteResult | undefined;
  choice: number | undefined;
  onChoose: (id: number) => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  const chosen = chosenQuote(result, choice);
  // Четыре самых дешёвых варианта — чипами; больше на телефоне не читается.
  const options = [...(result?.quotes ?? [])]
    .filter((q) => q.id != null)
    .sort((a, b) => Number(a.price) - Number(b.price))
    .slice(0, 4);
  return (
    <View style={[styles.card, { borderColor: colors.line }]}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {row.recipient.fullName}
          </Text>
          <Text variant="label" tone="muted" numberOfLines={1}>
            {cityLabel(row.recipient.city, locale) || row.recipient.city} · {row.parcel.weightKg}{' '}
            {t('batches.kg')} · {t('quote.quantity')}: {row.parcel.quantity}
          </Text>
        </View>
        <Button variant="ghost" title={t('batches.edit')} onPress={onEdit} />
      </View>
      {result?.error || options.length === 0 ? (
        <Text variant="label" style={{ color: colors.danger }}>
          {result?.error || t('batches.noTariffs')}
        </Text>
      ) : (
        <View style={styles.chips} accessibilityRole="radiogroup">
          {options.map((q) => (
            <Chip
              key={q.id}
              variant="outline"
              label={`${q.carrier_name} · ${formatMoney(q.price)}`}
              selected={chosen?.id === q.id}
              onPress={() => {
                haptics.select();
                if (q.id != null) onChoose(q.id);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/** Получатель и его посылка: адрес — общей формой оформления, посылка — размер, вес, места. */
function RowEditor({
  row,
  addresses,
  onBack,
  onSave,
  onDelete,
}: {
  row: BatchRow | null;
  addresses: Parameters<typeof PartyStep>[0]['addresses'];
  onBack: () => void;
  onSave: (row: Omit<BatchRow, 'key'> & { key?: string }) => void;
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const recipient = useForm<PartyFormValues>({
    resolver: zodResolver(partySchema),
    defaultValues: row?.recipient ?? emptyParty(''),
  });
  const parcel = useForm<ParcelValues>({
    resolver: zodResolver(parcelSchema),
    defaultValues: row?.parcel ?? emptyParcel(),
  });
  const err = (name: keyof ParcelValues) => fieldError(t, parcel.formState.errors[name]);

  const save = async () => {
    const [okRecipient, okParcel] = await Promise.all([recipient.trigger(), parcel.trigger()]);
    if (!okRecipient || !okParcel) {
      onInvalidForm();
      return;
    }
    onSave({ key: row?.key, recipient: recipient.getValues(), parcel: parcel.getValues() });
  };

  return (
    <StepLayout
      title={row ? t('batches.editRow') : t('batches.addRow')}
      subtitle={t('batches.newTitle')}
      current={2}
      onBack={onBack}
      footer={<Button title={t('profile.save')} onPress={() => void save()} />}
    >
      <PartyStep form={recipient} addresses={addresses} cityLocked={false} showSaveToBook={false} />

      <Text variant="section" accessibilityRole="header">
        {t('batches.parcel')}
      </Text>
      <Controller
        control={parcel.control}
        name="size"
        render={({ field }) => (
          <View style={styles.chips} accessibilityRole="radiogroup">
            {SIZES.map((s) => (
              <Chip
                key={s}
                variant="outline"
                stretch
                label={`${s} · ${t('quote.presetLimit', { kg: SIZE_PRESETS[s].limitKg })}`}
                selected={field.value === s}
                onPress={() => {
                  haptics.select();
                  field.onChange(s);
                  parcel.setValue('weightKg', SIZE_PRESETS[s].weightKg);
                }}
              />
            ))}
          </View>
        )}
      />
      <View style={styles.pair}>
        <Controller
          control={parcel.control}
          name="weightKg"
          render={({ field }) => (
            <View style={styles.flex}>
              <TextField
                label={t('quote.weight')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err('weightKg')}
                keyboardType="decimal-pad"
                maxLength={7}
              />
            </View>
          )}
        />
        <Controller
          control={parcel.control}
          name="quantity"
          render={({ field }) => (
            <View style={styles.flex}>
              <TextField
                label={t('quote.quantity')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err('quantity')}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          )}
        />
      </View>
      <Controller
        control={parcel.control}
        name="contents"
        render={({ field }) => (
          <TextField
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
      {onDelete ? (
        <Button variant="ghost" icon={Trash2} title={t('batches.removeRow')} onPress={onDelete} />
      ) : null}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
  content: { gap: spacing.md },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pair: { flexDirection: 'row', gap: spacing.xs },
  flex: { flex: 1 },
});
