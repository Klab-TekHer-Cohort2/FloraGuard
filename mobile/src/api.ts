import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

export type Health = {
  status: string;
  ai_model: string;
  database?: string;
  weather_provider?: string;
  risk_engine?: string;
};

export type Report = {
  id: number;
  input_channel: 'SMARTPHONE' | 'USSD' | 'IVR';
  image_url: string | null;
  image_available: boolean;
  ai_status: string;
  predicted_problem: string | null;
  reported_problem: string | null;
  problem: string | null;
  severity: string;
  confidence: number | null;
  area: string;
  timestamp: string;
  weather_status: string;
  temperature: number | null;
  humidity: number | null;
  weather_timestamp: string | null;
  risk_level: string;
  risk_score: number;
  risk_reasons: string[];
  alert_generated: boolean;
  is_sample: boolean;
  review_status: 'pending' | 'confirmed' | 'dismissed';
  reviewed_at: string | null;
  reviewed_by: string | null;
};

export type User = {
  id: number;
  username: string;
  role: 'admin' | 'reviewer' | 'farmer';
  created_at: string;
  is_active: boolean;
};

export type Alert = {
  id: number;
  report_id: number;
  problem: string;
  risk_level: string;
  area: string;
  reason: string;
  guidance: string;
  created_at: string;
  delivery_channels: string[];
  delivery_status: string;
};

export type MonitoringArea = {
  area: string;
  latitude: number | null;
  longitude: number | null;
  risk_level: string;
  risk_score: number;
  problem: string | null;
  report_count: number;
  total_report_count: number;
  risk_window_days: number;
  last_update: string | null;
  weather_status: string;
  temperature: number | null;
  humidity: number | null;
  weather_timestamp: string | null;
  is_sample: boolean;
  contains_sample_data: boolean;
};

export type PhotoAsset = {
  uri: string;
  fileName: string | null;
  mimeType: string | null;
};

type ApiErrorPayload = { detail?: string | { msg?: string }[] };

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function isNetworkFailure(error: unknown) {
  return error instanceof Error && (
    error.message.startsWith('Could not reach FloraGuard.')
    || error.message.includes('took too long to respond')
  );
}

function configuredBaseUrl() {
  const fromEnvironment = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (fromEnvironment) {
    const root = fromEnvironment.replace(/\/+$/, '');
    return root.endsWith('/api') ? root : `${root}/api`;
  }
  const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
  return `http://${host}:8000/api`;
}

export const API_BASE_URL = configuredBaseUrl();
const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

type RequestOptions = Omit<RequestInit, 'headers'> & {
  headers?: Record<string, string>;
  anonymous?: boolean;
};

async function request<T>(path: string, init?: RequestOptions): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  let response: Response;
  const { anonymous = false, ...requestInit } = init ?? {};
  const token = anonymous ? null : await SecureStore.getItemAsync('floraguard.access-token');
  try {
    response = await expoFetch(`${API_BASE_URL}${path}`, {
      ...requestInit,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...requestInit.headers,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The FloraGuard backend took too long to respond.');
    }
    throw new Error('Could not reach FloraGuard. Check the backend URL and network connection.');
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    if (response.ok) throw new Error('The FloraGuard backend returned an invalid response.');
  }
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      await SecureStore.deleteItemAsync('floraguard.access-token');
      await SecureStore.deleteItemAsync('floraguard.user');
    }
    const detail = (payload as ApiErrorPayload | null)?.detail;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg).filter(Boolean).join(' ')
      : typeof detail === 'string'
        ? detail
        : `FloraGuard request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  if (payload === null) throw new Error('The FloraGuard backend returned an empty response.');
  return payload as T;
}

export function getHealth() {
  return request<Health>('/health');
}

export function getReports() {
  return request<Report[]>('/reports?limit=200');
}

export function getMyReports() {
  return request<Report[]>('/reports/mine?limit=200');
}

export async function getReportsForCurrentUser() {
  const user = await getCurrentUser();
  if (!user) return [];
  return user.role === 'farmer' ? getMyReports() : getReports();
}

export async function getCachedFarmerId() {
  if (!await SecureStore.getItemAsync('floraguard.access-token')) return null;
  const stored = await SecureStore.getItemAsync('floraguard.user');
  if (!stored) return null;
  try {
    const user = JSON.parse(stored) as User;
    return user.role === 'farmer' ? user.id : null;
  } catch {
    await SecureStore.deleteItemAsync('floraguard.user');
    return null;
  }
}

export async function getAuthenticatedImageHeaders() {
  const token = await SecureStore.getItemAsync('floraguard.access-token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function getCurrentUser() {
  if (!await SecureStore.getItemAsync('floraguard.access-token')) return null;
  try {
    return await request<User>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function login(username: string, password: string) {
  const result = await request<{
    access_token: string;
    user: User;
  }>('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  await SecureStore.setItemAsync('floraguard.access-token', result.access_token);
  await SecureStore.setItemAsync('floraguard.user', JSON.stringify(result.user));
  return result.user;
}

export async function registerFarmer(username: string, password: string) {
  const result = await request<{
    access_token: string;
    user: User;
  }>('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  await SecureStore.setItemAsync('floraguard.access-token', result.access_token);
  await SecureStore.setItemAsync('floraguard.user', JSON.stringify(result.user));
  return result.user;
}

export async function logout() {
  try {
    if (await SecureStore.getItemAsync('floraguard.access-token')) {
      await request<void>('/auth/logout', { method: 'POST' });
    }
  } finally {
    await SecureStore.deleteItemAsync('floraguard.access-token');
    await SecureStore.deleteItemAsync('floraguard.user');
  }
}

export function reviewReport(reportId: number, reviewStatus: 'confirmed' | 'dismissed') {
  return request<Report>(`/reports/${reportId}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ review_status: reviewStatus }),
  });
}

export function getAlerts() {
  return request<Alert[]>('/alerts?limit=100');
}

export function getMonitoringAreas() {
  return request<{ areas: MonitoringArea[]; sample_data: boolean; contains_sample_data: boolean }>(
    '/map/reports',
  );
}

export function imageUrl(path: string | null) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function createSubmissionKey() {
  return Crypto.randomUUID();
}

export async function submitPhotoReport(
  asset: PhotoAsset,
  submissionKey?: string,
  options: { anonymous?: boolean; timestamp?: string } = {},
) {
  const form = new FormData();
  const file = new File(asset.uri);
  form.append('image', file);
  form.append('timestamp', options.timestamp ?? new Date().toISOString());
  return request<Report>('/reports', {
    method: 'POST',
    body: form,
    anonymous: options.anonymous,
    headers: { 'Idempotency-Key': submissionKey ?? await createSubmissionKey() },
  });
}

export type IvrResponse = {
  action: 'continue' | 'end';
  message: string;
  state?: string;
  report?: Report;
};

export function sendIvrEvent(sessionId: string, digit?: string) {
  return request<IvrResponse>('/ivr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, ...(digit ? { digit } : {}) }),
  });
}

export function endIvrSession(sessionId: string) {
  return request<{ action: string; message: string }>('/ivr/hangup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  });
}
