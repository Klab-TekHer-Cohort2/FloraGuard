/**
 * FloraGuard API client.
 *
 * API responses are normalized to the shape used by the React interface.
 * The Vite proxy is used in development when VITE_API_BASE_URL is not set.
 */

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const OFFLINE_QUEUE_DB = 'floraguard-offline';
const OFFLINE_QUEUE_STORE = 'reports';
const AUTH_TOKEN_KEY = 'fg_access_token';

function getAccessToken() {
  return globalThis.sessionStorage?.getItem(AUTH_TOKEN_KEY) || null;
}

function saveAccessToken(token) {
  globalThis.sessionStorage?.setItem(AUTH_TOKEN_KEY, token);
}

function clearAccessToken() {
  globalThis.sessionStorage?.removeItem(AUTH_TOKEN_KEY);
}

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), 60000);
  let response;
  const token = getAccessToken();
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The FloraGuard backend took too long to respond. Please try again.');
    }
    throw new Error('Could not reach the FloraGuard backend. Check that it is running and try again.');
  } finally {
    globalThis.clearTimeout(timeout);
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      if (response.ok) {
        throw new Error('The FloraGuard backend returned an invalid response.');
      }
    }
  }
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      clearAccessToken();
      globalThis.dispatchEvent?.(new Event('floraguard:auth-expired'));
    }
    const detail = payload?.detail;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg).join(' ')
      : typeof detail === 'string'
        ? detail
        : `FloraGuard request failed (${response.status}).`;
    throw new Error(message);
  }
  if (payload === null && response.status !== 204) {
    throw new Error('The FloraGuard backend returned an empty response.');
  }
  return payload;
}

async function requestBlob(path) {
  const token = getAccessToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!response.ok) {
    if (response.status === 401) {
      clearAccessToken();
      globalThis.dispatchEvent?.(new Event('floraguard:auth-expired'));
    }
    let message = `FloraGuard request failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (typeof payload.detail === 'string') message = payload.detail;
    } catch {
      // Keep the HTTP error visible when the response is not JSON.
    }
    throw new Error(message);
  }
  return response.blob();
}

export async function getAIStatus() {
  const health = await requestJson('/health');
  if (health.ai_model === 'configured') return 'available';
  if (health.ai_model === 'unavailable') return 'unavailable';
  throw new Error('Backend health response did not include a valid AI model status');
}

export function hasAuthToken() {
  return Boolean(getAccessToken());
}

export async function login(username, password) {
  const result = await requestJson('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  saveAccessToken(result.access_token);
  return result.user;
}

export async function registerFarmer(username, password) {
  const result = await requestJson('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  saveAccessToken(result.access_token);
  return result.user;
}

export async function getCurrentUser() {
  if (!hasAuthToken()) return null;
  return requestJson('/auth/me');
}

export async function logout() {
  try {
    if (hasAuthToken()) {
      await requestJson('/auth/logout', { method: 'POST' });
    }
  } finally {
    clearAccessToken();
  }
}

export async function createReviewer(username, password) {
  return requestJson('/auth/reviewers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
}

export function getReviewers() {
  return requestJson('/auth/reviewers');
}

export function setReviewerActive(reviewerId, isActive) {
  return requestJson(`/auth/reviewers/${reviewerId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive }),
  });
}

