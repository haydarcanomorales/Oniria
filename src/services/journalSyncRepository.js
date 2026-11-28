import { DeviceEventEmitter } from 'react-native';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  buildDreamConversation,
  formatDateKey,
  getDreamId,
  getDreamInterpretation,
  getDreamSummary,
  getDreamTimestamp,
  normalizeDreamEmotions,
  sortDreamsByNewest,
} from '../domain/dreams';
import { db } from '../firebase/config';
import {
  USER_STORAGE_KEYS,
  getCurrentUser,
  readUserArray,
  readUserJsonById,
  writeUserJson,
  writeUserJsonById,
} from './userStorage';

const JOURNAL_SYNC_SCHEMA_VERSION = 1;
const JOURNAL_SYNC_EVENT = 'journalSyncChanged';
const DREAM_RECORDS_CHANGED_EVENT = 'dreamRecordsChanged';
const MAX_BATCH_WRITES = 400;

const DEFAULT_SYNC_STATE = {
  cleanupPending: false,
  enabled: false,
  lastSyncedAt: 0,
};

const mutationQueues = new Map();
const blockedUsers = new Set();

const normalizeTimestamp = value => {
  const timestamp = Number(value || 0);
  return Number.isFinite(timestamp) && timestamp > 0 ? Math.round(timestamp) : 0;
};

const normalizeCount = value => {
  const count = Number(value || 0);
  return Number.isFinite(count) && count >= 0 ? Math.round(count) : 0;
};

const normalizeText = (value, maxLength) =>
  String(value || '').trim().slice(0, maxLength);

const normalizeCloudEmotions = values =>
  normalizeDreamEmotions(values).map(value => normalizeText(value, 100));

const getDreamUpdatedAt = dream =>
  normalizeTimestamp(
    dream?.updatedAt || dream?.createdAt || dream?.timestamp
  );

const getTombstoneUpdatedAt = tombstone =>
  normalizeTimestamp(tombstone?.deletedAt);

const getRemoteDreamDocumentId = dreamId => {
  const encodedId = encodeURIComponent(normalizeText(dreamId, 500));
  const hashes = [2166136261, 2246822507, 3266489909, 668265263];
  const primes = [16777619, 3266489917, 374761393, 2246822519];
  for (let index = 0; index < encodedId.length; index += 1) {
    const code = encodedId.charCodeAt(index);
    hashes.forEach((hash, hashIndex) => {
      hashes[hashIndex] = Math.imul(
        hash ^ (code + hashIndex),
        primes[hashIndex]
      );
    });
  }

  const suffix = hashes
    .map(value => (value >>> 0).toString(16).padStart(8, '0'))
    .join('');
  return `dream_${suffix}`;
};

const getRemoteDreamRefByHash = (userId, idHash) =>
  doc(db, 'users', userId, 'dreams', idHash);

const getRemoteDreamRef = (userId, dreamId) =>
  getRemoteDreamRefByHash(userId, getRemoteDreamDocumentId(dreamId));

const getRemoteDreamsRef = userId =>
  collection(db, 'users', userId, 'dreams');

const getRemoteSyncSettingsRef = userId =>
  doc(db, 'users', userId, 'private', 'journalSync');

const getRemoteMonthlyAnalysisRef = userId =>
  doc(db, 'users', userId, 'private', 'monthlyAnalysis');

const emitSyncStatus = (userId, status, enabled) => {
  DeviceEventEmitter.emit(JOURNAL_SYNC_EVENT, {
    enabled,
    status,
    userId,
  });
};

const enqueueMutation = (userId, task) => {
  const previous = mutationQueues.get(userId) || Promise.resolve();
  const next = previous.then(task, task);
  mutationQueues.set(userId, next.catch(() => null));
  return next;
};

