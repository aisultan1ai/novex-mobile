import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRouter } from 'expo-router';
import { Flashlight, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import { Button, Text, camera, radii, screenPadding, spacing } from '@/ui';

import { normalizeTrackingNumber } from './usePublicTracking';

/** Штрихкоды на этикетках перевозчиков и QR со ссылкой на трекинг. */
const BARCODE_TYPES = [
  'code128',
  'code39',
  'code93',
  'ean13',
  'itf14',
  'datamatrix',
  'qr',
] as const;

/** Номер из скана: QR со ссылкой …/tracking/<номер> или сам номер. */
export function trackingNumberFromScan(data: string): string | null {
  // QR со ссылкой сайта: /tracking?track=X (как делится сайт) или /tracking/X.
  const fromLink =
    /\/tracking\/?\?(?:[^#\s]*&)?track=([^&#\s]+)/i.exec(data)?.[1] ??
    /\/tracking\/([^/?#\s]+)/i.exec(data)?.[1];
  let raw = fromLink ?? data;
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // Битая %-последовательность — берём как есть.
  }
  const number = normalizeTrackingNumber(raw);
  return number.length >= 4 && number.length <= 64 && /^[A-Z0-9-]+$/i.test(number) ? number : null;
}

/** Сканер трек-номера (ТЗ 10): камера во весь экран, рамка, фонарик. Нашёл номер — открывает трекинг. */
export function ScanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [unknown, setUnknown] = useState(false);
  // Камера присылает один и тот же код много раз в секунду — открываем трекинг один раз.
  const handled = useRef(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/track'));

  const onScanned = ({ data }: BarcodeScanningResult) => {
    if (handled.current) return;
    const number = trackingNumberFromScan(data);
    if (!number) {
      setUnknown(true);
      return;
    }
    handled.current = true;
    haptics.success();
    router.replace({ pathname: '/tracking/[number]', params: { number } });
  };

  const closeButton = (
    <Pressable
      onPress={close}
      accessibilityRole="button"
      accessibilityLabel={t('common.close')}
      hitSlop={spacing.xs}
      style={[styles.round, { top: insets.top + spacing.xs, left: screenPadding }]}
    >
      <X color={camera.text} size={24} strokeWidth={1.75} />
    </Pressable>
  );

  if (!permission?.granted) {
    return (
      <View style={[styles.root, styles.ask, { paddingBottom: insets.bottom + spacing.lg }]}>
        {closeButton}
        <Text variant="heading" style={styles.white}>
          {t('scan.permissionTitle')}
        </Text>
        <Text style={[styles.white, styles.center]}>{t('scan.permissionText')}</Text>
        {permission && !permission.canAskAgain ? (
          <Button title={t('payment.openSettings')} onPress={() => void Linking.openSettings()} />
        ) : (
          <Button title={t('scan.allow')} onPress={() => void requestPermission()} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={onScanned}
      />
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.frame} />
        <Text style={[styles.white, styles.center]} accessibilityLiveRegion="polite">
          {unknown ? t('scan.unknown') : t('scan.hint')}
        </Text>
      </View>
      {closeButton}
      <Pressable
        onPress={() => setTorch((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: torch }}
        accessibilityLabel={t('scan.torch')}
        hitSlop={spacing.xs}
        style={[styles.round, { top: insets.top + spacing.xs, right: screenPadding }]}
      >
        <Flashlight color={camera.text} size={22} strokeWidth={1.75} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: camera.background },
  ask: { justifyContent: 'center', padding: screenPadding, gap: spacing.md },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  frame: {
    width: 280,
    height: 180,
    borderRadius: radii.card,
    borderWidth: 3,
    borderColor: camera.text,
  },
  white: { color: camera.text },
  center: { textAlign: 'center', paddingHorizontal: screenPadding },
  round: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: camera.button,
  },
});
