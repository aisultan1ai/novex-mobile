import {
  compareVersions,
  isOutdated,
  parseAppConfig,
} from '@/features/appUpdate/appConfig';
import {
  batchReady,
  batchTotal,
  cheapestQuote,
  emptyParcel,
  parcelSchema,
  toBatchCreateRequest,
  toBatchQuoteRequest,
  type BatchRow,
} from '@/features/batches/batchForm';
import { joinTaxIds, splitTaxIds } from '@/features/batches/batchDraftStorage';
import { toBankDetails, type BatchQuoteResult } from '@/features/batches/useBatches';
import {
  PVZ_PENDING,
  deliveryType,
  detailsSchema,
  emptyParty,
  toShipmentDetails,
  type DetailsFormValues,
  type PartyFormValues,
} from '@/features/checkout/checkoutForm';
import type { OrderDraft } from '@/features/checkout/useCheckout';
import { orderIdFromPush } from '@/features/push/push';
import { trackingNumberFromScan } from '@/features/tracking/ScanScreen';
import { appPathFromLink } from '@/lib/appLinks';
import { serializeCache, shouldPersistQuery } from '@/lib/queryPersist';

jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [null] }));

const party = (over: Partial<PartyFormValues> = {}): PartyFormValues => ({
  ...emptyParty('Астана'),
  fullName: 'Айгерим Сапарова',
  phone: '87010000000',
  taxId: '900101300123',
  street: 'ул. Абая',
  house: '10',
  ...over,
});

const details = (over: Partial<DetailsFormValues> = {}): DetailsFormValues => ({
  contents: 'Одежда',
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
  ...over,
});

const quote = (id: number, price: string) => ({
  id,
  carrier_code: 'cse',
  carrier_name: `Carrier ${id}`,
  tariff_name: 'Стандарт',
  price,
  currency: 'KZT',
  eta_days_min: 1,
  eta_days_max: 3,
  is_selected: false,
  available_services: [],
});

describe('пункты выдачи CSE', () => {
  it('тип доставки по сторонам: склад или дверь; не CSE — всегда дверь–дверь', () => {
    expect(deliveryType({ senderPvz: '', recipientPvz: '' }, true)).toBe('door_to_door');
    expect(deliveryType({ senderPvz: 'g1', recipientPvz: '' }, true)).toBe('warehouse_to_door');
    expect(deliveryType({ senderPvz: '', recipientPvz: 'g2' }, true)).toBe('door_to_warehouse');
    expect(deliveryType({ senderPvz: 'g1', recipientPvz: 'g2' }, true)).toBe(
      'warehouse_to_warehouse',
    );
    expect(deliveryType({ senderPvz: 'g1', recipientPvz: 'g2' }, false)).toBe('door_to_door');
  });

  it('«Пункт CSE» без выбранного пункта — ошибка; сдача в пункт заменяет вызов курьера', () => {
    const pending = detailsSchema.safeParse(details({ recipientPvz: PVZ_PENDING }));
    expect(pending.success).toBe(false);
    expect(pending.error!.issues[0]!.path).toEqual(['recipientPvz']);
    // Вызов курьера без даты не мешает, если посылку сдают в пункт.
    expect(
      detailsSchema.safeParse(details({ senderPvz: 'g1', pickupRequested: true })).success,
    ).toBe(true);
  });

  it('в заказ уходят GUID пунктов, а курьер не вызывается при сдаче в пункт', () => {
    const draft = {
      carrier_code_snapshot: 'CSE',
      packages: [],
    } as unknown as OrderDraft;
    const body = toShipmentDetails(draft, {
      sender: party({ city: 'Алматы' }),
      recipient: party(),
      details: details({
        senderPvz: 'g1',
        recipientPvz: 'g2',
        pickupRequested: true,
        pickupDate: '2030-01-02',
        pickupSlot: '09:00-13:00',
      }),
      pdConsent: true,
    });
    expect(body.delivery_type).toBe('warehouse_to_warehouse');
    expect(body.sender_pvz_guid).toBe('g1');
    expect(body.recipient_pvz_guid).toBe('g2');
    expect(body.pickup_requested).toBe(false);
  });
});

