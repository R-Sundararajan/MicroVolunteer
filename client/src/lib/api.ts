import type { Action, Activity, Filters, Impact, Profile, RequestCard, RequestDetail } from '@microvolunteer/shared';

export interface ReviewItem {
  id: string; requestId: string; title: string; description: string; reason: string;
  details: string | null; createdAt: string; hiddenAt: string | null;
}

export interface DataSource {
  me(): Promise<{ profile: Profile | null }>;
  list(filters: Filters): Promise<{ items: RequestCard[]; hasMore: boolean }>;
  detail(id: string): Promise<RequestDetail>;
  create(data: FormData): Promise<{ id: string }>;
  act(id: string, action: Action, file?: File): Promise<void>;
  activity(): Promise<{ items: Activity[] }>;
  impact(): Promise<Impact>;
  report(id: string, input: { reason: string; details: string }): Promise<void>;
}

export async function api<T>(path: string, input?: Record<string, unknown> | FormData, method = input ? 'POST' : 'GET'): Promise<T> {
  const isForm = input instanceof FormData;
  let response: Response;
  try {
    response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: input && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? input : input ? JSON.stringify(input) : undefined,
    });
  } catch {
    throw new Error('Could not reach MicroVolunteer. Check your connection and try again.');
  }
  if (!response.ok) {
    const issue = await response.json().catch(() => null);
    throw new Error(issue?.error ?? 'Something went wrong. Please try again.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export const campus: DataSource = {
  me: () => api('/auth/me'),
  list(filters) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    return api('/requests?' + params);
  },
  detail: (id) => api('/requests/' + id),
  create: (data) => api('/requests', data),
  act(id, action, file) {
    const data = new FormData();
    if (file) data.set('image', file);
    return api('/requests/' + id + '/' + action, action === 'submit' ? data : {});
  },
  activity: () => api('/activities'),
  impact: () => api('/impact'),
  report: (id, input) => api('/requests/' + id + '/report', input),
};

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';
