import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import AppIcon from './AppIcon';
import { navigationRef } from '../utils/navigationRef';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, spacing } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const ACCOUNT_REASONS = new Set([
  'account-required',
  'guest-demo-used',
  'guest-follow-up',
  'monthly-analysis-account',
]);

const getAccountCopy = (reason, remainingAfterAccount) => {
  if (reason === 'guest-follow-up') {
    return {
      title: 'Profundiza en este sueño',
      body: 'Crea una cuenta gratuita para hacer tu ampliación ahora y volver al mismo sueño al terminar.',
      action: 'Crear cuenta y continuar',
    };
  }

  if (reason === 'guest-demo-used') {
    return {
      title: 'Sigue explorando tus sueños',
      body: `Ya completaste la demo. Tu cuenta gratuita desbloquea ${remainingAfterAccount} lecturas de bienvenida más en este dispositivo.`,
      action: 'Crear cuenta gratuita',
    };
  }

  if (reason === 'monthly-analysis-account') {
    return {
      title: 'Activa tu espacio personal',
      body: 'Crea una cuenta gratuita para continuar. Después volverás directamente a la comparación de planes.',
      action: 'Crear cuenta y continuar',
    };
  }

  return {
    title: 'Continúa con una cuenta gratuita',
    body: 'Desbloquea tus lecturas restantes y mantén esta sesión disponible en este dispositivo.',
    action: 'Crear cuenta',
  };
};

const getPlanCopy = (reason) => {
  if (reason === 'free-interpretation-limit') {
    return {
      title: 'Sigue interpretando nuevos sueños',
      body: 'Compara Gratis y Premium, revisa los precios y elige una opción en una sola pantalla.',
    };
  }

  if (reason === 'monthly-analysis') {
    return {
      title: 'Descubre los patrones de tu historia',
      body: 'Revisa qué añade Premium y desbloquea la lectura profunda de tus sueños recientes.',
    };
  }

  return {
    title: 'Conoce todos los planes',
    body: 'Compara límites, funciones y precios antes de decidir.',
  };
};

export default function PremiumPaywallModal({ subscription }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const needsAccount =
    subscription.isGuest || ACCOUNT_REASONS.has(subscription.paywallReason);
  const totalUsed = subscription.accessStatus?.interpretations?.totalUsed || 0;
  const freeLimit = subscription.accessStatus?.limits?.freeInterpretations || 3;
  const accountCopy = getAccountCopy(
    subscription.paywallReason,
    Math.max(freeLimit - totalUsed, 0)
  );
  const planCopy = getPlanCopy(subscription.paywallReason);

  const closeAndOpenAccount = () => {
    const returnReason = subscription.paywallReason;
    trackProductEvent('account_cta_clicked', { reason: returnReason });
    subscription.hidePaywall(false);
    navigationRef.navigate('Cuenta', { returnReason });
  };

  const closeAndOpenPlans = () => {
    const reason = subscription.paywallReason || 'plan-center';
    trackProductEvent('plan_screen_opened', {
      reason,
      source: 'paywall-fallback',
    });
    subscription.hidePaywall(false);
    navigationRef.navigate('PlanPremium', {
      reason,
      source: 'paywall-fallback',
    });
  };

  const copy = needsAccount ? accountCopy : planCopy;

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={subscription.hidePaywall}
      statusBarTranslucent
      transparent
      visible={subscription.paywallVisible}
    >
      <SafeAreaProvider style={styles.provider}>
        <SafeAreaView
          accessibilityViewIsModal
          edges={['top', 'right', 'bottom', 'left']}
          style={styles.backdrop}
        >
          <View style={styles.sheet}>
            <View style={styles.headerRow}>
              <View style={styles.headerIcon}>
                <AppIcon
                  name={needsAccount ? 'profile' : 'sparkles'}
                  size={22}
                  color={colors.ink}
                />
              </View>
              <Pressable
                accessibilityLabel="Cerrar"
                accessibilityRole="button"
                hitSlop={8}
                onPress={subscription.hidePaywall}
                style={styles.closeButton}
              >
                <AppIcon name="close" size={20} color={colors.ink} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              contentContainerStyle={styles.sheetScrollContent}
              showsVerticalScrollIndicator={false}
              style={styles.sheetScroll}
            >
              <Text style={styles.title}>{copy.title}</Text>
              <Text style={styles.body}>{copy.body}</Text>

              <Pressable
                accessibilityRole="button"
                onPress={needsAccount ? closeAndOpenAccount : closeAndOpenPlans}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {needsAccount ? accountCopy.action : 'Comparar planes'}
                </Text>
                <AppIcon name="arrowRight" size={18} color={colors.white} />
              </Pressable>
            </ScrollView>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const createStyles = colors => StyleSheet.create({
  provider: { flex: 1 },
  backdrop: {
    backgroundColor: 'rgba(2, 6, 12, 0.68)',
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
  },
  sheet: {
    alignSelf: 'center',
    backgroundColor: colors.background,
    borderRadius: 24,
    maxHeight: '100%',
    maxWidth: 560,
    paddingHorizontal: 22,
    paddingTop: spacing.lg,
    width: '100%',
  },
  sheetScroll: { flexShrink: 1 },
  sheetScrollContent: { paddingBottom: spacing.xxl },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  headerIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  closeButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  title: { color: colors.ink, fontSize: 22, fontWeight: '800' },
  body: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.sm,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.midnight,
    borderRadius: radii.md,
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.xl,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
    marginRight: spacing.sm,
  },
});
