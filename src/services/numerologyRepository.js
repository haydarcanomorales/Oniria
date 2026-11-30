import { DeviceEventEmitter } from 'react-native';
import {
  NUMEROLOGY_CALCULATION_VERSION,
  NUMEROLOGY_CONTENT_VERSION,
  buildNumerologyFallback,
  calculateNumerologyChart,
  cleanNumerologyDisplayName,
  getPublicNumerologyChart,
} from '../domain/numerology';
import { createProtectedCallable } from '../firebase/callable';
import {
  USER_STORAGE_KEYS,
  readUserJson,
  writeUserJson,
} from './userStorage';

const NUMEROLOGY_CHANGED_EVENT = 'numerologyChanged';
const STORAGE_SCHEMA_VERSION = 2;
const MAX_DAILY_REFLECTIONS = 42;

const getNumerologyReadingCallable = createProtectedCallable(
  'getNumerologyReading',
  { timeout: 120000 }
);
const deleteNumerologyDataCallable = createProtectedCallable(
  'deleteNumerologyData',
  { timeout: 30000 }
);

const createEmptyState = () => ({
  schemaVersion: STORAGE_SCHEMA_VERSION,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  profile: null,
  chart: null,
  reading: null,
  dailyReflections: {},
});

const normalizeState = value => {
  if (!value || typeof value !== 'object') return createEmptyState();
  return {
    ...createEmptyState(),
    ...value,
    schemaVersion: STORAGE_SCHEMA_VERSION,
    dailyReflections:
      value.dailyReflections && typeof value.dailyReflections === 'object'
        ? value.dailyReflections
        : {},
  };
};

const saveState = async state => {
  const nextState = {
    ...normalizeState(state),
    updatedAt: Date.now(),
  };
  await writeUserJson(USER_STORAGE_KEYS.numerology, nextState);
  DeviceEventEmitter.emit(NUMEROLOGY_CHANGED_EVENT, nextState);
  return nextState;
};

const createLocalReading = chart => ({
  cached: false,
  generatedAt: Date.now(),
  reading: buildNumerologyFallback(chart),
  source: 'local_fallback',
});

const requestRemoteReading = async chart => {
  const result = await getNumerologyReadingCallable({
    chart: getPublicNumerologyChart(chart),
  });
  const data = result.data;
  if (!data?.reading) {
    throw new Error('La función no devolvió una lectura numerológica válida.');
  }
  if (data.source !== 'generated') {
    const error = new Error('La ampliación con IA no está disponible ahora.');
    error.code = 'numerology-ai-unavailable';
    throw error;
  }

  return {
    cached: Boolean(data.cached),
    generatedAt: Number(data.generatedAt || Date.now()),
    reading: data.reading,
    source: data.source || 'generated',
  };
};

export const loadNumerologyState = async () => {
  const state = normalizeState(
    await readUserJson(USER_STORAGE_KEYS.numerology, createEmptyState())
  );
  const currentYear = new Date().getFullYear();

  if (
    state.profile &&
    (
      state.chart?.cycle?.calendarYear !== currentYear ||
      state.chart?.calculationVersion !== NUMEROLOGY_CALCULATION_VERSION ||
      state.chart?.contentVersion !== NUMEROLOGY_CONTENT_VERSION
    )
  ) {
    try {
      const chart = calculateNumerologyChart(state.profile, { calendarYear: currentYear });
      return saveState({
        ...state,
        chart,
        reading: createLocalReading(chart),
      });
    } catch (error) {
      console.warn('No se pudo actualizar el ciclo numerológico anual:', error);
    }
  }

  return state;
};

export const createNumerologyReading = async (profile, { useAi = false } = {}) => {
  const normalizedProfile = {
    birthDate: profile.birthDate,
    birthName: cleanNumerologyDisplayName(profile.birthName),
    focus: profile.focus || 'general',
    preferredName: cleanNumerologyDisplayName(profile.preferredName),
  };
  const chart = calculateNumerologyChart(normalizedProfile);
  const previousState = await loadNumerologyState();
  const preservesDailyHistory =
    previousState.profile?.birthDate === normalizedProfile.birthDate;
  let reading = createLocalReading(chart);
  let enhancementError = null;

  if (useAi) {
    try {
      reading = await requestRemoteReading(chart);
    } catch (error) {
      enhancementError = error;
      console.warn('Se usa la lectura numerológica local:', error);
    }
  }

  const state = await saveState({
    ...createEmptyState(),
    dailyReflections: preservesDailyHistory
      ? previousState.dailyReflections
      : {},
    profile: normalizedProfile,
    chart,
    reading,
  });

  return { enhancementError, reading, state };
};

export const enhanceNumerologyReading = async () => {
  const state = await loadNumerologyState();
  if (!state.chart) {
    throw new Error('Primero crea tu carta numerológica.');
  }

  const reading = await requestRemoteReading(state.chart);
  const nextState = await saveState({ ...state, reading });
  return { reading, state: nextState };
};

export const clearNumerologyState = async () => saveState(createEmptyState());

export const deleteNumerologyData = async () => {
  await deleteNumerologyDataCallable({});
  return clearNumerologyState();
};

export const subscribeToNumerology = listener =>
  DeviceEventEmitter.addListener(NUMEROLOGY_CHANGED_EVENT, listener);

export const saveNumerologyDailyReflection = async (
  dateKey,
  { note = '', personalDay, resonance = '' } = {}
) => {
  const normalizedDate = String(dateKey || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedDate)) {
    throw new Error('La fecha de la reflexión no es válida.');
  }
  const normalizedResonance = ['yes', 'partly', 'no'].includes(resonance)
    ? resonance
    : '';
  const normalizedPersonalDay = Number(personalDay);
  if (
    !Number.isInteger(normalizedPersonalDay) ||
    normalizedPersonalDay < 1 ||
    normalizedPersonalDay > 9
  ) {
    throw new Error('El día personal no es válido.');
  }

  const state = await loadNumerologyState();
  if (!state.chart) throw new Error('Primero crea tu carta numerológica.');
  const entry = {
    dateKey: normalizedDate,
    note: String(note || '').trim().slice(0, 600),
    personalDay: normalizedPersonalDay,
    resonance: normalizedResonance,
    updatedAt: Date.now(),
  };
  const merged = {
    ...state.dailyReflections,
    [normalizedDate]: entry,
  };
  const keptKeys = Object.keys(merged).sort().slice(-MAX_DAILY_REFLECTIONS);
  const dailyReflections = Object.fromEntries(
    keptKeys.map(key => [key, merged[key]])
  );
  const nextState = await saveState({ ...state, dailyReflections });
  return { entry, state: nextState };
};

export const serializeNumerologyReadingForReport = (reading, chart) => {
  if (!reading || typeof reading !== 'object') return '';
  const parts = [
    chart?.core?.lifePath ? `Camino de vida: ${chart.core.lifePath}` : '',
  ];

  Object.values(reading).forEach(value => {
    if (Array.isArray(value)) parts.push(...value);
    else if (typeof value === 'string') parts.push(value);
  });

  return parts.filter(Boolean).join('\n\n').slice(0, 12000);
};

