import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Camera,
  Check,
  Copy,
  FileUp,
  Hourglass,
  Images,
  Settings,
  TriangleAlert,
} from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { parseContract, useContract, useProfile } from '@/features/profile/useProfile';
import { formatMoney } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { describeStatus, type StatusGroup } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import {
  BottomBar,
  Button,
  RequestError,
  Screen,
  SelectableCard,
  Sheet,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  fonts,
  radii,
  sizes,
  spacing,
  useColors,
  useScreenInsets,
  type BottomBarProps,
} from '@/ui';

import { MAX_PROOF_BYTES, prepareProofFile } from '@/lib/proofImage';

import { FlowHeader } from './components';
import {
  useBankTransfer,
  useDraft,
  usePayByContract,
  useUploadProof,
  type BankDetails,
  type OrderDraft,
  type ProofFile,
} from './useCheckout';

type Method = 'transfer' | 'contract';

/** Группы статусов после подтверждённой оплаты (src/lib/orderStatus.ts). */
const PAID_GROUPS: StatusGroup[] = ['handover', 'inTransit'];

/**
 * Фото берём без сжатия: его один раз ужимает prepareProofFile (JPEG, до 2000 px и ~2 МБ).
 * Двойное сжатие JPEG размывает мелкий текст чека.
 */
const PHOTO_QUALITY = 1;

/** Время, за которое лист успевает закрыться (анимация Sheet). */
const SHEET_CLOSE_MS = 350;

/**
 * Оплата (ТЗ 6.4.6): способ — перевод по реквизитам или по договору (компании с действующим
 * договором). Перевод: реквизиты с «Скопировать», загрузка чека (камера / файл), статус проверки.
 * Kaspi добавится третьей карточкой способа.
 */
export function PaymentScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ draftId: string }>();
  const draftId = Number(params.draftId);
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  // Пока чек на проверке и экран открыт — перечитываем статус заказа: решение оператора приходит туда.
  const focused = useIsFocused();
  const draft = useDraft(draftId, { pollReview: focused });

  if (!signedIn) return <Redirect href="/sign-in" />;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/orders'));

  if (draft.isPending || draft.isError) {
    return (
      <Screen>
        <FlowHeader title={t('payment.title')} onBack={back} />
        {draft.isPending ? (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={72} radius={radii.card} />
            <Skeleton height={72} radius={radii.card} />
            <Skeleton height={220} radius={radii.card} />
          </SkeletonGroup>
        ) : (
          <StateView kind="error" error={draft.error} onRetry={() => void draft.refetch()} />
        )}
      </Screen>
    );
  }

  const { group } = describeStatus(draft.data.status);
  if (group === 'preparing' && draft.data.status !== 'ready_for_checkout') {
    return (
      <Redirect href={{ pathname: '/checkout/[draftId]', params: { draftId: String(draftId) } }} />
    );
  }
  // Оплачен и передаётся перевозчику (или уже у него) — экран «Заказ оформлен».
  if (PAID_GROUPS.includes(group)) {
    return <Redirect href={{ pathname: '/order-placed', params: { draftId: String(draftId) } }} />;
  }
  // Отменён, возврат, проблема, доставлен — оплачивать нечего, успех показывать нельзя.
  if (group !== 'preparing' && group !== 'awaitingPayment' && group !== 'paymentReview') {
    return draft.data.tracking_number ? (
      <Redirect
        href={{ pathname: '/tracking/[number]', params: { number: draft.data.tracking_number } }}
      />
    ) : (
      <Redirect href="/orders" />
    );
  }

  return <PaymentFlow draft={draft.data} onBack={back} />;
}