const serializeDream = dream => {
  const id = normalizeText(getDreamId(dream), 500);
  const createdAt = normalizeTimestamp(getDreamTimestamp(dream)) || Date.now();
  const clientUpdatedAt = getDreamUpdatedAt(dream) || createdAt;
  const initialInterpretation = normalizeText(
    dream?.initialInterpretation || dream?.interpretation || '',
    30000
  );
  const followUpQuestion = normalizeText(
    dream?.followUp?.question || '',
    12000
  );
  const followUpAnswer = normalizeText(
    dream?.followUp?.answer || '',
    30000
  );

  return {
    clientUpdatedAt,
    cloudSchemaVersion: JOURNAL_SYNC_SCHEMA_VERSION,
    createdAt,
    dateKey: normalizeText(dream?.dateKey || formatDateKey(createdAt), 10),
    deleted: false,
    description: normalizeText(dream?.description || '', 20000),
    dreamSchemaVersion: normalizeCount(dream?.schemaVersion) || 4,
    emotions: normalizeCloudEmotions(dream?.emotions),
    followUpAnswer,
    followUpCreatedAt: normalizeTimestamp(dream?.followUp?.createdAt),
    followUpQuestion,
    fullInterpretation: normalizeText(
      getDreamInterpretation(dream) || initialInterpretation,
      50000
    ),
    id,
    initialInterpretation,
    interactionStatus: normalizeText(dream?.interactionStatus, 50),
    promptVersion: normalizeText(dream?.promptVersion, 80),
    summary: normalizeText(getDreamSummary(dream), 500),
    timestamp: normalizeTimestamp(dream?.timestamp) || createdAt,
    updatedAt: serverTimestamp(),
    wakingContext: normalizeText(dream?.wakingContext, 12000),
    wakingEmotion: normalizeText(dream?.wakingEmotion, 500),
  };
};

const serializeTombstone = tombstone => ({
  clientUpdatedAt: getTombstoneUpdatedAt(tombstone) || Date.now(),
  cloudSchemaVersion: JOURNAL_SYNC_SCHEMA_VERSION,
  deleted: true,
  idHash: tombstone?.idHash || getRemoteDreamDocumentId(tombstone?.id),
  updatedAt: serverTimestamp(),
});

const deserializeRemoteDream = data => {
  if (!data || data.deleted === true) return null;

  const followUpQuestion = normalizeText(data.followUpQuestion, 12000);
  const followUpAnswer = normalizeText(data.followUpAnswer, 30000);
  const initialInterpretation = normalizeText(
    data.initialInterpretation,
    30000
  );
  const createdAt = normalizeTimestamp(data.createdAt) || Date.now();

  return {
    id: normalizeText(data.id, 500),
    schemaVersion: normalizeCount(data.dreamSchemaVersion) || 4,
    description: normalizeText(data.description, 20000),
    initialInterpretation,
    fullInterpretation: normalizeText(data.fullInterpretation, 50000),
    conversation: buildDreamConversation({
      description: normalizeText(data.description, 20000),
      initialInterpretation,
      followUpQuestion,
      followUpAnswer,
    }),
    summary: normalizeText(data.summary, 500),
    emotions: normalizeCloudEmotions(data.emotions),
    profileSnapshot: [],
    wakingEmotion: normalizeText(data.wakingEmotion, 500),
    wakingContext: normalizeText(data.wakingContext, 12000),
    interactionStatus: normalizeText(data.interactionStatus, 50),
    promptVersion: normalizeText(data.promptVersion, 80),
    timestamp: normalizeTimestamp(data.timestamp) || createdAt,
    createdAt,
    dateKey: normalizeText(data.dateKey || formatDateKey(createdAt), 10),
    ...(followUpQuestion || followUpAnswer
      ? {
          followUp: {
            answer: followUpAnswer,
            createdAt: normalizeTimestamp(data.followUpCreatedAt),
            question: followUpQuestion,
          },
        }
      : {}),
    updatedAt: normalizeTimestamp(data.clientUpdatedAt) || createdAt,
  };
};

