import '@/i18n';
import { act, fireEvent } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderRouter, screen } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Text } from 'react-native';

import CheckoutRoute from '../app/checkout/[draftId]';
import PaymentRoute from '../app/payment/[draftId]';
import { useCheckoutProgress } from '@/features/checkout/checkoutProgress';
import * as checkout from '@/features/checkout/useCheckout';
import * as profile from '@/features/profile/useProfile';
import i18n from '@/i18n';
import { createQueryClient } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Error: 'error', Success: 'success' },
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: false })),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  hasStringAsync: jest.fn(async () => false),
  getStringAsync: jest.fn(async () => ''),
  addClipboardListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('@/features/checkout/useCheckout', () => ({
  ...jest.requireActual('@/features/checkout/useCheckout'),
  useDraft: jest.fn(),
  useSubmitShipment: jest.fn(),
  useCseRecalc: jest.fn(),
  useBankTransfer: jest.fn(),
  useUploadProof: jest.fn(),
  usePayByContract: jest.fn(),
}));
jest.mock('@/features/profile/useProfile', () => ({
  ...jest.requireActual('@/features/profile/useProfile'),
  useProfile: jest.fn(),
  useAddressBook: jest.fn(),
  useContract: jest.fn(),
}));

const c = jest.mocked(checkout);
const p = jest.mocked(profile);
const mutation = { mutate: jest.fn(), mutateAsync: jest.fn(), isPending: false, error: null };

const draft = (status: string) => ({
  draft_id: 7,
  status,
  carrier_code_snapshot: 'exline',
  carrier_name_snapshot: 'Exline',
  tariff_name_snapshot: 'Стандарт',
  price_snapshot: '4890.00',
  eta_days_min_snapshot: 2,
  eta_days_max_snapshot: 3,
  from_city_snapshot: 'Алматы',
  to_city_snapshot: 'Астана',
  sender: null,
  recipient: null,
  packages: [
    {
      id: 1,
      description: '',
      quantity: 1,
      weight_kg: '1',
      width_cm: '10',
      height_cm: '10',
      depth_cm: '10',
      declared_value: null,
      declared_value_currency: null,
    },
  ],
});

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>
);

const routes = {
  index: () => null,
  'checkout/[draftId]': CheckoutRoute,
  'payment/[draftId]': PaymentRoute,
  'order-placed': () => <Text>экран успеха</Text>,
  orders: () => <Text>список заказов</Text>,
};

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ru'));
  useSessionStore.setState({ status: 'signedIn' });
  useCheckoutProgress.setState({ byDraft: {} });
  p.useProfile.mockReturnValue({ data: undefined } as never);
  p.useAddressBook.mockReturnValue({ data: [] } as never);
  p.useContract.mockReturnValue({ data: undefined } as never);
  c.useSubmitShipment.mockReturnValue(mutation as never);
  c.useCseRecalc.mockReturnValue({ ...mutation, data: undefined } as never);
  c.useUploadProof.mockReturnValue(mutation as never);
  c.usePayByContract.mockReturnValue(mutation as never);
  c.useBankTransfer.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      payment_id: 3,
      order_reference: 'NOVEX-000007',
      status: 'pending',
      bank_details: {
        recipient_name: 'ТОО Novex',
        bank_name: 'Halyk Bank',
        iban: 'KZ000000000000000000',
        bin: '123456789012',
        knp: '859',
        purpose: 'NOVEX-000007',
        amount: '4890.00',
        currency: 'KZT',
      },
    },
  } as never);
});

