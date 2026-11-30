import { navigationRef } from '../utils/navigationRef';

let pendingReminderIntent = null;

export const queueNumerologyReminderNavigation = intent => {
  if (!intent?.ownerUserId) return false;
  pendingReminderIntent = {
    ownerUserId: String(intent.ownerUserId),
    openedAt: Number(intent.openedAt || Date.now()),
  };
  return true;
};

export const flushNumerologyReminderNavigation = currentUserId => {
  if (!pendingReminderIntent || !navigationRef.isReady()) return false;
  if (
    !currentUserId ||
    String(currentUserId) !== pendingReminderIntent.ownerUserId
  ) {
    pendingReminderIntent = null;
    return false;
  }
  const { openedAt } = pendingReminderIntent;
  pendingReminderIntent = null;
  navigationRef.navigate('LecturaNumerologia', {
    refreshToken: openedAt,
    source: 'numerology_reminder',
  });
  return true;
};

export const clearNumerologyReminderNavigation = () => {
  pendingReminderIntent = null;
};