const serializeMonthlyAnalysis = analysis => {
  if (!analysis || typeof analysis !== 'object') return null;

  const createdAt = normalizeTimestamp(analysis.createdAt) || Date.now();

  return {
    analyzedDreamCount: normalizeCount(analysis.analyzedDreamCount),
    clientUpdatedAt: normalizeTimestamp(analysis.updatedAt) || createdAt,
    createdAt,
    dreamCount: normalizeCount(analysis.dreamCount),
    nextAvailableAt: normalizeTimestamp(analysis.nextAvailableAt),
    periodKey: normalizeText(analysis.periodKey, 100),
    periodLabel: normalizeText(analysis.periodLabel, 200),
    schemaVersion: JOURNAL_SYNC_SCHEMA_VERSION,
    text: normalizeText(analysis.text, 50000),
    updatedAt: serverTimestamp(),
  };
};

const deserializeMonthlyAnalysis = data => {
  if (!data || typeof data.text !== 'string') return null;

  return {
    analyzedDreamCount: normalizeCount(data.analyzedDreamCount),
    createdAt: normalizeTimestamp(data.createdAt),
    dreamCount: normalizeCount(data.dreamCount),
    nextAvailableAt: normalizeTimestamp(data.nextAvailableAt),
    periodKey: normalizeText(data.periodKey, 100),
    periodLabel: normalizeText(data.periodLabel, 200),
    text: normalizeText(data.text, 50000),
    updatedAt: normalizeTimestamp(data.clientUpdatedAt),
  };
};

const createTombstone = (id, deletedAt = Date.now()) => ({
  deletedAt: normalizeTimestamp(deletedAt) || Date.now(),
  id: normalizeText(id, 500),
  idHash: getRemoteDreamDocumentId(id),
});

const mergeDreamState = (
  localDreams,
  remoteEntries,
  localTombstones
) => {
  const records = new Map();
  const localDreamsById = new Map(
    localDreams.map(dream => [normalizeText(getDreamId(dream), 500), dream])
  );

  const consider = (recordKey, type, value, updatedAt) => {
    if (!recordKey) return;

    const current = records.get(recordKey);
    const shouldReplace = !current ||
      updatedAt > current.updatedAt ||
      (updatedAt === current.updatedAt && type === 'tombstone');

    if (shouldReplace) {
      records.set(recordKey, { type, updatedAt, value });
    }
  };

  remoteEntries.forEach(entry => {
    const id = normalizeText(entry?.id, 500);
    const recordKey = entry?.deleted === true
      ? normalizeText(entry?.idHash, 100)
      : getRemoteDreamDocumentId(id);
    const updatedAt = normalizeTimestamp(entry?.clientUpdatedAt);
    if (entry?.deleted === true) {
      consider(recordKey, 'tombstone', {
        deletedAt: updatedAt,
        id: '',
        idHash: recordKey,
      }, updatedAt);
      return;
    }

    const dream = deserializeRemoteDream(entry);
    consider(
      recordKey,
      'dream',
      dream,
      updatedAt || getDreamUpdatedAt(dream)
    );
  });

  localDreams.forEach(dream => {
    const id = normalizeText(getDreamId(dream), 500);
    consider(
      getRemoteDreamDocumentId(id),
      'dream',
      dream,
      getDreamUpdatedAt(dream)
    );
  });

  localTombstones.forEach(tombstone => {
    const normalized = createTombstone(tombstone?.id, tombstone?.deletedAt);
    normalized.idHash = tombstone?.idHash || normalized.idHash;
    consider(
      normalized.idHash,
      'tombstone',
      normalized,
      getTombstoneUpdatedAt(normalized)
    );
  });

  const dreams = [];
  const tombstones = [];
  records.forEach(record => {
    if (record.type === 'dream' && record.value) {
      const localDream = localDreamsById.get(
        normalizeText(getDreamId(record.value), 500)
      );
      dreams.push(
        Array.isArray(localDream?.profileSnapshot) &&
        localDream.profileSnapshot.length > 0
          ? { ...record.value, profileSnapshot: localDream.profileSnapshot }
          : record.value
      );
    } else if (record.type === 'tombstone') {
      tombstones.push(record.value);
    }
  });

  return {
    dreams: sortDreamsByNewest(dreams),
    tombstones,
  };
};

