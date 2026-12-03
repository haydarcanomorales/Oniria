import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  DAILY_REMINDER_CONFIGS,
  cancelAllDailyReminders,
  cancelDailyRemindersForOtherUsers,
  getDailyReminderIntent,
  isDailyReminderResponse,
  reconcileDailyReminder,
  setDailyReminderEnabled,
  setDailyReminderTime,
} from '../services/dailyReflectionReminderService';
import {
  clearDailyReminderNavigation,
  flushDailyReminderNavigation,
  queueDailyReminderNavigation,
} from '../services/dailyReflectionReminderNavigation';

export const useDailyReflectionReminder = (user, kind) => {
  const config = DAILY_REMINDER_CONFIGS[kind];
  const userId = user?.uid || '';
  const currentUserIdRef = useRef(userId);
  const handledResponsesRef = useRef(new Set());
  const initialStatus = {
    loading: true,
    enabled: false,
    permissionGranted: false,
    canAskAgain: true,
    permissionStatus: 'undetermined',
    hour: config.defaultHour,
    minute: 0,
    reminderTimeLabel: `${String(config.defaultHour).padStart(2, '0')}:00`,
  };
  const [status, setStatus] = useState(initialStatus);

  useEffect(() => { currentUserIdRef.current = userId; }, [userId]);

  const refresh = useCallback(async () => {
    const requestedUserId = userId;
    const next = await reconcileDailyReminder(kind, userId);
    if (currentUserIdRef.current !== requestedUserId) {
      if (currentUserIdRef.current) await cancelDailyRemindersForOtherUsers(kind, currentUserIdRef.current).catch(() => null);
      else await cancelAllDailyReminders(kind).catch(() => null);
      return next;
    }
    setStatus(next);
    if (userId) flushDailyReminderNavigation(userId);
    return next;
  }, [kind, userId]);

  const setEnabled = useCallback(async enabled => {
    if (!userId) return { ...initialStatus, loading: false };
    setStatus(current => ({ ...current, loading: true }));
    try {
      const next = await setDailyReminderEnabled(kind, userId, enabled);
      setStatus(next);
      return next;
    } catch (error) {
      setStatus(current => ({ ...current, loading: false }));
      throw error;
    }
  }, [kind, userId]);

  const setTime = useCallback(async (hour, minute = 0) => {
    if (!userId) return { ...initialStatus, loading: false };
    setStatus(current => ({ ...current, loading: true }));
    try {
      const next = await setDailyReminderTime(kind, userId, hour, minute);
      setStatus(next);
      return next;
    } catch (error) {
      setStatus(current => ({ ...current, loading: false }));
      throw error;
    }
  }, [kind, userId]);

  useEffect(() => {
    refresh().catch(error => {
      console.warn(`No se pudo preparar el recordatorio ${kind}:`, error);
      setStatus({ ...initialStatus, loading: false });
    });
  }, [refresh]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', next => {
      if (next === 'active') refresh().catch(() => null);
    });
    const stateSubscription = DeviceEventEmitter.addListener(config.stateEvent, () => refresh().catch(() => null));
    return () => {
      appStateSubscription.remove();
      stateSubscription.remove();
    };
  }, [config.stateEvent, refresh]);

  useEffect(() => {
    let active = true;
    const handleResponse = async response => {
      if (!active || !isDailyReminderResponse(kind, response)) return;
      const request = response.notification.request;
      const key = `${request.identifier}:${response.notification.date}`;
      if (handledResponsesRef.current.has(key)) return;
      handledResponsesRef.current.add(key);
      const intent = getDailyReminderIntent(kind, response);
      if (!intent) return;
      queueDailyReminderNavigation(intent);
      flushDailyReminderNavigation(currentUserIdRef.current);
      await Notifications.clearLastNotificationResponseAsync().catch(() => null);
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    Notifications.getLastNotificationResponseAsync().then(handleResponse).catch(() => null);
    return () => {
      active = false;
      subscription.remove();
    };
  }, [kind]);

  useEffect(() => {
    if (userId) {
      flushDailyReminderNavigation(userId);
      return;
    }
    clearDailyReminderNavigation(kind);
    cancelAllDailyReminders(kind).catch(() => null);
  }, [kind, userId]);

  return { ...status, refresh, setEnabled, setTime };
};

