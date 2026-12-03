import React, { useMemo, useState } from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { View, TouchableOpacity, DeviceEventEmitter } from 'react-native';
import Perfil from '../screens/Perfil';
import SuenosGuardados from '../screens/SuenosGuardados';
import DreamDetail from '../screens/DreamDetail';
import HomeScreen from '../components/HomeScreen';
import MainScreen from '../screens/MainScreen';
import DiagramaEmocional from '../screens/DiagramaEmocional';
import Configuracion from '../screens/Configuracion';
import PlanPremium from '../screens/PlanPremium';
import ChineseHoroscope from '../screens/ChineseHoroscope';
import ChineseHoroscopeSetup from '../screens/ChineseHoroscopeSetup';
import ChineseNatalReading from '../screens/ChineseNatalReading';
import NumerologySetup from '../screens/NumerologySetup';
import NumerologyReading from '../screens/NumerologyReading';
import PulseScreen from '../screens/PulseScreen';
import PersonalSkySetup from '../screens/PersonalSkySetup';
import PersonalSkyReading from '../screens/PersonalSkyReading';
import IntegratedMonthlyReview from '../screens/IntegratedMonthlyReview';
import RestoreAnswersButton from '../components/RestoreAnswersButton';
import AppIcon from '../components/AppIcon';
import BottomNavigation from '../components/BottomNavigation';
import { navigationRef } from '../utils/navigationRef';
import { trackScreen } from '../services/telemetry';
import { useAppTheme } from '../theme/ThemeContext';
import { flushDreamReminderNavigation } from '../services/dreamReminderNavigation';
import { flushChineseHoroscopeReminderNavigation } from '../services/chineseHoroscopeReminderNavigation';
import { flushNumerologyReminderNavigation } from '../services/numerologyReminderNavigation';
import { flushDailyReminderNavigation } from '../services/dailyReflectionReminderNavigation';

const Stack = createStackNavigator();
const ROOT_TAB_ROUTES = new Set([
  'Home',
  'SuenosGuardados',
  'DiagramaEmocional',
  'Perfil',
]);