const writeRemoteDreamState = async (userId, dreams, tombstones) => {
  const writes = [
    ...dreams.map(dream => ({
      data: serializeDream(dream),
      ref: getRemoteDreamRef(userId, getDreamId(dream)),
    })),
    ...tombstones.map(tombstone => ({
      data: serializeTombstone(tombstone),
      ref: getRemoteDreamRefByHash(
        userId,
        tombstone.idHash || getRemoteDreamDocumentId(tombstone.id)
      ),
    })),
  ];

  for (let index = 0; index < writes.length; index += MAX_BATCH_WRITES) {
    const batch = writeBatch(db);
    writes.slice(index, index + MAX_BATCH_WRITES).forEach(write => {
      batch.set(write.ref, write.data);
    });
    await batch.commit();
  }
};

const loadRemoteJournalState = async userId => {
  const [dreamsSnapshot, monthlySnapshot] = await Promise.all([
    getDocs(getRemoteDreamsRef(userId)),
    getDoc(getRemoteMonthlyAnalysisRef(userId)),
  ]);

  return {
    dreamEntries: dreamsSnapshot.docs.map(snapshot => snapshot.data()),
    monthlyAnalysis: monthlySnapshot.exists()
      ? deserializeMonthlyAnalysis(monthlySnapshot.data())
      : null,
  };
};

const synchronizeEnabledJournal = async userId => {
  const [localDreams, localTombstones, localMonthlyAnalysis, remoteState] =
    await Promise.all([
      readUserJsonById(userId, USER_STORAGE_KEYS.dreams, []),
      readUserJsonById(userId, USER_STORAGE_KEYS.dreamTombstones, []),
      readUserJsonById(userId, USER_STORAGE_KEYS.monthlyAnalysis, null),
      loadRemoteJournalState(userId),
    ]);

  const merged = mergeDreamState(
    Array.isArray(localDreams) ? localDreams : [],
    remoteState.dreamEntries,
    Array.isArray(localTombstones) ? localTombstones : []
  );
  const remoteEntriesById = new Map(
    remoteState.dreamEntries.map(entry => [
      entry?.deleted === true
        ? normalizeText(entry?.idHash, 100)
        : getRemoteDreamDocumentId(entry?.id),
      entry,
    ])
  );
  const dreamsToUpload = merged.dreams.filter(dream => {
    const remoteEntry = remoteEntriesById.get(
      getRemoteDreamDocumentId(getDreamId(dream))
    );
    return !remoteEntry ||
      remoteEntry.deleted === true ||
      getDreamUpdatedAt(dream) > normalizeTimestamp(remoteEntry.clientUpdatedAt);
  });
  const tombstonesToUpload = merged.tombstones.filter(tombstone => {
    const remoteEntry = remoteEntriesById.get(tombstone.idHash);
    return !remoteEntry ||
      remoteEntry.deleted !== true ||
      getTombstoneUpdatedAt(tombstone) >
        normalizeTimestamp(remoteEntry.clientUpdatedAt);
  });
  const localAnalysisTimestamp = normalizeTimestamp(
    localMonthlyAnalysis?.updatedAt || localMonthlyAnalysis?.createdAt
  );
  const remoteAnalysisTimestamp = normalizeTimestamp(
    remoteState.monthlyAnalysis?.updatedAt ||
      remoteState.monthlyAnalysis?.createdAt
  );
  const monthlyAnalysis = remoteAnalysisTimestamp > localAnalysisTimestamp
    ? remoteState.monthlyAnalysis
    : localMonthlyAnalysis;

  await Promise.all([
    writeUserJsonById(userId, USER_STORAGE_KEYS.dreams, merged.dreams),
    writeUserJsonById(
      userId,
      USER_STORAGE_KEYS.dreamTombstones,
      merged.tombstones
    ),
    writeUserJsonById(
      userId,
      USER_STORAGE_KEYS.monthlyAnalysis,
      monthlyAnalysis
    ),
  ]);

  await writeRemoteDreamState(userId, dreamsToUpload, tombstonesToUpload);

  const serializedAnalysis = serializeMonthlyAnalysis(monthlyAnalysis);
  if (
    serializedAnalysis &&
    localAnalysisTimestamp >= remoteAnalysisTimestamp &&
    (
      !remoteState.monthlyAnalysis ||
      localAnalysisTimestamp > remoteAnalysisTimestamp
    )
  ) {
    await setDoc(getRemoteMonthlyAnalysisRef(userId), serializedAnalysis);
  }

  DeviceEventEmitter.emit(DREAM_RECORDS_CHANGED_EVENT, {
    dreamIds: merged.dreams.map(getDreamId),
    type: 'synced',
  });

  return merged.dreams;
};