describe('несколько отправлений', () => {
  const row = (key: string, city: string): BatchRow => ({
    key,
    recipient: party({ city }),
    parcel: { ...emptyParcel('S'), weightKg: '2,5', quantity: '2', contents: 'Книги' },
  });
  const rows = [row('a', 'Астана'), row('b', 'Шымкент')];
  const results: BatchQuoteResult[] = [
    { index: 0, quote_session_id: 11, public_token: 't1', quotes: [quote(1, '3000'), quote(2, '2500')] },
    { index: 1, quote_session_id: 12, public_token: 't2', quotes: [quote(3, '4000')] },
  ];

  it('посылка: вес и места больше нуля, места — целые', () => {
    expect(parcelSchema.safeParse({ ...emptyParcel(), contents: 'x' }).success).toBe(true);
    expect(
      parcelSchema.safeParse({ ...emptyParcel(), contents: 'x', quantity: '1,5' }).success,
    ).toBe(false);
  });

  it('расчёт: город отправителя, вес с запятой, габариты по размеру', () => {
    const body = toBatchQuoteRequest('Алматы', rows);
    expect(body.from_city).toBe('Алматы');
    expect(body.rows[0]).toEqual({
      to_city: 'Астана',
      weight_kg: 2.5,
      quantity: 2,
      width_cm: 20,
      height_cm: 10,
      depth_cm: 15,
    });
  });

  it('по умолчанию самый дешёвый тариф; выбор клиента меняет итог', () => {
    expect(cheapestQuote(results[0]!.quotes!)?.id).toBe(2);
    expect(batchTotal(results, {})).toBe(6500);
    expect(batchTotal(results, { 0: 1 })).toBe(7000);
  });

  it('пакет готов, только когда у каждой строки есть тариф', () => {
    expect(batchReady(rows, results)).toBe(true);
    expect(batchReady(rows, [results[0]!, { index: 1, error: 'Нет тарифов', quotes: [] }])).toBe(
      false,
    );
    expect(batchReady(rows, [results[0]!])).toBe(false);
  });

  it('оформление: выбранные тарифы, телефон в формате КЗ, ИИН получателя', () => {
    const body = toBatchCreateRequest(party({ city: 'Алматы' }), rows, results, { 0: 1 }, true);
    expect(body.pd_consent).toBe(true);
    expect(body.rows.map((r) => r.rate_quote_id)).toEqual([1, 3]);
    expect(body.rows[1]).toMatchObject({ quote_session_id: 12, public_token: 't2' });
    expect(body.rows[0]!.recipient.phone).toBe('+7 701 000 00 00');
    expect(body.rows[0]!.package).toMatchObject({ quantity: 2, weight_kg: 2.5, description: 'Книги' });
  });

  it('перевод за пакет: реквизиты из bank_details, сумма и валюта сверху', () => {
    const details = toBankDetails({
      payment_reference: 'B-1',
      amount: '6500.00',
      currency: 'KZT',
      orders_count: 2,
      bank_details: {
        recipient_name: 'ТОО Novex',
        bank_name: 'Б',
        iban: 'KZ00',
        bin: '1',
        knp: '859',
        bik: '',
        kbe: '',
        purpose: 'P',
      },
    });
    expect(details).toMatchObject({ iban: 'KZ00', amount: '6500.00', currency: 'KZT' });
  });
});

