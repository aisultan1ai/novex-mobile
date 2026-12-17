import { useMutation } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { api, unwrap } from '@/api';
import { parseAddress } from '@/features/address/parseAddress';
import { emptyParty, partySchema } from '@/features/checkout/checkoutForm';
import { SIZE_PRESETS, toNumber, type SizePreset } from '@/features/quote/quoteForm';
import { resolveCity } from '@/lib/cities';
import { formatPhone } from '@/lib/format';
import { filePart } from '@/lib/uploadFile';

import { parcelSchema, type BatchRow } from './batchForm';

// Excel для «Несколько отправлений» (ТЗ 6.4.9): шаблон и разбор файла — на бэкенде
// (backend/app/modules/batches/excel.py), здесь строки файла превращаются в строки пакета.

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** Сервер принимает файлы до 1 МБ. */
export const MAX_EXCEL_BYTES = 1024 * 1024;

/** Строка ответа /batches/parse-excel: в схеме API она не описана (object). */
interface ExcelRow {
  fields: Record<string, unknown>;
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const decimal = (v: unknown) => text(v).replace('.', ',');

/** Размер коробки из файла → наименьший типовой, в который она помещается (формат пакета в приложении). */
export function presetFor(dims: { width: number; height: number; depth: number }): SizePreset {
  const sides = [dims.width, dims.height, dims.depth].filter((n) => n > 0).sort((a, b) => b - a);
  if (sides.length === 0) return 'M';
  const fits = (size: SizePreset) => {
    const p = SIZE_PRESETS[size];
    const box = [p.widthCm, p.heightCm, p.depthCm].map(toNumber).sort((a, b) => b - a);
    return sides.every((s, i) => s <= box[i]!);
  };
  return fits('S') ? 'S' : fits('M') ? 'M' : 'L';
}

/** Строка файла → получатель и посылка. Чего не хватает, клиент допишет в приложении. */
export function rowFromExcel({ fields }: ExcelRow): Omit<BatchRow, 'key'> {
  const address = text(fields.recipient_address);
  const city = resolveCity(text(fields.recipient_city));
  const parsed = address ? parseAddress(address) : null;
  const phone = text(fields.recipient_phone);
  const size = presetFor({
    width: toNumber(decimal(fields.width_cm)) || 0,
    height: toNumber(decimal(fields.height_cm)) || 0,
    depth: toNumber(decimal(fields.depth_cm)) || 0,
  });
  return {
    recipient: {
      ...emptyParty(city ?? ''),
      fullName: text(fields.recipient_full_name),
      phone: phone ? formatPhone(phone) : '',
      taxId: text(fields.recipient_tax_id),
      street: parsed?.street ?? address,
      house: parsed?.house ?? '',
      apartment: parsed?.apartment ?? '',
      entrance: parsed?.entrance ?? '',
      floor: parsed?.floor ?? '',
      postalCode: parsed?.postalCode ?? '',
    },
    parcel: {
      size,
      weightKg: decimal(fields.weight_kg),
      quantity: text(fields.quantity),
      contents: text(fields.description),
    },
  };
}

/** Строка заполнена полностью — с ней можно считать тарифы и оформлять. */
export function isRowComplete(row: Pick<BatchRow, 'recipient' | 'parcel'>): boolean {
  return partySchema.safeParse(row.recipient).success && parcelSchema.safeParse(row.parcel).success;
}

/** Шаблон .xlsx → системное «Поделиться»: сохранить в файлы, отправить коллеге, открыть в Excel. */
export function useShareExcelTemplate() {
  return useMutation({
    mutationFn: async () => {
      const data = await unwrap(
        api.GET('/api/v1/batches/template.xlsx', { parseAs: 'arrayBuffer' }),
      );
      const file = new File(Paths.cache, 'novex-shablon.xlsx');
      if (file.exists) file.delete();
      file.create();
      await file.write(new Uint8Array(data as ArrayBuffer));
      await Sharing.shareAsync(file.uri, {
        mimeType: XLSX_MIME,
        UTI: 'org.openxmlformats.spreadsheetml.sheet',
      });
    },
  });
}

/** Заполненный шаблон → строки пакета. */
export function useParseExcel() {
  return useMutation({
    mutationFn: async (file: { uri: string; name: string }) => {
      const form = new FormData();
      form.append('file', filePart({ uri: file.uri, name: file.name, type: XLSX_MIME }));
      const data = await unwrap(
        api.POST('/api/v1/batches/parse-excel', {
          body: { file: file.name },
          bodySerializer: () => form,
        }),
      );
      const rows = (data as { rows?: ExcelRow[] }).rows ?? [];
      return rows.map(rowFromExcel);
    },
  });
}