function titleCase(value) {
  if (!value) return 'Unknown';
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function problemForInterface(report) {
  const problem = report.reported_problem || report.predicted_problem;
  if (!problem || problem === 'uncertain') return 'Unknown';
  return {
    healthy: 'Healthy',
    spider_mite: 'Spider mite',
    thrips: 'Thrips',
    powdery_mildew: 'Powdery mildew',
    downy_mildew: 'Downy mildew',
    grey_mould: 'Grey mould (Botrytis)',
    black_spot: 'Black spot',
  }[problem] || titleCase(problem);
}

function normalizeReport(report) {
  const problem = problemForInterface(report);
  const reviewStatus = report.review_status || report.status || 'unavailable';
  const imageUrl = report.image_url
    ? new URL(report.image_url, new URL(API_BASE_URL, globalThis.location.origin)).href
    : null;
  return {
    id: report.id,
    zone: report.area,
    problem,
    imageUrl,
    imageAvailable: Boolean(report.image_available),
    isSample: Boolean(report.is_sample),
    severity: titleCase(report.severity),
    confidence: report.ai_status !== 'available' || report.confidence == null
      ? null
      : Math.round(report.confidence * 100),
    advice: report.risk_reasons || [],
    riskLevel: titleCase(report.risk_level),
    riskReasons: report.risk_reasons || [],
    aiStatus: report.ai_status,
    date: report.timestamp,
    reportedProblem: report.reported_problem || null,
    status: String(reviewStatus).toLowerCase(),
    submitted: true,
    photo: null,
  };
}

function openOfflineQueue() {
  if (!('indexedDB' in globalThis)) {
    return Promise.reject(new Error('Offline storage is unavailable'));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OFFLINE_QUEUE_DB, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) {
        database.createObjectStore(OFFLINE_QUEUE_STORE, {
          keyPath: 'id',
          autoIncrement: true,
        });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function addQueuedReport(photo) {
  const database = await openOfflineQueue();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_QUEUE_STORE, 'readwrite');
    transaction.objectStore(OFFLINE_QUEUE_STORE).add({
      submissionKey: globalThis.crypto?.randomUUID?.()
        || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      photo,
      queuedAt: new Date().toISOString(),
    });
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

async function readQueuedReports() {
  const database = await openOfflineQueue();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_QUEUE_STORE, 'readonly');
    const request = transaction.objectStore(OFFLINE_QUEUE_STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => database.close();
  });
}

async function deleteQueuedReport(id) {
  const database = await openOfflineQueue();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_QUEUE_STORE, 'readwrite');
    transaction.objectStore(OFFLINE_QUEUE_STORE).delete(id);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

/**
 * Upload and analyse a rose photo.
 *
 * @param {Blob|File} photo - A compressed rose photo.
 * @returns {Promise<{ id, problem, severity, confidence, advice }>}
 */
export async function submitReport(_photo, submissionKey, timestamp) {
  console.log('[api] submitReport called');
  const form = new FormData();
  form.append('image', _photo, 'rose.jpg');
  const stableSubmissionKey = submissionKey
    || globalThis.crypto?.randomUUID?.()
    || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if (timestamp) form.append('timestamp', timestamp);
  const headers = { 'Idempotency-Key': stableSubmissionKey };
  const report = await requestJson('/reports', {
    method: 'POST',
    body: form,
    headers,
  });
  return normalizeReport(report);
}

/**
 * Fetch all persisted inspection reports.
 *
 * @returns {Promise<Array>}
 */
export async function getReports() {
  console.log('[api] getReports called');
  const reports = await requestJson('/reports?limit=500');
  return reports.map(normalizeReport);
}

export async function getMyReports() {
  const reports = await requestJson('/reports/mine?limit=500');
  return reports.map(normalizeReport);
}

export function getReportImage(reportId) {
  return requestBlob(`/reports/${reportId}/image`);
}

export function getChannelReports(query = '') {
  return requestJson(`/reports${query}`);
}

export function getIvrCalls() {
  return requestJson('/telephony/calls');
}

export async function reviewReport(reportId, reviewStatus) {
  const report = await requestJson(`/reports/${reportId}/review`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ review_status: reviewStatus }),
  });
  return normalizeReport(report);
}

/**
 * Fetch area risk aggregates for the community map.
 *
 * @returns {Promise<Array>}
 */
export async function getAreaRisk() {
  console.log('[api] getAreaRisk called');
  const data = await requestJson('/map/reports');
  return (data.areas || []).map((area) => ({
    id: `zone-${area.area}`,
    name: area.area,
    riskLevel: titleCase(area.risk_level),
    riskScore: area.risk_score,
    latitude: area.latitude,
    longitude: area.longitude,
    reportCount: area.report_count,
    totalReportCount: area.total_report_count,
    riskWindowDays: area.risk_window_days,
    mainProblems: area.problem ? [problemForInterface({ predicted_problem: area.problem })] : [],
    reportedConcern: area.problem ? problemForInterface({ predicted_problem: area.problem }) : null,
    lastUpdate: area.last_update,
    weather: area.weather_status === 'available' && area.temperature != null && area.humidity != null
      ? {
          temp: area.temperature,
          humidity: area.humidity,
          observedAt: area.weather_timestamp || null,
        }
      : null,
    weatherStatus: area.weather_status,
    isSample: Boolean(area.is_sample),
    containsSampleData: Boolean(area.contains_sample_data),
  }));
}

/**
 * Fetch community alerts.
 *
 * @returns {Promise<Array>}
 */
export async function getAlerts() {
  console.log('[api] getAlerts called');
  const alerts = await requestJson('/alerts?limit=200');
  return alerts.map((alert) => ({
    id: alert.id,
    riskLevel: titleCase(alert.risk_level),
    reportId: alert.report_id,
    title: alert.area,
    message: alert.reason,
    whatToDo: [],
    time: alert.created_at,
    read: alert.delivery_status === 'read',
    zone: alert.area,
  }));
}

export async function queueReportOffline(photo) {
  console.log('[api] queueReportOffline called');
  await addQueuedReport(photo);
}

export async function syncQueuedReports() {
  console.log('[api] syncQueuedReports called');
  const queued = await readQueuedReports();
  let synced = 0;
  for (const report of queued) {
    await submitReport(report.photo, report.submissionKey, report.queuedAt);
    await deleteQueuedReport(report.id);
    synced += 1;
  }
  return synced;
}
