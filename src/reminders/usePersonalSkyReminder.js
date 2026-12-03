import { useDailyReflectionReminder } from './useDailyReflectionReminder';

export const usePersonalSkyReminder = user =>
  useDailyReflectionReminder(user, 'personalSky');
