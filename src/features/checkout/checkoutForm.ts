import { z } from 'zod';

import type { components } from '@/api/schema';
import { addressSchema, emptyAddress } from '@/features/address/addressForm';
import { parseAddress, toAddressLines } from '@/features/address/parseAddress';
import { formatPhone, isValidTaxId } from '@/lib/format';

import type { OrderDraft, ShipmentDetails } from './useCheckout';

// Сообщения — ключи переводов (src/lib/forms.ts). Ограничения длины — из ShipmentPartyInput.

const KZ_PHONE = /^\+7 \d{3} \d{3} \d{2} \d{2}$/;

/** Окна вызова курьера — те же, что на сайте (перевозчик принимает строку до 50 символов). */
export const PICKUP_SLOTS = ['09:00-13:00', '13:00-18:00', '18:00-21:00'] as const;

/** Отправитель или получатель: контакт, ИИН/БИН и адрес по полям. */
export const partySchema = addressSchema.extend({
  fullName: z.string().trim().min(1, 'validation.nameRequired').max(255, 'validation.tooLong'),
  phone: z
    .string()
    .trim()
    .refine((v) => KZ_PHONE.test(formatPhone(v)), 'validation.phone'),
  taxId: z
    .string()
    .trim()
    .refine((v) => isValidTaxId(v), 'validation.taxId'),
  saveToBook: z.boolean(),
});

export type PartyFormValues = z.infer<typeof partySchema>;

/** Оформление: город пришёл из расчёта и не меняется — проверять его по списку приложения незачем. */
export const routePartySchema = partySchema.extend({ city: z.string() });

/** Клиент выбрал «Пункт CSE», но сам пункт ещё не отметил. */
export const PVZ_PENDING = '?';

/** Вложение, объявленная ценность, услуги и вызов курьера. */
export const detailsSchema = z
  .object({
    contents: z
      .string()
      .trim()
      .min(1, 'validation.contentsRequired')
      .max(255, 'validation.tooLong'),
    declaredValue: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d+([.,]\d{1,2})?$/.test(v), 'validation.amount'),
    insurance: z.boolean(),
    fragile: z.boolean(),
    callBeforeDelivery: z.boolean(),
    pickupRequested: z.boolean(),
    pickupDate: z.string(),
    pickupSlot: z.string(),
    /** CSE: пункт, куда отправитель сам сдаёт посылку; пусто — забор от двери. */
    senderPvz: z.string(),
    senderPvzAddress: z.string(),
    /** CSE: пункт, где получатель забирает посылку; пусто — доставка до двери. */
    recipientPvz: z.string(),
    recipientPvzAddress: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.senderPvz === PVZ_PENDING) {
      ctx.addIssue({ code: 'custom', path: ['senderPvz'], message: 'validation.pvz' });
    }
    if (v.recipientPvz === PVZ_PENDING) {
      ctx.addIssue({ code: 'custom', path: ['recipientPvz'], message: 'validation.pvz' });
    }
    // Сдача в пункт CSE заменяет вызов курьера.
    if (!v.pickupRequested || v.senderPvz) return;
    // Пустая или уже недоступная дата (прошла, пока черновик лежал) — выбрать заново.
    if (!isPickupDayAvailable(v.pickupDate)) {
      ctx.addIssue({ code: 'custom', path: ['pickupDate'], message: 'validation.pickupDate' });
    }
    if (!v.pickupSlot) {
      ctx.addIssue({ code: 'custom', path: ['pickupSlot'], message: 'validation.pickupSlot' });
    }
  });

export type DetailsFormValues = z.infer<typeof detailsSchema>;

export const STEPS = ['sender', 'recipient', 'details', 'review'] as const;
export type CheckoutStep = (typeof STEPS)[number];

/** Курьера к отправителю можно вызвать у Azimuth и CSE (как на сайте). */
export const supportsPickup = (carrierCode: string) =>
  ['azimuth', 'cse'].includes(carrierCode.toLowerCase());

export const isCse = (carrierCode: string) => carrierCode.toLowerCase() === 'cse';

type SavedParty = {
  full_name: string | null;
  phone: string | null;
  tax_id: string | null;
  address_line1: string | null;
  address_line2: string | null;
  postal_code: string | null;
};
type Profile = components['schemas']['ProfileResponse'];

export const emptyParty = (city: string): PartyFormValues => ({
  ...emptyAddress,
  city,
  fullName: '',
  phone: '',
  taxId: '',
  saveToBook: false,
});

/** Сохранённая сторона (черновик или адресная книга) → поля формы; город маршрута не меняется. */
export function partyFromSaved(saved: SavedParty, city: string): PartyFormValues {
  const line = [saved.address_line1, saved.address_line2].filter(Boolean).join(', ');
  const parsed = line ? parseAddress(line) : null;
  return {
    ...emptyParty(city),
    fullName: saved.full_name ?? '',
    phone: saved.phone ? formatPhone(saved.phone) : '',
    taxId: saved.tax_id ?? '',
    street: parsed?.street ?? saved.address_line1 ?? '',
    house: parsed?.house ?? '',
    apartment: parsed?.apartment ?? '',
    entrance: parsed?.entrance ?? '',
    floor: parsed?.floor ?? '',
    postalCode: saved.postal_code ?? '',
  };
}

