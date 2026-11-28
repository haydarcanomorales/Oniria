import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AppState,
  Linking,
  NativeEventEmitter,
  NativeModules,
  Platform,
} from 'react-native';

const PLAY_PACKAGE = 'com.nicarao.lunentra';
const PLAY_STORE_URL = `market://details?id=${PLAY_PACKAGE}`;
const PLAY_STORE_WEB_URL =
  `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}`;
const UPDATE_EVENT = 'LunentraUpdateState';
const FOREGROUND_CHECK_INTERVAL_MS = 15 * 60 * 1000;

const playUpdates = Platform.OS === 'android'
  ? NativeModules.LunentraInAppUpdates
  : null;

const initialState = {
  source: '',
  status: 'idle',
  progress: 0,
  availableVersionCode: null,
  error: '',
};

const AppUpdateContext = createContext({
  ...initialState,
  installedVersion: '',
  installedBuild: '',
  isPromptVisible: false,
  checkForUpdates: async () => ({ kind: 'unavailable' }),
  startPlayUpdate: async () => false,
  completePlayUpdate: async () => false,
  restartForOtaUpdate: async () => false,
  openPlayStore: async () => false,
  dismissPrompt: () => {},
  showPrompt: () => {},
});

const isPlayFlowActive = state =>
  state.source === 'play' &&
  ['available', 'requesting', 'downloading', 'downloaded', 'installing']
    .includes(state.status);

