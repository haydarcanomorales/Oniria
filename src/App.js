import 'react-native-gesture-handler';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { GlobalProvider } from './GlobalContext';
import { useAuth } from './auth/useAuth';
import StackNavigator from './navigation/StackNavigator';
import PremiumPaywallModal from './components/PremiumPaywallModal';
import AppUpdateBanner from './updates/AppUpdateBanner';
import { AppUpdateProvider } from './updates/AppUpdateContext';
import { SubscriptionContext } from './subscriptions/SubscriptionContext';
import { useSubscriptionState } from './subscriptions/useSubscriptionState';
import { ThemeProvider, useAppTheme } from './theme/ThemeContext';
import { darkColors } from './theme/tokens';
import { JournalSyncProvider } from './sync/JournalSyncContext';
import {
  initializeTelemetry,
  setTelemetryConsent,
  setTelemetryUserProperties,
} from './services/telemetry';
import {
  ensureAppCheckReady,
  getAppCheckConfiguration,
} from './firebase/appCheck';
import { useDreamReminders } from './reminders/useDreamReminders';
import { useChineseHoroscopeReminder } from './reminders/useChineseHoroscopeReminder';
import { useNumerologyReminder } from './reminders/useNumerologyReminder';
import { usePulseReminder } from './reminders/usePulseReminder';
import { usePersonalSkyReminder } from './reminders/usePersonalSkyReminder';

const SPLASH_ICON = require('../assets/splash-icon-light.png');

SystemUI.setBackgroundColorAsync(darkColors.background).catch(() => {});

export default function App() {
  return (
    <ThemeProvider>
      <AppCheckGate />
    </ThemeProvider>
  );
}

function BrandedLaunchScreen() {
  return (
    <View
      accessible
      accessibilityLabel="Cargando Lunentra"
      accessibilityRole="progressbar"
      style={{
        alignItems: 'center',
        backgroundColor: darkColors.background,
        flex: 1,
        justifyContent: 'center',
      }}
    >
      <StatusBar backgroundColor={darkColors.background} style="light" />
      <Image
        fadeDuration={0}
        resizeMode="contain"
        source={SPLASH_ICON}
        style={{ height: 240, width: 240 }}
      />
    </View>
  );
}

function AppCheckGate() {
  const [status, setStatus] = useState('loading');
  const { usesDebugProvider, hasConfiguredDebugToken } =
    getAppCheckConfiguration();

  const prepareAppCheck = useCallback(() => {
    setStatus('loading');
    ensureAppCheckReady()
      .then(() => setStatus('ready'))
      .catch(() => setStatus('error'));
  }, []);

  useEffect(() => {
    prepareAppCheck();
  }, [prepareAppCheck]);

  if (status === 'ready') {
    return <AppContent />;
  }

  if (status === 'loading') {
    return <BrandedLaunchScreen />;
  }

  const detail = usesDebugProvider && !hasConfiguredDebugToken
    ? 'Este build de desarrollo necesita un token de depuración autorizado en Firebase App Check.'
    : usesDebugProvider
      ? 'Firebase rechazó el token de depuración configurado para este build.'
      : 'No se pudo verificar esta instalación. Instala o actualiza Lunentra desde Google Play y vuelve a intentarlo.';

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: darkColors.background,
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 28,
      }}
    >
      <Text
        style={{
          color: darkColors.ink,
          fontSize: 20,
          fontWeight: '800',
          textAlign: 'center',
        }}
      >
        No pudimos verificar la app
      </Text>
      <Text
        style={{
          color: darkColors.muted,
          fontSize: 15,
          lineHeight: 22,
          marginTop: 12,
          textAlign: 'center',
        }}
      >
        {detail}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={prepareAppCheck}
        style={{
          backgroundColor: darkColors.primary,
          borderRadius: 12,
          marginTop: 24,
          paddingHorizontal: 22,
          paddingVertical: 12,
        }}
      >
        <Text
          style={{
            color: darkColors.background,
            fontSize: 15,
            fontWeight: '800',
          }}
        >
          Reintentar
        </Text>
      </Pressable>
    </View>
  );
}

