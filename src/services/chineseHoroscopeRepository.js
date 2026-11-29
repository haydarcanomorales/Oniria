import { DeviceEventEmitter } from 'react-native';
import { createProtectedCallable } from '../firebase/callable';
import {
  USER_STORAGE_KEYS,
  readUserJson,
  writeUserJson,
} from './userStorage';

const CHINESE_HOROSCOPE_CHANGED_EVENT = 'chineseHoroscopeChanged';
const STORAGE_SCHEMA_VERSION = 1;
const MAX_DAILY_CACHE_DAYS = 14;

const getChineseNatalReadingCallable = createProtectedCallable(
  'getChineseNatalReading',
  { timeout: 120000 }
);
const getChineseDailyReadingCallable = createProtectedCallable(
  'getChineseDailyReading',
  { timeout: 120000 }
);
const deleteChineseHoroscopeDataCallable = createProtectedCallable(
  'deleteChineseHoroscopeData',
  { timeout: 30000 }
);

const createEmptyState = () => ({
  schemaVersion: STORAGE_SCHEMA_VERSION,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  profile: null,
  natal: null,
  dailyByDate: {},
});

const normalizeState = value => {
  if (!value || typeof value !== 'object') return createEmptyState();

  return {
    ...createEmptyState(),
    ...value,
    schemaVersion: STORAGE_SCHEMA_VERSION,
    dailyByDate:
      value.dailyByDate && typeof value.dailyByDate === 'object'
        ? value.dailyByDate
        : {},
  };
};

const saveState = async state => {
  const nextState = {
    ...normalizeState(state),
    updatedAt: Date.now(),
  };
  await writeUserJson(USER_STORAGE_KEYS.chineseHoroscope, nextState);
  DeviceEventEmitter.emit(CHINESE_HOROSCOPE_CHANGED_EVENT, nextState);
  return nextState;
};

export const getLocalDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const loadChineseHoroscopeState = async () =>
  normalizeState(
    await readUserJson(
      USER_STORAGE_KEYS.chineseHoroscope,
      createEmptyState()
    )
  );

export const createChineseNatalReading = async profile => {
  const result = await getChineseNatalReadingCallable({
    birthDate: profile.birthDate,
    birthTime: profile.birthTime || '',
    yearBoundary: profile.yearBoundary || 'lunar_new_year',
  });
  const data = result.data;

  if (!data?.chart || !data?.reading) {
    throw new Error('La función no devolvió una carta china válida.');
  }

  const currentState = await loadChineseHoroscopeState();
  const natal = {
    cached: Boolean(data.cached),
    chart: data.chart,
    generatedAt: Number(data.generatedAt || Date.now()),
    reading: data.reading,
    source: data.source || 'generated',
  };
  const nextState = await saveState({
    ...currentState,
    profile: {
      birthDate: profile.birthDate,
      birthTime: profile.birthTime || '',
      birthTimeKnown: Boolean(profile.birthTime),
      yearBoundary: profile.yearBoundary || 'lunar_new_year',
    },
    natal,
    dailyByDate: {},
  });

  return { natal, state: nextState };
};

const trimDailyCache = dailyByDate => {
  const keys = Object.keys(dailyByDate).sort().slice(-MAX_DAILY_CACHE_DAYS);
  return Object.fromEntries(keys.map(key => [key, dailyByDate[key]]));
};

export const loadOrCreateChineseDailyReading = async ({
  force = false,
  state: providedState,
} = {}) => {
  const state = normalizeState(
    providedState || await loadChineseHoroscopeState()
  );
  const animalId = state.natal?.chart?.primary?.animalId;
  if (!animalId) {
    throw new Error('Primero crea tu perfil de horóscopo chino.');
  }

  const date = getLocalDateKey();
  const existing = state.dailyByDate[date];
  if (!force && existing?.context && existing?.reading) {
    return { daily: existing, state };
  }

  const result = await getChineseDailyReadingCallable({ animalId, date });
  const data = result.data;
  if (!data?.context || !data?.reading) {
    throw new Error('La función no devolvió una lectura diaria válida.');
  }

  const daily = {
    cached: Boolean(data.cached),
    context: data.context,
    generatedAt: Number(data.generatedAt || Date.now()),
    reading: data.reading,
    source: data.source || 'generated',
  };
  const nextState = await saveState({
    ...state,
    dailyByDate: trimDailyCache({
      ...state.dailyByDate,
      [date]: daily,
    }),
  });

  return { daily, state: nextState };
};

export const clearChineseHoroscopeState = async () =>
  saveState(createEmptyState());

export const deleteChineseHoroscopeData = async () => {
  await deleteChineseHoroscopeDataCallable({});
  return clearChineseHoroscopeState();
};

export const saveChineseDailyReflection = async (date, reflection) => {
  const state = await loadChineseHoroscopeState();
  const daily = state.dailyByDate?.[date];
  if (!daily?.context || !daily?.reading) {
    throw new Error('No existe una lectura para guardar esta reflexión.');
  }

  const nextDaily = {
    ...daily,
    reflection: String(reflection || '').trim().slice(0, 600),
    reflectionUpdatedAt: Date.now(),
  };
  const nextState = await saveState({
    ...state,
    dailyByDate: {
      ...state.dailyByDate,
      [date]: nextDaily,
    },
  });

  return { daily: nextDaily, state: nextState };
};

export const subscribeToChineseHoroscope = listener =>
  DeviceEventEmitter.addListener(CHINESE_HOROSCOPE_CHANGED_EVENT, listener);

export const serializeChineseReadingForReport = (reading, title = '') => {
  if (!reading || typeof reading !== 'object') return '';
  const parts = [title];

  Object.values(reading).forEach(value => {
    if (Array.isArray(value)) parts.push(...value);
    else if (typeof value === 'string') parts.push(value);
  });

  return parts.filter(Boolean).join('\n\n').slice(0, 12000);
};
