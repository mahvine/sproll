import type {
  DraftRequest,
  ErrorResponse,
  InitResponse,
  LeaderboardResponse,
  ShareRequest,
  ShareResponse,
  SubmitRequest,
  SubmitResponse,
} from '../../shared/api';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

const isError = (x: unknown): x is ErrorResponse =>
  typeof x === 'object' && x !== null && 'type' in x && x.type === 'error';

const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok || isError(data)) {
    throw new ApiError(
      isError(data) ? data.code : `HTTP_${res.status}`,
      isError(data) ? data.message : res.statusText
    );
  }
  return data as T;
};

export const api = {
  init: () => call<InitResponse>('/api/init'),
  draft: (body: DraftRequest) =>
    call<{ saved: boolean }>('/api/draft', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  submit: (body: SubmitRequest) =>
    call<SubmitResponse>('/api/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  leaderboard: (dailyId: string) =>
    call<LeaderboardResponse>(
      `/api/leaderboard?dailyId=${encodeURIComponent(dailyId)}`
    ),
  seenGround: (kinds: string[]) =>
    call<{ ok: boolean }>('/api/seen-ground', {
      method: 'POST',
      body: JSON.stringify({ kinds }),
    }),
  onboarded: () =>
    call<{ ok: boolean }>('/api/onboarded', { method: 'POST', body: '{}' }),
  subscribe: () =>
    call<{ ok: boolean; subreddit: string }>('/api/subscribe', {
      method: 'POST',
      body: '{}',
    }),
  share: (body: ShareRequest) =>
    call<ShareResponse>('/api/share', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
