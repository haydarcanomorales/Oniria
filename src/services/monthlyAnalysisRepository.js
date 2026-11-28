import {
  USER_STORAGE_KEYS,
  readUserJson,
  writeUserJson,
} from './userStorage';
import { syncMonthlyAnalysisIfEnabled } from './journalSyncRepository';

export const loadMonthlyAnalysis = async () =>
  readUserJson(USER_STORAGE_KEYS.monthlyAnalysis, null);

export const saveMonthlyAnalysis = async (analysis) => {
  const savedAnalysis = {
    ...analysis,
    updatedAt: analysis?.updatedAt || analysis?.createdAt || Date.now(),
  };
  const result = await writeUserJson(
    USER_STORAGE_KEYS.monthlyAnalysis,
    savedAnalysis
  );
  syncMonthlyAnalysisIfEnabled(savedAnalysis).catch(() => null);
  return result;
};
