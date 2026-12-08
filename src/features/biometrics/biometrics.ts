import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect, useState } from 'react';

export type BiometricKind = 'face' | 'fingerprint' | 'generic';

export interface BiometricSupport {
  /** Есть сенсор и в системе сохранён отпечаток или лицо. */
  available: boolean;
  kind: BiometricKind;
}

export async function getBiometricSupport(): Promise<BiometricSupport> {
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const kind: BiometricKind = types.includes(
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
    )
      ? 'face'
      : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
        ? 'fingerprint'
        : 'generic';
    return { available: hardware && enrolled, kind };
  } catch {
    return { available: false, kind: 'generic' };
  }
}

/** null — ещё проверяем. */
export function useBiometricSupport(): BiometricSupport | null {
  const [support, setSupport] = useState<BiometricSupport | null>(null);
  useEffect(() => {
    let alive = true;
    void getBiometricSupport().then((s) => alive && setSupport(s));
    return () => {
      alive = false;
    };
  }, []);
  return support;
}

/** Системный запрос Face ID / отпечатка; код-пароль устройства — запасной путь. */
export async function authenticate(promptMessage: string, cancelLabel: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel });
    return result.success;
  } catch {
    return false;
  }
}
