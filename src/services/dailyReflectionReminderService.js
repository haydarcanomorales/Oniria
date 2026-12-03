import * as Notifications from 'expo-notifications';
import { DeviceEventEmitter, Platform } from 'react-native';
import {
  USER_STORAGE_KEYS,
  readUserJsonById,
  writeUserJsonById,
} from './userStorage';

export const DAILY_REMINDER_CONFIGS = {
  pulse: {
    type: 'pulse_daily',
    stateEvent: 'pulseReminderStateChanged',
    keyFactory: USER_STORAGE_KEYS.pulseReminderState,
    defaultHour: 19,
    channelId: 'pulse-daily-v1',
    channelName: 'Pulso diario',
    channelDescription: 'Un recordatorio local para observar cómo estás.',
    title: 'Un minuto para observarte',
    body: 'Haz tu Pulso cuando te venga bien. No necesitas mantener una racha.',
    route: 'Pulso',
    source: 'pulse_reminder',
  },
  personalSky: {
    type: 'personal_sky_daily',
    stateEvent: 'personalSkyReminderStateChanged',
    keyFactory: USER_STORAGE_KEYS.personalSkyReminderState,
    defaultHour: 8,
    channelId: 'personal-sky-daily-v1',
    channelName: 'Cielo personal diario',
    channelDescription: 'Un recordatorio local para consultar tu tema simbólico del día.',
    title: 'Tu cielo personal de hoy está listo',
    body: 'Observa el tema del día y decide por ti si te resulta reconocible.',
    route: 'CieloPersonal',
    source: 'personal_sky_reminder',
  },
};

const isSupportedPlatform = () => Platform.OS === 'android' || Platform.OS === 'ios';
const getConfig = kind => {
  const config = DAILY_REMINDER_CONFIGS[kind];
  if (!config) throw new Error('El tipo de recordatorio no es válido.');
  return config;
};
const normalizeTime = (hour, minute) => {
  const normalizedHour = Number(hour);
  const normalizedMinute = Number(minute);
  if (!Number.isInteger(normalizedHour) || normalizedHour < 0 || normalizedHour > 23 ||
      !Number.isInteger(normalizedMinute) || normalizedMinute < 0 || normalizedMinute > 59) {
    throw new Error('La hora elegida no es válida.');
  }
  return { hour: normalizedHour, minute: normalizedMinute };
};
const formatTime = (hour, minute) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

const normalizeState = (kind, value) => {
  const config = getConfig(kind);
  const stored = value && typeof value === 'object' ? value : {};
  let time;
  try {
    time = normalizeTime(stored.hour, stored.minute);
  } catch {
    time = { hour: config.defaultHour, minute: 0 };
  }
  return { schemaVersion: 1, enabled: stored.enabled === true, ...time, updatedAt: Number(stored.updatedAt || 0) };
};

const getPermissionState = async () => {
  if (!isSupportedPlatform()) return { granted: false, canAskAgain: false, status: 'unsupported' };
  const permission = await Notifications.getPermissionsAsync();
  return {
    granted: permission.granted === true,
    canAskAgain: permission.canAskAgain !== false,
    status: permission.status || 'undetermined',
  };
};

const ensureChannel = async kind => {
  const config = getConfig(kind);
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(config.channelId, {
    name: config.channelName,
    description: config.channelDescription,
    importance: Notifications.AndroidImportance.DEFAULT,
    enableVibrate: false,
    showBadge: false,
    sound: null,
  });
};

