import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Файл чека для отправки на сервер. */
export interface ProofFile {
  uri: string;
  name: string;
  mimeType: string;
  /** Размер в байтах, если система его сообщила. */
  size?: number;
}

/** Сервер принимает файлы до 5 МБ (backend/app/core/storage.py, MAX_FILE_SIZE). */
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/** Фото чека отправляем не больше ~2 МБ (ТЗ 7): на мобильной сети это секунды, а не минуты. */
export const TARGET_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * Длинная сторона после уменьшения. 2000 px хватает, чтобы оператор прочитал мелкий текст чека;
 * следующие попытки — если фото всё ещё тяжёлое (много мелких деталей).
 */
const ATTEMPTS = [
  { side: 2000, compress: 0.7 },
  { side: 2000, compress: 0.5 },
  { side: 1600, compress: 0.5 },
  { side: 1280, compress: 0.4 },
] as const;

/** Фото и скриншоты — да, PDF — нет. HEIC/WebP сервер не принимает: их тоже переводим в JPEG. */
export function isImage(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith('image/');
}

/** «IMG_0042.HEIC» → «IMG_0042.jpg»: сервер проверяет расширение. */
export function jpegName(name: string, fallback: string): string {
  const base = name.replace(/\.[^./\\]+$/, '').trim();
  return `${base || fallback}.jpg`;
}

function sizeOf(uri: string): number | undefined {
  try {
    const size = new File(uri).size;
    return typeof size === 'number' && size > 0 ? size : undefined;
  } catch {
    return undefined;
  }
}

async function render(uri: string, side: number, compress: number) {
  // Уменьшаем уже при чтении: фото на 48 Мп целиком в память не загружается.
  const context = ImageManipulator.manipulate(uri, { maxWidth: side, maxHeight: side });
  try {
    const image = await context.renderAsync();
    try {
      return await image.saveAsync({ format: SaveFormat.JPEG, compress });
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/**
 * Готовит фото чека к отправке: JPEG, длинная сторона до 2000 px, по возможности до 2 МБ.
 * PDF и другие файлы возвращаются как есть. Если обработать фото не удалось, отправляем оригинал —
 * размер проверит экран (MAX_PROOF_BYTES), а тип — сервер.
 */
export async function prepareProofFile(file: ProofFile, fallbackName: string): Promise<ProofFile> {
  if (!isImage(file.mimeType)) return file;
  try {
    let best: ProofFile | null = null;
    for (const { side, compress } of ATTEMPTS) {
      const result = await render(file.uri, side, compress);
      const size = sizeOf(result.uri);
      best = {
        uri: result.uri,
        name: jpegName(file.name, fallbackName),
        mimeType: 'image/jpeg',
        size,
      };
      // Размер неизвестен — дальше не ужимаем: первая попытка уже в разы легче оригинала.
      if (size == null || size <= TARGET_IMAGE_BYTES) break;
    }
    return best ?? file;
  } catch {
    return file;
  }
}
