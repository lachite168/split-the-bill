import { ApiError, errorMessage, type RecordInput } from '../api.ts';

export type PendingRecord = { key: string; input: RecordInput };

const pendingChanged = 'walican-pending-records-changed';
const rejectedCodes = new Map([
  ['validation_error', 400],
  ['conflict', 409],
  ['room_archived', 409],
  ['overflow', 422],
]);

function operationPrefix(scope: string) {
  return `walican-pending-record-v1:${scope}:`;
}

export function pendingRecords(scope: string): PendingRecord[] {
  try {
    const storage = window.localStorage;
    const prefix = operationPrefix(scope);
    const records: PendingRecord[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const storageKey = storage.key(index);
      if (!storageKey?.startsWith(prefix)) continue;
      const value = storage.getItem(storageKey);
      if (value === null) continue;
      try {
        const input = JSON.parse(value) as RecordInput | null;
        if (
          input &&
          Number.isSafeInteger(input.amount) &&
          (input.kind === 'settlement' ||
            ((input.kind === 'expense' || input.kind === 'refund') &&
              Array.isArray(input.allocation?.shares)))
        ) {
          records.push({ key: storageKey.slice(prefix.length), input });
        }
      } catch {
        // A damaged entry should not hide the other pending records.
      }
    }
    return records;
  } catch {
    return [];
  }
}

export function watchPendingRecords(scope: string, refresh: () => void) {
  const prefix = operationPrefix(scope);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(prefix)) refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(pendingChanged, refresh);
  refresh();
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(pendingChanged, refresh);
  };
}

export class UnconfirmedRecordError extends Error {
  constructor(cause: unknown) {
    super(errorMessage(cause), { cause });
  }
}

export function isRecordRejection(error: unknown) {
  return (
    error instanceof ApiError &&
    rejectedCodes.get(error.code ?? '') === error.status
  );
}

export async function submitRecord<T>(
  scope: string,
  { key, input }: PendingRecord,
  send: (input: RecordInput, key: string) => Promise<T>,
): Promise<T> {
  const storageKey = operationPrefix(scope) + key;
  let storage: Storage;
  try {
    storage = window.localStorage;
    storage.setItem(storageKey, JSON.stringify(input));
  } catch {
    throw new Error('ブラウザに再送情報を保存できませんでした。');
  }
  window.dispatchEvent(new Event(pendingChanged));

  try {
    const result = await send(input, key);
    storage.removeItem(storageKey);
    return result;
  } catch (error) {
    // A proxy error or an expired session cannot tell us whether the record exists.
    if (!isRecordRejection(error)) {
      throw new UnconfirmedRecordError(error);
    }
    storage.removeItem(storageKey);
    throw error;
  } finally {
    window.dispatchEvent(new Event(pendingChanged));
  }
}
