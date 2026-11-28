import React, {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createEmptyProfileResponses } from './domain/profile';
import {
  disableRemoteProfileBackup,
  loadProfileResponses,
  loadProfileSyncState,
  loadRemoteProfileBackup,
  normalizeProfileResponses,
  PROFILE_SYNC_DISABLED_REMOTELY,
  saveProfileResponses,
  saveProfileSyncState,
  saveRemoteProfileBackup,
} from './services/profileRepository';

const REMOTE_SAVE_DELAY_MS = 600;

const hasMeaningfulProfileResponses = responses =>
  Object.values(normalizeProfileResponses(responses))
    .some(value => value.trim().length > 0);

const mergeUnversionedLocalResponses = (localResponses, remoteResponses) => {
  const normalizedLocal = normalizeProfileResponses(localResponses);
  const normalizedRemote = normalizeProfileResponses(remoteResponses);

  return Object.keys(normalizedLocal).reduce((merged, key) => ({
    ...merged,
    [key]: normalizedLocal[key].trim()
      ? normalizedLocal[key]
      : normalizedRemote[key],
  }), normalizedLocal);
};

export const GlobalContext = createContext();

export const GlobalProvider = ({ children, isAnonymous, userId }) => {
  const [respuestas, setRespuestas] = useState(createEmptyProfileResponses);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [profileSyncEnabled, setProfileSyncEnabledState] = useState(false);
  const [profileSyncStatus, setProfileSyncStatus] = useState('loading');
  const activeUserIdRef = useRef(userId || '');
  const lastSyncedAtRef = useRef(0);
  const localUpdatedAtRef = useRef(0);
  const persistedResponsesRef = useRef('');
  const persistenceQueueRef = useRef(Promise.resolve());
  const remoteSaveTimerRef = useRef(null);
  const syncEnabledRef = useRef(false);

  activeUserIdRef.current = userId || '';

  const enqueuePersistence = useCallback(task => {
    const nextTask = persistenceQueueRef.current.then(task, task);
    persistenceQueueRef.current = nextTask.catch(() => null);
    return nextTask;
  }, []);

  useEffect(() => {
    let isActive = true;
    const activeUserId = userId || '';

    if (remoteSaveTimerRef.current) {
      clearTimeout(remoteSaveTimerRef.current);
      remoteSaveTimerRef.current = null;
    }

    const loadProfile = async () => {
      let fallbackLastSyncedAt = 0;
      let fallbackLocalUpdatedAt = 0;
      let fallbackResponses = createEmptyProfileResponses();
      let fallbackSyncEnabled = false;

      setProfileLoaded(false);
      setProfileSyncEnabledState(false);
      setProfileSyncStatus(activeUserId ? 'loading' : 'local');
      syncEnabledRef.current = false;
      lastSyncedAtRef.current = 0;
      localUpdatedAtRef.current = 0;

      if (!activeUserId) {
        const emptyResponses = createEmptyProfileResponses();
        persistedResponsesRef.current = JSON.stringify(emptyResponses);
        setRespuestas(emptyResponses);
        setProfileLoaded(true);
        return;
      }

      try {
        const [localResponses, localSyncState] = await Promise.all([
          loadProfileResponses(activeUserId),
          loadProfileSyncState(activeUserId),
        ]);
        fallbackLastSyncedAt = localSyncState.lastSyncedAt;
        fallbackLocalUpdatedAt = localSyncState.localUpdatedAt;
        fallbackResponses = localResponses;
        let resolvedResponses = localResponses;
        let resolvedLocalUpdatedAt = localSyncState.localUpdatedAt;
        let resolvedLastSyncedAt = localSyncState.lastSyncedAt;
        let remoteBackup = null;
        let remoteLoadFailed = false;

        if (!isAnonymous) {
          try {
            remoteBackup = await loadRemoteProfileBackup(activeUserId);
          } catch (error) {
            remoteLoadFailed = true;
            console.warn('No se pudo comprobar la copia remota del perfil:', error);
          }
        }

        const syncEnabled = !isAnonymous && (
          remoteBackup
            ? remoteBackup.syncEnabled === true
            : localSyncState.enabled
        );
        fallbackSyncEnabled = syncEnabled;

        if (syncEnabled && remoteBackup) {
          const hasUnversionedLocalResponses =
            resolvedLocalUpdatedAt === 0 &&
            hasMeaningfulProfileResponses(resolvedResponses);
          const remoteIsNewest = !hasUnversionedLocalResponses &&
            remoteBackup.clientUpdatedAt >= resolvedLocalUpdatedAt;

          if (hasUnversionedLocalResponses) {
            resolvedResponses = mergeUnversionedLocalResponses(
              resolvedResponses,
              remoteBackup.responses
            );
            resolvedLocalUpdatedAt = Date.now();
            await saveRemoteProfileBackup(
              activeUserId,
              resolvedResponses,
              resolvedLocalUpdatedAt
            );
            await saveProfileResponses(resolvedResponses, activeUserId);
            resolvedLastSyncedAt = resolvedLocalUpdatedAt;
            fallbackLastSyncedAt = resolvedLastSyncedAt;
            fallbackLocalUpdatedAt = resolvedLocalUpdatedAt;
            fallbackResponses = resolvedResponses;
          } else if (remoteIsNewest) {
            resolvedResponses = remoteBackup.responses;
            resolvedLocalUpdatedAt = remoteBackup.clientUpdatedAt;
            resolvedLastSyncedAt = remoteBackup.clientUpdatedAt;
            fallbackLastSyncedAt = resolvedLastSyncedAt;
            fallbackLocalUpdatedAt = resolvedLocalUpdatedAt;
            fallbackResponses = resolvedResponses;
            await saveProfileResponses(resolvedResponses, activeUserId);
          } else {
            await saveRemoteProfileBackup(
              activeUserId,
              resolvedResponses,
              resolvedLocalUpdatedAt
            );
            resolvedLastSyncedAt = resolvedLocalUpdatedAt;
          }
        } else if (syncEnabled && !remoteLoadFailed) {
          resolvedLocalUpdatedAt = resolvedLocalUpdatedAt || Date.now();
          await saveRemoteProfileBackup(
            activeUserId,
            resolvedResponses,
            resolvedLocalUpdatedAt
          );
          resolvedLastSyncedAt = resolvedLocalUpdatedAt;
        }

        if (syncEnabled) {
          await saveProfileSyncState({
            enabled: true,
            lastSyncedAt: resolvedLastSyncedAt,
            localUpdatedAt: resolvedLocalUpdatedAt,
          }, activeUserId);
        } else if (localSyncState.enabled) {
          await saveProfileSyncState({
            enabled: false,
            lastSyncedAt: 0,
            localUpdatedAt: resolvedLocalUpdatedAt,
          }, activeUserId);
        }

        if (!isActive || activeUserIdRef.current !== activeUserId) return;

        lastSyncedAtRef.current = resolvedLastSyncedAt;
        localUpdatedAtRef.current = resolvedLocalUpdatedAt;
        persistedResponsesRef.current = JSON.stringify(resolvedResponses);
        syncEnabledRef.current = syncEnabled;
        setRespuestas(resolvedResponses);
        setProfileSyncEnabledState(syncEnabled);
        setProfileSyncStatus(
          remoteLoadFailed ? 'error' : syncEnabled ? 'saved' : 'local'
        );
      } catch (error) {
        console.error('Error cargando el perfil:', error);
        if (isActive && activeUserIdRef.current === activeUserId) {
          lastSyncedAtRef.current = fallbackLastSyncedAt;
          localUpdatedAtRef.current = fallbackLocalUpdatedAt;
          persistedResponsesRef.current = JSON.stringify(fallbackResponses);
          syncEnabledRef.current = fallbackSyncEnabled;
          setRespuestas(fallbackResponses);
          setProfileSyncEnabledState(fallbackSyncEnabled);
          setProfileSyncStatus('error');
        }
      } finally {
        if (isActive && activeUserIdRef.current === activeUserId) {
          setProfileLoaded(true);
        }
      }
    };

    loadProfile();

    return () => {
      isActive = false;
    };
  }, [isAnonymous, userId]);

  useEffect(() => {
    if (!profileLoaded || !userId) return undefined;

    const normalizedResponses = normalizeProfileResponses(respuestas);
    const serializedResponses = JSON.stringify(normalizedResponses);
    if (serializedResponses === persistedResponsesRef.current) return undefined;

    const activeUserId = userId;
    const localUpdatedAt = Date.now();
    const shouldSync = syncEnabledRef.current && !isAnonymous;
    localUpdatedAtRef.current = localUpdatedAt;
    setProfileSyncStatus(shouldSync ? 'saving' : 'local');

    enqueuePersistence(async () => {
      if (activeUserIdRef.current !== activeUserId) return;

      try {
        await saveProfileResponses(normalizedResponses, activeUserId);
        await saveProfileSyncState({
          enabled: shouldSync,
          lastSyncedAt: lastSyncedAtRef.current,
          localUpdatedAt,
        }, activeUserId);
        persistedResponsesRef.current = serializedResponses;
      } catch (error) {
        console.error('Error guardando el perfil local:', error);
        if (activeUserIdRef.current === activeUserId) {
          setProfileSyncStatus('error');
        }
      }
    });

    if (remoteSaveTimerRef.current) {
      clearTimeout(remoteSaveTimerRef.current);
      remoteSaveTimerRef.current = null;
    }

    if (shouldSync) {
      remoteSaveTimerRef.current = setTimeout(() => {
        enqueuePersistence(async () => {
          if (
            activeUserIdRef.current !== activeUserId ||
            !syncEnabledRef.current
          ) {
            return;
          }

          try {
            await saveRemoteProfileBackup(
              activeUserId,
              normalizedResponses,
              localUpdatedAt
            );
            lastSyncedAtRef.current = localUpdatedAt;
            await saveProfileSyncState({
              enabled: true,
              lastSyncedAt: localUpdatedAt,
              localUpdatedAt,
            }, activeUserId);

            if (activeUserIdRef.current === activeUserId) {
              setProfileSyncStatus('saved');
            }
          } catch (error) {
            if (error?.code === PROFILE_SYNC_DISABLED_REMOTELY) {
              syncEnabledRef.current = false;
              lastSyncedAtRef.current = 0;
              await saveProfileSyncState({
                enabled: false,
                lastSyncedAt: 0,
                localUpdatedAt,
              }, activeUserId);

              if (activeUserIdRef.current === activeUserId) {
                setProfileSyncEnabledState(false);
                setProfileSyncStatus('local');
              }
            } else {
              console.error('Error guardando la copia remota del perfil:', error);
              if (activeUserIdRef.current === activeUserId) {
                setProfileSyncStatus('error');
              }
            }
          }
        });
      }, REMOTE_SAVE_DELAY_MS);
    }

    return () => {
      if (remoteSaveTimerRef.current) {
        clearTimeout(remoteSaveTimerRef.current);
        remoteSaveTimerRef.current = null;
      }
    };
  }, [enqueuePersistence, isAnonymous, profileLoaded, respuestas, userId]);

  const changeProfileSyncEnabled = useCallback(async enabled => {
    if (!userId || isAnonymous) {
      throw new Error('Necesitas una cuenta para usar la copia en la nube.');
    }

    if (remoteSaveTimerRef.current) {
      clearTimeout(remoteSaveTimerRef.current);
      remoteSaveTimerRef.current = null;
    }

    setProfileSyncStatus('saving');

    try {
      await enqueuePersistence(async () => {
        if (activeUserIdRef.current !== userId) return;

        if (!enabled) {
          await disableRemoteProfileBackup(userId);
          await saveProfileSyncState({
            enabled: false,
            lastSyncedAt: 0,
            localUpdatedAt: localUpdatedAtRef.current,
          }, userId);
          syncEnabledRef.current = false;
          lastSyncedAtRef.current = 0;
          setProfileSyncEnabledState(false);
          setProfileSyncStatus('local');
          return;
        }

        const remoteBackup = await loadRemoteProfileBackup(userId);
        let nextResponses = normalizeProfileResponses(respuestas);
        let nextUpdatedAt = localUpdatedAtRef.current;
        const hasUnversionedLocalResponses =
          nextUpdatedAt === 0 && hasMeaningfulProfileResponses(nextResponses);

        if (
          remoteBackup?.syncEnabled === true &&
          hasUnversionedLocalResponses
        ) {
          nextResponses = mergeUnversionedLocalResponses(
            nextResponses,
            remoteBackup.responses
          );
          nextUpdatedAt = Date.now();
          await saveRemoteProfileBackup(
            userId,
            nextResponses,
            nextUpdatedAt,
            { allowEnable: true }
          );
          await saveProfileResponses(nextResponses, userId);
        } else if (
          remoteBackup?.syncEnabled === true &&
          remoteBackup.clientUpdatedAt >= nextUpdatedAt
        ) {
          nextResponses = remoteBackup.responses;
          nextUpdatedAt = remoteBackup.clientUpdatedAt;
          await saveProfileResponses(nextResponses, userId);
        } else {
          nextUpdatedAt = nextUpdatedAt || Date.now();
          await saveRemoteProfileBackup(
            userId,
            nextResponses,
            nextUpdatedAt,
            { allowEnable: true }
          );
        }

        await saveProfileSyncState({
          enabled: true,
          lastSyncedAt: nextUpdatedAt,
          localUpdatedAt: nextUpdatedAt,
        }, userId);

        localUpdatedAtRef.current = nextUpdatedAt;
        lastSyncedAtRef.current = nextUpdatedAt;
        persistedResponsesRef.current = JSON.stringify(nextResponses);
        syncEnabledRef.current = true;
        setRespuestas(nextResponses);
        setProfileSyncEnabledState(true);
        setProfileSyncStatus('saved');
      });

      return true;
    } catch (error) {
      console.error('Error cambiando la copia del perfil:', error);
      if (activeUserIdRef.current === userId) {
        setProfileSyncStatus('error');
      }
      throw error;
    }
  }, [enqueuePersistence, isAnonymous, respuestas, userId]);

  const updateRespuestas = newRespuestas => {
    setRespuestas(normalizeProfileResponses(newRespuestas));
  };

  const clearRespuestas = () => {
    setRespuestas(createEmptyProfileResponses());
  };

  return (
    <GlobalContext.Provider
      value={{
        respuestas,
        updateRespuestas,
        clearRespuestas,
        profileSyncEnabled,
        profileSyncStatus,
        setProfileSyncEnabled: changeProfileSyncEnabled,
      }}
    >
      {children}
    </GlobalContext.Provider>
  );
};
