import * as DocumentPicker from 'expo-document-picker';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { Layers, Package, Paperclip, Plus } from '@/ui/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Requisites } from '@/features/checkout/PaymentScreen';
import { MAX_PROOF_BYTES, prepareProofFile } from '@/lib/proofImage';
import { statusTitle } from '@/features/orders/OrderScreen';
import { SubScreen } from '@/features/profile/SubScreen';
import {
  isCompanyProfile,
  parseContract,
  useContract,
  useProfile,
} from '@/features/profile/useProfile';
import { useLocale } from '@/i18n/useLocale';
import { cityLabel } from '@/lib/cities';
import { formatDate, formatMoney } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  BrandAmount,
  Button,
  ListGroup,
  ListRow,
  RequestError,
  Skeleton,
  SkeletonGroup,
  StateView,
  Text,
  radii,
  screenPadding,
  spacing,
  useColors,
  useRefreshControl,
} from '@/ui';

import {
  useBatch,
  useBatches,
  useBatchTransfer,
  usePayBatchByContract,
  useUploadBatchProof,
  type Batch,
} from './useBatches';

/** Состояние пакета выводит бэкенд из статусов его заказов (BatchesService.state). */
export function batchStateLabel(state: Batch['state'], t: TFunction): string {
  return t(`batches.states.${state}`);
}

/** К оплате осталось больше нуля — пакет ждёт оплаты. */
export const batchNeedsPayment = (batch: Pick<Batch, 'amount_due'>) => Number(batch.amount_due) > 0;

export function BatchesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const locale = useLocale();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const batches = useBatches();
  const refreshControl = useRefreshControl(batches.refetch);
  if (!signedIn) return <Redirect href="/sign-in" />;

  return (
    <SubScreen
      withTabBar={false}
      refreshControl={refreshControl}
      title={t('batches.title')}
      subtitle={t('batches.intro')}
      footer={
        <View style={styles.footer}>
          <Button
            icon={Plus}
            title={t('batches.new')}
            onPress={() => router.push('/batches/new')}
          />
        </View>
      }
    >
      {batches.isPending ? (
        <SkeletonGroup label={t('common.loading')}>
          <Skeleton height={64} radius={radii.tile} />
          <Skeleton height={64} radius={radii.tile} />
        </SkeletonGroup>
      ) : batches.isError && !batches.data ? (
        <StateView kind="error" error={batches.error} onRetry={() => void batches.refetch()} />
      ) : batches.data.length === 0 ? (
        <StateView kind="empty" title={t('batches.empty')} text={t('batches.emptyText')} />
      ) : (
        <ListGroup>
          {batches.data.map((b) => (
            <ListRow
              key={b.id}
              icon={Layers}
              title={t('batches.item', {
                count: b.orders_count,
                date: formatDate(b.created_at, locale),
              })}
              value={`${formatMoney(b.total_amount)} · ${batchStateLabel(b.state, t)}`}
              onPress={() =>
                router.push({ pathname: '/batches/[id]', params: { id: String(b.id) } })
              }
            />
          ))}
        </ListGroup>
      )}
    </SubScreen>
  );
}

export function BatchScreen() {
  const { t } = useTranslation();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Number(rawId);
  const batch = useBatch(id);
  if (!signedIn) return <Redirect href="/sign-in" />;

  if (!batch.data) {
    return (
      <SubScreen withTabBar={false} title={t('batches.title')}>
        {batch.isError ? (
          <StateView kind="error" error={batch.error} onRetry={() => void batch.refetch()} />
        ) : (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={88} radius={radii.tile} />
            <Skeleton height={200} radius={radii.card} />
          </SkeletonGroup>
        )}
      </SubScreen>
    );
  }
  return <BatchView batch={batch.data} />;
}

