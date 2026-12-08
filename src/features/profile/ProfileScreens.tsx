import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import { Mail, MessageCircle, Phone, Globe } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { tokens } from '@/api';
import { ApiError } from '@/api/errors';
import { PASSWORD_MIN } from '@/features/auth/authForms';
import { config } from '@/config';
import { useSupportContacts } from '@/features/appUpdate/appConfig';
import { formatMoney, formatPhone, isValidTaxId } from '@/lib/format';
import { fieldError, onInvalidForm } from '@/lib/forms';
import { haptics } from '@/lib/haptics';
import { useSessionStore } from '@/store/session';
import {
  Button,
  ListGroup,
  ListRow,
  RequestError,
  Skeleton,
  SkeletonGroup,
  StatTile,
  StateView,
  SwipeToConfirm,
  Text,
  TextField,
  radii,
  screenPadding,
  spacing,
  useColors,
} from '@/ui';

import { SubScreen } from './SubScreen';
import { isCompanyProfile, parseContract, useContract, useProfile } from './useProfile';
import { useChangePassword, useDeleteAccount, useUpdateProfile } from './useProfileMutations';

const KZ_PHONE = /^\+7 \d{3} \d{3} \d{2} \d{2}$/;

/** Кнопка внизу экрана раздела. */
function Footer({ children }: { children: ReactNode }) {
  return <View style={styles.footer}>{children}</View>;
}

/** Разделы профиля — только для вошедших. */
function useSignedIn() {
  return useSessionStore((s) => s.status === 'signedIn');
}

// ─── Личные данные ──────────────────────────────────────────────────────────

const personalSchema = z.object({
  fullName: z.string().trim().min(1, 'validation.nameRequired').max(255, 'validation.tooLong'),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || KZ_PHONE.test(formatPhone(v)), 'validation.phone'),
  companyName: z.string().trim().max(255, 'validation.tooLong'),
  taxId: z
    .string()
    .trim()
    .refine((v) => v === '' || isValidTaxId(v), 'validation.taxId'),
});
type PersonalValues = z.infer<typeof personalSchema>;

export function PersonalScreen() {
  const { t } = useTranslation();
  const signedIn = useSignedIn();
  const profile = useProfile();
  if (!signedIn) return <Redirect href="/sign-in" />;
  if (!profile.data) {
    return (
      <SubScreen title={t('profile.personal')}>
        {profile.isError ? (
          <StateView kind="error" error={profile.error} onRetry={() => void profile.refetch()} />
        ) : (
          <SkeletonGroup label={t('common.loading')}>
            <Skeleton height={56} radius={radii.input} />
            <Skeleton height={56} radius={radii.input} />
          </SkeletonGroup>
        )}
      </SubScreen>
    );
  }
  return <PersonalForm profile={profile.data} />;
}