const requestPermission = async kind => {
  await ensureChannel(kind);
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

const readState = async (kind, userId) => {
  const config = getConfig(kind);
  return normalizeState(kind, await readUserJsonById(userId, config.keyFactory, null));
};
const writeState = async (kind, userId, state) => {
  const config = getConfig(kind);
  const next = { ...normalizeState(kind, state), updatedAt: Date.now() };
  await writeUserJsonById(userId, config.keyFactory, next);
  return next;
};
const isRequest = (kind, request) =>
  request?.content?.data?.type === getConfig(kind).type;
const cancelRequests = requests => Promise.all(requests.map(request =>
  Notifications.cancelScheduledNotificationAsync(request.identifier)
));

export const cancelAllDailyReminders = async kind => {
  if (!isSupportedPlatform()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(request => isRequest(kind, request)));
};

export const cancelDailyRemindersForOtherUsers = async (kind, userId) => {
  if (!isSupportedPlatform()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(request =>
    isRequest(kind, request) && String(request.content.data?.ownerUserId || '') !== String(userId || '')
  ));
};

const cancelForUser = async (kind, userId) => {
  if (!isSupportedPlatform()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(request =>
    isRequest(kind, request) && String(request.content.data?.ownerUserId || '') === String(userId || '')
  ));
};

const ensureScheduled = async (kind, userId, state) => {
  const config = getConfig(kind);
  if (!state.enabled || !isSupportedPlatform()) return;
  await ensureChannel(kind);
  const scheduleKey = `${state.hour}:${state.minute}`;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const current = scheduled.filter(request =>
    isRequest(kind, request) && String(request.content.data?.ownerUserId || '') === String(userId)
  );
  if (current.length === 1 && current[0].content.data?.scheduleKey === scheduleKey) return;
  await cancelRequests(current);
  await Notifications.scheduleNotificationAsync({
    identifier: `lunentra-${config.type}-${userId}`,
    content: {
      title: config.title,
      body: config.body,
      data: { type: config.type, ownerUserId: userId, scheduleKey },
      sound: false,
      autoDismiss: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: state.hour,
      minute: state.minute,
      channelId: config.channelId,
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

export const reconcileDailyReminder = async (kind, userId) => {
  if (!userId) {
    await cancelAllDailyReminders(kind);
    return buildStatus(normalizeState(kind, null), { granted: false, canAskAgain: true, status: 'undetermined' });
  }
  await cancelDailyRemindersForOtherUsers(kind, userId);
  let state = await readState(kind, userId);
  const permission = await getPermissionState();
  if (state.enabled && !permission.granted) state = await writeState(kind, userId, { ...state, enabled: false });
  if (state.enabled) await ensureScheduled(kind, userId, state);
  else await cancelForUser(kind, userId);
  return buildStatus(state, permission);
};

export const setDailyReminderEnabled = async (kind, userId, enabled) => {
  const config = getConfig(kind);
  if (!userId) throw new Error('No hay una sesión activa.');
  let state = await readState(kind, userId);
  if (!enabled) {
    state = await writeState(kind, userId, { ...state, enabled: false });
    await cancelForUser(kind, userId);
    const status = buildStatus(state, await getPermissionState());
    DeviceEventEmitter.emit(config.stateEvent, status);
    return status;
  }
  if (kind === 'personalSky') {
    const sky = await readUserJsonById(userId, USER_STORAGE_KEYS.personalSky, null);
    if (!sky?.chart) throw new Error('Primero crea tu cielo personal.');
  }
  const permission = await requestPermission(kind);
  if (!permission.granted) {
    state = await writeState(kind, userId, { ...state, enabled: false });
    const status = buildStatus(state, permission);
    DeviceEventEmitter.emit(config.stateEvent, status);
    return status;
  }
  state = await writeState(kind, userId, { ...state, enabled: true });
  try {
    await ensureScheduled(kind, userId, state);
  } catch (error) {
    state = await writeState(kind, userId, { ...state, enabled: false });
    await cancelForUser(kind, userId).catch(() => null);
    throw error;
  }
  const status = buildStatus(state, permission);
  DeviceEventEmitter.emit(config.stateEvent, status);
  return status;
};

export const setDailyReminderTime = async (kind, userId, hour, minute = 0) => {
  const config = getConfig(kind);
  if (!userId) throw new Error('No hay una sesión activa.');
  const time = normalizeTime(hour, minute);
  let state = await readState(kind, userId);
  state = await writeState(kind, userId, { ...state, ...time });
  if (state.enabled) await ensureScheduled(kind, userId, state);
  const status = buildStatus(state, await getPermissionState());
  DeviceEventEmitter.emit(config.stateEvent, status);
  return status;
};

export const isDailyReminderResponse = (kind, response) =>
  response?.notification?.request?.content?.data?.type === getConfig(kind).type;

export const getDailyReminderIntent = (kind, response) => {
  if (!isDailyReminderResponse(kind, response)) return null;
  const ownerUserId = String(response.notification.request.content.data?.ownerUserId || '');
  return ownerUserId ? { kind, ownerUserId, openedAt: Date.now() } : null;
};