/** Отправитель: из черновика, иначе — контакт из профиля. */
export function initialSender(draft: OrderDraft, profile?: Profile): PartyFormValues {
  if (draft.sender) return partyFromSaved(draft.sender, draft.from_city_snapshot);
  return {
    ...emptyParty(draft.from_city_snapshot),
    fullName: profile?.full_name ?? '',
    phone: profile?.phone ? formatPhone(profile.phone) : '',
    taxId: profile?.tax_id ?? '',
  };
}

export function initialRecipient(draft: OrderDraft): PartyFormValues {
  return draft.recipient
    ? partyFromSaved(draft.recipient, draft.to_city_snapshot)
    : emptyParty(draft.to_city_snapshot);
}

export function initialDetails(draft: OrderDraft, now = new Date()): DetailsFormValues {
  const pkg = draft.packages[0];
  return withFreshPickup(
    {
      contents: pkg?.description ?? '',
      declaredValue:
        // «1500.00» → «1500», «1500.50» → «1500.5»: без округления, тиыны не теряются.
        pkg?.declared_value != null ? String(Number(pkg.declared_value)) : '',
      insurance: draft.insurance ?? false,
      fragile: draft.fragile ?? false,
      callBeforeDelivery: draft.call_before_delivery ?? false,
      pickupRequested: draft.pickup_requested ?? false,
      pickupDate: draft.pickup_date ?? '',
      pickupSlot: draft.pickup_time_slot ?? '',
      senderPvz: draft.sender_pvz_guid ?? '',
      senderPvzAddress: '',
      recipientPvz: draft.recipient_pvz_guid ?? '',
      recipientPvzAddress: '',
    },
    now,
  );
}

/** Сохранённая дата забора, которая уже прошла, сбрасывается — клиент выберет новую. */
export function withFreshPickup(details: DetailsFormValues, now = new Date()): DetailsFormValues {
  return details.pickupDate && !isPickupDayAvailable(details.pickupDate, now)
    ? { ...details, pickupDate: '' }
    : details;
}

const toParty = (p: PartyFormValues): components['schemas']['ShipmentPartyInput'] => ({
  full_name: p.fullName.trim(),
  phone: formatPhone(p.phone),
  tax_id: p.taxId.trim(),
  country: 'KZ',
  city: p.city,
  ...toAddressLines(p),
  postal_code: p.postalCode.trim() || null,
  save_to_address_book: p.saveToBook,
});

export type DeliveryType = ShipmentDetails['delivery_type'];

/** Склад (пункт CSE) или дверь с каждой стороны → тип доставки API. Не CSE — всегда «дверь–дверь». */
export function deliveryType(
  details: Pick<DetailsFormValues, 'senderPvz' | 'recipientPvz'>,
  cse: boolean,
): DeliveryType {
  if (!cse) return 'door_to_door';
  const from = details.senderPvz ? 'warehouse' : 'door';
  const to = details.recipientPvz ? 'warehouse' : 'door';
  return `${from}_to_${to}`;
}

export const toAmount = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);

/** Форма → PATCH /orders/drafts/{id}/shipment. Габариты и вес — из расчёта (черновика). */
export function toShipmentDetails(
  draft: OrderDraft,
  parts: {
    sender: PartyFormValues;
    recipient: PartyFormValues;
    details: DetailsFormValues;
    pdConsent: boolean;
  },
): ShipmentDetails {
  const { details } = parts;
  const declared = toAmount(details.declaredValue);
  const cse = isCse(draft.carrier_code_snapshot);
  const pickup =
    supportsPickup(draft.carrier_code_snapshot) &&
    details.pickupRequested &&
    !(cse && details.senderPvz);
  return {
    sender: toParty(parts.sender),
    recipient: toParty(parts.recipient),
    packages: draft.packages.map((p, i) => {
      const value = i === 0 ? declared : p.declared_value;
      return {
        description: i === 0 ? details.contents.trim() : p.description || details.contents.trim(),
        quantity: p.quantity,
        weight_kg: p.weight_kg,
        width_cm: p.width_cm,
        height_cm: p.height_cm,
        depth_cm: p.depth_cm,
        declared_value: value,
        declared_value_currency: value != null ? 'KZT' : null,
      };
    }),
    insurance: details.insurance,
    fragile: details.fragile,
    call_before_delivery: details.callBeforeDelivery,
    delivery_type: deliveryType(details, cse),
    sender_pvz_guid: cse && details.senderPvz ? details.senderPvz : null,
    recipient_pvz_guid: cse && details.recipientPvz ? details.recipientPvz : null,
    pickup_requested: pickup,
    pickup_date: pickup ? details.pickupDate : null,
    pickup_time_slot: pickup ? details.pickupSlot : null,
    pd_consent: parts.pdConsent,
  };
}

/** Ближайшие дни для вызова курьера: со следующего дня, без воскресений. */
export function pickupDays(now: Date = new Date(), count = 6): Date[] {
  const days: Date[] = [];
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  while (days.length < count) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) days.push(new Date(d));
  }
  return days;
}

/** Дату забора можно выбрать: она среди ближайших дней для вызова курьера. */
export function isPickupDayAvailable(iso: string, now: Date = new Date()): boolean {
  return pickupDays(now).some((d) => isoDay(d) === iso);
}

/** Дата в формате API (YYYY-MM-DD) без сдвига часового пояса. */
export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