export const subscribeToJournalSync = listener =>
  DeviceEventEmitter.addListener(JOURNAL_SYNC_EVENT, listener);

export const loadJournalSyncState = async userId => {
  const state = await readUserJsonById(
    userId,
    USER_STORAGE_KEYS.journalSyncState,
    DEFAULT_SYNC_STATE
  );

  return {
    cleanupPending: state?.cleanupPending === true,
    enabled: state?.enabled === true,
    lastSyncedAt: normalizeTimestamp(state?.lastSyncedAt),
  };
};

const saveJournalSyncState = (userId, state) =>
  writeUserJsonById(userId, USER_STORAGE_KEYS.journalSyncState, {
    cleanupPending: state?.cleanupPending === true,
    enabled: state?.enabled === true,
    lastSyncedAt: normalizeTimestamp(state?.lastSyncedAt),
  });

export const loadRemoteJournalSyncSetting = async userId => {
  if (!userId) return null;

  const snapshot = await getDoc(getRemoteSyncSettingsRef(userId));
  if (!snapshot.exists()) return null;

  const data = snapshot.data();
  return {
    clientUpdatedAt: normalizeTimestamp(data.clientUpdatedAt),
    enabled: data.syncEnabled === true,
  };
};

const saveRemoteJournalSyncSetting = async (userId, enabled) => {
  const clientUpdatedAt = Date.now();
  await setDoc(getRemoteSyncSettingsRef(userId), {
    clientUpdatedAt,
    schemaVersion: JOURNAL_SYNC_SCHEMA_VERSION,
    syncEnabled: enabled === true,
    updatedAt: serverTimestamp(),
  });
  return clientUpdatedAt;
};

export const initializeJournalSync = async (userId, isAnonymous) => {
  if (!userId || isAnonymous) {
    return { enabled: false, status: 'local' };
  }

  blockedUsers.delete(userId);
  emitSyncStatus(userId, 'loading', false);

  try {
    const localState = await loadJournalSyncState(userId);
    const remoteSetting = await loadRemoteJournalSyncSetting(userId);
    const enabled = remoteSetting?.enabled === true;

    if (!enabled) {
      if (localState.cleanupPending) {
        emitSyncStatus(userId, 'saving', false);
        await enqueueMutation(userId, () => deleteRemoteJournalData(userId));
      }
      await saveJournalSyncState(userId, {
        cleanupPending: false,
        enabled: false,
        lastSyncedAt: remoteSetting?.clientUpdatedAt || 0,
      });
      emitSyncStatus(userId, 'local', false);
      return { enabled: false, status: 'local' };
    }

    await saveJournalSyncState(userId, {
      cleanupPending: false,
      enabled: true,
      lastSyncedAt: remoteSetting.clientUpdatedAt,
    });
    emitSyncStatus(userId, 'saving', true);
    await enqueueMutation(userId, () => synchronizeEnabledJournal(userId));
    const lastSyncedAt = Date.now();
    await saveJournalSyncState(userId, {
      cleanupPending: false,
      enabled: true,
      lastSyncedAt,
    });
    emitSyncStatus(userId, 'saved', true);
    return { enabled: true, status: 'saved' };
  } catch (error) {
    const localState = await loadJournalSyncState(userId);
    emitSyncStatus(userId, 'error', localState.enabled);
    throw error;
  }
};