describe('оформление', () => {
  it('шаг 1 из 4: отправитель, город из расчёта, ошибки по полям на «Далее»', async () => {
    c.useDraft.mockReturnValue({ isPending: false, isError: false, data: draft('draft') } as never);
    await renderRouter(routes, { initialUrl: '/checkout/7', wrapper });

    expect(screen.getByRole('header', { name: 'Отправитель' })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Шаг 1 из 4' })).toBeTruthy();
    expect(screen.getByDisplayValue('Алматы')).toBeTruthy();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Далее' })));
    expect(await screen.findByText('Укажите имя и фамилию')).toBeTruthy();
    expect(screen.getByText('ИИН или БИН — ровно 12 цифр')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Отправитель' })).toBeTruthy();
  });

  const bookEntry = {
    id: 5,
    label: 'Офис',
    full_name: 'Анна Ким',
    phone: '+77001234567',
    tax_id: '123456789012',
    country: 'KZ',
    city: 'Алматы',
    address_line1: 'ул. Абая, 2',
    address_line2: null,
    // Индекс другой страны: сайт такой принимает, а поля индекса в приложении нет.
    postal_code: '50250',
  };
  const next = () =>
    act(async () => fireEvent.press(screen.getByRole('button', { name: 'Далее' })));

  it('адрес из книги с любым индексом не запирает шаг', async () => {
    p.useAddressBook.mockReturnValue({ data: [bookEntry] } as never);
    c.useDraft.mockReturnValue({ isPending: false, isError: false, data: draft('draft') } as never);
    await renderRouter(routes, { initialUrl: '/checkout/7', wrapper });
    await act(async () => fireEvent.press(screen.getByText('Офис')));
    await next();
    expect(await screen.findByRole('header', { name: 'Получатель' })).toBeTruthy();
  });

  it('город из расчёта, которого нет в списке приложения, не запирает шаг', async () => {
    p.useAddressBook.mockReturnValue({ data: [bookEntry] } as never);
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: { ...draft('draft'), from_city_snapshot: 'Посёлок Неизвестный' },
    } as never);
    await renderRouter(routes, { initialUrl: '/checkout/7', wrapper });
    await act(async () => fireEvent.press(screen.getByText('Офис')));
    await next();
    expect(await screen.findByRole('header', { name: 'Получатель' })).toBeTruthy();
  });

  it('ошибка видна рядом с кнопкой и пропадает, когда поле исправили', async () => {
    p.useAddressBook.mockReturnValue({ data: [{ ...bookEntry, phone: '+60123456789' }] } as never);
    c.useDraft.mockReturnValue({ isPending: false, isError: false, data: draft('draft') } as never);
    await renderRouter(routes, { initialUrl: '/checkout/7', wrapper });
    await act(async () => fireEvent.press(screen.getByText('Офис')));
    await next();
    expect(await screen.findByText('Проверьте поля, отмеченные красным')).toBeTruthy();
    expect(screen.getByText('Номер в формате +7 701 000 00 00')).toBeTruthy();

    await act(async () =>
      fireEvent.changeText(screen.getByDisplayValue('+60123456789'), '+7 701 123 45 67'),
    );
    expect(screen.queryByText('Проверьте поля, отмеченные красным')).toBeNull();
    await next();
    expect(await screen.findByRole('header', { name: 'Получатель' })).toBeTruthy();
  });

  it('заказ, который ждёт оплаты, открывается сразу на оплате', async () => {
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: draft('awaiting_payment'),
    } as never);
    await renderRouter(routes, { initialUrl: '/checkout/7', wrapper });
    expect(await screen.findByRole('header', { name: 'Оплата' })).toBeTruthy();
  });

  it('незаконченное оформление продолжается с сохранённого шага', async () => {
    c.useDraft.mockReturnValue({ isPending: false, isError: false, data: draft('draft') } as never);
    const party = {
      city: 'Алматы',
      street: 'Абая',
      house: '1',
      apartment: '',
      entrance: '',
      floor: '',
      postalCode: '',
      fullName: 'Иван Петров',
      phone: '+7 701 123 45 67',
      taxId: '123456789012',
      saveToBook: false,
    };
    useCheckoutProgress.getState().save(7, {
      step: 'recipient',
      sender: party as never,
      recipient: { ...party, city: 'Астана', fullName: 'Анна Ким' } as never,
      details: {
        contents: '',
        declaredValue: '',
        insurance: false,
        fragile: false,
        callBeforeDelivery: false,
        pickupRequested: false,
        pickupDate: '',
        pickupSlot: '',
        senderPvz: '',
        senderPvzAddress: '',
        recipientPvz: '',
        recipientPvzAddress: '',
      },
    });
    // ИИН/БИН на устройстве не хранится.
    expect(useCheckoutProgress.getState().byDraft[7]?.sender).not.toHaveProperty('taxId');

    await renderRouter(routes, { initialUrl: '/checkout/7', wrapper });
    expect(await screen.findByRole('header', { name: 'Получатель' })).toBeTruthy();
    expect(screen.getByDisplayValue('Анна Ким')).toBeTruthy();
  });
});

