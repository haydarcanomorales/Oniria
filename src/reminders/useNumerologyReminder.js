import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT,
  cancelAllNumerologyReminders,
  cancelNumerologyRemindersForOtherUsers,
  getNumerologyReminderIntent,
  isNumerologyReminderResponse,
  reconcileNumerologyReminder,
  setNumerologyReminderEnabled,
  setNumerologyReminderTime,
} from '../services/numerologyReminderService';
import {
  clearNumerologyReminderNavigation,
  flushNumerologyReminderNavigation,
  queueNumerologyReminderNavigation,
} from '../services/numerologyReminderNavigation';

const INITIAL_STATUS = {
  loading: true,
  enabled: false,
  permissionGranted: false,
  canAskAgain: true,
  permissionStatus: 'undetermined',
  hour: 9,
  minute: 0,
  reminderTimeLabel: '09:00',
};

export const useNumerologyReminder = user => {
  const userId = user?.uid || '';
  const currentUserIdRef = useRef(userId);
  const handledResponsesRef = useRef(new Set());
  const [status, setStatus] = useState(INITIAL_STATUS);

  useEffect(() => {
    currentUserIdRef.current = userId;
  }, [userId]);

  const refresh = useCallback(async () => {
    const requestedUserId = userId;
    const nextStatus = await reconcileNumerologyReminder(userId);
    if (currentUserIdRef.current !== requestedUserId) {
      if (currentUserIdRef.current) {
        await cancelNumerologyRemindersForOtherUsers(
          currentUserIdRef.current
        ).catch(() => null);
      } else {
        await cancelAllNumerologyReminders().catch(() => null);
      }
      return nextStatus;
    }
    setStatus(nextStatus);
    if (userId) flushNumerologyReminderNavigation(userId);
    return nextStatus;
  }, [userId]);

  const setEnabled = useCallback(async enabled => {
    if (!userId) return { ...INITIAL_STATUS, loading: false };
    setStatus(current => ({ ...current, loading: true }));
    try {
      const nextStatus = await setNumerologyReminderEnabled(userId, enabled);
      setStatus(nextStatus);
      return nextStatus;
    } catch (error) {
      setStatus(current => ({ ...current, loading: false }));
      throw error;
    }
  }, [userId]);

  const setTime = useCallback(async (hour, minute = 0) => {
    if (!userId) return { ...INITIAL_STATUS, loading: false };
    setStatus(current => ({ ...current, loading: true }));
    try {
      const nextStatus = await setNumerologyReminderTime(userId, hour, minute);
      setStatus(nextStatus);
      return nextStatus;
    } catch (error) {
      setStatus(current => ({ ...current, loading: false }));
      throw error;
    }
  }, [userId]);

  useEffect(() => {
    refresh().catch(error => {
      console.warn('No se pudo preparar el recordatorio numerológico:', error);
      setStatus({ ...INITIAL_STATUS, loading: false });
    });
  }, [refresh]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', appState => {
      if (appState === 'active') refresh().catch(() => null);
    });
    const stateSubscription = DeviceEventEmitter.addListener(
      NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT,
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
      if (!active || !isNumerologyReminderResponse(response)) return;
      const request = response.notification.request;
      const responseKey = `${request.identifier}:${response.notification.date}`;
      if (handledResponsesRef.current.has(responseKey)) return;
      handledResponsesRef.current.add(responseKey);
      const intent = getNumerologyReminderIntent(response);
      if (!intent) return;
      queueNumerologyReminderNavigation(intent);
      flushNumerologyReminderNavigation(currentUserIdRef.current);
      await Notifications.clearLastNotificationResponseAsync().catch(() => null);
    };
    const subscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);
    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => null);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (userId) {
      flushNumerologyReminderNavigation(userId);
      return;
    }
    clearNumerologyReminderNavigation();
    cancelAllNumerologyReminders().catch(() => null);
  }, [userId]);

  return { ...status, refresh, setEnabled, setTime };
};
