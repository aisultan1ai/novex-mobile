import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';

import { tariffTitle } from '@/features/quote/components/TariffCard';
import { useAddressBook, useProfile } from '@/features/profile/useProfile';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney } from '@/lib/format';
import { hasShownErrors, onInvalidForm, passesValidation } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { useAndroidBack } from '@/lib/useAndroidBack';
import { describeStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  BottomBar,
  BrandFormScreen,
  BrandPill,
  BrandSteps,
  CarrierLogo,
  RequestError,
  RouteCodes,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  radii,
  spacing,
  useColors,
} from '@/ui';

import {
  STEPS,
  detailsSchema,
  initialDetails,
  initialRecipient,
  initialSender,
  deliveryType,
  isCse,
  routePartySchema,
  supportsPickup,
  toAmount,
  toShipmentDetails,
  withFreshPickup,
  type CheckoutStep,
  type DetailsFormValues,
  type PartyFormValues,
} from './checkoutForm';
import {
  savedProgress,
  useCheckoutProgress,
  useCheckoutProgressHydrated,
  type SavedParty,
} from './checkoutProgress';
import { CheckRow, SummaryBlock } from './components';
import { DetailsStep } from './DetailsStep';
import { PartyStep } from './PartyStep';
import { useCseRecalc, useDraft, useSubmitShipment, type OrderDraft } from './useCheckout';

/** Линия прогресса BottomBar: тарифы — 25 %, четыре шага оформления, оплата — 100 %. */
const PROGRESS: Record<CheckoutStep, number> = {
  sender: 0.4,
  recipient: 0.55,
  details: 0.7,
  review: 0.85,
};

/**
 * Оформление заказа (ТЗ 6.4.5): отправитель → получатель → детали → проверка → «К оплате».
 * Вход по ссылке /checkout/{draftId}: из тарифов, из заказов и с карточки посылки на главной.
 * Заказ, который уже ждёт оплаты, сразу уходит на экран оплаты.
 */
export function CheckoutScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ draftId: string }>();
  const draftId = Number(params.draftId);
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const draft = useDraft(draftId);
  // Незаконченное оформление читается из хранилища асинхронно — без него формы заполнять рано.
  const progressReady = useCheckoutProgressHydrated();

  if (!signedIn) return <Redirect href="/sign-in" />;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!draft.data || !progressReady) {
    return (
      <BrandFormScreen title={t('checkout.title')} onBack={back} scroll={false}>
        {!draft.isError || draft.data ? (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={56} radius={radii.input} />
            <Skeleton height={56} radius={radii.input} />
            <Skeleton height={56} radius={radii.input} />
          </SkeletonGroup>
        ) : (
          <StateView kind="error" error={draft.error} onRetry={() => void draft.refetch()} />
        )}
      </BrandFormScreen>
    );
  }

  const { group } = describeStatus(draft.data.status);
  if (
    group === 'awaitingPayment' ||
    group === 'paymentReview' ||
    draft.data.status === 'ready_for_checkout'
  ) {
    return (
      <Redirect href={{ pathname: '/payment/[draftId]', params: { draftId: String(draftId) } }} />
    );
  }
  if (group !== 'preparing') {
    return draft.data.tracking_number ? (
      <Redirect
        href={{ pathname: '/tracking/[number]', params: { number: draft.data.tracking_number } }}
      />
    ) : (
      <Redirect href="/orders" />
    );
  }

  return <CheckoutFlow draft={draft.data} onExit={back} />;
}

/** Сохранённая сторона без ИИН/БИН → поля формы; ИИН/БИН — из черновика или профиля. */
const restoreParty = (saved: SavedParty, taxId: string): PartyFormValues => ({ ...saved, taxId });

