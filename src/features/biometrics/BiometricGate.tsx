import { Fingerprint, ScanFace } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';

import { logout } from '@/api/endpoints/auth';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { Button, Logo, Screen, Sheet, Text, screenPadding, spacing, useColors } from '@/ui';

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

  return (
    <>
      {children}
      {/* Поверх навигации, а не вместо неё: после разблокировки клиент на том же экране. */}
      {locked ? (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <LockScreen label={label} kind={support?.kind} onUnlock={() => void unlock()} />
        </View>
      ) : null}
      <Sheet
        visible={offer && !locked}
        onClose={setOffered}
        title={t('biometrics.offerTitle', { method: label })}
        message={t('biometrics.offerText')}
        closeLabel={t('common.close')}
      >
        <Button
          variant="secondary"
          title={t('biometrics.later')}
          style={styles.flex}
          onPress={setOffered}
        />
        <Button title={t('biometrics.enable')} style={styles.flex} onPress={() => void enable()} />
      </Sheet>
    </>
  );
}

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
  const Icon = kind === 'fingerprint' ? Fingerprint : ScanFace;
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button
            size="large"
            icon={Icon}
            title={t('biometrics.unlock', { method: label })}
            onPress={onUnlock}
          />
          <Button
            variant="ghost"
            title={t('biometrics.usePassword')}
            onPress={() => void logout()}
          />
        </View>
      }
    >
      <View style={styles.center}>
        <Logo size={40} />
        <Icon color={colors.strong} size={56} strokeWidth={1.5} />
        <Text variant="heading" accessibilityRole="header" style={styles.text}>
          {t('biometrics.lockedTitle')}
        </Text>
        <Text tone="muted" style={styles.text}>
          {t('biometrics.lockedText', { method: label })}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  text: { textAlign: 'center' },
  footer: { paddingHorizontal: screenPadding, paddingBottom: spacing.xs, gap: spacing.xs },
  flex: { flex: 1 },
});
