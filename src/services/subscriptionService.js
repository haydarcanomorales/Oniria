import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';
import { createProtectedCallable } from '../firebase/callable';
import { getInstallationId } from './installationId';

export const PREMIUM_ENTITLEMENT_ID =
  process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || 'Premium';

const syncSubscriptionCallable = createProtectedCallable(
  'syncRevenueCatSubscription',
  { timeout: 60000 }
);
const getAccessStatusCallable = createProtectedCallable(
  'getAccessStatus',
  { timeout: 30000 }
);
const activateClosedBetaAccessCallable = createProtectedCallable(
  'activateClosedBetaAccess',
  { timeout: 30000 }
);

let configuredAppUserId = null;

const getDevelopmentApiKey = () =>
  __DEV__ ? process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY || '' : '';

const sanitizeApiKeyForRuntime = (apiKey) => {
  const normalizedApiKey = typeof apiKey === 'string' ? apiKey.trim() : '';

  if (!normalizedApiKey) return '';

  if (!__DEV__ && normalizedApiKey.startsWith('test_')) {
    console.error(
      'RevenueCat no se configuró: una compilación de producción no puede usar una clave de prueba.'
    );
    return '';
  }

  return normalizedApiKey;
};

const getPlatformApiKey = () => {
  if (Platform.OS === 'ios') {
    return sanitizeApiKeyForRuntime(
      process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY ||
        getDevelopmentApiKey()
    );
  }

  if (Platform.OS === 'android') {
    return sanitizeApiKeyForRuntime(
      process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY ||
        getDevelopmentApiKey()
    );
  }

  return '';
};

export const hasRevenueCatConfiguration = () => Boolean(getPlatformApiKey());

export const hasPremiumEntitlement = (customerInfo) =>
  Boolean(customerInfo?.entitlements?.active?.[PREMIUM_ENTITLEMENT_ID]);

export const configureRevenueCatForUser = async (user) => {
  const apiKey = getPlatformApiKey();

  if (!apiKey || !user?.uid || user.isAnonymous) {
    return {
      configured: false,
      customerInfo: null,
      isPremium: false,
    };
  }

  Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.WARN : LOG_LEVEL.ERROR);

  if (!configuredAppUserId) {
    Purchases.configure({
      apiKey,
      appUserID: user.uid,
    });
    configuredAppUserId = user.uid;
  } else if (configuredAppUserId !== user.uid) {
    await Purchases.logIn(user.uid);
    configuredAppUserId = user.uid;
  }

  await Purchases.setAttributes({
    firebase_uid: user.uid,
    account_type: user.isAnonymous ? 'guest' : 'registered',
  }).catch(error => {
    console.warn('No se pudieron actualizar atributos de RevenueCat:', error);
  });

  const customerInfo = await Purchases.getCustomerInfo();

  return {
    configured: true,
    customerInfo,
    isPremium: hasPremiumEntitlement(customerInfo),
  };
};

export const loadCurrentOffering = async () => {
  if (!hasRevenueCatConfiguration()) return null;

  const offerings = await Purchases.getOfferings();
  return offerings.current || null;
};

export const purchaseRevenueCatPackage = async (purchasePackage) => {
  const result = await Purchases.purchasePackage(purchasePackage);
  return result.customerInfo;
};

export const restoreRevenueCatPurchases = async () =>
  Purchases.restorePurchases();

export const resetRevenueCatUser = async () => {
  if (!configuredAppUserId) return;

  try {
    await Purchases.logOut();
  } finally {
    configuredAppUserId = null;
  }
};

export const syncRevenueCatSubscription = async () => {
  const result = await syncSubscriptionCallable({});
  return result.data;
};

export const loadAccessStatus = async () => {
  const installationId = await getInstallationId();
  const result = await getAccessStatusCallable({ installationId });
  return result.data;
};

export const activateClosedBetaAccess = async () => {
  const installationId = await getInstallationId();
  const result = await activateClosedBetaAccessCallable({ installationId });
  return result.data;
};