const deleteRemoteJournalData = async userId => {
  const dreamsSnapshot = await getDocs(getRemoteDreamsRef(userId));
  const refs = dreamsSnapshot.docs.map(snapshot => snapshot.ref);

  for (let index = 0; index < refs.length; index += MAX_BATCH_WRITES) {
    const batch = writeBatch(db);
    refs.slice(index, index + MAX_BATCH_WRITES).forEach(ref => batch.delete(ref));
    await batch.commit();
  }

  await deleteDoc(getRemoteMonthlyAnalysisRef(userId)).catch(error => {
    if (error?.code !== 'not-found') throw error;
  });
};

export const changeJournalSyncEnabled = async (userId, enabled) => {
  if (!userId) {
    throw new Error('Necesitas una cuenta para sincronizar el diario.');
  }

  emitSyncStatus(userId, 'saving', enabled);

  return enqueueMutation(userId, async () => {
    try {
      if (!enabled) {
        const lastSyncedAt = await saveRemoteJournalSyncSetting(userId, false);
        await saveJournalSyncState(userId, {
          cleanupPending: true,
          enabled: false,
          lastSyncedAt,
        });
        await deleteRemoteJournalData(userId);
        await saveJournalSyncState(userId, {
          cleanupPending: false,
          enabled: false,
          lastSyncedAt,
        });
        emitSyncStatus(userId, 'local', false);
        return { enabled: false, status: 'local' };
      }

      const lastSyncedAt = await saveRemoteJournalSyncSetting(userId, true);
      await saveJournalSyncState(userId, {
        cleanupPending: false,
        enabled: true,
        lastSyncedAt,
      });
      await synchronizeEnabledJournal(userId);
      await saveJournalSyncState(userId, {
        cleanupPending: false,
        enabled: true,
        lastSyncedAt: Date.now(),
      });
      emitSyncStatus(userId, 'saved', true);
      return { enabled: true, status: 'saved' };
    } catch (error) {
      const localState = await loadJournalSyncState(userId);
      emitSyncStatus(userId, 'error', localState.enabled);
      throw error;
    }
  });
};

const getRegisteredSyncUser = async () => {
  const user = getCurrentUser();
  if (!user?.uid || user.isAnonymous || blockedUsers.has(user.uid)) return null;

  const state = await loadJournalSyncState(user.uid);
  return state.enabled ? user : null;
};

export const flushJournalSync = async (userId, { block = false } = {}) => {
  if (!userId) return;
  if (block) blockedUsers.add(userId);
  await (mutationQueues.get(userId) || Promise.resolve()).catch(() => null);
};

export const resumeJournalSync = userId => {
  if (userId) blockedUsers.delete(userId);
};

