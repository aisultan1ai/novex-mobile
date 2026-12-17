import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Bell,
  BookUser,
  ChevronRight,
  Fingerprint,
  FileText,
  Globe,
  KeyRound,
  Layers,
  LifeBuoy,
  LogOut,
  MailWarning,
  Moon,
  MonitorSmartphone,
  Palette,
  ScanFace,
  Trash2,
  UserRound,
} from '@/ui/icons';
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { logout, updateLocale } from '@/api/endpoints/auth';
import { config } from '@/config';
import type { Locale } from '@/api/client';
import { authenticate, useBiometricSupport } from '@/features/biometrics/biometrics';
import { useBiometricLabel } from '@/features/biometrics/BiometricGate';
import { useOrders } from '@/features/orders/useOrders';
import { formatMoney, parseApiDate } from '@/lib/format';
import { describeStatus } from '@/lib/orderStatus';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import {
  BrandTabHeader,
  Button,
  GlassIconButton,
  ListGroup,
  ListRow,
  Screen,
  Sheet,
  Switch,
  Text,
  fonts,
  onDark,
  screenPadding,
  spacing,
  useCollapsingTitle,
  useColors,
  useIsDark,
  useRefreshControl,
  useScreenInsets,
} from '@/ui';

import { initials, parseContract, useAddressBook, useContract, useProfile } from './useProfile';

const LANGUAGE_NAMES: Record<Locale, string> = { ru: 'Русский', kk: 'Қазақша' };

/**
 * Профиль (DESIGN-TZ 6.12).
 *   синяя шапка: «Профиль» + колокольчик, аватар 64 + имя + «компания · email»,
 *   две стеклянные плитки: «К оплате по акту» (договор) или «Сейчас в пути», и «Отправлений в месяце»
 *   ListGroup: Личные данные · Адресная книга · Договор и акты
 *   ListGroup: Тёмная тема · Как в системе · Язык · Выйти (лист подтверждения)
 * Гостю — приглашение войти и настройки.
 */
