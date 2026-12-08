import {
  detailsSchema,
  initialDetails,
  initialRecipient,
  initialSender,
  isPickupDayAvailable,
  isoDay,
  partySchema,
  pickupDays,
  supportsPickup,
  toShipmentDetails,
  type DetailsFormValues,
  type PartyFormValues,
} from '@/features/checkout/checkoutForm';
import type { OrderDraft } from '@/features/checkout/useCheckout';
import { shipmentStage } from '@/features/home/useActiveShipment';
import { deliveryBy } from '@/features/quote/components/TariffCard';
import { useRecentRoutes } from '@/features/quote/recentRoutes';

const draft = {
  draft_id: 7,
  status: 'draft',
  carrier_code_snapshot: 'CSE',
  carrier_name_snapshot: 'CSE',
  tariff_name_snapshot: 'Экспресс',
  price_snapshot: '4890.00',
  from_city_snapshot: 'Алматы',
  to_city_snapshot: 'Астана',
  sender: null,
  recipient: null,
  packages: [
    {
      id: 1,
      description: '',
      quantity: 1,
      weight_kg: '3.5',
      width_cm: '30',
      height_cm: '20',
      depth_cm: '15',
      declared_value: null,
      declared_value_currency: null,
    },
  ],
} as unknown as OrderDraft;

const party = (over: Partial<PartyFormValues> = {}): PartyFormValues => ({
  ...initialRecipient(draft),
  fullName: 'Айгерим Сапарова',
  phone: '87010000000',
  taxId: '900101300123',
  street: 'ул. Абая',
  house: '10',
  apartment: '5',
  ...over,
});

const details = (over: Partial<DetailsFormValues> = {}): DetailsFormValues => ({
  ...initialDetails(draft),
  contents: 'Одежда',
  ...over,
});

describe('оформление: проверка полей', () => {
  it('сторона: имя, телефон КЗ, ИИН из 12 цифр, улица и дом', () => {
    expect(partySchema.safeParse(party()).success).toBe(true);
    const bad = partySchema.safeParse(party({ phone: '123', taxId: '123', fullName: ' ' }));
    expect(bad.success).toBe(false);
    const paths = bad.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['phone', 'taxId', 'fullName']));
  });

  it('вызов курьера требует день и окно', () => {
    expect(detailsSchema.safeParse(details()).success).toBe(true);
    const r = detailsSchema.safeParse(details({ pickupRequested: true }));
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0])).toEqual(['pickupDate', 'pickupSlot']);
  });

  it('объявленная ценность из черновика — без округления', () => {
    const withValue = {
      ...draft,
      packages: [{ ...draft.packages[0]!, declared_value: '1500.50' }],
    } as OrderDraft;
    expect(initialDetails(withValue).declaredValue).toBe('1500.5');
  });

  it('объявленная ценность — только сумма цифрами', () => {
    expect(detailsSchema.safeParse(details({ declaredValue: '15000' })).success).toBe(true);
    expect(detailsSchema.safeParse(details({ declaredValue: '15 тыс' })).success).toBe(false);
  });
});