export function AppUpdateProvider({ children }) {
  const expoUpdateState = Updates.useUpdates();
  const [updateState, setUpdateState] = useState(initialState);
  const [dismissed, setDismissed] = useState(false);
  const checkingRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const stateRef = useRef(updateState);

  useEffect(() => {
    stateRef.current = updateState;
  }, [updateState]);

  useEffect(() => {
    if (!playUpdates) return undefined;

    const emitter = new NativeEventEmitter(playUpdates);
    const subscription = emitter.addListener(UPDATE_EVENT, event => {
      const progress = Number.isFinite(event?.progress)
        ? Math.max(0, Math.min(1, event.progress))
        : 0;

      if (event?.status === 'DOWNLOADED') {
        setDismissed(false);
        setUpdateState(current => ({
          ...current,
          source: 'play',
          status: 'downloaded',
          progress: 1,
          error: '',
        }));
        return;
      }

      if (['PENDING', 'DOWNLOADING'].includes(event?.status)) {
        setDismissed(false);
        setUpdateState(current => ({
          ...current,
          source: 'play',
          status: 'downloading',
          progress,
          error: '',
        }));
        return;
      }

      if (event?.status === 'INSTALLING') {
        setUpdateState(current => ({
          ...current,
          source: 'play',
          status: 'installing',
          progress: 1,
        }));
        return;
      }

      if (event?.status === 'INSTALLED') {
        setUpdateState(initialState);
        return;
      }

      if (['CANCELED', 'FAILED'].includes(event?.status)) {
        setUpdateState(current => ({
          ...current,
          source: 'play',
          status: 'available',
          progress: 0,
          error: event.status === 'FAILED'
            ? 'La descarga no pudo completarse. Puedes volver a intentarlo.'
            : '',
        }));
      }
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (isPlayFlowActive(stateRef.current)) return;

    if (expoUpdateState.isUpdatePending) {
      setDismissed(false);
      setUpdateState({
        source: 'ota',
        status: 'downloaded',
        progress: 1,
        availableVersionCode: null,
        error: '',
      });
      return;
    }

    if (expoUpdateState.isDownloading) {
      setUpdateState({
        source: 'ota',
        status: 'downloading',
        progress: expoUpdateState.downloadProgress || 0,
        availableVersionCode: null,
        error: '',
      });
    }
  }, [
    expoUpdateState.downloadProgress,
    expoUpdateState.isDownloading,
    expoUpdateState.isUpdatePending,
  ]);

  const checkForUpdates = useCallback(async ({ manual = false } = {}) => {
    const now = Date.now();
    if (checkingRef.current) return { kind: 'busy' };
    if (
      !manual &&
      now - lastCheckAtRef.current < FOREGROUND_CHECK_INTERVAL_MS
    ) {
      return { kind: 'skipped' };
    }

    checkingRef.current = true;
    lastCheckAtRef.current = now;
    if (manual) setDismissed(false);

    let playCheckFailed = false;
    let otaCheckFailed = false;

    try {
      if (playUpdates) {
        try {
          const result = await playUpdates.checkForUpdate();
          if (result?.downloaded) {
            setUpdateState({
              source: 'play',
              status: 'downloaded',
              progress: 1,
              availableVersionCode: result.availableVersionCode || null,
              error: '',
            });
            return { kind: 'play', status: 'downloaded' };
          }

          if (result?.inProgress) {
            setUpdateState({
              source: 'play',
              status: 'downloading',
              progress: stateRef.current.progress || 0,
              availableVersionCode: result.availableVersionCode || null,
              error: '',
            });
            return { kind: 'play', status: 'downloading' };
          }

          if (result?.available) {
            setUpdateState({
              source: 'play',
              status: 'available',
              progress: 0,
              availableVersionCode: result.availableVersionCode || null,
              error: '',
            });
            return { kind: 'play', status: 'available' };
          }
        } catch (error) {
          playCheckFailed = true;
          if (manual) {
            console.warn('Google Play no pudo comprobar actualizaciones:', error);
          }
        }
      }

      if (Updates.isEnabled) {
        try {
          if (expoUpdateState.isUpdatePending) {
            setUpdateState({
              source: 'ota',
              status: 'downloaded',
              progress: 1,
              availableVersionCode: null,
              error: '',
            });
            return { kind: 'ota', status: 'downloaded' };
          }

          const result = await Updates.checkForUpdateAsync();
          if (result.isAvailable) {
            setUpdateState({
              source: 'ota',
              status: 'downloading',
              progress: 0,
              availableVersionCode: null,
              error: '',
            });
            await Updates.fetchUpdateAsync();
            setUpdateState({
              source: 'ota',
              status: 'downloaded',
              progress: 1,
              availableVersionCode: null,
              error: '',
            });
            return { kind: 'ota', status: 'downloaded' };
          }
        } catch (error) {
          otaCheckFailed = true;
          if (manual) {
            console.warn('EAS Update no pudo comprobar actualizaciones:', error);
          }
        }
      }

      if (!isPlayFlowActive(stateRef.current)) {
        setUpdateState(initialState);
      }

      if (playCheckFailed && (otaCheckFailed || !Updates.isEnabled)) {
        return { kind: 'unavailable' };
      }

      return { kind: 'none' };
    } finally {
      checkingRef.current = false;
    }
  }, [expoUpdateState.isUpdatePending]);

  useEffect(() => {
    checkForUpdates().catch(() => null);

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') {
        checkForUpdates().catch(() => null);
      }
    });

    return () => subscription.remove();
  }, [checkForUpdates]);

  const startPlayUpdate = useCallback(async () => {
    if (!playUpdates) return false;

    setUpdateState(current => ({
      ...current,
      source: 'play',
      status: 'requesting',
      error: '',
    }));

    try {
      const result = await playUpdates.startFlexibleUpdate();
      if (!result?.started) {
        setUpdateState(current => ({
          ...current,
          source: 'play',
          status: 'available',
        }));
      }
      return Boolean(result?.started);
    } catch (error) {
      setUpdateState(current => ({
        ...current,
        source: 'play',
        status: 'available',
        error: 'No se pudo iniciar la actualización. Puedes intentarlo de nuevo.',
      }));
      return false;
    }
  }, []);

  const completePlayUpdate = useCallback(async () => {
    if (!playUpdates) return false;

    setUpdateState(current => ({
      ...current,
      source: 'play',
      status: 'installing',
      error: '',
    }));

    try {
      await playUpdates.completeFlexibleUpdate();
      return true;
    } catch (error) {
      setUpdateState(current => ({
        ...current,
        source: 'play',
        status: 'downloaded',
        error: 'No se pudo reiniciar ahora. Vuelve a intentarlo.',
      }));
      return false;
    }
  }, []);

  const restartForOtaUpdate = useCallback(async () => {
    try {
      await Updates.reloadAsync();
      return true;
    } catch (error) {
      setUpdateState(current => ({
        ...current,
        source: 'ota',
        status: 'downloaded',
        error: 'No se pudo reiniciar ahora. Vuelve a intentarlo.',
      }));
      return false;
    }
  }, []);

  const openPlayStore = useCallback(async () => {
    try {
      await Linking.openURL(PLAY_STORE_URL);
      return true;
    } catch (error) {
      try {
        await Linking.openURL(PLAY_STORE_WEB_URL);
        return true;
      } catch (fallbackError) {
        return false;
      }
    }
  }, []);

  const promptStatuses = [
    'available',
    'requesting',
    'downloading',
    'downloaded',
    'installing',
  ];

  const value = useMemo(() => ({
    ...updateState,
    installedVersion: Application.nativeApplicationVersion || '',
    installedBuild: Application.nativeBuildVersion || '',
    isPromptVisible: !dismissed && promptStatuses.includes(updateState.status),
    checkForUpdates,
    startPlayUpdate,
    completePlayUpdate,
    restartForOtaUpdate,
    openPlayStore,
    dismissPrompt: () => setDismissed(true),
    showPrompt: () => setDismissed(false),
  }), [
    checkForUpdates,
    completePlayUpdate,
    dismissed,
    openPlayStore,
    restartForOtaUpdate,
    startPlayUpdate,
    updateState,
  ]);

  return (
    <AppUpdateContext.Provider value={value}>
      {children}
    </AppUpdateContext.Provider>
  );
}

export const useAppUpdates = () => useContext(AppUpdateContext);