function CheckoutFlow({ draft, onExit }: { draft: OrderDraft; onExit: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile().data;
  const addresses = useAddressBook(true).data ?? [];
  const submit = useSubmitShipment(draft.draft_id);
  const recalc = useCseRecalc(draft.draft_id);
  // Введённое раньше (вышли «назад» или закрыли приложение) — продолжаем с того же шага.
  const [saved] = useState(() => savedProgress(draft.draft_id));
  const saveProgress = useCheckoutProgress((s) => s.save);
  const clearProgress = useCheckoutProgress((s) => s.clear);
  const [step, setStep] = useState<CheckoutStep>(saved?.step ?? 'sender');
  const [prevProgress, setPrevProgress] = useState(saved ? PROGRESS[saved.step] : 0.25);
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const sender = useForm<PartyFormValues>({
    resolver: zodResolver(routePartySchema),
    defaultValues: saved
      ? restoreParty(saved.sender, initialSender(draft, profile).taxId)
      : initialSender(draft, profile),
  });
  const recipient = useForm<PartyFormValues>({
    resolver: zodResolver(routePartySchema),
    defaultValues: saved
      ? restoreParty(saved.recipient, initialRecipient(draft).taxId)
      : initialRecipient(draft),
  });
  const details = useForm<DetailsFormValues>({
    resolver: zodResolver(detailsSchema),
    // Прогресс из прошлой версии приложения может не знать новых полей — дополняем из черновика.
    defaultValues: saved
      ? withFreshPickup({ ...initialDetails(draft), ...saved.details })
      : initialDetails(draft),
  });

  // Профиль приходит позже черновика — подставляем контакт отправителя, пока его не трогали;
  // в восстановленной форме — только ИИН/БИН, который на устройстве не хранится.
  useEffect(() => {
    if (!profile || draft.sender) return;
    if (!saved && !sender.formState.isDirty) {
      sender.reset(initialSender(draft, profile));
    } else if (saved && !sender.getValues('taxId') && profile.tax_id) {
      sender.setValue('taxId', profile.tax_id);
    }
  }, [profile, draft, sender, saved]);

  const remember = useCallback(
    (at: CheckoutStep) =>
      saveProgress(draft.draft_id, {
        step: at,
        sender: sender.getValues(),
        recipient: recipient.getValues(),
        details: details.getValues(),
      }),
    [saveProgress, draft.draft_id, sender, recipient, details],
  );

  // Приложение ушло в фон — его могут выгрузить: сохраняем текущий шаг.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') remember(step);
    });
    return () => sub.remove();
  }, [remember, step]);

  // CSE: цена зависит от страховки, объявленной ценности и пунктов CSE — пересчёт через 500 мс после изменения.
  const [insurance, declaredValue, senderPvz, recipientPvz] = useWatch({
    control: details.control,
    name: ['insurance', 'declaredValue', 'senderPvz', 'recipientPvz'],
  });
  const delivery = deliveryType({ senderPvz, recipientPvz }, isCse(draft.carrier_code_snapshot));
  const cse = isCse(draft.carrier_code_snapshot);
  const recalcMutate = recalc.mutate;
  // Последняя пересчитанная цена держится, пока идёт следующий запрос, — итог не мигает к базовой.
  const [recalculatedPrice, setRecalculatedPrice] = useState<number | null>(null);
  // Ответ на устаревший запрос (клиент уже изменил поля) не применяем: важен только последний.
  const recalcSeq = useRef(0);
  useEffect(() => {
    if (!cse) return;
    // Сумму с ошибкой не отправляем — поле подсветит проверка формы.
    if (declaredValue.trim() && !Number.isFinite(toAmount(declaredValue))) return;
    const timer = setTimeout(() => {
      const seq = ++recalcSeq.current;
      recalcMutate(
        {
          delivery_type: delivery,
          insurance,
          declared_value: toAmount(declaredValue),
        },
        {
          onSuccess: (data) => {
            if (seq === recalcSeq.current) {
              setRecalculatedPrice(data.recalculated ? Number(data.price) : null);
            }
          },
          // Ошибка или «не пересчитано» — показываем цену черновика (ТЗ 5.6).
          onError: () => {
            if (seq === recalcSeq.current) setRecalculatedPrice(null);
          },
        },
      );
    }, 500);
    return () => clearTimeout(timer);
  }, [cse, insurance, declaredValue, delivery, recalcMutate]);

  const base = Number(draft.price_snapshot);
  const recalculated = cse ? recalculatedPrice : null;
  const total = recalculated ?? base;
  const changed = recalculated !== null && Math.round(recalculated) !== Math.round(base);

  const index = STEPS.indexOf(step);
  const go = (next: CheckoutStep) => {
    remember(next);
    setPrevProgress(PROGRESS[step]);
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const goBack = () => {
    if (index > 0) return go(STEPS[index - 1]!);
    remember('sender');
    onExit();
  };

  useAndroidBack(goBack);

  const next = async () => {
    if (step === 'sender') {
      if (await passesValidation(sender)) go('recipient');
      else onInvalidForm();
    } else if (step === 'recipient') {
      if (await passesValidation(recipient)) go('details');
      else onInvalidForm();
    } else if (step === 'details') {
      if (await passesValidation(details)) go('review');
      else onInvalidForm();
    } else {
      if (!consent) {
        setConsentError(true);
        onInvalidForm();
        return;
      }
      try {
        await submit.mutateAsync(
          toShipmentDetails(draft, {
            sender: sender.getValues(),
            recipient: recipient.getValues(),
            details: details.getValues(),
            pdConsent: consent,
          }),
        );
        haptics.success();
        clearProgress(draft.draft_id);
        router.replace({
          pathname: '/payment/[draftId]',
          params: { draftId: String(draft.draft_id) },
        });
      } catch {
        haptics.error();
      }
    }
  };

  // Поле с ошибкой может быть за краем экрана — причина видна и рядом с кнопкой.
  const shownErrors = {
    sender: hasShownErrors(sender.formState),
    recipient: hasShownErrors(recipient.formState),
    details: hasShownErrors(details.formState),
    review: consentError,
  }[step];

  const stepNames: Record<CheckoutStep, string> = {
    sender: t('checkout.steps.sender'),
    recipient: t('checkout.steps.recipient'),
    details: t('checkout.steps.details'),
    review: t('checkout.steps.review'),
  };

  return (
    <BrandFormScreen
      title={stepNames[step]}
      onBack={goBack}
      right={
        <BrandPill>{t('checkout.stepShort', { n: index + 1, total: STEPS.length })}</BrandPill>
      }
      hero={
        <BrandSteps labels={STEPS.map((s) => t(`checkout.stepsShort.${s}`))} current={index + 1} />
      }
      scrollRef={scrollRef}
      footer={
        <BottomBar
          totalLabel={t('tariffs.total')}
          total={formatMoney(total)}
          note={
            changed ? (
              <>
                {t('checkout.wasPrice')}{' '}
                <Text variant="caption" tone="muted" style={styles.strike}>
                  {formatMoney(base)}
                </Text>
              </>
            ) : undefined
          }
          error={
            shownErrors
              ? t(step === 'review' ? 'validation.pdConsent' : 'validation.checkFields')
              : undefined
          }
          progress={PROGRESS[step]}
          progressFrom={prevProgress}
          cta={{
            title: step === 'review' ? t('checkout.toPayment') : t('checkout.next'),
            loading: submit.isPending,
            onPress: () => void next(),
          }}
        />
      }
    >
      {step === 'sender' ? (
        <PartyStep key="sender" form={sender} addresses={addresses} />
      ) : step === 'recipient' ? (
        <PartyStep key="recipient" form={recipient} addresses={addresses} />
      ) : step === 'details' ? (
        <DetailsStep
          form={details}
          pickup={supportsPickup(draft.carrier_code_snapshot)}
          cse={cse ? { from: draft.from_city_snapshot, to: draft.to_city_snapshot } : undefined}
        />
      ) : (
        <Review
          draft={draft}
          sender={sender}
          recipient={recipient}
          details={details}
          onEdit={go}
          consent={consent}
          onConsent={(v) => {
            setConsent(v);
            if (v) setConsentError(false);
          }}
          consentError={consentError ? t('validation.pdConsent') : undefined}
          error={<RequestError error={submit.error} />}
        />
      )}
    </BrandFormScreen>
  );
}