describe('обновление приложения', () => {
  it('сравнивает версии по числам', () => {
    expect(compareVersions('1.2.10', '1.2.9')).toBe(1);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.9.9', '1.0.0')).toBe(-1);
  });

  it('ответ другой формы или без версии не блокирует приложение', () => {
    expect(isOutdated(parseAppConfig(null), '1.0.0')).toBe(false);
    expect(isOutdated(parseAppConfig({ min_version: '2.0.0' } as never), '1.0.0')).toBe(false);
    const req = parseAppConfig({
      min_version: { ios: '1.1.0', android: '1.1.0' },
      store_url: { ios: 'https://apps.apple.com/x', android: 'https://play.google.com/x' },
    });
    expect(isOutdated(req, '1.0.9')).toBe(true);
    expect(isOutdated(req, '1.1.0')).toBe(false);
    expect(req.storeUrl).toMatch(/^https:\/\//);
  });

  it('открывает только ссылки на стор и https', () => {
    const url = (u: string) => parseAppConfig({ store_url: { ios: u, android: u } } as never).storeUrl;
    expect(url('itms-apps://apps.apple.com/app/id1')).toBe('itms-apps://apps.apple.com/app/id1');
    expect(url('market://details?id=kz.novex.app')).toBe('market://details?id=kz.novex.app');
    expect(url('http://example.com')).toBeNull();
    expect(url('javascript:alert(1)')).toBeNull();
    expect(url('intent://evil#Intent;end')).toBeNull();
  });
});

describe('офлайн-кэш', () => {
  it('на диск — только заказы и без ИИН/БИН', () => {
    const ok = { queryKey: ['orders'], state: { status: 'success' } };
    expect(shouldPersistQuery(ok as never)).toBe(true);
    expect(shouldPersistQuery({ ...ok, queryKey: ['profile'] } as never)).toBe(false);
    expect(shouldPersistQuery({ ...ok, state: { status: 'error' } } as never)).toBe(false);
    const json = serializeCache({ sender: { full_name: 'А', tax_id: '900101300123' } });
    expect(json).not.toContain('900101300123');
    expect(json).toContain('full_name');
  });
});

describe('сканер и push', () => {
  it('номер из штрихкода или из QR-ссылки на трекинг', () => {
    expect(trackingNumberFromScan(' cse 123456 ')).toBe('CSE123456');
    expect(trackingNumberFromScan('https://novex.kz/tracking/AB-1234?utm=x')).toBe('AB-1234');
    expect(trackingNumberFromScan('https://example.com/')).toBeNull();
    expect(trackingNumberFromScan('%E0%A4%A')).toBeNull();
  });

  it('заказ из данных push: order_id или ссылка', () => {
    expect(orderIdFromPush({ order_id: 42 })).toBe(42);
    expect(orderIdFromPush({ order_id: '17' })).toBe(17);
    expect(orderIdFromPush({ link_url: '/orders/9' })).toBe(9);
    expect(orderIdFromPush({})).toBeNull();
  });
});

describe('черновик пакета на диске', () => {
  const draft = {
    state: {
      sender: { fullName: 'ТОО Ромашка', taxId: '990101300123' },
      rows: [
        { key: 'a', recipient: { fullName: 'Иван', taxId: '900101300111' } },
        { key: 'b', recipient: { fullName: 'Пётр', taxId: '' } },
      ],
      savedAt: 1,
    },
    version: 1,
  };

  it('ИИН/БИН не попадают в открытое хранилище и возвращаются на свои места', () => {
    const { open, taxIds } = splitTaxIds(JSON.stringify(draft));
    expect(open).not.toContain('990101300123');
    expect(open).not.toContain('900101300111');
    expect(open).toContain('Иван');
    expect(taxIds).toEqual(['990101300123', '900101300111', '']);
    expect(JSON.parse(joinTaxIds(open, taxIds))).toEqual(draft);
  });

  it('без SecureStore (стёрт) черновик восстанавливается с пустыми ИИН/БИН', () => {
    const { open } = splitTaxIds(JSON.stringify(draft));
    const restored = JSON.parse(joinTaxIds(open, [])) as typeof draft;
    expect(restored.state.sender.taxId).toBe('');
    expect(restored.state.rows[0]!.recipient.fullName).toBe('Иван');
  });
});

describe('ссылки сайта → экраны приложения', () => {
  it('трекинг и заказы, в том числе с /kz', () => {
    expect(appPathFromLink('https://novex.kz/tracking?track=CSE123')).toBe('/tracking/CSE123');
    expect(appPathFromLink('https://novex.kz/kz/tracking?track=AB-1&utm=x')).toBe('/tracking/AB-1');
    expect(appPathFromLink('https://novex.kz/tracking')).toBe('/track');
    expect(appPathFromLink('https://novex.kz/dashboard/orders/15')).toBe('/order/15');
    expect(appPathFromLink('https://novex.kz/kz/dashboard/orders/15/')).toBe('/order/15');
  });

  it('остальные ссылки не трогает', () => {
    expect(appPathFromLink('/verify-email?token=abc')).toBe('/verify-email?token=abc');
    expect(appPathFromLink('novex://tracking/AB-1')).toBe('novex://tracking/AB-1');
    expect(appPathFromLink('/order/3')).toBe('/order/3');
  });

  it('QR со ссылкой сайта ?track= тоже распознаётся сканером', () => {
    expect(trackingNumberFromScan('https://novex.kz/tracking?track=CSE777')).toBe('CSE777');
    expect(trackingNumberFromScan('https://novex.kz/kz/tracking/?lang=kk&track=ab-12')).toBe('AB-12');
  });

  it('push со ссылкой на оформление открывает заказ', () => {
    expect(orderIdFromPush({ link_url: '/checkout?draftId=31' })).toBe(31);
  });
});