describe('оформление: тело запроса', () => {
  it('город — из маршрута, телефон нормализован, адрес двумя строками, габариты из расчёта', () => {
    const body = toShipmentDetails(draft, {
      sender: { ...party(), city: draft.from_city_snapshot },
      recipient: party(),
      details: details({ declaredValue: '20000', insurance: true }),
      pdConsent: true,
    });
    expect(body.sender.city).toBe('Алматы');
    expect(body.recipient.city).toBe('Астана');
    expect(body.recipient.phone).toBe('+7 701 000 00 00');
    expect(body.recipient.address_line1).toBe('ул. Абая, 10');
    expect(body.recipient.address_line2).toBe('кв. 5');
    expect(body.packages[0]).toMatchObject({
      description: 'Одежда',
      weight_kg: '3.5',
      declared_value: 20000,
      declared_value_currency: 'KZT',
    });
    expect(body.insurance).toBe(true);
    expect(body.pd_consent).toBe(true);
    expect(body.delivery_type).toBe('door_to_door');
  });

  it('курьер уходит в запрос только у перевозчиков, которые его поддерживают', () => {
    const withPickup = details({
      pickupRequested: true,
      pickupDate: '2026-11-20',
      pickupSlot: '09:00-13:00',
    });
    const cse = toShipmentDetails(draft, {
      sender: party(),
      recipient: party(),
      details: withPickup,
      pdConsent: true,
    });
    expect(cse).toMatchObject({ pickup_requested: true, pickup_time_slot: '09:00-13:00' });

    const exline = toShipmentDetails(
      { ...draft, carrier_code_snapshot: 'exline' },
      { sender: party(), recipient: party(), details: withPickup, pdConsent: true },
    );
    expect(exline).toMatchObject({ pickup_requested: false, pickup_date: null });
    expect(supportsPickup('AZIMUTH')).toBe(true);
  });

  it('отправитель по умолчанию — из профиля', () => {
    const sender = initialSender(draft, {
      user_id: 1,
      email: 'a@b.kz',
      full_name: 'Айгерим',
      phone: '87011112233',
      tax_id: '900101300123',
      is_active: true,
      role: 'customer',
    } as never);
    expect(sender).toMatchObject({
      city: 'Алматы',
      fullName: 'Айгерим',
      phone: '+7 701 111 22 33',
      taxId: '900101300123',
    });
  });
});

describe('дни вызова курьера', () => {
  it('со следующего дня и без воскресений', () => {
    // 2026-11-21 — суббота: следующий день (вс) пропускаем.
    const days = pickupDays(new Date(2026, 10, 21, 15), 3).map(isoDay);
    expect(days).toEqual(['2026-11-23', '2026-11-24', '2026-11-25']);
  });

  it('прошедшая дата из черновика сбрасывается и не проходит проверку', () => {
    const now = new Date(2026, 10, 21, 15);
    expect(isPickupDayAvailable('2026-11-23', now)).toBe(true);
    expect(isPickupDayAvailable('2026-11-20', now)).toBe(false);

    const stale = { ...draft, pickup_requested: true, pickup_date: '2026-11-20' } as OrderDraft;
    expect(initialDetails(stale, now).pickupDate).toBe('');

    const past = details({
      pickupRequested: true,
      pickupDate: '2020-01-01',
      pickupSlot: '09:00-13:00',
    });
    expect(detailsSchema.safeParse(past).success).toBe(false);
    const next = isoDay(pickupDays()[0]!);
    const ok = details({ pickupRequested: true, pickupDate: next, pickupSlot: '09:00-13:00' });
    expect(detailsSchema.safeParse(ok).success).toBe(true);
  });
});

describe('главная', () => {
  it('шкала этапов посылки', () => {
    expect(shipmentStage('preparing', 'awaiting_payment')).toBe(1);
    expect(shipmentStage('onTheWay', 'sent_to_carrier')).toBe(2);
    expect(shipmentStage('onTheWay', 'in_transit')).toBe(3);
    expect(shipmentStage('outForDelivery', 'out_for_delivery')).toBe(3);
    expect(shipmentStage('delivered', 'delivered')).toBe(4);
  });

  it('недавние маршруты: свежие первыми, без дублей, максимум 4', () => {
    const { remember } = useRecentRoutes.getState();
    useRecentRoutes.setState({ routes: [] });
    remember({ from: 'Алматы', to: 'Астана' });
    remember({ from: 'Шымкент', to: 'Астана' });
    remember({ from: 'Алматы', to: 'Астана' });
    remember({ from: 'Алматы', to: 'Алматы' });
    expect(useRecentRoutes.getState().routes).toEqual([
      { from: 'Алматы', to: 'Астана' },
      { from: 'Шымкент', to: 'Астана' },
    ]);
    for (const c of ['Караганда', 'Актобе', 'Атырау', 'Тараз']) remember({ from: c, to: 'Астана' });
    expect(useRecentRoutes.getState().routes).toHaveLength(4);
  });

  it('тариф: крайняя дата доставки от сегодняшнего дня', () => {
    expect(isoDay(deliveryBy({ eta_days_max: 3 }, new Date(2026, 10, 19)))).toBe('2026-11-22');
  });
});
