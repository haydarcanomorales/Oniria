import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import {
  activateClosedBetaAccess,
  configureRevenueCatForUser,
  hasPremiumEntitlement,
  loadAccessStatus,
  loadCurrentOffering,
  purchaseRevenueCatPackage,
  restoreRevenueCatPurchases,
  syncRevenueCatSubscription,
} from '../services/subscriptionService';
import { trackProductEvent } from '../services/productAnalytics';
import { navigationRef } from '../utils/navigationRef';

const initialState = {
  accessStatus: null,
  configured: false,
  customerInfo: null,
  error: null,
  isBeta: false,
  isPremium: false,
  loading: false,
  offering: null,
  packages: [],
  serverSynced: false,
};

export const useSubscriptionState = (user) => {
  const [state, setState] = useState(initialState);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallReason, setPaywallReason] = useState('');

  const isGuest = Boolean(user?.isAnonymous);

  const refresh = useCallback(async ({ syncServer = false } = {}) => {
    if (!user?.uid) {
      setState(initialState);
      return initialState;
    }

    setState(currentState => ({
      ...currentState,
      error: null,
      loading: true,
    }));

    try {
      const revenueCatState = user.isAnonymous
        ? { configured: false, customerInfo: null, isPremium: false }
        : await configureRevenueCatForUser(user);
      const offering = revenueCatState.configured
        ? await loadCurrentOffering().catch(error => {
          console.warn('No se pudo cargar la oferta de RevenueCat:', error);
          return null;
        })
        : null;
      const shouldSync = Boolean(
        !user.isAnonymous &&
        revenueCatState.configured &&
        (syncServer || revenueCatState.isPremium)
      );
      let serverSynced = !shouldSync;
      let syncError = null;

      if (shouldSync) {
        try {
          await syncRevenueCatSubscription();
          serverSynced = true;
        } catch (error) {
          syncError = error;
          console.warn('No se pudo sincronizar Premium con el servidor:', error);
        }
      }

      const accessStatus = await loadAccessStatus();
      const nextState = {
        accessStatus,
        configured: revenueCatState.configured,
        customerInfo: revenueCatState.customerInfo,
        error: syncError,
        isBeta: Boolean(accessStatus?.isBeta),
        isPremium: Boolean(
          accessStatus?.isPremium || revenueCatState.isPremium
        ),
        loading: false,
        offering,
        packages: offering?.availablePackages || [],
        serverSynced,
      };

      setState(nextState);
      return nextState;
    } catch (error) {
      console.error('Error preparando suscripcion:', error);

      const nextState = {
        ...initialState,
        error,
        loading: false,
      };

      setState(nextState);
      return nextState;
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener(
      'change',
      nextState => {
        if (nextState === 'active') refresh();
      }
    );

    return () => appStateSubscription.remove();
  }, [refresh]);

  const showPaywall = useCallback((reason = 'premium-required') => {
    setPaywallReason(reason);

    if (user?.uid && !isGuest && navigationRef.isReady()) {
      setPaywallVisible(false);
      trackProductEvent('plan_screen_opened', {
        reason,
        source: 'contextual-cta',
      });
      navigationRef.navigate('PlanPremium', {
        reason,
        source: 'contextual-cta',
      });
      return;
    }

    setPaywallVisible(true);
    trackProductEvent('paywall_shown', { reason });
  }, [isGuest, user?.uid]);

  const hidePaywall = useCallback((trackDismissal = true) => {
    if (trackDismissal && paywallReason) {
      trackProductEvent('paywall_dismissed', { reason: paywallReason });
    }
    setPaywallVisible(false);
    setPaywallReason('');
  }, [paywallReason]);

  const activateBetaAccess = useCallback(async (reasonOverride = '') => {
    if (!user?.uid || user.isAnonymous) return null;
    const activationReason = reasonOverride || paywallReason || 'plan-center';

    setState(currentState => ({
      ...currentState,
      error: null,
      loading: true,
    }));
    trackProductEvent('beta_access_started', {
      reason: activationReason,
    });

    try {
      const result = await activateClosedBetaAccess();
      const nextState = await refresh();

      if (nextState.isBeta || nextState.isPremium) {
        trackProductEvent('beta_access_activated', {
          reason: activationReason,
        });
        hidePaywall(false);
      }

      return result;
    } catch (error) {
      console.error('Error activando Premium de prueba:', error);
      trackProductEvent('beta_access_failed', {
        code: error?.code || 'unknown',
        reason: activationReason,
      });
      setState(currentState => ({
        ...currentState,
        error,
        loading: false,
      }));
      return null;
    }
  }, [hidePaywall, paywallReason, refresh, user]);

  const purchasePackage = useCallback(async (
    purchasePackageToBuy,
    reasonOverride = ''
  ) => {
    if (!purchasePackageToBuy) return null;
    const purchaseReason = reasonOverride || paywallReason || 'plan-center';

    setState(currentState => ({
      ...currentState,
      error: null,
      loading: true,
    }));
    trackProductEvent('purchase_started', {
      packageId: purchasePackageToBuy.identifier || '',
      reason: purchaseReason,
    });

    try {
      const customerInfo = await purchaseRevenueCatPackage(purchasePackageToBuy);
      const nextState = await refresh({ syncServer: true });
      const entitlementActive = hasPremiumEntitlement(customerInfo) ||
        nextState.isPremium;

      if (entitlementActive && nextState.serverSynced) {
        trackProductEvent('purchase_succeeded', {
          packageId: purchasePackageToBuy.identifier || '',
          reason: purchaseReason,
        });
        hidePaywall(false);
      } else if (entitlementActive) {
        const activationError = new Error(
          'Compra recibida. No se pudo terminar de activar Premium en el servidor.'
        );
        setState(currentState => ({
          ...currentState,
          error: activationError,
          loading: false,
        }));
      }

      return {
        activated: entitlementActive && nextState.serverSynced,
        customerInfo,
      };
    } catch (error) {
      if (error?.userCancelled) {
        setState(currentState => ({
          ...currentState,
          error: null,
          loading: false,
        }));
        return null;
      }

      console.error('Error comprando Premium:', error);
      trackProductEvent('purchase_failed', {
        code: error?.code || 'unknown',
        reason: purchaseReason,
      });

      setState(currentState => ({
        ...currentState,
        error,
        loading: false,
      }));
      return null;
    }
  }, [hidePaywall, paywallReason, refresh]);

  const restorePurchases = useCallback(async (reasonOverride = '') => {
    const restoreReason = reasonOverride || paywallReason || 'plan-center';
    setState(currentState => ({
      ...currentState,
      error: null,
      loading: true,
    }));
    trackProductEvent('restore_started', { reason: restoreReason });

    try {
      const customerInfo = await restoreRevenueCatPurchases();
      const nextState = await refresh({ syncServer: true });
      const entitlementActive = hasPremiumEntitlement(customerInfo) ||
        nextState.isPremium;

      if (entitlementActive && nextState.serverSynced) {
        trackProductEvent('restore_succeeded', { reason: restoreReason });
        hidePaywall(false);
      } else if (!entitlementActive) {
        setState(currentState => ({
          ...currentState,
          error: new Error('No encontramos una compra Premium activa.'),
          loading: false,
        }));
      }

      return customerInfo;
    } catch (error) {
      console.error('Error restaurando compras:', error);
      trackProductEvent('restore_failed', {
        code: error?.code || 'unknown',
        reason: restoreReason,
      });
      setState(currentState => ({
        ...currentState,
        error,
        loading: false,
      }));
      return null;
    }
  }, [hidePaywall, paywallReason, refresh]);

  return useMemo(() => ({
    ...state,
    activateBetaAccess,
    isGuest,
    paywallReason,
    paywallVisible,
    purchasePackage,
    refresh,
    restorePurchases,
    showPaywall,
    hidePaywall,
  }), [
    activateBetaAccess,
    hidePaywall,
    isGuest,
    paywallReason,
    paywallVisible,
    purchasePackage,
    refresh,
    restorePurchases,
    showPaywall,
    state,
  ]);
};
