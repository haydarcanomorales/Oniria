import { DeviceEventEmitter } from 'react-native';
import { createPulseRecord } from '../domain/pulse';
import {
  USER_STORAGE_KEYS,
  readUserArray,
  writeUserJson,
} from './userStorage';

const PULSE_CHANGED_EVENT = 'pulseRecordsChanged';
const MAX_RECORDS = 180;

export const loadPulseRecords = async () => {
  const records = await readUserArray(USER_STORAGE_KEYS.pulses);
  return [...records].sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
};

export const savePulse = async (draft, completion, now = new Date()) => {
  const record = createPulseRecord(draft, completion, now);
  const records = await readUserArray(USER_STORAGE_KEYS.pulses);
  const nextRecords = [...records, record]
    .sort((a, b) => Number(a.createdAt) - Number(b.createdAt))
    .slice(-MAX_RECORDS);
  await writeUserJson(USER_STORAGE_KEYS.pulses, nextRecords);
  DeviceEventEmitter.emit(PULSE_CHANGED_EVENT, record);
  return record;
};

export const subscribeToPulseRecords = listener =>
  DeviceEventEmitter.addListener(PULSE_CHANGED_EVENT, listener);

export const clearPulseRecords = async () => {
  await writeUserJson(USER_STORAGE_KEYS.pulses, []);
  DeviceEventEmitter.emit(PULSE_CHANGED_EVENT, null);
  return true;
};