function PaymentFlow({ draft, onBack }: { draft: OrderDraft; onBack: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const profile = useProfile().data;
  const company = profile?.customer_type === 'company' || profile?.billing_mode === 'postpaid';
  const contract = parseContract(useContract(company).data);
  const canContract = !!contract?.usable;

  const status = draft.status;
  const underReview = status === 'payment_under_review';
  const rejected = status === 'payment_rejected';
  const [method, setMethod] = useState<Method>('transfer');
  const [confirmContract, setConfirmContract] = useState(false);
  const [proofSheet, setProofSheet] = useState<'choose' | 'cameraDenied' | null>(null);
  // Чек загружен, а черновик ещё не перечитан — уже показываем «на проверке». Как только статус
  // заказа сменился (на проверке → отклонён / оплачен), решает только он.
  const [uploaded, setUploaded] = useState(false);
  const [seenStatus, setSeenStatus] = useState(status);
  if (seenStatus !== status) {
    setSeenStatus(status);
    setUploaded(false);
  }
  const [tooLarge, setTooLarge] = useState(false);
  const waiting = underReview || uploaded;

  // Реквизиты запрашиваем, только пока ждём оплату: для чека на проверке новый платёж не нужен.
  const transfer = useBankTransfer(draft.draft_id, method === 'transfer' && !waiting);
  const upload = useUploadProof(draft.draft_id);
  const byContract = usePayByContract(draft.draft_id);

  const sendProof = async (picked: ProofFile | null) => {
    if (!picked || !transfer.data) return;
    const file = await prepareProofFile(picked, `receipt-${draft.draft_id}`);
    const large = file.size != null && file.size > MAX_PROOF_BYTES;
    setTooLarge(large);
    if (large) {
      haptics.error();
      return;
    }
    try {
      await upload.mutateAsync({ paymentId: transfer.data.payment_id, file });
      haptics.success();
      setUploaded(true);
    } catch {
      haptics.error();
    }
  };

  // Системный выбор фото/файла открываем после того, как лист закрылся: iOS не показывает
  // второе модальное окно поверх закрывающегося.
  const afterSheet = (action: () => Promise<void>) => {
    setProofSheet(null);
    setTimeout(() => void action(), SHEET_CLOSE_MS);
  };

  const sendImage = async (result: ImagePicker.ImagePickerResult) => {
    const asset = result.canceled ? null : result.assets[0];
    await sendProof(
      asset
        ? {
            uri: asset.uri,
            name: asset.fileName ?? `receipt-${draft.draft_id}.jpg`,
            mimeType: asset.mimeType ?? 'image/jpeg',
            size: asset.fileSize,
          }
        : null,
    );
  };

  // Нет доступа к камере — не подменяем её молча галереей, а объясняем и даём выбор.
  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      haptics.error();
      setProofSheet('cameraDenied');
      return;
    }
    await sendImage(
      await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: PHOTO_QUALITY }),
    );
  };

  // Скриншот чека из банковского приложения обычно лежит в галерее.
  const pickFromGallery = async () =>
    sendImage(
      await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: PHOTO_QUALITY }),
    );

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    const asset = result.canceled ? null : result.assets[0];
    await sendProof(
      asset
        ? {
            uri: asset.uri,
            name: asset.name,
            mimeType: asset.mimeType ?? 'application/pdf',
            size: asset.size,
          }
        : null,
    );
  };

  const payByContract = async () => {
    setConfirmContract(false);
    try {
      await byContract.mutateAsync();
      haptics.success();
      router.replace({
        pathname: '/order-placed',
        params: { draftId: String(draft.draft_id), mode: 'contract' },
      });
    } catch {
      haptics.error();
    }
  };

  const amount = transfer.data?.bank_details.amount ?? draft.price_snapshot;
  const cta: BottomBarProps['cta'] =
    method === 'contract'
      ? {
          title: t('payment.contractCta'),
          loading: byContract.isPending,
          onPress: () => setConfirmContract(true),
        }
      : waiting
        ? { title: t('payment.toOrders'), onPress: () => router.replace('/orders') }
        : {
            title: t('payment.uploadCta'),
            loading: upload.isPending,
            disabled: !transfer.data,
            onPress: () => setProofSheet('choose'),
          };

  return (
    <Screen
      footer={
        <BottomBar
          totalLabel={t('payment.toPay')}
          total={formatMoney(amount)}
          progress={1}
          progressFrom={0.85}
          cta={cta}
        />
      }
    >
      <FlowHeader title={t('payment.title')} step={t('payment.subtitle')} onBack={onBack} />
      <PaymentScroll>
        {!waiting && canContract ? (
          <View style={styles.methods} accessibilityRole="radiogroup">
            <MethodCard
              title={t('payment.transfer')}
              text={t('payment.transferText')}
              selected={method === 'transfer'}
              onPress={() => setMethod('transfer')}
            />
            <MethodCard
              title={t('payment.contract')}
              text={t('payment.contractNumber', { number: contract?.number ?? '' })}
              selected={method === 'contract'}
              onPress={() => setMethod('contract')}
            />
          </View>
        ) : null}

        {method === 'contract' ? (
          <View style={styles.block}>
            <Text>{t('payment.contractText')}</Text>
            <RequestError error={byContract.error} />
          </View>
        ) : waiting ? (
          <ReviewBanner />
        ) : (
          <>
            {rejected ? <RejectedBanner /> : null}
            {transfer.isPending ? (
              <SkeletonGroup label={t('common.loading')}>
                <Skeleton height={260} radius={radii.card} />
              </SkeletonGroup>
            ) : transfer.isError ? (
              <StateView
                kind="error"
                error={transfer.error}
                onRetry={() => void transfer.refetch()}
              />
            ) : transfer.data ? (
              <>
                <Requisites details={transfer.data.bank_details} />
                <View style={styles.block}>
                  <Text variant="section" accessibilityRole="header">
                    {t('payment.proofTitle')}
                  </Text>
                  <Text variant="label" tone="muted">
                    {t('payment.proofText')}
                  </Text>
                  <View style={styles.proofButtons}>
                    <Button
                      variant="secondary"
                      icon={Camera}
                      title={t('payment.proofPhoto')}
                      onPress={() => setProofSheet('choose')}
                      disabled={upload.isPending}
                      style={styles.flex}
                    />
                    <Button
                      variant="secondary"
                      icon={FileUp}
                      title={t('payment.proofFile')}
                      onPress={() => void pickFile()}
                      disabled={upload.isPending}
                      style={styles.flex}
                    />
                  </View>
                  {tooLarge ? (
                    <Text
                      variant="label"
                      style={{ color: colors.danger }}
                      accessibilityLiveRegion="polite"
                    >
                      {t('payment.fileTooLarge')}
                    </Text>
                  ) : null}
                  <RequestError error={upload.error} />
                </View>
              </>
            ) : null}
          </>
        )}
      </PaymentScroll>

      <Sheet
        visible={confirmContract}
        onClose={() => setConfirmContract(false)}
        title={t('payment.contractConfirmTitle')}
        message={t('payment.contractConfirmText', { number: contract?.number ?? '' })}
        closeLabel={t('common.close')}
      >
        <Button
          variant="secondary"
          title={t('common.cancel')}
          onPress={() => setConfirmContract(false)}
          style={styles.flex}
        />
        <Button
          title={t('payment.contractCta')}
          onPress={() => void payByContract()}
          style={styles.flex}
        />
      </Sheet>

      <Sheet
        visible={proofSheet === 'choose'}
        onClose={() => setProofSheet(null)}
        title={t('payment.proofChooseTitle')}
        message={t('payment.proofChooseText')}
        closeLabel={t('common.close')}
      >
        <View style={styles.sheetColumn}>
          <Button
            variant="secondary"
            icon={Camera}
            title={t('payment.proofCamera')}
            onPress={() => afterSheet(takePhoto)}
          />
          <Button
            variant="secondary"
            icon={Images}
            title={t('payment.proofGallery')}
            onPress={() => afterSheet(pickFromGallery)}
          />
          <Button
            variant="secondary"
            icon={FileUp}
            title={t('payment.proofFile')}
            onPress={() => afterSheet(pickFile)}
          />
        </View>
      </Sheet>

      <Sheet
        visible={proofSheet === 'cameraDenied'}
        onClose={() => setProofSheet(null)}
        title={t('payment.cameraDeniedTitle')}
        message={t('payment.cameraDeniedText')}
        closeLabel={t('common.close')}
      >
        <View style={styles.sheetColumn}>
          <Button
            icon={Settings}
            title={t('payment.openSettings')}
            onPress={() => {
              setProofSheet(null);
              void Linking.openSettings();
            }}
          />
          <Button
            variant="secondary"
            icon={Images}
            title={t('payment.proofGallery')}
            onPress={() => afterSheet(pickFromGallery)}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

function MethodCard({
  title,
  text,
  selected,
  onPress,
}: {
  title: string;
  text: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <SelectableCard
      selected={selected}
      onPress={() => {
        if (!selected) haptics.select();
        onPress();
      }}
      accessibilityLabel={`${title}, ${text}`}
      style={styles.method}
    >
      <Text variant="bodyStrong">{title}</Text>
      <Text variant="label" tone="muted" numberOfLines={2}>
        {text}
      </Text>
    </SelectableCard>
  );
}

/** Реквизиты строками с разделителями; назначение платежа выделено — без него платёж не найти. */
export function Requisites({ details }: { details: BankDetails }) {
  const { t } = useTranslation();
  const colors = useColors();
  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: t('payment.recipient'), value: details.recipient_name },
    { label: t('payment.bank'), value: details.bank_name },
    { label: 'IBAN', value: details.iban },
    { label: t('payment.bin'), value: details.bin },
    ...(details.bik ? [{ label: 'БИК', value: details.bik }] : []),
    ...(details.kbe ? [{ label: 'КБе', value: details.kbe }] : []),
    { label: 'КНП', value: details.knp },
    { label: t('payment.purpose'), value: details.purpose, strong: true },
  ];
  return (
    <View style={[styles.requisites, { borderColor: colors.line }]}>
      <Text variant="section" accessibilityRole="header" style={styles.reqTitle}>
        {t('payment.requisites')}
      </Text>
      {rows.map((row, i) => (
        <CopyRow key={row.label} {...row} last={i === rows.length - 1} />
      ))}
    </View>
  );
}