function PersonalForm({
  profile,
}: {
  profile: NonNullable<ReturnType<typeof useProfile>['data']>;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const update = useUpdateProfile();
  const company = isCompanyProfile(profile);
  const form = useForm<PersonalValues>({
    resolver: zodResolver(personalSchema),
    defaultValues: {
      fullName: profile.full_name ?? '',
      phone: profile.phone ? formatPhone(profile.phone) : '',
      companyName: profile.company_name ?? '',
      taxId: profile.tax_id ?? '',
    },
  });
  const err = (name: keyof PersonalValues) => fieldError(t, form.formState.errors[name]);

  const save = form.handleSubmit(async (v) => {
    try {
      await update.mutateAsync({
        full_name: v.fullName.trim(),
        phone: v.phone ? formatPhone(v.phone) : null,
        tax_id: v.taxId.trim() || null,
        ...(company ? { company_name: v.companyName.trim() || null } : {}),
      });
      haptics.success();
      router.back();
    } catch {
      haptics.error();
    }
  }, onInvalidForm);

  return (
    <SubScreen
      title={t('profile.personal')}
      footer={
        <Footer>
          <Button
            title={t('profile.save')}
            loading={update.isPending}
            onPress={() => void save()}
          />
        </Footer>
      }
    >
      <TextField label="Email" value={profile.email} editable={false} />
      <Controller
        control={form.control}
        name="fullName"
        render={({ field }) => (
          <TextField
            label={t('checkout.fullName')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err('fullName')}
            autoCapitalize="words"
            autoComplete="name"
          />
        )}
      />
      <Controller
        control={form.control}
        name="phone"
        render={({ field }) => (
          <TextField
            label={t('checkout.phone')}
            placeholder="+7 701 000 00 00"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={() => {
              if (field.value) field.onChange(formatPhone(field.value));
              field.onBlur();
            }}
            error={err('phone')}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
        )}
      />
      {company ? (
        <Controller
          control={form.control}
          name="companyName"
          render={({ field }) => (
            <TextField
              label={t('profile.companyName')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={err('companyName')}
            />
          )}
        />
      ) : null}
      <Controller
        control={form.control}
        name="taxId"
        render={({ field }) => (
          <TextField
            label={t('checkout.taxId')}
            value={field.value}
            onChangeText={(v) => field.onChange(v.replace(/\D/g, ''))}
            onBlur={field.onBlur}
            error={err('taxId')}
            keyboardType="number-pad"
            maxLength={12}
          />
        )}
      />
      <RequestError error={update.error} />
    </SubScreen>
  );
}

// ─── Смена пароля ───────────────────────────────────────────────────────────

const passwordSchema = z
  .object({
    current: z.string().min(1, 'validation.passwordRequired'),
    next: z.string().min(PASSWORD_MIN, 'validation.passwordShort').max(128, 'validation.tooLong'),
    repeat: z.string(),
  })
  .refine((v) => v.next === v.repeat, { path: ['repeat'], message: 'validation.passwordMismatch' });
type PasswordValues = z.infer<typeof passwordSchema>;

export function PasswordScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const signedIn = useSignedIn();
  const change = useChangePassword();
  const [done, setDone] = useState(false);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current: '', next: '', repeat: '' },
  });
  if (!signedIn) return <Redirect href="/sign-in" />;
  const err = (name: keyof PasswordValues) => fieldError(t, form.formState.errors[name]);

  const save = form.handleSubmit(async (v) => {
    try {
      await change.mutateAsync({ current_password: v.current, new_password: v.next });
      haptics.success();
      setDone(true);
    } catch {
      haptics.error();
    }
  }, onInvalidForm);

  if (done) {
    return (
      <SubScreen
        title={t('profile.password')}
        footer={
          <Footer>
            <Button title={t('common.ok')} onPress={() => router.back()} />
          </Footer>
        }
      >
        <StateView kind="empty" title={t('profile.passwordChanged')} />
      </SubScreen>
    );
  }

  const field = (
    name: keyof PasswordValues,
    label: string,
    autoComplete: 'current-password' | 'new-password',
  ) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field: f }) => (
        <TextField
          label={label}
          value={f.value}
          onChangeText={f.onChange}
          onBlur={f.onBlur}
          error={err(name)}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={autoComplete}
          textContentType={autoComplete === 'current-password' ? 'password' : 'newPassword'}
        />
      )}
    />
  );

  return (
    <SubScreen
      title={t('profile.password')}
      footer={
        <Footer>
          <Button
            title={t('profile.passwordSave')}
            loading={change.isPending}
            onPress={() => void save()}
          />
        </Footer>
      }
    >
      {field('current', t('profile.passwordCurrent'), 'current-password')}
      {field('next', t('profile.passwordNew'), 'new-password')}
      {field('repeat', t('profile.passwordRepeat'), 'new-password')}
      <Text variant="label" tone="muted">
        {t('profile.passwordHint', { n: PASSWORD_MIN })}
      </Text>
      <RequestError error={change.error} />
    </SubScreen>
  );
}

// ─── Договор ────────────────────────────────────────────────────────────────

export function ContractScreen() {
  const { t } = useTranslation();
  const signedIn = useSignedIn();
  const contractQuery = useContract(signedIn);
  const contract = parseContract(contractQuery.data);
  if (!signedIn) return <Redirect href="/sign-in" />;

  return (
    <SubScreen title={t('profile.contract')}>
      {contractQuery.isPending ? (
        <SkeletonGroup label={t('common.loading')}>
          <Skeleton height={88} radius={radii.tile} />
        </SkeletonGroup>
      ) : contractQuery.isError ? (
        <StateView
          kind="error"
          error={contractQuery.error}
          onRetry={() => void contractQuery.refetch()}
        />
      ) : !contract?.number ? (
        <StateView
          kind="empty"
          title={t('profile.noContract')}
          text={t('profile.noContractText')}
        />
      ) : (
        <>
          <View style={styles.tiles}>
            <StatTile label={t('profile.contractNumber')} value={contract.number} size="large" />
            <StatTile
              label={t('profile.debt')}
              value={formatMoney(contract.debt)}
              tone="strong"
              size="large"
            />
          </View>
          <ListGroup>
            <ListRow
              title={t('profile.contractStatus')}
              value={contract.usable ? t('profile.contractActive') : t('profile.contractInactive')}
            />
          </ListGroup>
          <Text variant="label" tone="muted">
            {contract.usable ? t('profile.contractUsableText') : t('profile.contractUnusableText')}
          </Text>
        </>
      )}
    </SubScreen>
  );
}

