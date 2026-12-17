import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { CircleAlert, FileUp, Package, Plus, Share2, Trash2 } from '@/ui/icons';
import { useMemo, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { CheckRow } from '@/features/checkout/components';
import { PartyStep } from '@/features/checkout/PartyStep';
import { emptyParty, partySchema, type PartyFormValues } from '@/features/checkout/checkoutForm';
import { useAddressBook, useProfile } from '@/features/profile/useProfile';
import { tariffTitle } from '@/features/quote/components/TariffCard';
import { SIZE_PRESETS, type SizePreset } from '@/features/quote/quoteForm';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatMoney, formatPhone } from '@/lib/format';
import { fieldError, hasShownErrors, onInvalidForm, passesValidation } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { useAndroidBack } from '@/lib/useAndroidBack';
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
  MAX_EXCEL_BYTES,
  XLSX_MIME,
  isRowComplete,
  useParseExcel,
  useShareExcelTemplate,
} from './batchExcel';
import {
  BATCH_MAX_ROWS,
  batchReady,
  batchTotal,
  choicesFor,
  chosenQuote,
  commonCarriers,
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
 * Получателей можно загрузить из Excel (шаблон — там же): незаполненные строки отмечаются в списке.
 */
export function BatchNewScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useLocale();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const profile = useProfile().data;
  const addresses = useAddressBook(signedIn).data ?? [];
  const colors = useColors();
  const { sender, rows, setSender, saveRow, addRows, removeRow, reset } = useBatchDraft();
  const [step, setStep] = useState<Step>(sender ? 'rows' : 'sender');
  const [editing, setEditing] = useState<BatchRow | null>(null);
  const [results, setResults] = useState<BatchQuoteResult[]>([]);
  const [choices, setChoices] = useState<Record<number, number | undefined>>({});
  /** Тариф для всего пакета: 'auto' — самый дешёвый, код перевозчика или null (выбран вручную). */
  const [forAll, setForAll] = useState<string | null>('auto');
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

  const carriers = commonCarriers(results);

  const exit = () => (router.canGoBack() ? router.back() : router.replace('/batches'));
  const back = () => {
    if (step === 'row') setStep('rows');
    else if (step === 'review') setStep('rows');
    else if (step === 'rows') setStep('sender');
    else exit();
  };
  useAndroidBack(back);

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
      setForAll('auto');
      setStep('review');
    } catch {
      haptics.error();
    }
  };

  const incomplete = useMemo(
    () => new Set(rows.filter((r) => !isRowComplete(r)).map((r) => r.key)),
    [rows],
  );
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

  if (!signedIn) return <Redirect href="/sign-in" />;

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
        disabled={rows.length === 0 || incomplete.size > 0}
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
                icon={incomplete.has(r.key) ? CircleAlert : Package}
                title={r.recipient.fullName || t('batches.noName')}
                value={
                  incomplete.has(r.key)
                    ? t('batches.rowIncomplete')
                    : `${cityLabel(r.recipient.city, locale) || r.recipient.city} · ${r.parcel.weightKg} ${t('batches.kg')}`
                }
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
        {incomplete.size > 0 ? (
          <Text variant="label" style={{ color: colors.danger }}>
            {t('batches.incompleteHint', { count: incomplete.size })}
          </Text>
        ) : null}
        {rows.length < BATCH_MAX_ROWS ? (
          <ExcelImport
            free={BATCH_MAX_ROWS - rows.length}
            onRows={(next) => {
              addRows(next);
              setResults([]);
            }}
          />
        ) : null}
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
        {rows.length > 1 && carriers.length > 0 ? (
          <View style={styles.forAll}>
            <Text variant="section" accessibilityRole="header">
              {t('batches.tariffFor')}
            </Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {[null, ...carriers].map((c) => (
                <Chip
                  key={c?.code ?? 'auto'}
                  variant="outline"
                  label={c?.name ?? t('batches.autoCheapest')}
                  selected={forAll === (c?.code ?? 'auto')}
                  onPress={() => {
                    haptics.select();
                    setForAll(c?.code ?? 'auto');
                    setChoices(choicesFor(results, c?.code ?? null));
                  }}
                />
              ))}
            </View>
            <Text variant="label" tone="muted">
              {t('batches.perRow')}
            </Text>
          </View>
        ) : null}
        {rows.map((r, index) => (
          <ReviewRow
            key={r.key}
            row={r}
            result={results.find((x) => x.index === index)}
            choice={choices[index]}
            onChoose={(id) => {
              setForAll(null);
              setChoices((c) => ({ ...c, [index]: id }));
            }}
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

/** Получатели из Excel: шаблон — через «Поделиться», заполненный файл — из файлов телефона. */
function ExcelImport({
  free,
  onRows,
}: {
  free: number;
  onRows: (rows: Omit<BatchRow, 'key'>[]) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const template = useShareExcelTemplate();
  const parse = useParseExcel();
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  const pick = async () => {
    setNote(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: XLSX_MIME,
      copyToCacheDirectory: true,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    if ((asset.size ?? 0) > MAX_EXCEL_BYTES) {
      setNote({ text: t('batches.excelTooBig'), error: true });
      haptics.error();
      return;
    }
    try {
      const rows = await parse.mutateAsync({ uri: asset.uri, name: asset.name });
      if (rows.length === 0) {
        setNote({ text: t('batches.excelEmpty'), error: true });
        haptics.error();
        return;
      }
      onRows(rows.slice(0, free));
      haptics.success();
      setNote(
        rows.length > free
          ? {
              text: t('batches.excelTooMany', {
                added: free,
                total: rows.length,
                max: BATCH_MAX_ROWS,
              }),
              error: true,
            }
          : { text: t('batches.excelAdded', { count: rows.length }), error: false },
      );
    } catch {
      haptics.error();
    }
  };

  return (
    <View style={[styles.excel, { backgroundColor: colors.background }]}>
      <Text variant="bodyStrong">{t('batches.excelTitle')}</Text>
      <Text variant="label" tone="muted">
        {t('batches.excelText')}
      </Text>
      <Button
        variant="secondary"
        icon={FileUp}
        title={t('batches.excelPick')}
        loading={parse.isPending}
        onPress={() => void pick()}
      />
      <Button
        variant="ghost"
        icon={Share2}
        title={t('batches.excelTemplate')}
        loading={template.isPending}
        onPress={() => template.mutate()}
      />
      {note ? (
        <Text
          variant="label"
          accessibilityLiveRegion="polite"
          style={{ color: note.error ? colors.danger : colors.text }}
        >
          {note.text}
        </Text>
      ) : null}
      <RequestError error={parse.error ?? template.error} />
    </View>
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
  const sorted = [...(result?.quotes ?? [])]
    .filter((q) => q.id != null)
    .sort((a, b) => Number(a.price) - Number(b.price));
  const cheapest = sorted.slice(0, 4);
  // Выбран перевозчик подороже («Тариф для всех») — его тариф всё равно видно.
  const options =
    chosen && !cheapest.some((q) => q.id === chosen.id)
      ? [chosen, ...cheapest.slice(0, 3)]
      : cheapest;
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
              label={`${tariffTitle(q)} · ${t('tariffs.days', { n: q.eta_days_max })} · ${formatMoney(q.price)}`}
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
  const colors = useColors();
  const recipient = useForm<PartyFormValues>({
    resolver: zodResolver(partySchema),
    defaultValues: row?.recipient ?? emptyParty(''),
  });
  const parcel = useForm<ParcelValues>({
    resolver: zodResolver(parcelSchema),
    defaultValues: row?.parcel ?? emptyParcel(),
    // Фокус — на первой ошибке экрана, а получатель выше посылки.
    shouldFocusError: false,
  });
  const err = (name: keyof ParcelValues) => fieldError(t, parcel.formState.errors[name]);

  const save = async () => {
    const okRecipient = await passesValidation(recipient);
    const okParcel = await passesValidation(parcel);
    if (!okRecipient || !okParcel) {
      const wrong = (['weightKg', 'quantity', 'contents'] as const).find(
        (name) => parcel.getFieldState(name).invalid,
      );
      if (okRecipient && wrong) parcel.setFocus(wrong);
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
      footer={
        <>
          {hasShownErrors(recipient.formState) || hasShownErrors(parcel.formState) ? (
            <Text variant="label" style={{ color: colors.danger }} accessibilityLiveRegion="polite">
              {t('validation.checkFields')}
            </Text>
          ) : null}
          <Button title={t('profile.save')} onPress={() => void save()} />
        </>
      }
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
                ref={field.ref}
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
                ref={field.ref}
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
      {onDelete ? (
        <Button variant="ghost" icon={Trash2} title={t('batches.removeRow')} onPress={onDelete} />
      ) : null}
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs, gap: spacing.xs },
  content: { gap: spacing.md },
  excel: { borderRadius: radii.card, padding: spacing.md, gap: spacing.xs },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.card,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  forAll: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pair: { flexDirection: 'row', gap: spacing.xs },
  flex: { flex: 1 },
});
