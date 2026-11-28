import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import {
  changeJournalSyncEnabled,
  initializeJournalSync,
  loadJournalSyncState,
  subscribeToJournalSync,
} from '../services/journalSyncRepository';

const FOREGROUND_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

const JournalSyncContext = createContext({
  journalSyncEnabled: false,
  journalSyncStatus: 'local',
  refreshJournalSync: async () => false,
  setJournalSyncEnabled: async () => false,
});

export const JournalSyncProvider = ({ children, isAnonymous, userId }) => {
  const [journalSyncEnabled, setJournalSyncEnabledState] = useState(false);
  const [journalSyncStatus, setJournalSyncStatus] = useState('loading');
  const activeUserIdRef = useRef(userId || '');
  const lastRefreshAtRef = useRef(0);
  const refreshPromiseRef = useRef(null);

  activeUserIdRef.current = userId || '';

  const refreshJournalSync = useCallback(async ({ force = true } = {}) => {
    const activeUserId = userId || '';

    if (!activeUserId || isAnonymous) {
      setJournalSyncEnabledState(false);
      setJournalSyncStatus('local');
      return false;
    }

    const now = Date.now();
    if (
      !force &&
      now - lastRefreshAtRef.current < FOREGROUND_REFRESH_INTERVAL_MS
    ) {
      return null;
    }

    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    lastRefreshAtRef.current = now;
    setJournalSyncStatus('loading');
    const refreshPromise = initializeJournalSync(activeUserId, false)
      .then(result => {
        if (activeUserIdRef.current !== activeUserId) return false;
        setJournalSyncEnabledState(result.enabled);
        setJournalSyncStatus(result.status);
        return result.enabled;
      })
      .catch(async error => {
        console.warn('No se pudo comprobar la copia del diario:', error);
        const localState = await loadJournalSyncState(activeUserId);
        if (activeUserIdRef.current === activeUserId) {
          setJournalSyncEnabledState(localState.enabled);
          setJournalSyncStatus('error');
        }
        return localState.enabled;
      })
      .finally(() => {
        if (refreshPromiseRef.current === refreshPromise) {
          refreshPromiseRef.current = null;
        }
      });

    refreshPromiseRef.current = refreshPromise;
    return refreshPromise;
  }, [isAnonymous, userId]);

  useEffect(() => {
    lastRefreshAtRef.current = 0;
    setJournalSyncEnabledState(false);
    setJournalSyncStatus(userId && !isAnonymous ? 'loading' : 'local');
    refreshJournalSync();
  }, [isAnonymous, refreshJournalSync, userId]);

  useEffect(() => {
    const subscription = subscribeToJournalSync(event => {
      if (!event || event.userId !== activeUserIdRef.current) return;
      if (typeof event.enabled === 'boolean') {
        setJournalSyncEnabledState(event.enabled);
      }
      if (event.status) setJournalSyncStatus(event.status);
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!userId || isAnonymous) return undefined;

    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', nextState => {
      const becameActive = previousState !== 'active' && nextState === 'active';
      previousState = nextState;
      if (becameActive) refreshJournalSync({ force: false });
    });

    return () => subscription.remove();
  }, [isAnonymous, refreshJournalSync, userId]);

  const setJournalSyncEnabled = useCallback(async enabled => {
    if (!userId || isAnonymous) {
      throw new Error('Necesitas una cuenta para sincronizar el diario.');
    }

    setJournalSyncStatus('saving');

    try {
      const result = await changeJournalSyncEnabled(userId, enabled);
      if (activeUserIdRef.current === userId) {
        lastRefreshAtRef.current = Date.now();
        setJournalSyncEnabledState(result.enabled);
        setJournalSyncStatus(result.status);
      }
      return result.enabled;
    } catch (error) {
      const localState = await loadJournalSyncState(userId);
      if (activeUserIdRef.current === userId) {
        setJournalSyncEnabledState(localState.enabled);
        setJournalSyncStatus('error');
      }
      throw error;
    }
  }, [isAnonymous, userId]);

  return (
    <JournalSyncContext.Provider
      value={{
        journalSyncEnabled,
        journalSyncStatus,
        refreshJournalSync,
        setJournalSyncEnabled,
      }}
    >
      {children}
    </JournalSyncContext.Provider>
  );
};

export const useJournalSync = () => useContext(JournalSyncContext);