function CopyRow({
  label,
  value,
  strong,
  last,
}: {
  label: string;
  value: string;
  strong?: boolean;
  last: boolean;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const Icon = copied ? Check : Copy;
  return (
    <View
      style={[
        styles.copyRow,
        !last && { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <View style={styles.copyText}>
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        <Text
          selectable
          style={[styles.copyValue, strong && { fontFamily: fonts.bold, color: colors.strong }]}
        >
          {value}
        </Text>
      </View>
      <Pressable
        onPress={async () => {
          await Clipboard.setStringAsync(value);
          haptics.success();
          setCopied(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${t('common.copy')}: ${label}`}
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [
          styles.copyButton,
          { backgroundColor: copied ? colors.accentTint : colors.subtle },
          pressed && styles.pressed,
        ]}
      >
        <Icon color={colors.strong} size={18} strokeWidth={1.9} />
      </Pressable>
      {copied ? (
        <Text style={styles.srOnly} accessibilityLiveRegion="polite">
          {t('common.copied')}
        </Text>
      ) : null}
    </View>
  );
}

function ReviewBanner() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View
      style={[styles.banner, { backgroundColor: colors.accentTint }]}
      accessibilityLiveRegion="polite"
    >
      <Hourglass color={colors.strong} size={22} strokeWidth={1.75} />
      <View style={styles.bannerText}>
        <Text variant="bodyStrong">{t('payment.reviewTitle')}</Text>
        <Text variant="label" tone="muted">
          {t('payment.reviewText')}
        </Text>
      </View>
    </View>
  );
}

function RejectedBanner() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View style={[styles.banner, { backgroundColor: colors.dangerTint }]}>
      <TriangleAlert color={colors.danger} size={22} strokeWidth={1.75} />
      <View style={styles.bannerText}>
        <Text variant="bodyStrong">{t('payment.rejectedTitle')}</Text>
        <Text variant="label" tone="muted">
          {t('payment.rejectedText')}
        </Text>
      </View>
    </View>
  );
}

function PaymentScroll({ children }: { children: ReactNode }) {
  const insets = useScreenInsets();
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
  methods: { gap: spacing.xs },
  method: { padding: spacing.md, paddingRight: spacing.xl + spacing.xs, gap: 2, minHeight: 72 },
  block: { gap: spacing.xs },
  proofButtons: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xxs },
  flex: { flex: 1 },
  sheetColumn: { flex: 1, gap: spacing.xs },
  requisites: {
    borderWidth: 1,
    borderRadius: radii.card,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  reqTitle: { marginBottom: spacing.xxs },
  copyRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  copyText: { flex: 1, gap: 2 },
  copyValue: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  copyButton: {
    width: sizes.hitTarget,
    height: sizes.hitTarget,
    borderRadius: sizes.hitTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  banner: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.card,
    alignItems: 'flex-start',
  },
  bannerText: { flex: 1, gap: 2 },
});
