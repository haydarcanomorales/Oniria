import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  CHINESE_HOROSCOPE_REMINDER_STATE_CHANGED_EVENT,
  cancelAllChineseHoroscopeReminders,
  cancelChineseHoroscopeRemindersForOtherUsers,
  getChineseHoroscopeReminderIntent,
  isChineseHoroscopeReminderResponse,
  reconcileChineseHoroscopeReminder,
  setChineseHoroscopeReminderEnabled,
  setChineseHoroscopeReminderTime,
} from '../services/chineseHoroscopeReminderService';
import {
  clearChineseHoroscopeReminderNavigation,
  flushChineseHoroscopeReminderNavigation,
  queueChineseHoroscopeReminderNavigation,
} from '../services/chineseHoroscopeReminderNavigation';

const INITIAL_STATUS = {
  loading: true,
  enabled: false,
  permissionGranted: false,
  canAskAgain: true,
  permissionStatus: 'undetermined',
  hour: 8,
  minute: 0,
  reminderTimeLabel: '08:00',
};

export const useChineseHoroscopeReminder = user => {
  const userId = user?.uid || '';
  const currentUserIdRef = useRef(userId);
  const handledResponsesRef = useRef(new Set());
  const [status, setStatus] = useState(INITIAL_STATUS);

  useEffect(() => {
    currentUserIdRef.current = userId;
  }, [userId]);

  const refresh = useCallback(async () => {
    const requestedUserId = userId;
    const nextStatus = await reconcileChineseHoroscopeReminder(userId);

    if (currentUserIdRef.current !== requestedUserId) {
      if (currentUserIdRef.current) {
        await cancelChineseHoroscopeRemindersForOtherUsers(
          currentUserIdRef.current
        ).catch(() => null);
      } else {
        await cancelAllChineseHoroscopeReminders().catch(() => null);
      }
      return nextStatus;
    }

    setStatus(nextStatus);
    if (userId) flushChineseHoroscopeReminderNavigation(userId);
    return nextStatus;
  }, [userId]);

  const setEnabled = useCallback(async enabled => {
    if (!userId) return { ...INITIAL_STATUS, loading: false };
    setStatus(current => ({ ...current, loading: true }));

    try {
      const nextStatus = await setChineseHoroscopeReminderEnabled(
        userId,
        enabled
      );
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
      const nextStatus = await setChineseHoroscopeReminderTime(
        userId,
        hour,
        minute
      );
      setStatus(nextStatus);
      return nextStatus;
    } catch (error) {
      setStatus(current => ({ ...current, loading: false }));
      throw error;
    }
  }, [userId]);

  useEffect(() => {
    refresh().catch(error => {
      console.warn('No se pudo preparar el recordatorio chino:', error);
      setStatus({ ...INITIAL_STATUS, loading: false });
    });
  }, [refresh]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh().catch(() => null);
    });
    const stateSubscription = DeviceEventEmitter.addListener(
      CHINESE_HOROSCOPE_REMINDER_STATE_CHANGED_EVENT,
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
      if (!active || !isChineseHoroscopeReminderResponse(response)) return;

      const request = response.notification.request;
      const responseKey = `${request.identifier}:${response.notification.date}`;
      if (handledResponsesRef.current.has(responseKey)) return;
      handledResponsesRef.current.add(responseKey);

      const intent = getChineseHoroscopeReminderIntent(response);
      if (!intent) return;
      queueChineseHoroscopeReminderNavigation(intent);
      flushChineseHoroscopeReminderNavigation(currentUserIdRef.current);
      await Notifications.clearLastNotificationResponseAsync().catch(() => null);
    };

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);
    Notifications.getLastNotificationResponseAsync()
      .then(handleResponse)
      .catch(() => null);

    return () => {
      active = false;
      responseSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (userId) {
      flushChineseHoroscopeReminderNavigation(userId);
      return;
    }

    clearChineseHoroscopeReminderNavigation();
    cancelAllChineseHoroscopeReminders().catch(() => null);
  }, [userId]);

  return { ...status, refresh, setEnabled, setTime };
};
