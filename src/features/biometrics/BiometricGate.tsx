import { StatusBar } from 'expo-status-bar';
import { Fingerprint, ScanFace, ShieldCheck, Zap } from '@/ui/icons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';

import { logout } from '@/api/endpoints/auth';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { upperFirst } from '@/lib/format';
import { useProfile } from '@/features/profile/useProfile';
import {
  BrandBackdrop,
  Button,
  Pulse,
  Screen,
  Text,
  Wordmark,
  fonts,
  onDark,
  screenPadding,
  spacing,
  useColors,
} from '@/ui';

import { authenticate, useBiometricSupport, type BiometricKind } from './biometrics';

/** Свернули дольше чем на 5 минут — при возврате снова спрашиваем биометрию. */
const RELOCK_AFTER_MS = 5 * 60_000;

export function useBiometricLabel(kind: BiometricKind | undefined): string {
  const { t } = useTranslation();
  return kind === 'face'
    ? t('biometrics.face')
    : kind === 'fingerprint'
      ? t('biometrics.fingerprint')
      : t('biometrics.generic');
}

/**
 * Вход по Face ID / отпечатку (ТЗ 5.2): токены остаются в secure store, а приложение
 * открывается только после биометрии — при запуске и после долгого фона.
 * После первого входа один раз предлагаем включить эту защиту.
 */