function Review({
  draft,
  sender,
  recipient,
  details,
  onEdit,
  consent,
  onConsent,
  consentError,
  error,
}: {
  draft: OrderDraft;
  sender: UseFormReturn<PartyFormValues>;
  recipient: UseFormReturn<PartyFormValues>;
  details: UseFormReturn<DetailsFormValues>;
  onEdit: (step: CheckoutStep) => void;
  consent: boolean;
  onConsent: (v: boolean) => void;
  consentError?: string;
  error: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const locale = useLocale();
  const s = sender.getValues();
  const r = recipient.getValues();
  const d = details.getValues();
  const days =
    draft.eta_days_min_snapshot === draft.eta_days_max_snapshot
      ? t('tariffs.days', { n: draft.eta_days_max_snapshot })
      : t('tariffs.daysRange', {
          min: draft.eta_days_min_snapshot,
          max: draft.eta_days_max_snapshot,
        });
  const party = (p: PartyFormValues) =>
    [
      `${cityLabel(p.city, locale)}, ${[p.street, p.house].filter(Boolean).join(', ')}`,
      p.apartment && `${t('address.apartment')} ${p.apartment}`,
    ]
      .filter(Boolean)
      .join(' · ');
  const extras = [
    d.insurance && t('checkout.insurance'),
    d.fragile && t('checkout.fragile'),
    d.callBeforeDelivery && t('checkout.callBeforeDelivery'),
  ].filter(Boolean);

  return (
    <View style={styles.review}>
      <View style={[styles.ticket, { backgroundColor: colors.subtle }]}>
        <RouteCodes
          from={draft.from_city_snapshot}
          to={draft.to_city_snapshot}
          size="md"
          arrow
          showCities
        />
        <View style={styles.carrier}>
          <CarrierLogo
            code={draft.carrier_code_snapshot}
            name={draft.carrier_name_snapshot}
            size={40}
          />
          <View style={styles.carrierText}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {tariffTitle({
                carrier_name: draft.carrier_name_snapshot,
                tariff_name: draft.tariff_name_snapshot,
              } as Parameters<typeof tariffTitle>[0])}
            </Text>
            <Text variant="label" tone="muted">
              {days}
            </Text>
          </View>
        </View>
      </View>

      <View>
        <SummaryBlock label={t('checkout.steps.sender')} onEdit={() => onEdit('sender')}>
          <Text variant="bodyStrong">{s.fullName}</Text>
          <Text variant="label" tone="muted">
            {s.phone} · {party(s)}
          </Text>
        </SummaryBlock>
        <SummaryBlock label={t('checkout.steps.recipient')} onEdit={() => onEdit('recipient')}>
          <Text variant="bodyStrong">{r.fullName}</Text>
          <Text variant="label" tone="muted">
            {r.phone} · {party(r)}
          </Text>
        </SummaryBlock>
        <SummaryBlock label={t('checkout.contents')} onEdit={() => onEdit('details')}>
          <Text variant="bodyStrong">{d.contents}</Text>
          {d.declaredValue ? (
            <Text variant="label" tone="muted">
              {t('checkout.declaredValue')}: {formatMoney(toAmount(d.declaredValue) ?? 0)}
            </Text>
          ) : null}
          {extras.length > 0 ? (
            <Text variant="label" tone="muted">
              {extras.join(' · ')}
            </Text>
          ) : null}
          {isCse(draft.carrier_code_snapshot) && d.senderPvz ? (
            <Text variant="label" tone="muted">
              {t('checkout.pvz.reviewHandover', { address: d.senderPvzAddress || '—' })}
            </Text>
          ) : null}
          {isCse(draft.carrier_code_snapshot) && d.recipientPvz ? (
            <Text variant="label" tone="muted">
              {t('checkout.pvz.reviewReceive', { address: d.recipientPvzAddress || '—' })}
            </Text>
          ) : null}
          {supportsPickup(draft.carrier_code_snapshot) &&
          d.pickupRequested &&
          !(isCse(draft.carrier_code_snapshot) && d.senderPvz) ? (
            <Text variant="label" tone="muted">
              {t('checkout.pickupSummary', {
                date: formatDate(new Date(`${d.pickupDate}T12:00:00`), locale),
                slot: d.pickupSlot.replace('-', '–'),
              })}
            </Text>
          ) : null}
        </SummaryBlock>
      </View>

      <CheckRow
        label={t('checkout.pdConsent')}
        checked={consent}
        onChange={onConsent}
        error={consentError}
      />
      {error}
    </View>
  );
}

const styles = StyleSheet.create({
  strike: { textDecorationLine: 'line-through' },
  review: { gap: spacing.md },
  ticket: { borderRadius: radii.card, padding: spacing.md, gap: spacing.md },
  carrier: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  carrierText: { flex: 1, gap: 2 },
});
