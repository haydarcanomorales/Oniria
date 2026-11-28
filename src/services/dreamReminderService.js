import * as Notifications from 'expo-notifications';
import { DeviceEventEmitter, Platform } from 'react-native';
import { getInstallationId } from './installationId';
import {
  USER_STORAGE_KEYS,
  readUserJsonById,
  writeUserJsonById,
} from './userStorage';

export const DREAM_REMINDER_TYPE = 'dream_reminder';
export const DREAM_REMINDER_STATE_CHANGED_EVENT =
  'dreamReminderStateChanged';

const STATE_SCHEMA_VERSION = 1;
const CHANNEL_ID = 'dream-reminders-v1';
const DEFAULT_REMINDER_MINUTE = 10 * 60;
const MIN_ADAPTIVE_MINUTE = 8 * 60;
const MAX_ADAPTIVE_MINUTE = 21 * 60;
const MIN_ORGANIC_SAMPLES = 10;
const DOMINANT_WINDOW_MINUTES = 2 * 60;
const DOMINANT_WINDOW_SHARE = 0.6;
const SAMPLE_LIMIT = 30;
const REMINDER_INFLUENCE_MS = 2 * 60 * 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;

// Expo usa 1 para domingo y 7 para sábado. Cada pareja deja al menos 48 horas.
const WEEKDAY_PAIRS = [
  [2, 5],
  [3, 6],
  [4, 7],
];

const REMINDER_MESSAGES = [
  {
    title: '¿Recuerdas lo que soñaste?',
    body: 'Una escena, una persona o una emoción basta. Escríbela y explora otra perspectiva.',
  },
  {
    title: 'Antes de que se desvanezca',
    body: 'Cuenta lo que todavía recuerdes de tu sueño y deja que Lunentra te ofrezca otra mirada.',
  },
  {
    title: 'Quizá aún quede una imagen',
    body: 'Un detalle extraño o una sensación es suficiente para comenzar tu interpretación.',
  },
];

const createEmptyState = installationId => ({
  schemaVersion: STATE_SCHEMA_VERSION,
  enabled: false,
  installationId: installationId || '',
  lastReminderOpenedAt: 0,
  samples: [],
  updatedAt: 0,
});

const normalizeMinute = value => {
  const minute = Number(value);
  if (!Number.isFinite(minute)) return null;
  const rounded = Math.round(minute);
  return rounded >= 0 && rounded < MINUTES_PER_DAY ? rounded : null;
};

const normalizeSample = sample => {
  if (!sample || typeof sample !== 'object') return null;

  const completedAt = Number(sample.completedAt || 0);
  const localMinute = normalizeMinute(sample.localMinute);
  if (!completedAt || localMinute === null) return null;

  return {
    dreamId: String(sample.dreamId || ''),
    completedAt,
    localMinute,
    source: sample.source === 'reminder' ? 'reminder' : 'organic',
    timezoneOffsetMinutes: Number(sample.timezoneOffsetMinutes || 0),
  };
};

const normalizeState = (value, installationId) => {
  const state = value && typeof value === 'object' ? value : {};
  const samples = Array.isArray(state.samples)
    ? state.samples.map(normalizeSample).filter(Boolean).slice(-SAMPLE_LIMIT)
    : [];

  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    enabled: state.enabled === true,
    installationId: installationId || String(state.installationId || ''),
    lastReminderOpenedAt: Number(state.lastReminderOpenedAt || 0),
    samples,
    updatedAt: Number(state.updatedAt || 0),
  };
};

const hashString = value => {
  let hash = 2166136261;
  const text = String(value || '');

  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
};

