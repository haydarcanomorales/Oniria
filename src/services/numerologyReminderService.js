import * as Notifications from 'expo-notifications';
import { DeviceEventEmitter, Platform } from 'react-native';
import {
  USER_STORAGE_KEYS,
  readUserJsonById,
  writeUserJsonById,
} from './userStorage';

export const NUMEROLOGY_REMINDER_TYPE = 'numerology_daily';
export const NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT =
  'numerologyReminderStateChanged';

const STATE_SCHEMA_VERSION = 1;
const CHANNEL_ID = 'numerology-daily-v1';
const DEFAULT_HOUR = 9;
const DEFAULT_MINUTE = 0;

const isSupportedPlatform = () =>
  Platform.OS === 'android' || Platform.OS === 'ios';

const normalizeTime = (hour, minute) => {
  const normalizedHour = Number(hour);
  const normalizedMinute = Number(minute);
  if (
    !Number.isInteger(normalizedHour) ||
    normalizedHour < 0 ||
    normalizedHour > 23 ||
    !Number.isInteger(normalizedMinute) ||
    normalizedMinute < 0 ||
    normalizedMinute > 59
  ) {
    throw new Error('La hora elegida no es válida.');
  }
  return { hour: normalizedHour, minute: normalizedMinute };
};

const formatTime = (hour, minute) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

const normalizeState = value => {
  const stored = value && typeof value === 'object' ? value : {};
  let time;
  try {
    time = normalizeTime(stored.hour, stored.minute);
  } catch {
    time = { hour: DEFAULT_HOUR, minute: DEFAULT_MINUTE };
  }
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    enabled: stored.enabled === true,
    ...time,
    updatedAt: Number(stored.updatedAt || 0),
  };
};

const getPermissionState = async () => {
  if (!isSupportedPlatform()) {
    return { granted: false, canAskAgain: false, status: 'unsupported' };
  }
  const permission = await Notifications.getPermissionsAsync();
  return {
    granted: permission.granted === true,
    canAskAgain: permission.canAskAgain !== false,
    status: permission.status || 'undetermined',
  };
};

const ensureNotificationChannel = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Numerología diaria',
    description: 'Un recordatorio local para consultar tu ritmo numerológico.',
    importance: Notifications.AndroidImportance.DEFAULT,
    enableVibrate: false,
    showBadge: false,
    sound: null,
  });
};

const requestPermission = async () => {
  await ensureNotificationChannel();
  let permission = await getPermissionState();
  if (!permission.granted && permission.canAskAgain) {
    const requested = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: false },
    });
    permission = {
      granted: requested.granted === true,
      canAskAgain: requested.canAskAgain !== false,
      status: requested.status || 'denied',
    };
  }
  return permission;
};

const readState = async userId => normalizeState(await readUserJsonById(
  userId,
  USER_STORAGE_KEYS.numerologyReminderState,
  null
));

const writeState = async (userId, state) => {
  const nextState = {
    ...normalizeState(state),
    schemaVersion: STATE_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };
  await writeUserJsonById(
    userId,
    USER_STORAGE_KEYS.numerologyReminderState,
    nextState
  );
  return nextState;
};

const isReminderRequest = request =>
  request?.content?.data?.type === NUMEROLOGY_REMINDER_TYPE;

const cancelRequests = async requests => {
  await Promise.all(requests.map(request =>
    Notifications.cancelScheduledNotificationAsync(request.identifier)
  ));
};

export const cancelAllNumerologyReminders = async () => {
  if (!isSupportedPlatform()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(isReminderRequest));
};

export const cancelNumerologyRemindersForOtherUsers = async userId => {
  if (!isSupportedPlatform()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(request =>
    isReminderRequest(request) &&
    String(request.content.data?.ownerUserId || '') !== String(userId || '')
  ));
};

const cancelReminderForUser = async userId => {
  if (!isSupportedPlatform()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(request =>
    isReminderRequest(request) &&
    String(request.content.data?.ownerUserId || '') === String(userId || '')
  ));
};