// ─── Поддержка ──────────────────────────────────────────────────────────────

export function SupportScreen() {
  const { t } = useTranslation();
  const {
    phone: supportPhone,
    email: supportEmail,
    whatsapp: supportWhatsapp,
  } = useSupportContacts();
  const { webUrl } = config;
  const open = (url: string) => {
    haptics.select();
    void Linking.openURL(url);
  };
  const none = !supportPhone && !supportEmail && !supportWhatsapp && !webUrl;

  return (
    <SubScreen title={t('profile.support')}>
      <Text tone="muted">{t('profile.supportText')}</Text>
      {none ? (
        <StateView kind="empty" title={t('profile.supportSoon')} />
      ) : (
        <ListGroup>
          {supportPhone ? (
            <ListRow
              icon={Phone}
              title={t('profile.supportCall')}
              value={supportPhone}
              onPress={() => open(`tel:${supportPhone.replace(/\s/g, '')}`)}
            />
          ) : null}
          {supportWhatsapp ? (
            <ListRow
              icon={MessageCircle}
              title="WhatsApp"
              onPress={() => open(`https://wa.me/${supportWhatsapp.replace(/\D/g, '')}`)}
            />
          ) : null}
          {supportEmail ? (
            <ListRow
              icon={Mail}
              title={t('profile.supportEmail')}
              value={supportEmail}
              onPress={() => open(`mailto:${supportEmail}`)}
            />
          ) : null}
          {webUrl ? (
            <ListRow icon={Globe} title={t('profile.supportSite')} onPress={() => open(webUrl)} />
          ) : null}
        </ListGroup>
      )}
    </SubScreen>
  );
}

// ─── Удаление аккаунта ──────────────────────────────────────────────────────

const deleteSchema = z.object({ password: z.string().min(1, 'auth.passwordRequired') });
type DeleteValues = z.infer<typeof deleteSchema>;

/**
 * Удаление аккаунта прямо в приложении (App Store 5.1.1(v)): пароль → свайп → DELETE /profile.
 * Сервер сам проверяет, можно ли удалять: заказ в пути или долг по договору → 409 с объяснением.
 * После удаления токены стираются, кэш и черновики чистятся вместе с выходом (signedOut).
 */
export function DeleteAccountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const signedIn = useSignedIn();
  const remove = useDeleteAccount();
  const [done, setDone] = useState(false);
  const form = useForm<DeleteValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { password: '' },
  });
  if (!signedIn && !done) return <Redirect href="/sign-in" />;

  if (done) {
    return (
      <SubScreen
        title={t('profile.deleteAccount')}
        footer={
          <Footer>
            <Button title={t('common.ok')} onPress={() => router.replace('/')} />
          </Footer>
        }
      >
        <StateView
          kind="empty"
          title={t('profile.deleteDone')}
          text={t('profile.deleteDoneText')}
        />
      </SubScreen>
    );
  }

  const submit = form.handleSubmit(async ({ password }) => {
    try {
      await remove.mutateAsync(password);
    } catch (error) {
      haptics.error();
      if (error instanceof ApiError && error.status === 400) {
        form.setError('password', { message: 'profile.deleteWrongPassword' });
      }
      return;
    }
    haptics.success();
    setDone(true);
    // Сервер уже закрыл все сессии — стираем токены локально, без запроса /logout.
    await tokens.clear();
    useSessionStore.getState().setStatus('signedOut');
  }, onInvalidForm);

  // 400 показываем у поля, остальное (409, сеть) — блоком над свайпом.
  const blockingError =
    remove.error instanceof ApiError && remove.error.status === 400 ? null : remove.error;

  return (
    <SubScreen
      title={t('profile.deleteAccount')}
      footer={
        <Footer>
          <SwipeToConfirm
            label={t('profile.deleteSwipe')}
            loading={remove.isPending}
            onConfirm={() => submit()}
          />
        </Footer>
      }
    >
      <Text>{t('profile.deleteText')}</Text>
      <View style={[styles.warning, { backgroundColor: colors.dangerTint }]}>
        <Text variant="label">{t('profile.deleteWarning')}</Text>
      </View>
      <Controller
        control={form.control}
        name="password"
        render={({ field: f }) => (
          <TextField
            label={t('profile.deletePassword')}
            value={f.value}
            onChangeText={(v) => {
              f.onChange(v);
              if (remove.error) remove.reset();
            }}
            onBlur={f.onBlur}
            error={fieldError(t, form.formState.errors.password)}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
          />
        )}
      />
      <RequestError error={blockingError} />
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs },
  tiles: { flexDirection: 'row', gap: 10 },
  warning: { padding: spacing.md, borderRadius: radii.card },
});
