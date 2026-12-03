import { navigationRef } from '../utils/navigationRef';
import { DAILY_REMINDER_CONFIGS } from './dailyReflectionReminderService';

const pendingIntents = {};

export const queueDailyReminderNavigation = intent => {
  if (!intent?.ownerUserId || !DAILY_REMINDER_CONFIGS[intent.kind]) return false;
  pendingIntents[intent.kind] = {
    ownerUserId: String(intent.ownerUserId),
    openedAt: Number(intent.openedAt || Date.now()),
  };
  return true;
};

export const flushDailyReminderNavigation = currentUserId => {
  if (!navigationRef.isReady()) return false;
  const kind = Object.keys(pendingIntents)[0];
  if (!kind) return false;
  const intent = pendingIntents[kind];
  delete pendingIntents[kind];
  if (!currentUserId || String(currentUserId) !== intent.ownerUserId) return false;
  const config = DAILY_REMINDER_CONFIGS[kind];
  navigationRef.navigate(config.route, {
    refreshToken: intent.openedAt,
    source: config.source,
  });
  return true;
};

export const clearDailyReminderNavigation = kind => {
  if (kind) delete pendingIntents[kind];
  else Object.keys(pendingIntents).forEach(key => delete pendingIntents[key]);
};