export function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const isDark = useIsDark();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const setLocale = useSettingsStore((s) => s.setLocale);
  const biometricLock = useSettingsStore((s) => s.biometricLock);
  const setBiometricLock = useSettingsStore((s) => s.setBiometricLock);
  const biometrics = useBiometricSupport();
  const biometricLabel = useBiometricLabel(biometrics?.kind);
  const toggleBiometrics = async (on: boolean) => {
    // Включение — только после успешной проверки; выключение — без неё.
    if (!on || (await authenticate(t('biometrics.prompt'), t('common.cancel')))) {
      setBiometricLock(on);
    }
  };
  const safe = useSafeAreaInsets();
  const focused = useIsFocused();
  const header = useCollapsingTitle(t('tabs.profile'), 90, safe.top);
  const [sheet, setSheet] = useState<'logout' | 'language' | null>(null);

  const profileQuery = useProfile();
  const profile = profileQuery.data;
  const isCompany = profile?.customer_type === 'company' || profile?.billing_mode === 'postpaid';
  const contractQuery = useContract(signedIn && isCompany);
  const contract = parseContract(contractQuery.data);
  const addresses = useAddressBook(signedIn).data;
  const ordersQuery = useOrders();
  const orders = ordersQuery.data?.items;
  const refreshControl = useRefreshControl(
    () =>
      Promise.all([
        profileQuery.refetch(),
        ordersQuery.refetch(),
        isCompany ? contractQuery.refetch() : null,
      ]),
    { onBrand: true },
  );
  const sentThisMonth = useMemo(() => {
    const now = new Date();
    return (orders ?? []).filter((o) => {
      const d = parseApiDate(o.created_at);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
  }, [orders]);
  const inTransit = useMemo(
    () => (orders ?? []).filter((o) => describeStatus(o.status).group === 'inTransit').length,
    [orders],
  );

  const locale: Locale = i18n.language === 'kk' ? 'kk' : 'ru';
  const chooseLanguage = (next: Locale) => {
    setSheet(null);
    setLocale(next);
    // Письма и push — на том же языке (ТЗ 5.3). Ошибка сети не мешает смене языка в приложении.
    if (signedIn) updateLocale(next).catch(() => undefined);
  };

  return (
    <Screen withTabBar padded={false} edges={[]} overlay={header.overlay}>
      {focused ? <StatusBar style={header.collapsed ? 'auto' : 'light'} /> : null}
      <ProfileScroll
        onScroll={header.onScroll}
        refreshControl={signedIn ? refreshControl : undefined}
      >
        <BrandTabHeader
          title={t('tabs.profile')}
          right={
            signedIn ? (
              <GlassIconButton
                icon={Bell}
                iconSize={21}
                strokeWidth={2}
                accessibilityLabel={t('tabs.notifications')}
                onPress={() => router.push('/notifications')}
              />
            ) : undefined
          }
        >
          {signedIn && profile ? (
            <Pressable
              onPress={() => router.push('/profile/personal')}
              accessibilityRole="button"
              accessibilityLabel={`${profile.full_name || profile.email}, ${t('profile.personal')}`}
              style={styles.person}
            >
              <View style={styles.avatar}>
                <Text style={[styles.avatarText, { color: colors.brand }]}>
                  {initials(profile.full_name, profile.email)}
                </Text>
              </View>
              <View style={styles.personText}>
                <Text style={styles.name} numberOfLines={2}>
                  {profile.full_name || profile.email}
                </Text>
                <Text numberOfLines={1} style={styles.company}>
                  {[profile.company_name, profile.email].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <ChevronRight color={onDark.textSecondary} size={20} strokeWidth={2.4} />
            </Pressable>
          ) : !signedIn ? (
            <View style={styles.guest}>
              <Text style={styles.guestTitle}>{t('profile.guestTitle')}</Text>
              <Text style={styles.guestText}>{t('profile.guestText')}</Text>
              <Button
                variant="onBrand"
                title={t('auth.signIn')}
                onPress={() => router.push('/sign-in')}
              />
            </View>
          ) : null}

          {signedIn && profile ? (
            <View style={styles.tiles}>
              {isCompany && contract ? (
                <GlassTile label={t('profile.debt')} value={formatMoney(contract.debt)} />
              ) : (
                <GlassTile label={t('profile.inTransitNow')} value={String(inTransit)} />
              )}
              <GlassTile label={t('profile.sentThisMonth')} value={String(sentThisMonth)} />
            </View>
          ) : null}
        </BrandTabHeader>

        {signedIn && profile ? (
          <ListGroup>
            {profile.email_verified === false ? (
              <ListRow
                icon={MailWarning}
                title={t('profile.emailNotVerified')}
                onPress={() => router.push('/verify-email')}
              />
            ) : null}
            <ListRow
              icon={UserRound}
              title={t('profile.personal')}
              value={profile.phone ?? undefined}
              onPress={() => router.push('/profile/personal')}
            />
            <ListRow
              icon={BookUser}
              title={t('profile.addressBook')}
              value={addresses ? String(addresses.length) : undefined}
              onPress={() => router.push('/profile/addresses')}
            />
            {isCompany ? (
              <ListRow
                icon={FileText}
                title={t('profile.contract')}
                value={contract?.number ?? t('profile.noContract')}
                onPress={() => router.push('/profile/contract')}
              />
            ) : null}
            {isCompany ? (
              <ListRow
                icon={Layers}
                title={t('profile.batches')}
                onPress={() => router.push('/batches')}
              />
            ) : null}
            <ListRow
              icon={KeyRound}
              title={t('profile.password')}
              onPress={() => router.push('/profile/password')}
            />
            {biometrics?.available ? (
              <ListRow
                icon={biometrics.kind === 'fingerprint' ? Fingerprint : ScanFace}
                title={t('biometrics.signIn', { method: biometricLabel })}
                right={
                  <Switch
                    accessibilityLabel={t('biometrics.signIn', { method: biometricLabel })}
                    value={biometricLock}
                    onValueChange={(on) => void toggleBiometrics(on)}
                  />
                }
              />
            ) : null}
          </ListGroup>
        ) : null}

        <ListGroup>
          <ListRow
            icon={Moon}
            title={t('profile.darkTheme')}
            right={
              <Switch
                accessibilityLabel={t('profile.darkTheme')}
                value={isDark}
                disabled={theme === 'system'}
                onValueChange={(on) => setTheme(on ? 'dark' : 'light')}
              />
            }
          />
          <ListRow
            icon={MonitorSmartphone}
            title={t('profile.systemTheme')}
            right={
              <Switch
                accessibilityLabel={t('profile.systemTheme')}
                value={theme === 'system'}
                onValueChange={(on) => setTheme(on ? 'system' : isDark ? 'dark' : 'light')}
              />
            }
          />
          <ListRow
            icon={Globe}
            title={t('profile.language')}
            value={LANGUAGE_NAMES[locale]}
            onPress={() => setSheet('language')}
          />
          <ListRow
            icon={Bell}
            title={t('profile.notifications')}
            onPress={() => void Linking.openSettings()}
          />
          <ListRow
            icon={LifeBuoy}
            title={t('profile.support')}
            onPress={() => router.push('/profile/support')}
          />
          {/* Каталог дизайн-системы — для команды, в сторовой сборке его нет. */}
          {config.appEnv !== 'production' ? (
            <ListRow
              icon={Palette}
              title={t('designSystem.title')}
              onPress={() => router.push('/design-system')}
            />
          ) : null}
          {signedIn ? (
            <ListRow
              icon={LogOut}
              title={t('profile.logout')}
              destructive
              onPress={() => setSheet('logout')}
            />
          ) : null}
        </ListGroup>

        {signedIn ? (
          <ListGroup>
            <ListRow
              icon={Trash2}
              title={t('profile.deleteAccount')}
              destructive
              onPress={() => router.push('/profile/delete-account')}
            />
          </ListGroup>
        ) : null}
      </ProfileScroll>

      <Sheet
        visible={sheet === 'logout'}
        onClose={() => setSheet(null)}
        title={t('profile.logoutTitle')}
        message={t('profile.logoutText', { email: profile?.email ?? '' })}
        closeLabel={t('common.close')}
      >
        <Button
          variant="destructive"
          title={t('profile.logout')}
          style={styles.flex}
          onPress={() => {
            setSheet(null);
            void logout();
          }}
        />
        <Button title={t('profile.stay')} style={styles.flex} onPress={() => setSheet(null)} />
      </Sheet>

      <Sheet
        visible={sheet === 'language'}
        onClose={() => setSheet(null)}
        title={t('profile.language')}
        closeLabel={t('common.close')}
      >
        {(Object.keys(LANGUAGE_NAMES) as Locale[]).map((l) => (
          <Button
            key={l}
            variant={l === locale ? 'primary' : 'secondary'}
            title={LANGUAGE_NAMES[l]}
            style={styles.flex}
            onPress={() => chooseLanguage(l)}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

/** Счётчик на стекле в синей шапке. */
function GlassTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.tileLabel} numberOfLines={2}>
        {label}
      </Text>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function ProfileScroll({
  children,
  onScroll,
  refreshControl,
}: {
  children: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
  onScroll: Parameters<typeof ScrollView>[0]['onScroll'];
}) {
  const insets = useScreenInsets();
  return (
    <ScrollView
      onScroll={onScroll}
      refreshControl={refreshControl}
      scrollEventThrottle={16}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.md }]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm, paddingHorizontal: screenPadding },
  person: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: spacing.xxs },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: onDark.text,
    boxShadow: '0 8px 20px rgba(16,30,90,0.3)',
  },
  avatarText: { fontFamily: fonts.display, fontSize: 22 },
  personText: { flex: 1 },
  name: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.4,
    color: onDark.text,
  },
  company: { fontFamily: fonts.medium, fontSize: 14, color: onDark.textSecondary },
  guest: { gap: spacing.sm, paddingHorizontal: spacing.xxs },
  guestTitle: { fontFamily: fonts.display, fontSize: 22, lineHeight: 27, color: onDark.text },
  guestText: {
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
    color: onDark.textSecondary,
  },
  tiles: { flexDirection: 'row', gap: spacing.xs },
  tile: {
    flex: 1,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  tileLabel: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: onDark.textSecondary },
  tileValue: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 32,
    color: onDark.text,
    fontVariant: ['tabular-nums'],
  },
  flex: { flex: 1 },
});