function AppContent() {
  const {
    user,
    loading,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    signInAsGuest,
    signOut,
    deleteAccount,
  } = useAuth();
  const subscription = useSubscriptionState(user);
  const dreamReminders = useDreamReminders(user);
  const chineseHoroscopeReminder = useChineseHoroscopeReminder(user);
  const numerologyReminder = useNumerologyReminder(user);
  const pulseReminder = usePulseReminder(user);
  const personalSkyReminder = usePersonalSkyReminder(user);
  const { colors, isDark, isReady } = useAppTheme();

  useEffect(() => {
    if (loading || !isReady) return;

    SystemUI.setBackgroundColorAsync(colors.background).catch(error => {
      console.error('No se pudo actualizar el fondo del sistema:', error);
    });
  }, [colors.background, isReady, loading]);

  useEffect(() => {
    if (loading || !isReady) return undefined;

    let active = true;
    initializeTelemetry().then(consent => {
      if (!active || consent !== null) return;

      Alert.alert(
        'Ayúdanos a mejorar Lunentra',
        'Si nos das permiso, recibiremos datos anónimos sobre cómo se usa la app y sobre posibles problemas. Nunca incluyen tus sueños, respuestas personales ni lecturas. Puedes cambiar esta opción después en Ajustes.',
        [
          {
            text: 'Ahora no',
            style: 'cancel',
            onPress: () => setTelemetryConsent(false).catch(() => null),
          },
          {
            text: 'Permitir',
            onPress: () => setTelemetryConsent(true).catch(error => {
              console.error('No se pudo guardar el consentimiento:', error);
            }),
          },
        ],
        { cancelable: false }
      );
    });

    return () => {
      active = false;
    };
  }, [isReady, loading]);

  useEffect(() => {
    if (loading) return;

    const accountType = !user
      ? 'signed_out'
      : user.isAnonymous
        ? 'guest'
        : subscription.isBeta
          ? 'beta'
          : subscription.isPremium
            ? 'premium'
            : 'free';

    setTelemetryUserProperties({
      account_type: accountType,
      beta_status: subscription.isBeta ? 'active' : 'inactive',
      premium_status: subscription.isPremium ? 'active' : 'inactive',
    }).catch(() => null);
  }, [loading, subscription.isBeta, subscription.isPremium, user]);

  const showInfo = () => {
    alert(
      'Responder es opcional. Tus respuestas ayudan a que Lunentra tenga en cuenta cómo te sientes y lo que estás viviendo.'
    );
  };

  const showInfoInterpretation = () => {
    alert(
      'Cada lectura es orientativa y puede tener en cuenta tus respuestas personales. Tú decides qué parte te resulta útil.'
    );
  };

  if (loading || !isReady) {
    return <BrandedLaunchScreen />;
  }

  return (
    <GestureHandlerRootView
      style={{ backgroundColor: colors.background, flex: 1 }}
    >
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar
          backgroundColor={colors.background}
          style={isDark ? 'light' : 'dark'}
        />
        <SubscriptionContext.Provider value={subscription}>
          <AppUpdateProvider>
            <JournalSyncProvider
              isAnonymous={Boolean(user?.isAnonymous)}
              userId={user?.uid}
            >
              <GlobalProvider
                isAnonymous={Boolean(user?.isAnonymous)}
                userId={user?.uid}
              >
                <StackNavigator
                  user={user}
                  signInWithGoogle={signInWithGoogle}
                  signInWithEmail={signInWithEmail}
                  registerWithEmail={registerWithEmail}
                  resetPassword={resetPassword}
                  signInAsGuest={signInAsGuest}
                  signOut={signOut}
                  showInfo={showInfo}
                  showInfoInterpretation={showInfoInterpretation}
                  dreamReminders={dreamReminders}
                  chineseHoroscopeReminder={chineseHoroscopeReminder}
                  numerologyReminder={numerologyReminder}
                  pulseReminder={pulseReminder}
                  personalSkyReminder={personalSkyReminder}
                  deleteAccount={deleteAccount}
                />

                <PremiumPaywallModal subscription={subscription} />
              </GlobalProvider>
            </JournalSyncProvider>

            <AppUpdateBanner />
          </AppUpdateProvider>
        </SubscriptionContext.Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
