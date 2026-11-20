import type {
  Member,
  LegacyRoom,
  MoneyRecord,
  RecordInput,
  RoomSummary,
  RoomView,
  Session,
  TraqUser,
  VisitedRoom,
} from './api/types.ts';
export type * from './api/types.ts';

export const roomHistoryKey = ['room-history'] as const;

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type Options = {
  method?: 'POST' | 'PUT' | 'DELETE';
  token?: string;
  body?: unknown;
  operation?: string;
  signal?: AbortSignal;
};

async function request<T>(
  path: string,
  { method, token, body, operation, signal }: Options = {},
): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (operation) headers.set('Idempotency-Key', operation);
  const response = await fetch(`/api${path}`, {
    method,
    headers,
    cache: 'no-store',
    signal,
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message =
      typeof error?.message === 'string'
        ? error.message
        : 'サーバーとの通信に失敗しました';
    throw new ApiError(
      response.status,
      message,
      typeof error?.code === 'string' ? error.code : undefined,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

type RecordResult = { record: MoneyRecord; warnings: string[] };

export function roomApi(id: string, token?: string) {
  const path = `/rooms/${encodeURIComponent(id)}`;
  return {
    renew: (signal: AbortSignal) =>
      request<{ expires_at: string }>(`${path}/session/renew`, {
        method: 'POST',
        signal,
        token,
      }),
    summary: (signal: AbortSignal) =>
      request<RoomSummary>(`${path}/summary`, { token, signal }),
    view: (signal: AbortSignal) => request<RoomView>(path, { token, signal }),
    settings: (name: string, password?: string) =>
      request<RoomSummary>(`${path}/settings`, {
        method: 'PUT',
        token,
        body: { name, password },
      }),
    archive: (archived: boolean, confirmUnsettled: boolean) =>
      request<RoomSummary>(`${path}/archive`, {
        method: 'PUT',
        token,
        body: { archived, confirm_unsettled: confirmUnsettled },
      }),
    saveMember: (traqId: string, memberId?: string) =>
      request<Member>(
        `${path}/members${memberId ? `/${encodeURIComponent(memberId)}` : ''}`,
        { method: memberId ? 'PUT' : 'POST', token, body: { traq_id: traqId } },
      ),
    deleteMember: (memberId: string) =>
      request<void>(`${path}/members/${encodeURIComponent(memberId)}`, {
        method: 'DELETE',
        token,
      }),
    addRecord: (body: RecordInput, operation: string) =>
      request<RecordResult>(`${path}/records`, {
        method: 'POST',
        body,
        token,
        operation,
      }),
    updateRecord: (id: string, body: RecordInput) =>
      request<RecordResult>(`${path}/records/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body,
        token,
      }),
    deleteRecord: (id: string) =>
      request<void>(`${path}/records/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token,
      }),
  };
}

export const api = {
  session: (signal: AbortSignal) =>
    request<TraqUser | null>('/auth/session', { signal }),
  users: (signal: AbortSignal) =>
    request<TraqUser[]>('/traq/users', { signal }),
  history: (signal: AbortSignal) =>
    request<VisitedRoom[]>('/me/rooms', { signal }),
  importHistory: (userId: string, entries: LegacyRoom[]) =>
    request<{ room_ids: string[]; requires_password: number }>(
      '/me/rooms/import',
      { method: 'POST', body: { user_id: userId, entries } },
    ),
  create: (body: {
    id: string;
    name: string;
    password: string;
    members: string[];
  }) => request<Session>('/rooms', { method: 'POST', body }),
  join: (id: string, password: string) =>
    request<Session>(`/rooms/${encodeURIComponent(id)}/join`, {
      method: 'POST',
      body: { password },
    }),
};

export function errorMessage(error: unknown) {
  return error instanceof ApiError ||
    (error instanceof Error && !(error instanceof TypeError))
    ? error.message
    : '通信に失敗しました。接続を確認してもう一度お試しください。';
}
