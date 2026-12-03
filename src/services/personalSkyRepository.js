import { DeviceEventEmitter } from 'react-native';
import {
  PERSONAL_SKY_CALCULATION_VERSION,
  PERSONAL_SKY_CONTENT_VERSION,
  buildPersonalSkyDailyInsight,
  calculatePersonalSkyChart,
  validatePersonalSkyProfile,
} from '../domain/personalSky';
import {
  USER_STORAGE_KEYS,
  readUserJson,
  writeUserJson,
} from './userStorage';

const PERSONAL_SKY_CHANGED_EVENT = 'personalSkyChanged';
const STORAGE_SCHEMA_VERSION = 1;
const MAX_DAILY_REFLECTIONS = 60;

const createEmptyState = () => ({
  schemaVersion: STORAGE_SCHEMA_VERSION,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  profile: null,
  chart: null,
  dailyReflections: {},
});

const normalizeState = value => ({
  ...createEmptyState(),
  ...(value && typeof value === 'object' ? value : {}),
  schemaVersion: STORAGE_SCHEMA_VERSION,
  dailyReflections: value?.dailyReflections && typeof value.dailyReflections === 'object'
    ? value.dailyReflections
    : {},
});

const saveState = async state => {
  const nextState = { ...normalizeState(state), updatedAt: Date.now() };
  await writeUserJson(USER_STORAGE_KEYS.personalSky, nextState);
  DeviceEventEmitter.emit(PERSONAL_SKY_CHANGED_EVENT, nextState);
  return nextState;
};

export const loadPersonalSkyState = async () => {
  const state = normalizeState(
    await readUserJson(USER_STORAGE_KEYS.personalSky, createEmptyState())
  );
  if (
    state.profile &&
    (
      state.chart?.calculationVersion !== PERSONAL_SKY_CALCULATION_VERSION ||
      state.chart?.contentVersion !== PERSONAL_SKY_CONTENT_VERSION
    )
  ) {
    return saveState({ ...state, chart: calculatePersonalSkyChart(state.profile) });
  }
  return state;
};

export const createPersonalSkyChart = async profileInput => {
  const validation = validatePersonalSkyProfile(profileInput);
  if (!validation.valid) throw new Error(`Perfil natal no válido: ${validation.reason}.`);
  const previous = await loadPersonalSkyState();
  const preservesHistory = previous.profile?.birthDate === validation.profile.birthDate;
  return saveState({
    ...createEmptyState(),
    profile: validation.profile,
    chart: calculatePersonalSkyChart(validation.profile),
    dailyReflections: preservesHistory ? previous.dailyReflections : {},
  });
};

export const getPersonalSkyDaily = async (referenceDate = new Date()) => {
  const state = await loadPersonalSkyState();
  if (!state.chart) throw new Error('Primero crea tu cielo personal.');
  return { state, insight: buildPersonalSkyDailyInsight(state.chart, referenceDate) };
};

export const savePersonalSkyReflection = async (insight, reflection = {}) => {
  if (!insight?.dateKey || !insight?.id) throw new Error('La lectura diaria no es válida.');
  const state = await loadPersonalSkyState();
  if (!state.chart) throw new Error('Primero crea tu cielo personal.');
  const resonance = ['yes', 'partly', 'no'].includes(reflection.resonance)
    ? reflection.resonance
    : '';
  const entry = {
    dateKey: insight.dateKey,
    insightId: insight.id,
    headline: insight.headline,
    kind: insight.kind,
    transitPlanetId: insight.transitPlanetId || '',
    natalPointId: insight.natalPointId || '',
    aspectId: insight.aspectId || '',
    resonance,
    note: String(reflection.note || '').trim().slice(0, 600),
    updatedAt: Date.now(),
  };
  const merged = { ...state.dailyReflections, [insight.dateKey]: entry };
  const keys = Object.keys(merged).sort().slice(-MAX_DAILY_REFLECTIONS);
  const dailyReflections = Object.fromEntries(keys.map(key => [key, merged[key]]));
  const nextState = await saveState({ ...state, dailyReflections });
  return { entry, state: nextState };
};

export const clearPersonalSkyState = async () => saveState(createEmptyState());

export const subscribeToPersonalSky = listener =>
  DeviceEventEmitter.addListener(PERSONAL_SKY_CHANGED_EVENT, listener);