const circularOffset = (minute, startMinute) =>
  (minute - startMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY;

const roundToQuarterHour = minute =>
  Math.round(minute / 15) * 15 % MINUTES_PER_DAY;

const formatMinute = minute => {
  const normalized = (minute + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

export const calculateReminderTiming = samples => {
  const organicSamples = (Array.isArray(samples) ? samples : [])
    .map(normalizeSample)
    .filter(sample => sample?.source === 'organic');

  if (organicSamples.length < MIN_ORGANIC_SAMPLES) {
    return {
      mode: 'initial',
      minuteOfDay: DEFAULT_REMINDER_MINUTE,
      organicSampleCount: organicSamples.length,
    };
  }

  let bestWindow = null;

  for (let startMinute = 0; startMinute < MINUTES_PER_DAY; startMinute += 15) {
    const offsets = organicSamples
      .map(sample => circularOffset(sample.localMinute, startMinute))
      .filter(offset => offset < DOMINANT_WINDOW_MINUTES)
      .sort((left, right) => left - right);

    if (!bestWindow || offsets.length > bestWindow.offsets.length) {
      bestWindow = { startMinute, offsets };
    }
  }

  const dominantShare = bestWindow.offsets.length / organicSamples.length;
  if (dominantShare < DOMINANT_WINDOW_SHARE) {
    return {
      mode: 'initial',
      minuteOfDay: DEFAULT_REMINDER_MINUTE,
      organicSampleCount: organicSamples.length,
    };
  }

  const middleIndex = Math.floor(bestWindow.offsets.length / 2);
  const medianOffset = bestWindow.offsets.length % 2 === 0
    ? Math.round(
      (bestWindow.offsets[middleIndex - 1] + bestWindow.offsets[middleIndex]) / 2
    )
    : bestWindow.offsets[middleIndex];
  const minuteOfDay = roundToQuarterHour(
    (bestWindow.startMinute + medianOffset) % MINUTES_PER_DAY
  );

  if (
    minuteOfDay < MIN_ADAPTIVE_MINUTE ||
    minuteOfDay > MAX_ADAPTIVE_MINUTE
  ) {
    return {
      mode: 'initial',
      minuteOfDay: DEFAULT_REMINDER_MINUTE,
      organicSampleCount: organicSamples.length,
    };
  }

  return {
    mode: 'adaptive',
    minuteOfDay,
    organicSampleCount: organicSamples.length,
    dominantShare,
  };
};

const getPermissionState = async () => {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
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
    name: 'Recordatorios de sueños',
    description: 'Dos recordatorios semanales para interpretar tus sueños.',
    importance: Notifications.AndroidImportance.DEFAULT,
    enableVibrate: false,
    showBadge: false,
    sound: null,
  });
};

export const requestDreamReminderPermission = async () => {
  await ensureNotificationChannel();
  let permission = await getPermissionState();

  if (!permission.granted && permission.canAskAgain) {
    const requested = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: false,
      },
    });
    permission = {
      granted: requested.granted === true,
      canAskAgain: requested.canAskAgain !== false,
      status: requested.status || 'denied',
    };
  }

  return permission;
};

const readState = async userId => {
  const installationId = await getInstallationId();
  const stored = await readUserJsonById(
    userId,
    USER_STORAGE_KEYS.dreamReminderState,
    null
  );
  return normalizeState(stored, installationId);
};

const writeState = async (userId, state) => {
  const nextState = {
    ...state,
    schemaVersion: STATE_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };
  await writeUserJsonById(
    userId,
    USER_STORAGE_KEYS.dreamReminderState,
    nextState
  );
  return nextState;
};

const isDreamReminderRequest = request =>
  request?.content?.data?.type === DREAM_REMINDER_TYPE;

const cancelRequests = async requests => {
  await Promise.all(
    requests.map(request =>
      Notifications.cancelScheduledNotificationAsync(request.identifier)
    )
  );
};

export const cancelAllDreamReminders = async () => {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(scheduled.filter(isDreamReminderRequest));
};

export const cancelDreamRemindersForOtherUsers = async userId => {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(
    scheduled.filter(request =>
      isDreamReminderRequest(request) &&
      String(request.content.data?.ownerUserId || '') !== String(userId || '')
    )
  );
};

const cancelDreamRemindersForUser = async userId => {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await cancelRequests(
    scheduled.filter(request =>
      isDreamReminderRequest(request) &&
      String(request.content.data?.ownerUserId || '') === String(userId || '')
    )
  );
};

const getWeekdayPair = (userId, installationId) =>
  WEEKDAY_PAIRS[
    hashString(`${userId}:${installationId}`) % WEEKDAY_PAIRS.length
  ];

const getScheduleDefinition = (userId, state) => {
  const timing = calculateReminderTiming(state.samples);
  const weekdays = getWeekdayPair(userId, state.installationId);
  const hour = Math.floor(timing.minuteOfDay / 60);
  const minute = timing.minuteOfDay % 60;

  return {
    timing,
    weekdays,
    schedules: weekdays.map(weekday => ({
      weekday,
      hour,
      minute,
      key: `${weekday}:${hour}:${minute}:${timing.mode}`,
    })),
  };
};

const ensureScheduledReminders = async (userId, state) => {
  if (!state.enabled) return state;

  await ensureNotificationChannel();
  const definition = getScheduleDefinition(userId, state);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const userRequests = scheduled.filter(request =>
    isDreamReminderRequest(request) &&
    String(request.content.data?.ownerUserId || '') === String(userId)
  );
  const expectedKeys = new Set(definition.schedules.map(item => item.key));
  const existingKeys = new Set(
    userRequests.map(request => String(request.content.data?.scheduleKey || ''))
  );
  const alreadyCurrent =
    userRequests.length === definition.schedules.length &&
    definition.schedules.every(item => existingKeys.has(item.key));

  if (alreadyCurrent) return state;

  await cancelRequests(userRequests);

  await Promise.all(definition.schedules.map(async (schedule, index) => {
    const messageIndex = (
      hashString(`${state.installationId}:${schedule.weekday}`) + index
    ) % REMINDER_MESSAGES.length;
    const message = REMINDER_MESSAGES[messageIndex];

    await Notifications.scheduleNotificationAsync({
      identifier:
        `lunentra-dream-${hashString(userId)}-${schedule.weekday}`,
      content: {
        title: message.title,
        body: message.body,
        data: {
          type: DREAM_REMINDER_TYPE,
          ownerUserId: userId,
          installationId: state.installationId,
          scheduleKey: schedule.key,
        },
        sound: false,
        autoDismiss: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: schedule.weekday,
        hour: schedule.hour,
        minute: schedule.minute,
        channelId: CHANNEL_ID,
      },
    });
  }));

  return state;
};