export const syncDreamRecordIfEnabled = async dream => {
  const user = await getRegisteredSyncUser();
  if (!user) return false;

  emitSyncStatus(user.uid, 'saving', true);
  return enqueueMutation(user.uid, async () => {
    try {
      const state = await loadJournalSyncState(user.uid);
      if (!state.enabled || blockedUsers.has(user.uid)) return false;

      await setDoc(
        getRemoteDreamRef(user.uid, getDreamId(dream)),
        serializeDream(dream)
      );
      const lastSyncedAt = Date.now();
      await saveJournalSyncState(user.uid, {
        enabled: true,
        lastSyncedAt,
      });
      emitSyncStatus(user.uid, 'saved', true);
      return true;
    } catch (error) {
      console.warn('No se pudo sincronizar el sueño:', error);
      const state = await loadJournalSyncState(user.uid);
      emitSyncStatus(user.uid, 'error', state.enabled);
      return false;
    }
  });
};

export const createDreamTombstones = async dreamIds => {
  const existing = await readUserArray(USER_STORAGE_KEYS.dreamTombstones);
  const tombstonesById = new Map(
    existing.map(tombstone => [
      tombstone?.idHash || getRemoteDreamDocumentId(tombstone?.id),
      tombstone,
    ])
  );

  dreamIds.forEach(id => {
    const tombstone = createTombstone(id);
    tombstonesById.set(tombstone.idHash, tombstone);
  });

  const tombstones = Array.from(tombstonesById.values()).filter(
    item => item?.idHash
  );
  await writeUserJson(USER_STORAGE_KEYS.dreamTombstones, tombstones);
  return dreamIds.map(id =>
    tombstonesById.get(getRemoteDreamDocumentId(id))
  );
};

export const clearDreamTombstone = async dreamId => {
  const normalizedId = normalizeText(dreamId, 500);
  if (!normalizedId) return false;

  const existing = await readUserArray(USER_STORAGE_KEYS.dreamTombstones);
  const idHash = getRemoteDreamDocumentId(normalizedId);
  const nextTombstones = existing.filter(
    tombstone => (
      tombstone?.idHash || getRemoteDreamDocumentId(tombstone?.id)
    ) !== idHash
  );

  if (nextTombstones.length === existing.length) return false;
  await writeUserJson(USER_STORAGE_KEYS.dreamTombstones, nextTombstones);
  return true;
};

export const syncDreamDeletionsIfEnabled = async tombstones => {
  const user = await getRegisteredSyncUser();
  if (!user || !tombstones?.length) return false;

  emitSyncStatus(user.uid, 'saving', true);
  return enqueueMutation(user.uid, async () => {
    try {
      const state = await loadJournalSyncState(user.uid);
      if (!state.enabled || blockedUsers.has(user.uid)) return false;

      await writeRemoteDreamState(user.uid, [], tombstones);
      const lastSyncedAt = Date.now();
      await saveJournalSyncState(user.uid, {
        enabled: true,
        lastSyncedAt,
      });
      emitSyncStatus(user.uid, 'saved', true);
      return true;
    } catch (error) {
      console.warn('No se pudieron sincronizar los sueños eliminados:', error);
      const state = await loadJournalSyncState(user.uid);
      emitSyncStatus(user.uid, 'error', state.enabled);
      return false;
    }
  });
};

export const syncMonthlyAnalysisIfEnabled = async analysis => {
  const user = await getRegisteredSyncUser();
  const serialized = serializeMonthlyAnalysis(analysis);
  if (!user || !serialized) return false;

  emitSyncStatus(user.uid, 'saving', true);
  return enqueueMutation(user.uid, async () => {
    try {
      const state = await loadJournalSyncState(user.uid);
      if (!state.enabled || blockedUsers.has(user.uid)) return false;

      await setDoc(getRemoteMonthlyAnalysisRef(user.uid), serialized);
      const lastSyncedAt = Date.now();
      await saveJournalSyncState(user.uid, {
        enabled: true,
        lastSyncedAt,
      });
      emitSyncStatus(user.uid, 'saved', true);
      return true;
    } catch (error) {
      console.warn('No se pudo sincronizar la lectura profunda:', error);
      const state = await loadJournalSyncState(user.uid);
      emitSyncStatus(user.uid, 'error', state.enabled);
      return false;
    }
  });
};
