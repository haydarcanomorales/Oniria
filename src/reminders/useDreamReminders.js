import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  DREAM_REMINDER_STATE_CHANGED_EVENT,
  cancelAllDreamReminders,
  cancelDreamRemindersForOtherUsers,
  configureDreamReminderPresentation,
  isDreamReminderResponse,
  markDreamReminderOpened,
  reconcileDreamReminders,
  setDreamRemindersEnabled,
} from '../services/dreamReminderService';
import {
  clearDreamReminderNavigation,
  flushDreamReminderNavigation,
  queueDreamReminderNavigation,
} from '../services/dreamReminderNavigation';

const INITIAL_STATUS = {
  loading: true,
  enabled: false,
  permissionGranted: false,
  canAskAgain: true,
  permissionStatus: 'undetermined',
  mode: 'initial',
  organicSampleCount: 0,
  reminderTimeLabel: '10:00',
};

configureDreamReminderPresentation();

export const useDreamReminders = user => {
  const userId = user?.uid || '';
  const currentUserIdRef = useRef(userId);
  const handledResponsesRef = useRef(new Set());
  const [status, setStatus] = useState(INITIAL_STATUS);

  useEffect(() => {
    currentUserIdRef.current = userId;
  }, [userId]);

  const refresh = useCallback(async () => {
    const requestedUserId = userId;
    const nextStatus = await reconcileDreamReminders(userId);

    if (currentUserIdRef.current !== requestedUserId) {
      if (currentUserIdRef.current) {
        await cancelDreamRemindersForOtherUsers(
          currentUserIdRef.current
        ).catch(() => null);
      } else {
        await cancelAllDreamReminders().catch(() => null);
      }
      return nextStatus;
    }

    setStatus(nextStatus);
    if (userId) flushDreamReminderNavigation(userId);
    return nextStatus;
  }, [userId]);

  const setEnabled = useCallback(async enabled => {
    if (!userId) return { ...INITIAL_STATUS, loading: false };
    setStatus(current => ({ ...current, loading: true }));

    try {
      const nextStatus = await setDreamRemindersEnabled(userId, enabled);
      setStatus(nextStatus);
      return nextStatus;
    } catch (error) {
      setStatus(current => ({ ...current, loading: false }));
      throw error;
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    setStatus(current => ({ ...current, loading: true }));
    refresh().catch(error => {
      console.warn('No se pudieron preparar los recordatorios:', error);
      if (active) setStatus({ ...INITIAL_STATUS, loading: false });
    });

    return () => {
      active = false;
    };
  }, [refresh]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') return;
      refresh().catch(error => {
        console.warn('No se pudieron actualizar los recordatorios:', error);
      });
    });
    const stateSubscription = DeviceEventEmitter.addListener(
      DREAM_REMINDER_STATE_CHANGED_EVENT,
      () => refresh().catch(() => null)
    );

    return () => {
      appStateSubscription.remove();
      stateSubscription.remove();
    };
  }, [refresh]);

  useEffect(() => {
    let active = true;

    const handleResponse = async response => {
      if (!active || !isDreamReminderResponse(response)) return;

      const request = response.notification.request;
      const responseKey = `${request.identifier}:${response.notification.date}`;
      if (handledResponsesRef.current.has(responseKey)) return;
      handledResponsesRef.current.add(responseKey);

      const intent = await markDreamReminderOpened(response).catch(error => {
        console.warn('No se pudo registrar la apertura del recordatorio:', error);
        return null;
      });
      if (!intent) return;

      queueDreamReminderNavigation(intent);
      flushDreamReminderNavigation(currentUserIdRef.current);
      await Notifications.clearLastNotificationResponseAsync().catch(() => null);
    };

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);

    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(error => {
        console.warn('No se pudo leer la notificación inicial:', error);
      });

    return () => {
      active = false;
      responseSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (userId) {
      flushDreamReminderNavigation(userId);
      return;
    }

    clearDreamReminderNavigation();
    cancelAllDreamReminders().catch(error => {
      console.warn('No se pudieron cancelar los recordatorios anteriores:', error);
    });
  }, [userId]);

  return {
    ...status,
    refresh,
    setEnabled,
  };
};