const buildStatus = (state, permission) => {
  const timing = calculateReminderTiming(state.samples);
  return {
    loading: false,
    enabled: state.enabled && permission.granted,
    permissionGranted: permission.granted,
    canAskAgain: permission.canAskAgain,
    permissionStatus: permission.status,
    mode: timing.mode,
    organicSampleCount: timing.organicSampleCount,
    reminderTimeLabel: formatMinute(timing.minuteOfDay),
  };
};

export const reconcileDreamReminders = async userId => {
  if (!userId) {
    await cancelAllDreamReminders();
    return {
      loading: false,
      enabled: false,
      permissionGranted: false,
      canAskAgain: true,
      permissionStatus: 'undetermined',
      mode: 'initial',
      organicSampleCount: 0,
      reminderTimeLabel: formatMinute(DEFAULT_REMINDER_MINUTE),
    };
  }

  await cancelDreamRemindersForOtherUsers(userId);
  let state = await readState(userId);
  const permission = await getPermissionState();

  if (state.enabled && !permission.granted) {
    state = await writeState(userId, { ...state, enabled: false });
  }

  if (state.enabled) {
    await ensureScheduledReminders(userId, state);
  } else {
    await cancelDreamRemindersForUser(userId);
  }

  return buildStatus(state, permission);
};

export const setDreamRemindersEnabled = async (userId, enabled) => {
  if (!userId) throw new Error('No hay una sesión activa.');

  let state = await readState(userId);

  if (!enabled) {
    state = await writeState(userId, { ...state, enabled: false });
    await reconcileDreamReminders(userId);
    DeviceEventEmitter.emit(DREAM_REMINDER_STATE_CHANGED_EVENT);
    return buildStatus(state, await getPermissionState());
  }

  const permission = await requestDreamReminderPermission();
  if (!permission.granted) {
    state = await writeState(userId, { ...state, enabled: false });
    DeviceEventEmitter.emit(DREAM_REMINDER_STATE_CHANGED_EVENT);
    return buildStatus(state, permission);
  }

  state = await writeState(userId, { ...state, enabled: true });

  try {
    await ensureScheduledReminders(userId, state);
  } catch (error) {
    await writeState(userId, { ...state, enabled: false });
    await cancelDreamRemindersForUser(userId).catch(() => null);
    throw error;
  }

  const status = buildStatus(state, permission);
  DeviceEventEmitter.emit(DREAM_REMINDER_STATE_CHANGED_EVENT, status);
  return status;
};

export const isDreamReminderResponse = response =>
  response?.notification?.request?.content?.data?.type === DREAM_REMINDER_TYPE;

export const markDreamReminderOpened = async response => {
  if (!isDreamReminderResponse(response)) return null;

  const data = response.notification.request.content.data || {};
  const ownerUserId = String(data.ownerUserId || '');
  if (!ownerUserId) return null;

  const state = await readState(ownerUserId);
  await writeState(ownerUserId, {
    ...state,
    lastReminderOpenedAt: Date.now(),
  });

  return { ownerUserId, openedAt: Date.now() };
};

export const recordDreamInterpretationCompleted = async ({
  userId,
  dreamId,
  completedAt = Date.now(),
}) => {
  if (!userId || !dreamId) return false;

  const state = await readState(userId);
  if (!state.enabled) return false;
  if (state.samples.some(sample => sample.dreamId === String(dreamId))) {
    return false;
  }

  const previousTiming = calculateReminderTiming(state.samples);
  const date = new Date(completedAt);
  const source =
    state.lastReminderOpenedAt > 0 &&
    completedAt - state.lastReminderOpenedAt <= REMINDER_INFLUENCE_MS
      ? 'reminder'
      : 'organic';
  const samples = [
    ...state.samples,
    {
      dreamId: String(dreamId),
      completedAt,
      localMinute: date.getHours() * 60 + date.getMinutes(),
      source,
      timezoneOffsetMinutes: date.getTimezoneOffset(),
    },
  ].slice(-SAMPLE_LIMIT);
  const nextState = await writeState(userId, {
    ...state,
    lastReminderOpenedAt: 0,
    samples,
  });
  const nextTiming = calculateReminderTiming(samples);

  if (
    previousTiming.mode !== nextTiming.mode ||
    previousTiming.minuteOfDay !== nextTiming.minuteOfDay
  ) {
    await ensureScheduledReminders(userId, nextState);
  }

  DeviceEventEmitter.emit(DREAM_REMINDER_STATE_CHANGED_EVENT);
  return true;
};

export const configureDreamReminderPresentation = () => {
  Notifications.setNotificationHandler({
    handleNotification: async notification => {
      const showChineseDaily =
        notification?.request?.content?.data?.type ===
        'chinese_horoscope_daily';

      return {
        shouldShowBanner: showChineseDaily,
        shouldShowList: showChineseDaily,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    },
  });
};
