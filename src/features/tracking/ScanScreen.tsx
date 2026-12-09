import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Camera, Flashlight, FlashlightOff, PenLine, X } from '@/ui/icons';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import {
  BrandBackdrop,
  Button,
  Pulse,
  Text,
  camera,
  fonts,
  glass,
  onDark,
  spacing,
  useColors,
} from '@/ui';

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
  const colors = useColors();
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
      style={[styles.round, { top: insets.top + spacing.xs, left: spacing.md }]}
    >
      <X color={camera.text} size={20} strokeWidth={2.6} />
    </Pressable>
  );
  const manual = (
    <Button
      variant="onBrand"
      icon={PenLine}
      title={t('scan.manual')}
      onPress={() => router.replace('/track')}
    />
  );

  if (!permission?.granted) {
    return (
      <View
        style={[
          styles.root,
          styles.ask,
          { backgroundColor: colors.brand, paddingBottom: insets.bottom + spacing.md },
        ]}
      >
        <StatusBar style="light" />
        <BrandBackdrop arcY={240} />
        {closeButton}
        <View style={styles.askCenter}>
          <View style={styles.askIcon}>
            <Pulse size={112} color={onDark.track} />
            <View style={styles.askTile}>
              <Camera color={onDark.text} size={48} strokeWidth={1.7} />
            </View>
          </View>
          <Text style={styles.askTitle} accessibilityRole="header">
            {t('scan.permissionTitle')}
          </Text>
          <Text style={styles.askText}>{t('scan.permissionText')}</Text>
        </View>
        <View style={styles.actions}>
          {permission && !permission.canAskAgain ? (
            <Button
              variant="onBrand"
              title={t('payment.openSettings')}
              onPress={() => void Linking.openSettings()}
            />
          ) : (
            <Button
              variant="onBrand"
              title={t('scan.allow')}
              onPress={() => void requestPermission()}
            />
          )}
          <Button
            variant="glass"
            icon={PenLine}
            title={t('scan.manual')}
            onPress={() => router.replace('/track')}
          />
        </View>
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
      <StatusBar style="light" />
      <View style={styles.overlay} pointerEvents="none">
        <ScanFrame />
        <View style={styles.hint}>
          <Text style={styles.hintText} accessibilityLiveRegion="polite">
            {unknown ? t('scan.unknown') : t('scan.hint')}
          </Text>
        </View>
      </View>
      {closeButton}
      <View style={[styles.pill, { top: insets.top + spacing.xs + 4 }]} pointerEvents="none">
        <Text style={styles.pillText}>{t('scan.kinds')}</Text>
      </View>
      <Pressable
        onPress={() => setTorch((v) => !v)}
        accessibilityRole="switch"
        accessibilityState={{ checked: torch }}
        accessibilityLabel={t('scan.torch')}
        hitSlop={spacing.xs}
        style={[
          styles.round,
          { top: insets.top + spacing.xs, right: spacing.md },
          torch && { backgroundColor: onDark.text },
        ]}
      >
        {torch ? (
          <Flashlight color={colors.brand} size={21} strokeWidth={2} />
        ) : (
          <FlashlightOff color={camera.text} size={21} strokeWidth={2} />
        )}
      </Pressable>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>{manual}</View>
    </View>
  );
}

const FRAME_W = 280;
const FRAME_H = 200;
const CORNER = 44;

/** Рамка с уголками и светящейся линией, которая ходит сверху вниз. */
function ScanFrame() {
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    y.set(
      withRepeat(
        withTiming(1, { duration: 2200, easing: Easing.bezier(0.45, 0, 0.55, 1) }),
        -1,
        true,
      ),
    );
  }, [reduceMotion, y]);
  const line = useAnimatedStyle(() => ({
    transform: [{ translateY: 18 + y.get() * (FRAME_H - 36) }],
  }));
  return (
    <View style={styles.frame}>
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
      <Animated.View style={[styles.scanLine, line]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: camera.background },
  ask: { padding: spacing.md },
  askCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  askIcon: {
    width: 112,
    height: 112,
    marginBottom: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askTile: {
    width: 112,
    height: 112,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  askTitle: {
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: onDark.text,
  },
  askText: {
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 22,
    color: onDark.textSecondary,
  },
  actions: { gap: 10 },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  frame: {
    width: FRAME_W,
    height: FRAME_H,
    borderRadius: 26,
    boxShadow: `0 0 0 2000px ${camera.dim}`,
  },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: camera.text },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 26 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 26 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 26 },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 26,
  },
  scanLine: {
    position: 'absolute',
    left: 22,
    right: 22,
    top: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: camera.scanLine,
    boxShadow: `0 0 14px 4px ${camera.scanGlow}`,
  },
  hint: {
    marginHorizontal: 40,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  hintText: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 15, color: camera.text },
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
  pillText: { fontFamily: fonts.bold, fontSize: 14, color: camera.text },
  bottom: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: 0 },
  round: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.onDark.fallback,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.onDark.border,
  },
});
