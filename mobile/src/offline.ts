import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { File, Paths } from 'expo-file-system';
import {
  createSubmissionKey,
  getCachedFarmerId,
  submitPhotoReport,
  type PhotoAsset,
} from './api';

const DRAFTS_KEY = 'floraguard.offline-report-drafts';
const MAX_RETRY_DELAY_MS = 30 * 60 * 1000;

export type OfflineDraft = {
  id: string;
  submissionKey: string;
  ownerUserId: number | null;
  uri: string;
  fileName: string | null;
  mimeType: string | null;
  createdAt: string;
  submissionTimestamp: string;
  attempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
  retryable: boolean;
};

export type SyncResult = {
  synced: number;
  failed: number;
};

let syncInFlight: Promise<SyncResult> | null = null;

export async function getOfflineDrafts(): Promise<OfflineDraft[]> {
  const stored = await AsyncStorage.getItem(DRAFTS_KEY);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) throw new Error('Offline report drafts have an invalid format.');

  let changed = false;
  const drafts = await Promise.all(parsed.map(async (value): Promise<OfflineDraft> => {
    if (!value || typeof value !== 'object') {
      throw new Error('An offline report draft has invalid metadata.');
    }
    const storedDraft = value as Record<string, unknown>;
    if (
      typeof storedDraft.id !== 'string'
      || typeof storedDraft.uri !== 'string'
      || typeof storedDraft.createdAt !== 'string'
    ) {
      throw new Error('An offline report draft has invalid metadata.');
    }
    if (typeof storedDraft.submissionKey !== 'string') changed = true;
    return {
      id: storedDraft.id,
      submissionKey: typeof storedDraft.submissionKey === 'string'
        ? storedDraft.submissionKey
        : await createSubmissionKey(),
      ownerUserId: typeof storedDraft.ownerUserId === 'number' ? storedDraft.ownerUserId : null,
      uri: storedDraft.uri,
      fileName: typeof storedDraft.fileName === 'string' ? storedDraft.fileName : null,
      mimeType: typeof storedDraft.mimeType === 'string' ? storedDraft.mimeType : null,
      createdAt: storedDraft.createdAt,
      submissionTimestamp: typeof storedDraft.submissionTimestamp === 'string'
        ? storedDraft.submissionTimestamp
        : storedDraft.createdAt,
      attempts: Number.isInteger(storedDraft.attempts) && Number(storedDraft.attempts) >= 0
        ? Number(storedDraft.attempts)
        : 0,
      nextAttemptAt: typeof storedDraft.nextAttemptAt === 'string' ? storedDraft.nextAttemptAt : null,
      lastError: typeof storedDraft.lastError === 'string' ? storedDraft.lastError : null,
      retryable: storedDraft.retryable !== false,
    };
  }));
  if (changed) await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  return drafts;
}

export async function saveOfflineDraft(
  asset: PhotoAsset,
  submissionKey: string,
  ownerUserId: number | null,
  submissionTimestamp: string,
) {
  const drafts = await getOfflineDrafts();
  const id = await createSubmissionKey();
  const extension = asset.mimeType === 'image/png'
    ? 'png'
    : asset.mimeType === 'image/webp'
      ? 'webp'
      : 'jpg';
  const durableFile = new File(Paths.document, `report-draft-${id}.${extension}`);
  const draft: OfflineDraft = {
    id,
    submissionKey,
    ownerUserId,
    uri: durableFile.uri,
    fileName: asset.fileName ?? `rose-${id}.${extension}`,
    mimeType: asset.mimeType ?? null,
    createdAt: new Date().toISOString(),
    submissionTimestamp,
    attempts: 0,
    nextAttemptAt: null,
    lastError: null,
    retryable: true,
  };
  try {
    await new File(asset.uri).copy(durableFile);
    await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify([draft, ...drafts]));
  } catch (error) {
    if (durableFile.exists) durableFile.delete();
    throw error;
  }
  return draft;
}

export async function deleteOfflineDraft(id: string) {
  const drafts = await getOfflineDrafts();
  const draft = drafts.find((item) => item.id === id);
  const remaining = drafts.filter((item) => item.id !== id);
  await AsyncStorage.setItem(DRAFTS_KEY, JSON.stringify(remaining));
  if (draft) {
    const file = new File(draft.uri);
    if (file.exists) file.delete();
  }
}

async function recordFailure(draft: OfflineDraft, error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  const retryable = (
    status === undefined
    || status === 408
    || status === 429
    || status >= 500
  );
  const attempts = draft.attempts + 1;
  const delay = Math.min(
    MAX_RETRY_DELAY_MS,
    15_000 * (2 ** Math.min(attempts - 1, 7)),
  );
  const updated: OfflineDraft = {
    ...draft,
    attempts,
    retryable,
    nextAttemptAt: retryable ? new Date(Date.now() + delay).toISOString() : null,
    lastError: error instanceof Error ? error.message.slice(0, 300) : 'Report synchronization failed.',
  };
  const drafts = await getOfflineDrafts();
  await AsyncStorage.setItem(
    DRAFTS_KEY,
    JSON.stringify(drafts.map((item) => item.id === draft.id ? updated : item)),
  );
}

export function syncOfflineDrafts(options: { force?: boolean; onlyId?: string } = {}) {
  if (syncInFlight) return syncInFlight;
  syncInFlight = syncPendingDrafts(options).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function syncPendingDrafts(
  { force = false, onlyId }: { force?: boolean; onlyId?: string },
): Promise<SyncResult> {
  const connection = await NetInfo.fetch();
  if (connection.isConnected === false || connection.isInternetReachable === false) {
    return { synced: 0, failed: 0 };
  }

  const drafts = await getOfflineDrafts();
  const currentFarmerId = await getCachedFarmerId();
  let synced = 0;
  let failed = 0;
  for (const draft of drafts) {
    if (onlyId && draft.id !== onlyId) continue;
    if (draft.ownerUserId !== null && draft.ownerUserId !== currentFarmerId) continue;
    if (!force && !draft.retryable) continue;
    if (!force && draft.nextAttemptAt && Date.parse(draft.nextAttemptAt) > Date.now()) continue;
    try {
      await submitPhotoReport(
        { uri: draft.uri, fileName: draft.fileName, mimeType: draft.mimeType },
        draft.submissionKey,
        {
          anonymous: draft.ownerUserId === null,
          timestamp: draft.submissionTimestamp,
        },
      );
      await deleteOfflineDraft(draft.id);
      synced += 1;
    } catch (error) {
      await recordFailure(draft, error);
      failed += 1;
    }
  }
  return { synced, failed };
}
