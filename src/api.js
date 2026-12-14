/**
 * FloraGuard API client.
 *
 * API responses are normalized to the shape used by the React interface.
 * The Vite proxy is used in development when VITE_API_BASE_URL is not set.
 */

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const OFFLINE_QUEUE_DB = 'floraguard-offline';
const OFFLINE_QUEUE_VERSION = 2;
const OFFLINE_QUEUE_STORE = 'reports';
const OFFLINE_CHECKIN_STORE = 'caseCheckins';
const RECOVERY_STORAGE_KEY = 'fg_recovery_cases';

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), 60000);
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...options.headers },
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

export async function getAIStatus() {
  const health = await requestJson('/health');
  if (health.ai_model === 'configured') return 'available';
  if (health.ai_model === 'unavailable') return 'unavailable';
  throw new Error('Backend health response did not include a valid AI model status');
}

export async function getBackendHealth() {
  const health = await requestJson('/health');
  return {
    aiStatus: health.ai_model === 'configured' ? 'available' : 'unavailable',
    areas: Array.isArray(health.areas) && health.areas.length ? health.areas : ['Gishari Flower Park'],
  };
}

function titleCase(value) {
  if (!value) return 'Unknown';
  return value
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
    ? (() => { try { return new URL(report.image_url, globalThis.location?.origin ?? 'http://localhost:8000').href; } catch { return report.image_url; } })()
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
    const request = indexedDB.open(OFFLINE_QUEUE_DB, OFFLINE_QUEUE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) {
        database.createObjectStore(OFFLINE_QUEUE_STORE, {
          keyPath: 'id',
          autoIncrement: true,
        });
      }
      if (!database.objectStoreNames.contains(OFFLINE_CHECKIN_STORE)) {
        database.createObjectStore(OFFLINE_CHECKIN_STORE, {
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
export async function submitReport(_photo) {
  const form = new FormData();
  form.append('image', _photo, 'rose.jpg');
  const report = await requestJson('/reports', { method: 'POST', body: form });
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
    await submitReport(report.photo);
    await deleteQueuedReport(report.id);
    synced += 1;
  }
  return synced;
}

// --- Recovery Tracker storage & API helpers ---

function resolveBackendUrl(path) {
  if (!path) return null;
  return new URL(path, new URL(API_BASE_URL, globalThis.location.origin)).href;
}

export function getStoredRecoveryCases() {
  try {
    const raw = globalThis.localStorage?.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredRecoveryCase(entry) {
  try {
    const existing = getStoredRecoveryCases().filter((item) => item.caseCode !== entry.caseCode);
    const updated = [entry, ...existing];
    globalThis.localStorage?.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export function removeStoredRecoveryCase(caseCode) {
  try {
    const updated = getStoredRecoveryCases().filter((item) => item.caseCode !== caseCode);
    globalThis.localStorage?.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export function getStoredCaseSecret(caseCode) {
  const match = getStoredRecoveryCases().find((item) => item.caseCode === caseCode);
  return match?.secret || null;
}

function normalizeCase(payload) {
  return {
    id: payload.id,
    caseCode: payload.case_code,
    secret: payload.secret || null,
    problem: payload.problem,
    problemLabel: problemForInterface({ predicted_problem: payload.problem }),
    area: payload.area,
    startedAt: payload.started_at,
    status: payload.status,
    recoveredAt: payload.recovered_at || null,
    isSample: Boolean(payload.is_sample),
    baselineDamageFraction: payload.baseline_damage_fraction,
    currentDamageFraction: payload.current_damage_fraction,
    measurable: Boolean(payload.measurable),
    healingPercent: payload.healing_percent,
    healingMessage: payload.healing_message,
    damageChangeFraction: payload.damage_change_fraction,
    reliability: payload.reliability,
    reliabilityReasons: payload.reliability_reasons || [],
    notice: payload.notice,
    nextCheckDue: payload.next_check_due,
    recoveryThreshold: payload.recovery_threshold,
    advice: payload.advice,
    reportCreated: payload.report_created ?? null,
    problemChangeDetected: payload.problem_change_detected ?? null,
    checkins: (payload.checkins || []).map((item) => ({
      id: item.id,
      imageUrl: resolveBackendUrl(item.image_url),
      takenAt: item.taken_at,
      aiStatus: item.ai_status,
      predictedProblem: item.predicted_problem,
      predictedProblemLabel: item.predicted_problem
        ? problemForInterface({ predicted_problem: item.predicted_problem })
        : 'Unknown',
      confidence:
        item.ai_status !== 'available' || item.confidence == null
          ? null
          : Math.round(item.confidence * 100),
      damageFraction: item.damage_fraction,
      severity: titleCase(item.severity),
      newSpots: Boolean(item.new_spots),
      infectedPartsRemoved: Boolean(item.infected_parts_removed),
      actionsTaken: item.actions_taken || [],
      note: item.note || '',
    })),
  };
}

export async function createRecoveryCase({
  photo,
  problem,
  area,
  newSpots = true,
  infectedPartsRemoved = false,
  actionsTaken = [],
  note = '',
}) {
  const form = new FormData();
  form.append('image', photo, 'rose.jpg');
  if (problem) form.append('problem', problem);
  if (area) form.append('area', area);
  form.append('new_spots', String(Boolean(newSpots)));
  form.append('infected_parts_removed', String(Boolean(infectedPartsRemoved)));
  form.append('actions_taken', JSON.stringify(actionsTaken));
  if (note) form.append('note', note);

  const payload = await requestJson('/cases', {
    method: 'POST',
    body: form,
  });
  const normalized = normalizeCase(payload);
  saveStoredRecoveryCase({
    caseCode: normalized.caseCode,
    secret: normalized.secret,
    problem: normalized.problem,
    area: normalized.area,
    startedAt: normalized.startedAt,
  });
  return normalized;
}

export async function getRecoveryCase(caseCode) {
  const payload = await requestJson(`/cases/${encodeURIComponent(caseCode)}`);
  return normalizeCase(payload);
}

export async function addCaseCheckin(
  caseCode,
  {
    photo,
    newSpots = false,
    infectedPartsRemoved = false,
    actionsTaken = [],
    note = '',
    takenAt = null,
    secret = null,
  },
) {
  const form = new FormData();
  form.append('image', photo, 'rose-checkin.jpg');
  form.append('new_spots', String(Boolean(newSpots)));
  form.append('infected_parts_removed', String(Boolean(infectedPartsRemoved)));
  form.append('actions_taken', JSON.stringify(actionsTaken));
  if (note) form.append('note', note);
  if (takenAt) form.append('taken_at', takenAt);

  const resolvedSecret = secret || getStoredCaseSecret(caseCode);
  const headers = resolvedSecret ? { 'X-Case-Secret': resolvedSecret } : {};
  const payload = await requestJson(`/cases/${encodeURIComponent(caseCode)}/checkins`, {
    method: 'POST',
    body: form,
    headers,
  });
  return normalizeCase(payload);
}

export async function deleteRecoveryCase(caseCode, secret = null) {
  const resolvedSecret = secret || getStoredCaseSecret(caseCode);
  const headers = resolvedSecret ? { 'X-Case-Secret': resolvedSecret } : {};
  const result = await requestJson(`/cases/${encodeURIComponent(caseCode)}`, {
    method: 'DELETE',
    headers,
  });
  removeStoredRecoveryCase(caseCode);
  return result;
}

export async function getRecoverySummary() {
  return requestJson('/admin/recovery-summary');
}

export async function queueCaseCheckinOffline(caseCode, payload) {
  const database = await openOfflineQueue();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_CHECKIN_STORE, 'readwrite');
    transaction.objectStore(OFFLINE_CHECKIN_STORE).add({
      caseCode,
      photo: payload.photo,
      newSpots: Boolean(payload.newSpots),
      infectedPartsRemoved: Boolean(payload.infectedPartsRemoved),
      actionsTaken: payload.actionsTaken || [],
      note: payload.note || '',
      takenAt: payload.takenAt || new Date().toISOString(),
      secret: payload.secret || getStoredCaseSecret(caseCode) || null,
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

export async function getQueuedCaseCheckins(caseCode = null) {
  try {
    const database = await openOfflineQueue();
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(OFFLINE_CHECKIN_STORE, 'readonly');
      const request = transaction.objectStore(OFFLINE_CHECKIN_STORE).getAll();
      request.onsuccess = () => {
        const items = request.result || [];
        resolve(caseCode ? items.filter((item) => item.caseCode === caseCode) : items);
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => database.close();
    });
  } catch {
    return [];
  }
}

async function deleteQueuedCaseCheckin(id) {
  const database = await openOfflineQueue();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(OFFLINE_CHECKIN_STORE, 'readwrite');
    transaction.objectStore(OFFLINE_CHECKIN_STORE).delete(id);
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

export async function syncQueuedCaseCheckins() {
  const queued = await getQueuedCaseCheckins();
  let synced = 0;
  for (const item of queued) {
    await addCaseCheckin(item.caseCode, {
      photo: item.photo,
      newSpots: item.newSpots,
      infectedPartsRemoved: item.infectedPartsRemoved,
      actionsTaken: item.actionsTaken,
      note: item.note,
      takenAt: item.takenAt,
      secret: item.secret,
    });
    await deleteQueuedCaseCheckin(item.id);
    synced += 1;
  }
  return synced;
}