const ensureScheduledReminder = async (userId, state) => {
  if (!state.enabled || !isSupportedPlatform()) return;
  await ensureNotificationChannel();
  const scheduleKey = `${state.hour}:${state.minute}`;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const userRequests = scheduled.filter(request =>
    isReminderRequest(request) &&
    String(request.content.data?.ownerUserId || '') === String(userId)
  );
  const isCurrent = userRequests.length === 1 &&
    userRequests[0].content.data?.scheduleKey === scheduleKey;
  if (isCurrent) return;

  await cancelRequests(userRequests);
  await Notifications.scheduleNotificationAsync({
    identifier: `lunentra-numerology-daily-${userId}`,
    content: {
      title: 'Tu ritmo numerológico de hoy ya está listo',
      body: 'Descubre tu día personal, prueba una microacción y guarda lo que observes.',
      data: {
        type: NUMEROLOGY_REMINDER_TYPE,
        ownerUserId: userId,
        scheduleKey,
      },
      sound: false,
      autoDismiss: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: state.hour,
      minute: state.minute,
      channelId: CHANNEL_ID,
    },
  });
};

const buildStatus = (state, permission) => ({
  loading: false,
  enabled: state.enabled && permission.granted,
  permissionGranted: permission.granted,
  canAskAgain: permission.canAskAgain,
  permissionStatus: permission.status,
  hour: state.hour,
  minute: state.minute,
  reminderTimeLabel: formatTime(state.hour, state.minute),
});

export const reconcileNumerologyReminder = async userId => {
  if (!userId) {
    await cancelAllNumerologyReminders();
    return buildStatus(
      normalizeState(null),
      { granted: false, canAskAgain: true, status: 'undetermined' }
    );
  }

  await cancelNumerologyRemindersForOtherUsers(userId);
  let state = await readState(userId);
  const permission = await getPermissionState();
  if (state.enabled && !permission.granted) {
    state = await writeState(userId, { ...state, enabled: false });
  }
  if (state.enabled) await ensureScheduledReminder(userId, state);
  else await cancelReminderForUser(userId);
  return buildStatus(state, permission);
};

export const setNumerologyReminderEnabled = async (userId, enabled) => {
  if (!userId) throw new Error('No hay una sesión activa.');
  let state = await readState(userId);
  if (!enabled) {
    state = await writeState(userId, { ...state, enabled: false });
    await cancelReminderForUser(userId);
    const status = buildStatus(state, await getPermissionState());
    DeviceEventEmitter.emit(NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT, status);
    return status;
  }

  const numerologyState = await readUserJsonById(
    userId,
    USER_STORAGE_KEYS.numerology,
    null
  );
  if (!numerologyState?.chart) {
    throw new Error('Primero crea tu carta numerológica.');
  }
  const permission = await requestPermission();
  if (!permission.granted) {
    state = await writeState(userId, { ...state, enabled: false });
    const status = buildStatus(state, permission);
    DeviceEventEmitter.emit(NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT, status);
    return status;
  }

  state = await writeState(userId, { ...state, enabled: true });
  try {
    await ensureScheduledReminder(userId, state);
  } catch (error) {
    state = await writeState(userId, { ...state, enabled: false });
    await cancelReminderForUser(userId).catch(() => null);
    throw error;
  }
  const status = buildStatus(state, permission);
  DeviceEventEmitter.emit(NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT, status);
  return status;
};

export const setNumerologyReminderTime = async (
  userId,
  hour,
  minute = 0
) => {
  if (!userId) throw new Error('No hay una sesión activa.');
  const time = normalizeTime(hour, minute);
  let state = await readState(userId);
  state = await writeState(userId, { ...state, ...time });
  if (state.enabled) await ensureScheduledReminder(userId, state);
  const status = buildStatus(state, await getPermissionState());
  DeviceEventEmitter.emit(NUMEROLOGY_REMINDER_STATE_CHANGED_EVENT, status);
  return status;
};

export const isNumerologyReminderResponse = response =>
  response?.notification?.request?.content?.data?.type ===
    NUMEROLOGY_REMINDER_TYPE;

export const getNumerologyReminderIntent = response => {
  if (!isNumerologyReminderResponse(response)) return null;
  const ownerUserId = String(
    response.notification.request.content.data?.ownerUserId || ''
  );
  return ownerUserId ? { ownerUserId, openedAt: Date.now() } : null;
};