export function BiometricGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const enabled = useSettingsStore((s) => s.biometricLock);
  const offered = useSettingsStore((s) => s.biometricOffered);
  const setLock = useSettingsStore((s) => s.setBiometricLock);
  const setOffered = useSettingsStore((s) => s.setBiometricOffered);
  const support = useBiometricSupport();
  const label = useBiometricLabel(support?.kind);
  const [unlocked, setUnlocked] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const locked = signedIn && enabled && !unlocked && support?.available !== false;

  const prompt = t('biometrics.prompt');
  const cancel = t('common.cancel');
  const unlock = useCallback(async () => {
    if (await authenticate(prompt, cancel)) setUnlocked(true);
  }, [prompt, cancel]);

  // Системный запрос — сразу при показе экрана блокировки.
  useEffect(() => {
    if (!locked || !support?.available) return;
    let alive = true;
    void authenticate(prompt, cancel).then((ok) => {
      if (alive && ok) setUnlocked(true);
    });
    return () => {
      alive = false;
    };
  }, [locked, support?.available, prompt, cancel]);

  // Выход: защита принадлежала прошлому аккаунту — следующему предложим заново.
  useEffect(
    () =>
      useSessionStore.subscribe((s, prev) => {
        if (s.status === 'signedOut' && prev.status !== 'signedOut') {
          setUnlocked(false);
          useSettingsStore.setState({ biometricLock: false, biometricOffered: false });
        }
      }),
    [],
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundAt.current = Date.now();
      if (state === 'active' && backgroundAt.current !== null) {
        if (Date.now() - backgroundAt.current > RELOCK_AFTER_MS) setUnlocked(false);
        backgroundAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  const offer = signedIn && !offered && !enabled && support?.available === true;
  const enable = async () => {
    // Включаем только после успешной проверки: так видно, что биометрия работает.
    if (await authenticate(t('biometrics.prompt'), t('common.cancel'))) {
      setUnlocked(true);
      setLock(true);
    } else {
      setOffered();
    }
  };

  const covered = locked || offer;

  return (
    <>
      {/* Пока экран закрыт, программы чтения с экрана (TalkBack, VoiceOver) не видят заказы под ним. */}
      <View
        style={styles.fill}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={covered}
      >
        {children}
      </View>
      {/* Поверх навигации, а не вместо неё: после разблокировки клиент на том же экране. */}
      {locked ? (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <LockScreen label={label} kind={support?.kind} onUnlock={() => void unlock()} />
        </View>
      ) : null}
      {offer && !locked ? (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <OfferScreen
            label={label}
            kind={support?.kind}
            onEnable={() => void enable()}
            onLater={setOffered}
          />
        </View>
      ) : null}
    </>
  );
}

/**
 * Экран блокировки (макет F1): синий фон, приветствие по имени, живой значок Face ID / отпечатка
 * с расходящимися волнами. Снизу — «Открыть» и «Войти по паролю» (выход из аккаунта).
 */
function LockScreen({
  label,
  kind,
  onUnlock,
}: {
  label: string;
  kind: BiometricKind | undefined;
  onUnlock: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const profile = useProfile();
  const Icon = kind === 'fingerprint' ? Fingerprint : ScanFace;
  const name = profile.data?.full_name?.trim() ?? '';
  const firstName = name.split(/\s+/)[0] ?? '';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <Screen
      padded={false}
      edges={[]}
      background={colors.brand}
      footer={
        <View style={styles.footer}>
          <Button
            variant="onBrand"
            icon={Icon}
            title={t('biometrics.unlock', { method: label })}
            onPress={onUnlock}
          />
          <Button
            variant="glass"
            title={t('biometrics.usePassword')}
            onPress={() => void logout()}
          />
        </View>
      }
    >
      <StatusBar style="light" />
      <BrandBackdrop arcY={320} />
      <View style={styles.center}>
        <Wordmark size={22} onDark />
        {initials ? (
          <View style={styles.avatar}>
            <Text style={[styles.avatarText, { color: colors.brand }]}>{initials}</Text>
          </View>
        ) : null}
        <Text style={styles.title} accessibilityRole="header">
          {firstName
            ? t('biometrics.welcomeBack', { name: firstName })
            : t('biometrics.lockedTitle')}
        </Text>
        <Text style={styles.text}>{t('biometrics.lockedText', { method: label })}</Text>
        <View style={styles.scanner}>
          <Pulse size={120} color={onDark.track} />
          <View style={styles.scannerBox}>
            <Icon color={onDark.text} size={60} strokeWidth={1.6} />
          </View>
        </View>
      </View>
    </Screen>
  );
}

/**
 * Предложение входа по биометрии (макет F5): синий экран на весь экран, живой значок с волнами,
 * две стеклянные пилюли «зачем» и кнопки «Включить» / «Не сейчас». Показывается один раз.
 */
function OfferScreen({
  label,
  kind,
  onEnable,
  onLater,
}: {
  label: string;
  kind: BiometricKind | undefined;
  onEnable: () => void;
  onLater: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const Icon = kind === 'fingerprint' ? Fingerprint : ScanFace;
  return (
    <Screen
      padded={false}
      edges={[]}
      background={colors.brand}
      footer={
        <View style={styles.footer}>
          <Button
            variant="onBrand"
            icon={Icon}
            title={upperFirst(t('biometrics.enableMethod', { method: label }))}
            onPress={onEnable}
          />
          <Button variant="glass" title={t('biometrics.later')} onPress={onLater} />
        </View>
      }
    >
      <StatusBar style="light" />
      <BrandBackdrop arcY={330} />
      <View style={styles.center}>
        <View style={styles.scanner}>
          <Pulse size={120} color={onDark.track} />
          <View style={styles.scannerBox}>
            <Icon color={onDark.text} size={60} strokeWidth={1.6} />
          </View>
        </View>
        <View style={styles.pills}>
          <View style={styles.pill}>
            <Zap color={onDark.text} size={15} strokeWidth={2.2} />
            <Text style={styles.pillText}>{t('biometrics.offerFaster')}</Text>
          </View>
          <View style={styles.pill}>
            <ShieldCheck color={onDark.text} size={15} strokeWidth={2.2} />
            <Text style={styles.pillText}>{t('biometrics.offerSafe')}</Text>
          </View>
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {upperFirst(t('biometrics.offerTitle', { method: label }))}
        </Text>
        <Text style={styles.text}>{t('biometrics.offerText')}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  pillText: { fontFamily: fonts.bold, fontSize: 13, color: onDark.text },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: 120,
  },
  avatar: {
    marginTop: spacing.lg,
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onDark.text,
    boxShadow: `0 0 0 6px ${onDark.track}`,
  },
  avatarText: { fontFamily: fonts.display, fontSize: 24 },
  title: {
    marginTop: spacing.xs,
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: onDark.text,
  },
  text: {
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 15,
    color: onDark.textSecondary,
  },
  scanner: {
    marginTop: spacing.xl,
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerBox: {
    width: 120,
    height: 120,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onDark.track,
  },
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs, gap: spacing.xs },
});