describe('оплата', () => {
  it('реквизиты с «Скопировать» и назначение платежа; без договора — только перевод', async () => {
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: draft('awaiting_payment'),
    } as never);
    await renderRouter(routes, { initialUrl: '/payment/7', wrapper });

    expect(screen.getByText('Реквизиты')).toBeTruthy();
    expect(screen.getAllByText('NOVEX-000007').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Скопировать: IBAN' })).toBeTruthy();
    expect(screen.queryByText('По договору')).toBeNull();
    expect(screen.getByRole('button', { name: 'Прикрепить чек' })).toBeTruthy();
  });

  it('чек: выбор камера / галерея / файл; без доступа к камере — объяснение, не тихая галерея', async () => {
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: draft('awaiting_payment'),
    } as never);
    await renderRouter(routes, { initialUrl: '/payment/7', wrapper });

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Прикрепить чек' })));
    expect(screen.getByRole('button', { name: 'Сфотографировать' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Из галереи' })).toBeTruthy();
    // «Файл PDF» — и в листе, и кнопкой под реквизитами.
    expect(screen.getAllByRole('button', { name: 'Файл PDF' })).toHaveLength(2);

    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Сфотографировать' })),
    );
    expect(await screen.findByText('Нет доступа к камере')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Открыть настройки' })).toBeTruthy();
  });

  it('договорной компании предлагается оплата по договору', async () => {
    p.useProfile.mockReturnValue({ data: { customer_type: 'company' } } as never);
    p.useContract.mockReturnValue({
      data: { contract: { contract_number: 'Д-15' }, usable: true, debt: '0' },
    } as never);
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: draft('ready_for_checkout'),
    } as never);
    await renderRouter(routes, { initialUrl: '/payment/7', wrapper });

    await act(async () => fireEvent.press(screen.getByRole('radio', { name: /По договору/ })));
    expect(screen.getByRole('button', { name: 'Оформить по договору' })).toBeTruthy();
  });

  it('чек на проверке — баннер и переход к заказам', async () => {
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: draft('payment_under_review'),
    } as never);
    await renderRouter(routes, { initialUrl: '/payment/7', wrapper });
    expect(screen.getByText('Чек на проверке')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'К заказам' })).toBeTruthy();
    // Чек уже на проверке — новый платёж (initiate-bank-transfer) не запрашиваем.
    expect(c.useBankTransfer).toHaveBeenLastCalledWith(7, false);
  });

  it('оплаченный заказ — экран успеха', async () => {
    c.useDraft.mockReturnValue({ isPending: false, isError: false, data: draft('paid') } as never);
    await renderRouter(routes, { initialUrl: '/payment/7', wrapper });
    expect(await screen.findByText('экран успеха')).toBeTruthy();
  });

  it('отменённый заказ не показывает «Заказ оформлен»', async () => {
    c.useDraft.mockReturnValue({
      isPending: false,
      isError: false,
      data: draft('cancelled'),
    } as never);
    await renderRouter(routes, { initialUrl: '/payment/7', wrapper });
    expect(await screen.findByText('список заказов')).toBeTruthy();
    expect(screen.queryByText('экран успеха')).toBeNull();
  });
});
