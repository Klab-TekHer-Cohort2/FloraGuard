import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  getMyReports,
  getReportImage,
  getReviewers,
  registerFarmer,
  reviewReport,
  setReviewerActive,
  submitReport,
} from './api.js';

const originalFetch = globalThis.fetch;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

function installSessionToken() {
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => key === 'fg_access_token' ? 'test-session-token' : null,
      setItem: () => {},
      removeItem: () => {},
    },
  });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalStorage) {
    Object.defineProperty(globalThis, 'sessionStorage', originalStorage);
  } else {
    delete globalThis.sessionStorage;
  }
});

for (const reviewStatus of ['confirmed', 'dismissed']) {
  test(`reviewReport sends an authenticated ${reviewStatus} update`, async () => {
    installSessionToken();
    let request;
    const report = {
      id: 42,
      area: 'Test area',
      image_url: null,
      image_available: false,
      is_sample: false,
      severity: 'medium',
      confidence: null,
      ai_status: 'not_applicable',
      timestamp: '2026-01-01T00:00:00+00:00',
      risk_level: 'LOW',
      risk_reasons: [],
      reported_problem: reviewStatus === 'confirmed' ? 'spider_mite' : null,
      predicted_problem: null,
      review_status: reviewStatus,
      reviewed_at: '2026-01-01T00:01:00+00:00',
    };
    globalThis.fetch = async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(report),
      };
    };

    const result = await reviewReport(42, reviewStatus);

    assert.equal(request.url, '/api/reports/42/review');
    assert.equal(request.options.method, 'PATCH');
    assert.equal(request.options.headers.Authorization, 'Bearer test-session-token');
    assert.equal(request.options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(request.options.body), { review_status: reviewStatus });
    assert.equal(result.id, 42);
    assert.equal(result.status, reviewStatus);
    assert.equal(result.problem, reviewStatus === 'confirmed' ? 'Spider mite' : 'Unknown');
  });
}

test('getReportImage requests protected image bytes with the reviewer token', async () => {
  installSessionToken();
  const image = new Blob(['private image']);
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, blob: async () => image };
  };

  const result = await getReportImage(17);

  assert.equal(request.url, '/api/reports/17/image');
  assert.equal(request.options.headers.Authorization, 'Bearer test-session-token');
  assert.equal(result, image);
});

test('reviewer account management uses authenticated admin endpoints', async () => {
  installSessionToken();
  const responses = [
    [{ id: 8, username: 'reviewer', role: 'reviewer', is_active: true }],
    { id: 8, username: 'reviewer', role: 'reviewer', is_active: false },
  ];
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(responses.shift()),
    };
  };

  const reviewers = await getReviewers();
  const updated = await setReviewerActive(8, false);

  assert.equal(reviewers[0].username, 'reviewer');
  assert.equal(updated.is_active, false);
  assert.equal(requests[0].url, '/api/auth/reviewers');
  assert.equal(requests[0].options.headers.Authorization, 'Bearer test-session-token');
  assert.equal(requests[1].url, '/api/auth/reviewers/8');
  assert.equal(requests[1].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requests[1].options.body), { is_active: false });
});

test('farmer registration and history use backend farmer endpoints', async () => {
  installSessionToken();
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    if (url === '/api/auth/register') {
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({
          access_token: 'farmer-token',
          user: { id: 9, username: 'farmer', role: 'farmer', is_active: true },
        }),
      };
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify([{
        id: 42,
        area: 'Test area',
        image_url: null,
        image_available: false,
        is_sample: false,
        severity: 'medium',
        confidence: null,
        ai_status: 'not_applicable',
        timestamp: '2026-01-01T00:00:00+00:00',
        risk_level: 'LOW',
        risk_reasons: [],
        reported_problem: null,
        predicted_problem: null,
        review_status: 'pending',
      }]),
    };
  };

  const user = await registerFarmer('farmer', 'FarmerPassword123!');
  const reports = await getMyReports();

  assert.equal(user.role, 'farmer');
  assert.equal(requests[0].url, '/api/auth/register');
  assert.equal(requests[1].url, '/api/reports/mine?limit=500');
  assert.equal(reports[0].status, 'pending');
});

test('report submission sends a stable idempotency key', async () => {
  installSessionToken();
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      status: 201,
      text: async () => JSON.stringify({
        id: 55,
        area: 'Test area',
        image_url: null,
        image_available: true,
        is_sample: false,
        severity: 'unknown',
        confidence: null,
        ai_status: 'unavailable',
        timestamp: '2026-01-01T00:00:00+00:00',
        risk_level: 'LOW',
        risk_reasons: [],
        reported_problem: null,
        predicted_problem: null,
        review_status: 'pending',
      }),
    };
  };

  await submitReport(new Blob(['photo'], { type: 'image/jpeg' }), 'offline-stable-key-123');

  assert.equal(request.url, '/api/reports');
  assert.equal(request.options.headers['Idempotency-Key'], 'offline-stable-key-123');
});
