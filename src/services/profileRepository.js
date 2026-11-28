import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { createEmptyProfileResponses } from '../domain/profile';
import { db } from '../firebase/config';
import {
  USER_STORAGE_KEYS,
  getCurrentUserId,
  readUserJsonById,
  writeUserJsonById,
} from './userStorage';

const PROFILE_SYNC_SCHEMA_VERSION = 1;
export const PROFILE_SYNC_DISABLED_REMOTELY = 'profile-sync-disabled-remotely';
const DEFAULT_PROFILE_SYNC_STATE = {
  enabled: false,
  lastSyncedAt: 0,
  localUpdatedAt: 0,
};

const normalizeTimestamp = value => {
  const timestamp = Number(value || 0);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
};

export const normalizeProfileResponses = responses => {
  const emptyResponses = createEmptyProfileResponses();

  if (!responses || typeof responses !== 'object' || Array.isArray(responses)) {
    return emptyResponses;
  }

  return Object.keys(emptyResponses).reduce((normalized, key) => ({
    ...normalized,
    [key]: typeof responses[key] === 'string' ? responses[key] : '',
  }), emptyResponses);
};

const getProfileBackupRef = userId =>
  doc(db, 'users', userId, 'private', 'profile');

export const loadProfileResponses = async (userId = getCurrentUserId()) => {
  const storedResponses = await readUserJsonById(
    userId,
    USER_STORAGE_KEYS.profileResponses,
    null
  );

  return normalizeProfileResponses(storedResponses);
};

export const saveProfileResponses = async (
  responses,
  userId = getCurrentUserId()
) => writeUserJsonById(
  userId,
  USER_STORAGE_KEYS.profileResponses,
  normalizeProfileResponses(responses)
);

export const loadProfileSyncState = async (userId = getCurrentUserId()) => {
  const storedState = await readUserJsonById(
    userId,
    USER_STORAGE_KEYS.profileSyncState,
    DEFAULT_PROFILE_SYNC_STATE
  );

  return {
    enabled: storedState?.enabled === true,
    lastSyncedAt: normalizeTimestamp(storedState?.lastSyncedAt),
    localUpdatedAt: normalizeTimestamp(storedState?.localUpdatedAt),
  };
};

export const saveProfileSyncState = async (
  state,
  userId = getCurrentUserId()
) => writeUserJsonById(
  userId,
  USER_STORAGE_KEYS.profileSyncState,
  {
    enabled: state?.enabled === true,
    lastSyncedAt: normalizeTimestamp(state?.lastSyncedAt),
    localUpdatedAt: normalizeTimestamp(state?.localUpdatedAt),
  }
);

export const loadRemoteProfileBackup = async userId => {
  if (!userId) return null;

  const snapshot = await getDoc(getProfileBackupRef(userId));
  if (!snapshot.exists()) return null;

  const data = snapshot.data();
  if (data?.syncEnabled === false) {
    return {
      clientUpdatedAt: normalizeTimestamp(data.clientUpdatedAt),
      responses: createEmptyProfileResponses(),
      syncEnabled: false,
    };
  }

  if (data?.syncEnabled !== true) return null;

  return {
    clientUpdatedAt: normalizeTimestamp(data.clientUpdatedAt),
    responses: normalizeProfileResponses(data.responses),
    syncEnabled: true,
  };
};

export const saveRemoteProfileBackup = async (
  userId,
  responses,
  clientUpdatedAt,
  { allowEnable = false } = {}
) => {
  if (!userId) return false;

  const profileBackupRef = getProfileBackupRef(userId);
  await runTransaction(db, async transaction => {
    const currentBackup = await transaction.get(profileBackupRef);

    if (
      currentBackup.exists() &&
      currentBackup.data()?.syncEnabled === false &&
      !allowEnable
    ) {
      const error = new Error('La copia se desactivó desde otro dispositivo.');
      error.code = PROFILE_SYNC_DISABLED_REMOTELY;
      throw error;
    }

    transaction.set(profileBackupRef, {
      clientUpdatedAt: normalizeTimestamp(clientUpdatedAt) || Date.now(),
      responses: normalizeProfileResponses(responses),
      schemaVersion: PROFILE_SYNC_SCHEMA_VERSION,
      syncEnabled: true,
      updatedAt: serverTimestamp(),
    });
  });

  return true;
};

export const disableRemoteProfileBackup = async userId => {
  if (!userId) return false;

  await setDoc(getProfileBackupRef(userId), {
    clientUpdatedAt: Date.now(),
    schemaVersion: PROFILE_SYNC_SCHEMA_VERSION,
    syncEnabled: false,
    updatedAt: serverTimestamp(),
  });
  return true;
};
