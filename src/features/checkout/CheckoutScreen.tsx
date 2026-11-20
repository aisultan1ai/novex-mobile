import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { tariffTitle } from '@/features/quote/components/TariffCard';
import { useAddressBook, useProfile } from '@/features/profile/useProfile';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney } from '@/lib/format';
import { onInvalidForm } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { describeStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  BottomBar,
  CarrierLogo,
  RequestError,
  RouteCodes,
  Screen,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  radii,
  spacing,
  useColors,
  useScreenInsets,
} from '@/ui';

import {
  STEPS,
  detailsSchema,
  initialDetails,
  initialRecipient,
  initialSender,
  isCse,
  partySchema,
  supportsPickup,
  toAmount,
  toShipmentDetails,
  type CheckoutStep,
  type DetailsFormValues,
  type PartyFormValues,
} from './checkoutForm';
import { CheckRow, FlowHeader, SummaryBlock } from './components';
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

  if (!signedIn) return <Redirect href="/sign-in" />;

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (draft.isPending || draft.isError) {
    return (
      <Screen>
        <FlowHeader title={t('checkout.title')} onBack={back} />
        {draft.isPending ? (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={56} radius={radii.input} />
            <Skeleton height={56} radius={radii.input} />
            <Skeleton height={56} radius={radii.input} />
          </SkeletonGroup>
        ) : (
          <StateView kind="error" error={draft.error} onRetry={() => void draft.refetch()} />
        )}
      </Screen>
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

function CheckoutFlow({ draft, onExit }: { draft: OrderDraft; onExit: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile().data;
  const addresses = useAddressBook(true).data ?? [];
  const submit = useSubmitShipment(draft.draft_id);
  const recalc = useCseRecalc(draft.draft_id);
  const [step, setStep] = useState<CheckoutStep>('sender');
  const [prevProgress, setPrevProgress] = useState(0.25);
  const [consent, setConsent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const sender = useForm<PartyFormValues>({
    resolver: zodResolver(partySchema),
    defaultValues: initialSender(draft, profile),
  });
  const recipient = useForm<PartyFormValues>({
    resolver: zodResolver(partySchema),
    defaultValues: initialRecipient(draft),
  });
  const details = useForm<DetailsFormValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: initialDetails(draft),
  });

  // Профиль приходит позже черновика — подставляем контакт отправителя, пока его не трогали.
  useEffect(() => {
    if (profile && !draft.sender && !sender.formState.isDirty) {
      sender.reset(initialSender(draft, profile));
    }
  }, [profile, draft, sender]);

  // CSE: цена зависит от страховки и объявленной ценности — пересчёт через 500 мс после изменения.
  const [insurance, declaredValue] = useWatch({
    control: details.control,
    name: ['insurance', 'declaredValue'],
  });
  const cse = isCse(draft.carrier_code_snapshot);
  const recalcMutate = recalc.mutate;
  useEffect(() => {
    if (!cse) return;
    const timer = setTimeout(
      () =>
        recalcMutate({
          delivery_type: 'door_to_door',
          insurance,
          declared_value: toAmount(declaredValue),
        }),
      500,
    );
    return () => clearTimeout(timer);
  }, [cse, insurance, declaredValue, recalcMutate]);

  const base = Number(draft.price_snapshot);
  const recalculated =
    cse && recalc.data?.recalculated && !recalc.isPending ? Number(recalc.data.price) : null;
  const total = recalculated ?? base;
  const changed = recalculated !== null && Math.round(recalculated) !== Math.round(base);

  const index = STEPS.indexOf(step);
  const go = (next: CheckoutStep) => {
    setPrevProgress(PROGRESS[step]);
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const goBack = () => (index === 0 ? onExit() : go(STEPS[index - 1]!));

  const next = async () => {
    if (step === 'sender') {
      if (await sender.trigger()) go('recipient');
      else onInvalidForm();
    } else if (step === 'recipient') {
      if (await recipient.trigger()) go('details');
      else onInvalidForm();
    } else if (step === 'details') {
      if (await details.trigger()) go('review');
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
        router.replace({
          pathname: '/payment/[draftId]',
          params: { draftId: String(draft.draft_id) },
        });
      } catch {
        haptics.error();
      }
    }
  };

  const stepNames: Record<CheckoutStep, string> = {
    sender: t('checkout.steps.sender'),
    recipient: t('checkout.steps.recipient'),
    details: t('checkout.steps.details'),
    review: t('checkout.steps.review'),
  };

  return (
    <Screen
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
      <FlowHeader
        title={stepNames[step]}
        step={t('checkout.stepOf', { n: index + 1, total: STEPS.length })}
        onBack={goBack}
      />
      <FlowScroll scrollRef={scrollRef}>
        {step === 'sender' ? (
          <PartyStep key="sender" form={sender} addresses={addresses} />
        ) : step === 'recipient' ? (
          <PartyStep key="recipient" form={recipient} addresses={addresses} />
        ) : step === 'details' ? (
          <DetailsStep form={details} pickup={supportsPickup(draft.carrier_code_snapshot)} />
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
      </FlowScroll>
    </Screen>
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
          {supportsPickup(draft.carrier_code_snapshot) && d.pickupRequested ? (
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

function FlowScroll({
  children,
  scrollRef,
}: {
  children: ReactNode;
  scrollRef: RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  const insets = useScreenInsets();
  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strike: { textDecorationLine: 'line-through' },
  review: { gap: spacing.md },
  ticket: { borderRadius: radii.card, padding: spacing.md, gap: spacing.md },
  carrier: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  carrierText: { flex: 1, gap: 2 },
});
