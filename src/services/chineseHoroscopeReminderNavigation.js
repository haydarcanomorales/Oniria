import { navigationRef } from '../utils/navigationRef';

let pendingReminderIntent = null;

export const queueChineseHoroscopeReminderNavigation = intent => {
  if (!intent?.ownerUserId) return false;

  pendingReminderIntent = {
    ownerUserId: String(intent.ownerUserId),
    openedAt: Number(intent.openedAt || Date.now()),
  };

  return true;
};

export const flushChineseHoroscopeReminderNavigation = currentUserId => {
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
  navigationRef.navigate('HoroscopoChino', {
    refreshToken: openedAt,
    source: 'chinese_horoscope_reminder',
  });
  return true;
};

export const clearChineseHoroscopeReminderNavigation = () => {
  pendingReminderIntent = null;
};
