import { File } from 'expo-file-system';

/**
 * Файл с телефона → часть FormData. В Expo SDK 56+ глобальный fetch — это expo/fetch: привычный для
 * React Native объект { uri, name, type } он не принимает (падает ещё до отправки, и это выглядело как
 * «нет сети»). Ему нужен объект с bytes(); имя и тип задаём свои — сервер проверяет расширение.
 */
export function filePart({ uri, name, type }: { uri: string; name: string; type: string }): Blob {
  return { name, type, bytes: () => new File(uri).bytes() } as unknown as Blob;
}