function BatchView({ batch }: { batch: Batch }) {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const locale = useLocale();
  const due = batchNeedsPayment(batch);
  const refreshControl = useRefreshControl(useBatch(batch.id).refetch);

  return (
    <SubScreen
      withTabBar={false}
      refreshControl={refreshControl}
      title={t('batches.batchTitle', { id: batch.id })}
      subtitle={t('batches.summary', {
        from: cityLabel(batch.from_city, locale) || batch.from_city,
        date: formatDate(batch.created_at, locale),
        state: batchStateLabel(batch.state, t),
      })}
      hero={
        due ? (
          <BrandAmount label={t('batches.due')} value={formatMoney(batch.amount_due)} />
        ) : (
          <BrandAmount label={t('batches.total')} value={formatMoney(batch.total_amount)} />
        )
      }
    >
      {batch.carrier_pickup_number ? (
        <Text variant="label" tone="muted">
          {t('batches.pickup', { number: batch.carrier_pickup_number })}
        </Text>
      ) : null}
      {batch.carrier_pickup_error ? (
        <Text variant="label" style={{ color: colors.danger }}>
          {batch.carrier_pickup_error}
        </Text>
      ) : null}

      {due ? <BatchPayment batch={batch} /> : null}

      <Text variant="section" accessibilityRole="header">
        {t('batches.orders', { count: batch.orders_count })}
      </Text>
      <ListGroup>
        {(batch.orders ?? []).map((o) => (
          <ListRow
            key={o.id}
            icon={Package}
            title={`${o.recipient_name || '—'} · ${cityLabel(o.to_city, locale) || o.to_city}`}
            value={
              o.dispatch_error
                ? t('batches.dispatchError')
                : o.tracking_number || statusTitle(o.status, t)
            }
            destructive={!!o.dispatch_error}
            onPress={() => router.push({ pathname: '/order/[id]', params: { id: String(o.id) } })}
          />
        ))}
      </ListGroup>
    </SubScreen>
  );
}

/** Оплата всего пакета: по договору — сразу; иначе один перевод и один чек. */
function BatchPayment({ batch }: { batch: Batch }) {
  const { t } = useTranslation();
  const colors = useColors();
  const profile = useProfile().data;
  const company = isCompanyProfile(profile);
  const contract = parseContract(useContract(company).data);
  const [method, setMethod] = useState<'contract' | 'transfer' | null>(null);
  const payByContract = usePayBatchByContract(batch.id);
  const transfer = useBatchTransfer(batch.id, method === 'transfer');
  const upload = useUploadBatchProof(batch.id);
  const [tooLarge, setTooLarge] = useState(false);
  const [sent, setSent] = useState(false);
  const underReview = batch.state === 'payment_under_review' || sent;

  const pickProof = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    // Фото и скриншоты ужимаем до ~2 МБ и переводим в JPEG; PDF отправляем как есть.
    const file = await prepareProofFile(
      {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? 'application/pdf',
        size: asset.size,
      },
      `batch-${batch.id}`,
    );
    if (file.size != null && file.size > MAX_PROOF_BYTES) {
      setTooLarge(true);
      haptics.error();
      return;
    }
    setTooLarge(false);
    try {
      await upload.mutateAsync(file);
      haptics.success();
      setSent(true);
    } catch {
      haptics.error();
    }
  };

  if (underReview) {
    return (
      <View style={[styles.box, { backgroundColor: colors.subtle }]}>
        <Text variant="bodyStrong">{t('batches.reviewTitle')}</Text>
        <Text variant="label" tone="muted">
          {t('batches.reviewText')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.payment}>
      <Text variant="section" accessibilityRole="header">
        {t('batches.pay')}
      </Text>
      <Text variant="label" tone="muted">
        {t('batches.reference', { reference: batch.payment_reference })}
      </Text>
      {batch.state === 'payment_rejected' ? (
        <View style={[styles.box, { backgroundColor: colors.dangerTint }]}>
          <Text variant="bodyStrong">{t('batches.rejectedTitle')}</Text>
          <Text variant="label" tone="muted">
            {t('batches.rejectedText')}
          </Text>
        </View>
      ) : null}
      {contract?.usable ? (
        <Button
          title={t('batches.payContract')}
          loading={payByContract.isPending}
          onPress={() => {
            setMethod('contract');
            payByContract.mutate(undefined, {
              onSuccess: () => haptics.success(),
              onError: () => haptics.error(),
            });
          }}
        />
      ) : null}
      {method !== 'transfer' ? (
        <Button
          variant={contract?.usable ? 'secondary' : 'primary'}
          title={t('batches.payTransfer')}
          onPress={() => setMethod('transfer')}
        />
      ) : transfer.isPending ? (
        <SkeletonGroup label={t('common.loading')}>
          <Skeleton height={220} radius={radii.card} />
        </SkeletonGroup>
      ) : transfer.isError ? (
        <StateView kind="error" error={transfer.error} onRetry={() => void transfer.refetch()} />
      ) : (
        <>
          {transfer.data ? (
            <Requisites details={transfer.data} />
          ) : (
            <Text tone="muted">{t('batches.noRequisites')}</Text>
          )}
          <Button
            icon={Paperclip}
            title={t('batches.uploadProof')}
            loading={upload.isPending}
            onPress={() => void pickProof()}
          />
          {tooLarge ? (
            <Text variant="label" style={{ color: colors.danger }}>
              {t('payment.fileTooLarge')}
            </Text>
          ) : null}
        </>
      )}
      <RequestError error={payByContract.error ?? upload.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
  payment: { gap: spacing.sm },
  box: { padding: spacing.md, borderRadius: radii.card, gap: spacing.xxs },
});