export default function StackNavigator({
  user,
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  resetPassword,
  signInAsGuest,
  signOut,
  showInfo,
  showInfoInterpretation,
  dreamReminders,
  chineseHoroscopeReminder,
  numerologyReminder,
  pulseReminder,
  personalSkyReminder,
  deleteAccount,
}) {
  const [currentRoute, setCurrentRoute] = useState('Home');
  const { colors, isDark } = useAppTheme();
  const navigationTheme = useMemo(() => {
    const baseTheme = isDark ? DarkTheme : DefaultTheme;

    return {
      ...baseTheme,
      colors: {
        ...baseTheme.colors,
        background: colors.background,
        border: colors.line,
        card: colors.background,
        notification: colors.danger,
        primary: colors.primary,
        text: colors.ink,
      },
    };
  }, [colors, isDark]);

  const updateCurrentRoute = () => {
    const routeName = navigationRef.getCurrentRoute()?.name;
    if (routeName) {
      setCurrentRoute(routeName);
      trackScreen(routeName).catch(error => {
        console.warn('No se pudo medir la pantalla actual:', error);
      });
    }
  };

  const handleNavigationReady = () => {
    updateCurrentRoute();
    flushDreamReminderNavigation(user?.uid);
    flushChineseHoroscopeReminderNavigation(user?.uid);
    flushNumerologyReminderNavigation(user?.uid);
    flushDailyReminderNavigation(user?.uid);
  };

  const handleRootNavigation = routeName => {
    if (!navigationRef.isReady()) return;
    navigationRef.navigate(routeName);
  };

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer
        ref={navigationRef}
        theme={navigationTheme}
        onReady={handleNavigationReady}
        onStateChange={updateCurrentRoute}
      >
        <Stack.Navigator
          initialRouteName="Home"
          screenOptions={{
            headerStyle: {
              backgroundColor: colors.background,
              elevation: 0,
              shadowOpacity: 0,
              borderBottomWidth: 0,
            },
            headerTintColor: colors.ink,
            headerTitleStyle: {
              fontSize: 17,
              fontWeight: '800',
            },
            cardStyle: { backgroundColor: colors.background },
          }}
        >
        <Stack.Screen
          name="Home"
          options={{
            title: 'Lunentra',
            headerShown: false,
          }}
        >
          {props => (
            <HomeScreen
              {...props}
              user={user}
              signInWithGoogle={signInWithGoogle}
              signInWithEmail={signInWithEmail}
              registerWithEmail={registerWithEmail}
              resetPassword={resetPassword}
              signInAsGuest={signInAsGuest}
            />
          )}
        </Stack.Screen>

        <Stack.Screen
          name="NuevoSueno"
          component={MainScreen}
          options={{
            title: 'Interpretar un sueño',
            headerRight: () => (
              <View style={{ flexDirection: 'row' }}>
                <TouchableOpacity
                  onPress={showInfoInterpretation}
                  accessibilityLabel="Información de la lectura"
                  style={{ marginRight: 10, padding: 8 }}
                >
                  <AppIcon name="info" size={22} color={colors.ink} />
                </TouchableOpacity>
              </View>
            ),
          }}
        />

        <Stack.Screen
          name="Perfil"
          options={{
            title: 'Tu espacio',
            headerRight: () => (
              <View style={{ flexDirection: 'row' }}>
                <RestoreAnswersButton />
                <TouchableOpacity onPress={showInfo} style={{ marginRight: 10, padding: 8 }}>
                  <AppIcon name="info" size={24} color={colors.ink} />
                </TouchableOpacity>
              </View>
            ),
          }}
        >
          {props => (
            <Perfil
              {...props}
              user={user}
              signOut={signOut}
            />
          )}
        </Stack.Screen>

        <Stack.Screen
          name="SuenosGuardados"
          component={SuenosGuardados}
          options={({ route }) => {
            const selectionMode = route.params?.selectionMode;
            const hasDreams = route.params?.hasDreams;

            const renderNormalHeader = () => hasDreams ? (
              <View style={{ flexDirection: 'row' }}>
                <TouchableOpacity
                  onPress={() => DeviceEventEmitter.emit('enableSelectionMode')}
                  accessibilityLabel="Seleccionar sueños para borrar"
                  style={{ marginRight: 10, padding: 8 }}
                >
                  <AppIcon name="trash" size={22} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : null;

            // Header para modo selección
            const renderSelectionHeader = () => (
              <View style={{ flexDirection: 'row' }}>
                <TouchableOpacity
                  onPress={() => DeviceEventEmitter.emit('cancelSelectionMode')}
                  accessibilityLabel="Cancelar selección"
                  style={{ marginRight: 10, padding: 8 }}
                >
                  <AppIcon name="close" size={22} color={colors.muted} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => DeviceEventEmitter.emit('confirmDeletion')}
                  accessibilityLabel="Borrar sueños seleccionados"
                  style={{ marginRight: 10, padding: 8 }}
                >
                  <AppIcon name="check" size={22} color={colors.danger} />
                </TouchableOpacity>
              </View>
            );

            return {
              title: 'Historial',
              headerRight: () =>
                selectionMode ? renderSelectionHeader() : renderNormalHeader(),
            };
          }}
        />

        <Stack.Screen
          name="DiagramaEmocional"
          component={DiagramaEmocional}
          options={{ title: 'Mis patrones' }}
        />
        <Stack.Screen
          name="Pulso"
          options={{ title: 'Pulso diario' }}
        >
          {props => (
            <PulseScreen {...props} pulseReminder={pulseReminder} />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="ConfigurarCieloPersonal"
          component={PersonalSkySetup}
          options={{ title: 'Tu cielo natal' }}
        />
        <Stack.Screen
          name="CieloPersonal"
          options={{ title: 'Cielo personal' }}
        >
          {props => (
            <PersonalSkyReading
              {...props}
              personalSkyReminder={personalSkyReminder}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="EspejoMensual"
          component={IntegratedMonthlyReview}
          options={{ title: 'Espejo mensual' }}
        />
        <Stack.Screen
          name="HoroscopoChino"
          component={ChineseHoroscope}
          options={{ title: 'Horóscopo chino' }}
        />
        <Stack.Screen
          name="ConfigurarHoroscopoChino"
          component={ChineseHoroscopeSetup}
          options={{ title: 'Tu perfil chino' }}
        />
        <Stack.Screen
          name="LecturaHoroscopoChino"
          options={{ title: 'Tu carta china' }}
        >
          {props => (
            <ChineseNatalReading
              {...props}
              chineseHoroscopeReminder={chineseHoroscopeReminder}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="ConfigurarNumerologia"
          component={NumerologySetup}
          options={{ title: 'Tu perfil numerológico' }}
        />
        <Stack.Screen
          name="LecturaNumerologia"
          options={{ title: 'Tu numerología' }}
        >
          {props => (
            <NumerologyReading
              {...props}
              numerologyReminder={numerologyReminder}
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="DetalleSueno"
          component={DreamDetail}
          options={{ title: 'Tu sueño' }}
        />
        <Stack.Screen
          name="Cuenta"
          options={{ title: 'Cuenta' }}
        >
          {props => (
            <HomeScreen
              {...props}
              user={user}
              signInWithGoogle={signInWithGoogle}
              signInWithEmail={signInWithEmail}
              registerWithEmail={registerWithEmail}
              resetPassword={resetPassword}
              signInAsGuest={signInAsGuest}
              forceAuthOptions
              allowGuest={false}
              panelTitle="Crea tu cuenta"
              panelSubtitle="Desbloquea tus lecturas gratuitas restantes y continúa donde estabas."
              heroTitle="Haz permanente tu espacio personal."
              heroText="Tus interpretaciones seguirán protegidas en este dispositivo y podrás profundizar en tus lecturas."
            />
          )}
        </Stack.Screen>
        <Stack.Screen
          name="PlanPremium"
          component={PlanPremium}
          options={{ title: 'Planes y Premium' }}
        />
        <Stack.Screen
          name="Configuracion"
          options={{ title: 'Ajustes' }}
        >
          {props => (
            <Configuracion
              {...props}
              user={user}
              dreamReminders={dreamReminders}
              chineseHoroscopeReminder={chineseHoroscopeReminder}
              numerologyReminder={numerologyReminder}
              pulseReminder={pulseReminder}
              personalSkyReminder={personalSkyReminder}
              deleteAccount={deleteAccount}
            />
          )}
        </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>

      {Boolean(user) && ROOT_TAB_ROUTES.has(currentRoute) ? (
        <BottomNavigation
          activeRoute={currentRoute}
          onNavigate={handleRootNavigation}
        />
      ) : null}
    </View>
  );
}
