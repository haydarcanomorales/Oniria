import { useDailyReflectionReminder } from './useDailyReflectionReminder';

export const usePulseReminder = user =>
  useDailyReflectionReminder(user, 'pulse');

