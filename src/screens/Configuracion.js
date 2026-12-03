import React, { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AppIcon from '../components/AppIcon';
import { GlobalContext } from '../GlobalContext';
import {
  deleteChineseHoroscopeData,
  loadChineseHoroscopeState,
} from '../services/chineseHoroscopeRepository';
import {
  deleteNumerologyData,
  loadNumerologyState,
} from '../services/numerologyRepository';
import {
  clearPersonalSkyState,
  loadPersonalSkyState,
} from '../services/personalSkyRepository';
import { clearPulseRecords } from '../services/pulseRepository';
import {
  hasAcceptedAiPrivacyNotice,
  hasAcceptedChineseHoroscopeAiPrivacyNotice,
  hasAcceptedMonthlyAnalysisPrivacyNotice,
  hasAcceptedNumerologyAiPrivacyNotice,
  revokeAiPrivacyNotice,
  revokeChineseHoroscopeAiPrivacyNotice,
  revokeMonthlyAnalysisPrivacyNotice,
  revokeNumerologyAiPrivacyNotice,
} from '../services/privacyRepository';
import {
  getTelemetryConsent,
  resetTelemetryConsent,
  setTelemetryConsent as persistTelemetryConsent,
} from '../services/telemetry';
import { clearCurrentUserLocalData } from '../services/userStorage';
import { useJournalSync } from '../sync/JournalSyncContext';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppUpdates } from '../updates/AppUpdateContext';
import {
  THEME_PREFERENCES,
  useAppTheme,
  useThemeStyles,
} from '../theme/ThemeContext';

const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || '';
const TERMS_URL = process.env.EXPO_PUBLIC_TERMS_URL || '';
const ACCOUNT_DELETION_URL =
  process.env.EXPO_PUBLIC_ACCOUNT_DELETION_URL || '';

function InformationRow({ icon, title, text }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);

  return (
    <View style={styles.informationRow}>
      <View style={styles.informationIcon}>
        <AppIcon name={icon} size={19} color={colors.primary} />
      </View>
      <View style={styles.informationCopy}>
        <Text style={styles.informationTitle}>{title}</Text>
        <Text style={styles.informationText}>{text}</Text>
      </View>
    </View>
  );
}

export default function Configuracion({
  user,
  dreamReminders,
  chineseHoroscopeReminder,
  numerologyReminder,
  pulseReminder,
  personalSkyReminder,
  deleteAccount,
}) {
  const {
    clearRespuestas,
    profileSyncEnabled,
    profileSyncStatus,
    setProfileSyncEnabled,
  } = useContext(GlobalContext);
  const appUpdates = useAppUpdates();
  const {
    journalSyncEnabled,
    journalSyncStatus,
    setJournalSyncEnabled,
  } = useJournalSync();
  const { colors, preference, setThemePreference } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [aiConsent, setAiConsent] = useState(false);
  const [chineseHoroscopeConsent, setChineseHoroscopeConsent] = useState(false);
  const [numerologyConsent, setNumerologyConsent] = useState(false);
  const [monthlyConsent, setMonthlyConsent] = useState(false);
  const [telemetryConsent, setTelemetryConsentState] = useState(false);
  const [hasChineseProfile, setHasChineseProfile] = useState(false);
  const [hasNumerologyProfile, setHasNumerologyProfile] = useState(false);
  const [hasPersonalSkyProfile, setHasPersonalSkyProfile] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const loadConsentState = async () => {
    const [
      hasAiConsent,
      hasChineseConsent,
      hasNumerologyConsent,
      hasMonthlyConsent,
      hasTelemetryConsent,
      chineseState,
      numerologyState,
      personalSkyState,
    ] = await Promise.all([
      hasAcceptedAiPrivacyNotice(),
      hasAcceptedChineseHoroscopeAiPrivacyNotice(),
      hasAcceptedNumerologyAiPrivacyNotice(),
      hasAcceptedMonthlyAnalysisPrivacyNotice(),
      getTelemetryConsent(),
      loadChineseHoroscopeState(),
      loadNumerologyState(),
      loadPersonalSkyState(),
    ]);

    setAiConsent(hasAiConsent);
    setChineseHoroscopeConsent(hasChineseConsent);
    setNumerologyConsent(hasNumerologyConsent);
    setMonthlyConsent(hasMonthlyConsent);
    setTelemetryConsentState(hasTelemetryConsent === true);
    setHasChineseProfile(Boolean(chineseState?.natal?.chart));
    setHasNumerologyProfile(Boolean(numerologyState?.chart));
    setHasPersonalSkyProfile(Boolean(personalSkyState?.chart));
  };

  useEffect(() => {
    loadConsentState().catch(error => {
      console.error('Error cargando preferencias de privacidad:', error);
    });
  }, []);

  const handleRevokeAiConsent = () => {
    Alert.alert(
      'Quitar el permiso para usar inteligencia artificial',
      'Lunentra volverá a preguntarte antes de usar tus sueños, respuestas o cartas simbólicas para crear una lectura con inteligencia artificial.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Quitar permiso',
          onPress: async () => {
            try {
              setBusyAction('consent');
              await Promise.all([
                revokeAiPrivacyNotice(),
                revokeChineseHoroscopeAiPrivacyNotice(),
                revokeNumerologyAiPrivacyNotice(),
                revokeMonthlyAnalysisPrivacyNotice(),
              ]);
              setAiConsent(false);
              setChineseHoroscopeConsent(false);
              setNumerologyConsent(false);
              setMonthlyConsent(false);
            } catch (error) {
              console.error('Error revocando consentimiento:', error);
              Alert.alert('No pudimos guardar el cambio', 'Inténtalo de nuevo.');
            } finally {
              setBusyAction('');
            }
          },
        },
      ]
    );
  };

  const handleReminderChange = async enabled => {
    if (!dreamReminders?.setEnabled || busyAction) return;

    try {
      setBusyAction('notifications');
      const nextStatus = await dreamReminders.setEnabled(enabled);

      if (enabled && nextStatus.enabled) {
        Alert.alert(
          'Recordatorios activados',
          'Recibirás dos recordatorios por semana. Más adelante, Lunentra podrá ajustar la hora según cuándo suelas usar la app.'
        );
      } else if (enabled) {
        Alert.alert(
          'Las notificaciones están desactivadas',
          'Para recibir recordatorios, permite las notificaciones de Lunentra en los ajustes de tu teléfono.',
          [
            { text: 'Ahora no', style: 'cancel' },
            {
              text: 'Abrir ajustes del teléfono',
              onPress: () => Linking.openSettings().catch(() => null),
            },
          ]
        );
      }
    } catch (error) {
      console.error('Error cambiando los recordatorios:', error);
      Alert.alert(
        'No pudimos cambiar los recordatorios',
        'Inténtalo de nuevo.'
      );
    } finally {
      setBusyAction('');
    }
  };

  const handleChineseReminderChange = async enabled => {
    if (!chineseHoroscopeReminder?.setEnabled || busyAction) return;

    try {
      setBusyAction('chineseNotifications');
      const nextStatus = await chineseHoroscopeReminder.setEnabled(enabled);

      if (enabled && nextStatus.enabled) {
        Alert.alert(
          'Recordatorio diario activado',
          `Te avisaremos cada día a las ${nextStatus.reminderTimeLabel}.`
        );
      } else if (enabled) {
        Alert.alert(
          'Las notificaciones están desactivadas',
          'Para recibir tu recordatorio diario, permite las notificaciones de Lunentra en los ajustes del teléfono.',
          [
            { text: 'Ahora no', style: 'cancel' },
            {
              text: 'Abrir ajustes del teléfono',
              onPress: () => Linking.openSettings().catch(() => null),
            },
          ]
        );
      }
    } catch (error) {
      console.error('Error cambiando el recordatorio chino:', error);
      Alert.alert(
        'No pudimos cambiar el recordatorio',
        'Inténtalo de nuevo.'
      );
    } finally {
      setBusyAction('');
    }
  };

  const handleChineseReminderTime = async hour => {
    if (!chineseHoroscopeReminder?.setTime || busyAction) return;

    try {
      setBusyAction('chineseReminderTime');
      await chineseHoroscopeReminder.setTime(hour, 0);
    } catch (error) {
      console.error('Error cambiando la hora del recordatorio:', error);
      Alert.alert('No pudimos cambiar la hora', 'Inténtalo de nuevo.');
    } finally {
      setBusyAction('');
    }
  };

  const handleNumerologyReminderChange = async enabled => {
    if (!numerologyReminder?.setEnabled || busyAction) return;
    try {
      setBusyAction('numerologyNotifications');
      const nextStatus = await numerologyReminder.setEnabled(enabled);
      if (enabled && nextStatus.enabled) {
        Alert.alert(
          'Recordatorio diario activado',
          `Te avisaremos cada día a las ${nextStatus.reminderTimeLabel}.`
        );
      } else if (enabled) {
        Alert.alert(
          'Las notificaciones están desactivadas',
          'Para recibir tu recordatorio numerológico, permite las notificaciones de Lunentra en los ajustes del teléfono.',
          [
            { text: 'Ahora no', style: 'cancel' },
            {
              text: 'Abrir ajustes del teléfono',
              onPress: () => Linking.openSettings().catch(() => null),
            },
          ]
        );
      }
    } catch (error) {
      console.error('Error cambiando el recordatorio numerológico:', error);
      Alert.alert('No pudimos cambiar el recordatorio', 'Inténtalo de nuevo.');
    } finally {
      setBusyAction('');
    }
  };

  const handleNumerologyReminderTime = async hour => {
    if (!numerologyReminder?.setTime || busyAction) return;
    try {
      setBusyAction('numerologyReminderTime');
      await numerologyReminder.setTime(hour, 0);
    } catch (error) {
      console.error('Error cambiando la hora numerológica:', error);
      Alert.alert('No pudimos cambiar la hora', 'Inténtalo de nuevo.');
    } finally {
      setBusyAction('');
    }
  };

  const handleLocalDailyReminderChange = async (
    reminder,
    enabled,
    actionKey,
    label
  ) => {
    if (!reminder?.setEnabled || busyAction) return;
    try {
      setBusyAction(actionKey);
      const nextStatus = await reminder.setEnabled(enabled);
      if (enabled && nextStatus.enabled) {
        Alert.alert(
          'Recordatorio diario activado',
          `Te avisaremos cada día a las ${nextStatus.reminderTimeLabel}.`
        );
      } else if (enabled) {
        Alert.alert(
          'Las notificaciones están desactivadas',
          `Para recibir el recordatorio de ${label}, permite las notificaciones en los ajustes del teléfono.`,
          [
            { text: 'Ahora no', style: 'cancel' },
            {
              text: 'Abrir ajustes del teléfono',
              onPress: () => Linking.openSettings().catch(() => null),
            },
          ]
        );
      }
    } catch (error) {
      console.error(`Error cambiando el recordatorio de ${label}:`, error);
      Alert.alert('No pudimos cambiar el recordatorio', 'Inténtalo de nuevo.');
    } finally {
      setBusyAction('');
    }
  };

  const handleLocalDailyReminderTime = async (reminder, hour, actionKey) => {
    if (!reminder?.setTime || busyAction) return;
    try {
      setBusyAction(actionKey);
      await reminder.setTime(hour, 0);
    } catch (error) {
      Alert.alert('No pudimos cambiar la hora', 'Inténtalo de nuevo.');
    } finally {
      setBusyAction('');
    }
  };

  const handleTelemetryChange = async enabled => {
    if (busyAction) return;

    try {
      setBusyAction('telemetry');
      const savedConsent = await persistTelemetryConsent(enabled);
      setTelemetryConsentState(savedConsent);
    } catch (error) {
      console.error('Error cambiando la medición opcional:', error);
      Alert.alert('No pudimos guardar el cambio', 'Inténtalo de nuevo.');
    } finally {
      setBusyAction('');
    }
  };

  const handleProfileSyncChange = enabled => {
    if (!user || user.isAnonymous || busyAction) return;

    const applyChange = async () => {
      try {
        setBusyAction('profileSync');
        await setProfileSyncEnabled(enabled);
        Alert.alert(
          enabled ? 'Copia activada' : 'Copia desactivada',
          enabled
            ? 'Tus respuestas también se guardarán en tu cuenta para que puedas recuperarlas.'
            : 'La copia de tu cuenta se eliminó. Tus respuestas siguen guardadas en este teléfono.'
        );
      } catch (error) {
        Alert.alert(
          'No pudimos cambiar la copia',
          'Comprueba que tienes internet e inténtalo de nuevo. No hemos cambiado nada.'
        );
      } finally {
        setBusyAction('');
      }
    };

    Alert.alert(
      enabled ? '¿Guardar una copia de tus respuestas?' : '¿Eliminar la copia de tus respuestas?',
      enabled
        ? 'Las siete respuestas opcionales también se guardarán en tu cuenta. Así podrás recuperarlas si cambias de teléfono o vuelves a instalar Lunentra.'
        : 'La copia guardada en tu cuenta se eliminará. Tus respuestas seguirán en este teléfono, pero se perderán si borras la app.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: enabled ? 'Guardar copia' : 'Eliminar copia',
          style: enabled ? 'default' : 'destructive',
          onPress: applyChange,
        },
      ]
    );
  };

  const handleJournalSyncChange = enabled => {
    if (!user || user.isAnonymous || busyAction) return;

    const applyChange = async () => {
      try {
        setBusyAction('journalSync');
        await setJournalSyncEnabled(enabled);
        Alert.alert(
          enabled ? 'Copia de tus sueños activada' : 'Copia de tus sueños eliminada',
          enabled
            ? 'Tus sueños, interpretaciones y lecturas también se guardarán en tu cuenta para que puedas recuperarlos.'
            : 'La copia de tu cuenta se eliminó. Tus sueños siguen protegidos en este teléfono.'
        );
      } catch (error) {
        Alert.alert(
          'No pudimos cambiar la copia',
          'Comprueba que tienes internet e inténtalo de nuevo. Tus sueños siguen protegidos en este teléfono.'
        );
      } finally {
        setBusyAction('');
      }
    };

    Alert.alert(
      enabled ? '¿Guardar una copia de tus sueños?' : '¿Eliminar la copia de tus sueños?',
      enabled
        ? 'Tus sueños, interpretaciones, emociones y lecturas también se guardarán en tu cuenta. Tus respuestas personales tienen una copia aparte que puedes activar por separado.'
        : 'La copia guardada en tu cuenta se eliminará. Tus sueños seguirán en este teléfono, pero se perderán si borras la app.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: enabled ? 'Guardar copia' : 'Eliminar copia',
          style: enabled ? 'default' : 'destructive',
          onPress: applyChange,
        },
      ]
    );
  };

  const openExternalUrl = async (url, label) => {
    if (!url) return;

    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
    } else {
      Alert.alert('Enlace no disponible', `No se pudo abrir ${label}.`);
    }
  };

  const handleOpenPrivacyPolicy = () =>
    openExternalUrl(PRIVACY_POLICY_URL, 'la política de privacidad');

  const handleOpenTerms = () =>
    openExternalUrl(TERMS_URL, 'los términos de uso');

  const handleOpenAccountDeletion = () =>
    openExternalUrl(ACCOUNT_DELETION_URL, 'la página de eliminación de cuenta');

  const handleCheckForUpdates = async () => {
    if (busyAction) return;

    try {
      setBusyAction('updates');
      const result = await appUpdates.checkForUpdates({ manual: true });

      if (result.kind === 'play' || result.kind === 'ota') {
        appUpdates.showPrompt();
        return;
      }

      if (result.kind === 'none') {
        Alert.alert(
          'Lunentra está actualizada',
          'Ya tienes la versión más reciente.'
        );
        return;
      }

      if (result.kind !== 'busy') {
        Alert.alert(
          'No pudimos buscar actualizaciones',
          'Puedes abrir Lunentra en Google Play y comprobarlo allí.',
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Abrir Google Play',
              onPress: () => appUpdates.openPlayStore(),
            },
          ]
        );
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleOpenPlayStore = async () => {
    const opened = await appUpdates.openPlayStore();
    if (!opened) {
      Alert.alert(
        'Google Play no está disponible',
        'No pudimos abrir la página de Lunentra en este teléfono.'
      );
    }
  };

  const handleClearLocalData = () => {
    const hasRemoteCopies = profileSyncEnabled || journalSyncEnabled;

    Alert.alert(
      '¿Borrar todos tus datos?',
      hasRemoteCopies
        ? 'Se borrarán de este teléfono tus sueños, respuestas personales, emociones, análisis, cartas simbólicas y ajustes. También se eliminarán las copias guardadas en tu cuenta. No podrás recuperarlos.'
        : 'Se borrarán de este teléfono tus sueños, respuestas personales, emociones, análisis, cartas simbólicas y ajustes. No podrás recuperarlos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Borrar todo',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyAction('deleteLocal');
              if (profileSyncEnabled && user && !user.isAnonymous) {
                await setProfileSyncEnabled(false);
              }
              if (journalSyncEnabled && user && !user.isAnonymous) {
                await setJournalSyncEnabled(false);
              }
              if (dreamReminders?.enabled) {
                await dreamReminders.setEnabled(false);
              }
              if (chineseHoroscopeReminder?.enabled) {
                await chineseHoroscopeReminder.setEnabled(false);
              }
              if (numerologyReminder?.enabled) {
                await numerologyReminder.setEnabled(false);
              }
              if (pulseReminder?.enabled) {
                await pulseReminder.setEnabled(false);
              }
              if (personalSkyReminder?.enabled) {
                await personalSkyReminder.setEnabled(false);
              }
              await deleteChineseHoroscopeData();
              await deleteNumerologyData();
              await clearPersonalSkyState();
              await Promise.all([
                clearCurrentUserLocalData(),
                resetTelemetryConsent(),
              ]);
              clearRespuestas();
              setAiConsent(false);
              setChineseHoroscopeConsent(false);
              setNumerologyConsent(false);
              setMonthlyConsent(false);
              setTelemetryConsentState(false);
              setHasChineseProfile(false);
              setHasNumerologyProfile(false);
              setHasPersonalSkyProfile(false);
              Alert.alert('Todo se ha borrado', 'Tus datos se han eliminado.');
            } catch (error) {
              console.error('Error borrando datos locales:', error);
              Alert.alert('No pudimos borrar todos los datos', 'Inténtalo de nuevo.');
            } finally {
              setBusyAction('');
            }
          },
        },
      ]
    );
  };

  const handleDeleteChineseHoroscope = () => {
    if (busyAction || !hasChineseProfile) return;
    Alert.alert(
      '¿Eliminar tu carta china?',
      'Se borrarán el perfil natal, la lectura general, el historial diario y tus notas de este teléfono. También se eliminará la lectura natal asociada a tu cuenta en el servidor.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar carta',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyAction('deleteChineseHoroscope');
              if (chineseHoroscopeReminder?.enabled) {
                await chineseHoroscopeReminder.setEnabled(false);
              }
              await deleteChineseHoroscopeData();
              await revokeChineseHoroscopeAiPrivacyNotice();
              setChineseHoroscopeConsent(false);
              setHasChineseProfile(false);
              Alert.alert('Carta eliminada', 'Tus datos del horóscopo chino se han borrado.');
            } catch (error) {
              console.error('Error eliminando la carta china:', error);
              Alert.alert('No pudimos eliminar la carta', 'Inténtalo de nuevo.');
            } finally {
              setBusyAction('');
            }
          },
        },
      ]
    );
  };

  const handleDeleteNumerology = () => {
    if (busyAction || !hasNumerologyProfile) return;
    Alert.alert(
      '¿Eliminar tu carta numerológica?',
      'Se borrarán el nombre, la fecha, los cálculos, las reflexiones diarias y la lectura de este teléfono. También se desactivará su recordatorio y se eliminará la lectura asociada a tu cuenta en el servidor.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar carta',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyAction('deleteNumerology');
              if (numerologyReminder?.enabled) {
                await numerologyReminder.setEnabled(false);
              }
              await deleteNumerologyData();
              await revokeNumerologyAiPrivacyNotice();
              setNumerologyConsent(false);
              setHasNumerologyProfile(false);
              Alert.alert(
                'Carta eliminada',
                'Tus datos numerológicos se han borrado.'
              );
            } catch (error) {
              console.error('Error eliminando la carta numerológica:', error);
              Alert.alert('No pudimos eliminar la carta', 'Inténtalo de nuevo.');
            } finally {
              setBusyAction('');
            }
          },
        },
      ]
    );
  };

  const handleDeletePersonalSky = () => {
    if (busyAction || !hasPersonalSkyProfile) return;
    Alert.alert(
      '¿Eliminar tu cielo personal?',
      'Se borrarán los datos natales, las posiciones calculadas y tus observaciones diarias de este teléfono.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar cielo',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyAction('deletePersonalSky');
              if (personalSkyReminder?.enabled) {
                await personalSkyReminder.setEnabled(false);
              }
              await clearPersonalSkyState();
              setHasPersonalSkyProfile(false);
              Alert.alert('Cielo eliminado', 'Tus datos de Cielo personal se han borrado.');
            } catch (error) {
              Alert.alert('No pudimos eliminarlo', 'Inténtalo de nuevo.');
            } finally {
              setBusyAction('');
            }
          },
        },
      ]
    );
  };

  const handleDeletePulses = () => {
    if (busyAction) return;
    Alert.alert(
      '¿Eliminar todos tus pulsos?',
      'Se borrarán tus observaciones emocionales, comprobaciones y notas de este teléfono.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar pulsos',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusyAction('deletePulses');
              if (pulseReminder?.enabled) await pulseReminder.setEnabled(false);
              await clearPulseRecords();
              Alert.alert('Pulsos eliminados', 'Tus observaciones se han borrado.');
            } catch (error) {
              Alert.alert('No pudimos eliminarlos', 'Inténtalo de nuevo.');
            } finally {
              setBusyAction('');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    if (!deleteAccount || !user || user.isAnonymous) return;

    Alert.alert(
      '¿Eliminar tu cuenta de Lunentra?',
      'Se borrarán tu cuenta, la información guardada en ella y los datos de este teléfono. Si tienes una suscripción de Google Play, tendrás que cancelarla por separado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Continuar',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              '¿Eliminarla definitivamente?',
              'No podrás recuperar la cuenta ni sus datos. Si tienes Premium, cancela también la suscripción en Google Play para evitar futuros cobros.',
              [
                { text: 'Volver', style: 'cancel' },
                {
                  text: 'Eliminar definitivamente',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      setBusyAction('deleteAccount');
                      await deleteAccount();
                      clearRespuestas();
                      setAiConsent(false);
                      setChineseHoroscopeConsent(false);
                      setMonthlyConsent(false);
                      Alert.alert(
                        'Cuenta eliminada',
                        'Tu cuenta y sus datos asociados se han eliminado.'
                      );
                    } catch (error) {
                      const needsRecentLogin =
                        error?.details?.reason === 'recent-login-required' ||
                        error?.message?.includes('Vuelve a iniciar sesion');
                      Alert.alert(
                        needsRecentLogin ? 'Vuelve a iniciar sesión' : 'No pudimos eliminar la cuenta',
                        needsRecentLogin
                          ? 'Para proteger tu cuenta, cierra sesión, vuelve a entrar e intenta eliminarla otra vez durante los próximos 15 minutos.'
                          : 'Tu sesión sigue abierta para que puedas intentarlo de nuevo.'
                      );
                    } finally {
                      setBusyAction('');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const hasAnyAiConsent = aiConsent || chineseHoroscopeConsent ||
    numerologyConsent || monthlyConsent;
  const canSyncProfile = Boolean(user && !user.isAnonymous);
  const canSyncJournal = canSyncProfile;
  const reminderMeta = dreamReminders?.loading
    ? 'Comprobando...'
    : dreamReminders?.enabled
      ? `2 por semana · a las ${dreamReminders.reminderTimeLabel}`
      : 'Desactivados';
  const chineseReminderMeta = !hasChineseProfile
    ? 'Crea primero tu carta'
    : chineseHoroscopeReminder?.loading
    ? 'Comprobando...'
    : chineseHoroscopeReminder?.enabled
      ? `Cada día · ${chineseHoroscopeReminder.reminderTimeLabel}`
      : 'Desactivado';
  const numerologyReminderMeta = !hasNumerologyProfile
    ? 'Crea primero tu carta'
    : numerologyReminder?.loading
      ? 'Comprobando...'
      : numerologyReminder?.enabled
        ? `Cada día · ${numerologyReminder.reminderTimeLabel}`
        : 'Desactivado';
  const pulseReminderMeta = pulseReminder?.loading
    ? 'Comprobando...'
    : pulseReminder?.enabled
      ? `Cada día · ${pulseReminder.reminderTimeLabel}`
      : 'Desactivado';
  const personalSkyReminderMeta = !hasPersonalSkyProfile
    ? 'Crea primero tu cielo personal'
    : personalSkyReminder?.loading
      ? 'Comprobando...'
      : personalSkyReminder?.enabled
        ? `Cada día · ${personalSkyReminder.reminderTimeLabel}`
        : 'Desactivado';
  const journalSyncMeta = !canSyncJournal
    ? 'Necesitas crear una cuenta'
    : journalSyncStatus === 'loading'
      ? 'Comprobando...'
      : journalSyncStatus === 'saving'
        ? 'Guardando copia...'
        : journalSyncStatus === 'error'
          ? 'No hemos podido actualizar la copia'
          : journalSyncEnabled
            ? 'Copia en tu cuenta activada'
            : 'Guardado solo en este teléfono';
  const profileSyncMeta = !canSyncProfile
    ? 'Necesitas crear una cuenta'
    : profileSyncStatus === 'loading'
      ? 'Comprobando...'
      : profileSyncStatus === 'saving'
        ? 'Guardando copia...'
        : profileSyncStatus === 'error'
          ? 'No hemos podido actualizar la copia'
          : profileSyncEnabled
            ? 'Copia en tu cuenta activada'
            : 'Guardadas solo en este teléfono';
  const installedVersionLabel = appUpdates.installedVersion || 'no disponible';
  const appUpdateMeta = appUpdates.status === 'available'
    ? 'Nueva versión disponible'
    : appUpdates.status === 'downloading'
      ? `Descargando… ${Math.round(appUpdates.progress * 100)} %`
      : appUpdates.status === 'downloaded'
        ? 'Actualización lista para reiniciar'
        : appUpdates.status === 'installing'
          ? 'Instalando actualización…'
          : `Versión instalada: ${installedVersionLabel}`;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.appearanceCard}>
        <Text style={styles.appearanceEyebrow}>AJUSTES</Text>
        <Text style={styles.appearanceTitle}>Cómo se ve la app</Text>
        <Text style={styles.appearanceText}>
          Elige el aspecto que te resulte más cómodo. “Como el teléfono”
          cambiará automáticamente entre claro y oscuro.
        </Text>
        <View
          accessibilityRole="radiogroup"
          style={styles.appearanceOptions}
        >
          {[
            [THEME_PREFERENCES.system, 'Como el teléfono'],
            [THEME_PREFERENCES.light, 'Claro'],
            [THEME_PREFERENCES.dark, 'Oscuro'],
          ].map(([value, label]) => {
            const selected = preference === value;
            return (
              <TouchableOpacity
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setThemePreference(value)}
                style={[
                  styles.appearanceOption,
                  selected && styles.appearanceOptionSelected,
                ]}
              >
                <Text
                  style={[
                    styles.appearanceOptionText,
                    selected && styles.appearanceOptionTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Actualizaciones</Text>
            <Text style={styles.sectionMeta}>{appUpdateMeta}</Text>
          </View>
          <AppIcon name="refresh" size={21} color={colors.primary} />
        </View>
        <Text style={styles.sectionDescription}>
          Lunentra busca mejoras automáticamente. También puedes comprobar ahora
          si hay alguna disponible.
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={handleCheckForUpdates}
          disabled={busyAction === 'updates'}
        >
          {busyAction === 'updates' ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={styles.primaryButtonText}>Buscar actualizaciones</Text>
          )}
        </TouchableOpacity>
        {Platform.OS === 'android' ? (
          <TouchableOpacity style={styles.linkButton} onPress={handleOpenPlayStore}>
            <Text style={styles.linkButtonText}>Abrir Lunentra en Google Play</Text>
            <AppIcon name="arrowRight" size={17} color={colors.primary} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>TU PRIVACIDAD IMPORTA</Text>
        <Text style={styles.heroTitle}>Tú decides sobre tu información.</Text>
        <Text style={styles.heroText}>
          Aquí puedes ver dónde se guarda, cuándo se comparte y cambiar tus
          opciones cuando quieras.
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Cómo cuidamos tu información</Text>
        <InformationRow
          icon="lock"
          title="Protegida en tu teléfono"
          text="Tus sueños y respuestas se guardan protegidos en este teléfono. Si tienes una cuenta, puedes guardar una copia para recuperarlos al cambiar de teléfono."
        />
        <InformationRow
          icon="send"
          title="Solo se comparte para crear una lectura"
          text="Cuando pides una lectura, se usa el sueño y la información personal que decidiste añadir. A veces también se usa tu sueño anterior para dar continuidad."
        />
        <InformationRow
          icon="profile"
          title="Tú eliges qué contar"
          text="Responder a las preguntas personales es opcional. Puedes cambiar o borrar tus respuestas cuando quieras."
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Copia de mis sueños</Text>
            <Text style={styles.sectionMeta}>{journalSyncMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Guardar una copia de mis sueños en mi cuenta"
            disabled={
              !canSyncJournal ||
              busyAction === 'journalSync' ||
              journalSyncStatus === 'loading'
            }
            onValueChange={handleJournalSyncChange}
            thumbColor={journalSyncEnabled ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={journalSyncEnabled}
          />
        </View>
        <Text style={styles.sectionDescription}>
          {canSyncJournal
            ? 'Al activarla, tus sueños, interpretaciones, emociones y lecturas también se guardan en tu cuenta. Así podrás recuperarlos si cambias de teléfono o vuelves a instalar Lunentra.'
            : 'Como estás usando Lunentra sin cuenta, tus sueños solo se guardan en este teléfono. Si borras la app, no podrás recuperarlos.'}
        </Text>
        {journalSyncStatus === 'error' ? (
          <Text style={styles.syncErrorText}>
            Tus sueños siguen a salvo en este teléfono. Abre Lunentra cuando tengas
            internet antes de borrar la app o cambiar de teléfono.
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Copia de mis respuestas</Text>
            <Text style={styles.sectionMeta}>{profileSyncMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Guardar una copia de mis respuestas en mi cuenta"
            disabled={
              !canSyncProfile ||
              busyAction === 'profileSync' ||
              profileSyncStatus === 'loading'
            }
            onValueChange={handleProfileSyncChange}
            thumbColor={profileSyncEnabled ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={profileSyncEnabled}
          />
        </View>
        <Text style={styles.sectionDescription}>
          {canSyncProfile
            ? 'Al activarla, tus siete respuestas personales también se guardan en tu cuenta. Así podrás recuperarlas si cambias de teléfono o vuelves a instalar Lunentra.'
            : 'Como estás usando Lunentra sin cuenta, tus respuestas solo se guardan en este teléfono. Si borras la app, no podrás recuperarlas.'}
        </Text>
        {profileSyncStatus === 'error' ? (
          <Text style={styles.syncErrorText}>
            Tus respuestas siguen a salvo en este teléfono. Abre Lunentra cuando
            tengas internet antes de borrar la app o cambiar de teléfono.
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Permiso para usar inteligencia artificial</Text>
            <Text style={styles.sectionMeta}>
              {hasAnyAiConsent ? 'Permiso dado' : 'Te lo pediremos cuando haga falta'}
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              hasAnyAiConsent && styles.statusBadgeActive,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                hasAnyAiConsent && styles.statusBadgeTextActive,
              ]}
            >
              {hasAnyAiConsent ? 'PERMITIDO' : 'SIN PERMISO'}
            </Text>
          </View>
        </View>
        {hasAnyAiConsent ? (
          <TouchableOpacity
            style={styles.outlineButton}
            onPress={handleRevokeAiConsent}
            disabled={busyAction === 'consent'}
          >
            {busyAction === 'consent' ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : (
              <Text style={styles.outlineButtonText}>Quitar permiso</Text>
            )}
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Ayudar a mejorar la app</Text>
            <Text style={styles.sectionMeta}>
              {telemetryConsent ? 'Activado' : 'Desactivado'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Compartir datos anónimos para ayudar a mejorar Lunentra"
            disabled={busyAction === 'telemetry'}
            onValueChange={handleTelemetryChange}
            thumbColor={telemetryConsent ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={telemetryConsent}
          />
        </View>
        <Text style={styles.sectionDescription}>
          Si lo activas, Lunentra recibe datos anónimos sobre qué partes de la app
          se usan y si ocurre algún problema. Nunca incluye tus sueños, respuestas
          personales ni lecturas. Tampoco se usa para mostrarte anuncios.
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Recordatorios de sueños</Text>
            <Text style={styles.sectionMeta}>{reminderMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Recibir dos recordatorios de sueños por semana"
            disabled={
              busyAction === 'notifications' || dreamReminders?.loading
            }
            onValueChange={handleReminderChange}
            thumbColor={dreamReminders?.enabled ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={Boolean(dreamReminders?.enabled)}
          />
        </View>
        <Text style={styles.sectionDescription}>
          Recibirás dos recordatorios en días diferentes cada semana. Después de
          10 interpretaciones, Lunentra podrá ajustar la hora según cuándo suelas
          usar la app. Todo se calcula en este teléfono y no se lee el contenido
          de tus sueños.
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Horóscopo chino diario</Text>
            <Text style={styles.sectionMeta}>{chineseReminderMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Recibir un recordatorio diario del horóscopo chino"
            disabled={
              !hasChineseProfile ||
              busyAction === 'chineseNotifications' ||
              chineseHoroscopeReminder?.loading
            }
            onValueChange={handleChineseReminderChange}
            thumbColor={
              chineseHoroscopeReminder?.enabled ? colors.white : colors.muted
            }
            trackColor={{ false: colors.line, true: colors.primary }}
            value={Boolean(chineseHoroscopeReminder?.enabled)}
          />
        </View>
        <Text style={styles.sectionDescription}>
          Recibe un aviso local para consultar el tono simbólico del día. La
          notificación no contiene datos natales ni una predicción personal.
        </Text>
        <View style={styles.reminderTimeOptions}>
          {[8, 13, 20].map(hour => {
            const selected = chineseHoroscopeReminder?.hour === hour;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected }}
                disabled={
                  !hasChineseProfile ||
                  busyAction === 'chineseReminderTime' ||
                  chineseHoroscopeReminder?.loading
                }
                key={hour}
                onPress={() => handleChineseReminderTime(hour)}
                style={[
                  styles.reminderTimeOption,
                  selected && styles.reminderTimeOptionSelected,
                  !hasChineseProfile && styles.reminderTimeOptionDisabled,
                ]}
              >
                <Text
                  style={[
                    styles.reminderTimeOptionText,
                    selected && styles.reminderTimeOptionTextSelected,
                  ]}
                >
                  {String(hour).padStart(2, '0')}:00
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {hasChineseProfile ? (
          <TouchableOpacity
            disabled={busyAction === 'deleteChineseHoroscope'}
            onPress={handleDeleteChineseHoroscope}
            style={styles.deleteChineseButton}
          >
            {busyAction === 'deleteChineseHoroscope' ? (
              <ActivityIndicator color={colors.danger} size="small" />
            ) : (
              <>
                <AppIcon name="trash" size={16} color={colors.danger} />
                <Text style={styles.deleteChineseText}>Eliminar mi carta china</Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Numerología diaria</Text>
            <Text style={styles.sectionMeta}>{numerologyReminderMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Recibir un recordatorio numerológico diario"
            disabled={
              !hasNumerologyProfile ||
              busyAction === 'numerologyNotifications' ||
              numerologyReminder?.loading
            }
            onValueChange={handleNumerologyReminderChange}
            thumbColor={numerologyReminder?.enabled ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={Boolean(numerologyReminder?.enabled)}
          />
        </View>
        <Text style={styles.sectionDescription}>
          Recibe un aviso local para consultar tu día personal y guardar una
          reflexión. La notificación no contiene nombre, fecha ni números
          personales. Tus notas permanecen cifradas en el teléfono.
        </Text>
        <View style={styles.reminderTimeOptions}>
          {[9, 14, 21].map(hour => {
            const selected = numerologyReminder?.hour === hour;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected }}
                disabled={
                  !hasNumerologyProfile ||
                  busyAction === 'numerologyReminderTime' ||
                  numerologyReminder?.loading
                }
                key={hour}
                onPress={() => handleNumerologyReminderTime(hour)}
                style={[
                  styles.reminderTimeOption,
                  selected && styles.reminderTimeOptionSelected,
                  !hasNumerologyProfile && styles.reminderTimeOptionDisabled,
                ]}
              >
                <Text
                  style={[
                    styles.reminderTimeOptionText,
                    selected && styles.reminderTimeOptionTextSelected,
                  ]}
                >
                  {String(hour).padStart(2, '0')}:00
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {hasNumerologyProfile ? (
          <TouchableOpacity
            disabled={busyAction === 'deleteNumerology'}
            onPress={handleDeleteNumerology}
            style={styles.deleteChineseButton}
          >
            {busyAction === 'deleteNumerology' ? (
              <ActivityIndicator color={colors.danger} size="small" />
            ) : (
              <>
                <AppIcon name="trash" size={16} color={colors.danger} />
                <Text style={styles.deleteChineseText}>
                  Eliminar mi carta numerológica
                </Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Pulso diario</Text>
            <Text style={styles.sectionMeta}>{pulseReminderMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Recibir un recordatorio para hacer el Pulso"
            disabled={busyAction === 'pulseNotifications' || pulseReminder?.loading}
            onValueChange={enabled => handleLocalDailyReminderChange(
              pulseReminder,
              enabled,
              'pulseNotifications',
              'Pulso'
            )}
            thumbColor={pulseReminder?.enabled ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={Boolean(pulseReminder?.enabled)}
          />
        </View>
        <Text style={styles.sectionDescription}>
          Un aviso local y amable para observarte. No exige una racha ni incluye
          emociones, notas u otros datos personales.
        </Text>
        <View style={styles.reminderTimeOptions}>
          {[9, 15, 20].map(hour => {
            const selected = pulseReminder?.hour === hour;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected }}
                disabled={busyAction === 'pulseReminderTime' || pulseReminder?.loading}
                key={hour}
                onPress={() => handleLocalDailyReminderTime(
                  pulseReminder,
                  hour,
                  'pulseReminderTime'
                )}
                style={[styles.reminderTimeOption, selected && styles.reminderTimeOptionSelected]}
              >
                <Text style={[styles.reminderTimeOptionText, selected && styles.reminderTimeOptionTextSelected]}>
                  {String(hour).padStart(2, '0')}:00
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          disabled={busyAction === 'deletePulses'}
          onPress={handleDeletePulses}
          style={styles.deleteChineseButton}
        >
          {busyAction === 'deletePulses' ? (
            <ActivityIndicator color={colors.danger} size="small" />
          ) : (
            <>
              <AppIcon name="trash" size={16} color={colors.danger} />
              <Text style={styles.deleteChineseText}>Eliminar todos mis pulsos</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderCopy}>
            <Text style={styles.sectionTitle}>Cielo personal diario</Text>
            <Text style={styles.sectionMeta}>{personalSkyReminderMeta}</Text>
          </View>
          <Switch
            accessibilityLabel="Recibir un recordatorio de Cielo personal"
            disabled={
              !hasPersonalSkyProfile ||
              busyAction === 'personalSkyNotifications' ||
              personalSkyReminder?.loading
            }
            onValueChange={enabled => handleLocalDailyReminderChange(
              personalSkyReminder,
              enabled,
              'personalSkyNotifications',
              'Cielo personal'
            )}
            thumbColor={personalSkyReminder?.enabled ? colors.white : colors.muted}
            trackColor={{ false: colors.line, true: colors.primary }}
            value={Boolean(personalSkyReminder?.enabled)}
          />
        </View>
        <Text style={styles.sectionDescription}>
          El aviso solo indica que tu lectura está lista. No contiene posiciones,
          datos natales ni afirmaciones sobre lo que ocurrirá.
        </Text>
        <View style={styles.reminderTimeOptions}>
          {[8, 13, 20].map(hour => {
            const selected = personalSkyReminder?.hour === hour;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected }}
                disabled={
                  !hasPersonalSkyProfile ||
                  busyAction === 'personalSkyReminderTime' ||
                  personalSkyReminder?.loading
                }
                key={hour}
                onPress={() => handleLocalDailyReminderTime(
                  personalSkyReminder,
                  hour,
                  'personalSkyReminderTime'
                )}
                style={[
                  styles.reminderTimeOption,
                  selected && styles.reminderTimeOptionSelected,
                  !hasPersonalSkyProfile && styles.reminderTimeOptionDisabled,
                ]}
              >
                <Text style={[styles.reminderTimeOptionText, selected && styles.reminderTimeOptionTextSelected]}>
                  {String(hour).padStart(2, '0')}:00
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {hasPersonalSkyProfile ? (
          <TouchableOpacity
            disabled={busyAction === 'deletePersonalSky'}
            onPress={handleDeletePersonalSky}
            style={styles.deleteChineseButton}
          >
            {busyAction === 'deletePersonalSky' ? (
              <ActivityIndicator color={colors.danger} size="small" />
            ) : (
              <>
                <AppIcon name="trash" size={16} color={colors.danger} />
                <Text style={styles.deleteChineseText}>Eliminar mi cielo personal</Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Importante</Text>
        <Text style={styles.sectionDescription}>
          Lunentra ayuda a reflexionar sobre tus sueños y ciclos simbólicos. Sus
          lecturas no son hechos ni predicciones y no deben decidir por ti. Tampoco
          sustituye ayuda médica o psicológica ni puede diagnosticar o tratar
          problemas de salud. Si necesitas ayuda, habla con un profesional.
        </Text>
        {PRIVACY_POLICY_URL ? (
          <TouchableOpacity
            style={styles.linkButton}
            onPress={handleOpenPrivacyPolicy}
          >
            <Text style={styles.linkButtonText}>Cómo cuidamos tu privacidad</Text>
            <AppIcon name="arrowRight" size={17} color={colors.primary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.pendingPolicyBox}>
            <Text style={styles.pendingPolicyText}>
              La información sobre privacidad no está disponible en este momento.
            </Text>
          </View>
        )}
        {!!TERMS_URL && (
          <TouchableOpacity style={styles.linkButton} onPress={handleOpenTerms}>
            <Text style={styles.linkButtonText}>Leer las condiciones de uso</Text>
            <AppIcon name="arrowRight" size={17} color={colors.primary} />
          </TouchableOpacity>
        )}
        {!!ACCOUNT_DELETION_URL && (
          <TouchableOpacity
            style={styles.linkButton}
            onPress={handleOpenAccountDeletion}
          >
            <Text style={styles.linkButtonText}>Pedir la eliminación de mi cuenta en la web</Text>
            <AppIcon name="arrowRight" size={17} color={colors.primary} />
          </TouchableOpacity>
        )}
      </View>

      {user && !user.isAnonymous && (
        <View style={[styles.section, styles.dangerSection]}>
          <Text style={styles.dangerTitle}>Eliminar mi cuenta</Text>
          <Text style={styles.sectionDescription}>
            Borra tu cuenta, la información guardada en ella y los datos de este
            teléfono. Si pagas Premium con Google Play, tendrás que cancelar la
            suscripción por separado.
          </Text>
          <TouchableOpacity
            style={styles.dangerButton}
            onPress={handleDeleteAccount}
            disabled={busyAction === 'deleteAccount'}
          >
            {busyAction === 'deleteAccount' ? (
              <ActivityIndicator color={colors.white} size="small" />
            ) : (
              <Text style={styles.dangerButtonText}>Eliminar mi cuenta</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.section, styles.dangerSection]}>
        <Text style={styles.dangerTitle}>
          Borrar todos mis datos
        </Text>
        <Text style={styles.sectionDescription}>
          Borra de este teléfono tus sueños, respuestas personales, emociones,
          análisis, cartas simbólicas y ajustes. Si tienes copias guardadas en tu
          cuenta, también se borrarán. No podrás recuperarlos.
        </Text>
        <TouchableOpacity
          style={styles.dangerButton}
          onPress={handleClearLocalData}
          disabled={busyAction === 'deleteLocal'}
        >
          {busyAction === 'deleteLocal' ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={styles.dangerButtonText}>Borrar todos mis datos</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  container: {
    paddingHorizontal: screenPadding,
    paddingTop: spacing.lg,
    paddingBottom: 36,
  },
  appearanceCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginBottom: spacing.xxl,
    padding: spacing.lg,
  },
  appearanceEyebrow: {
    ...typography.eyebrow,
    color: colors.primary,
  },
  appearanceTitle: {
    ...typography.sectionTitle,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  appearanceText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  appearanceOptions: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: 3,
  },
  appearanceOption: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 42,
    paddingHorizontal: spacing.xs,
  },
  appearanceOptionSelected: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  appearanceOptionText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  appearanceOptionTextSelected: {
    color: colors.primary,
    fontWeight: '800',
  },
  heroCard: {
    marginBottom: spacing.xxl,
  },
  eyebrow: {
    ...typography.eyebrow,
    color: colors.primary,
  },
  heroTitle: {
    ...typography.title,
    color: colors.ink,
    marginTop: spacing.sm,
  },
  heroText: {
    ...typography.body,
    color: colors.muted,
    marginTop: spacing.sm,
  },
  section: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    marginBottom: spacing.xxl,
    paddingBottom: spacing.xxl,
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.ink,
  },
  sectionDescription: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 7,
  },
  informationRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    marginTop: 15,
  },
  informationIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 9,
    height: 38,
    justifyContent: 'center',
    marginRight: 11,
    width: 38,
  },
  informationCopy: {
    flex: 1,
  },
  informationTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  informationText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },
  sectionHeaderRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sectionHeaderCopy: {
    flex: 1,
    marginRight: spacing.md,
  },
  sectionMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 4,
  },
  reminderTimeOptions: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  reminderTimeOption: {
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    marginRight: spacing.sm,
    minWidth: 68,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  reminderTimeOptionSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  reminderTimeOptionText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  reminderTimeOptionTextSelected: {
    color: colors.primary,
    fontWeight: '800',
  },
  reminderTimeOptionDisabled: { opacity: 0.45 },
  deleteChineseButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
  },
  deleteChineseText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '800',
    marginLeft: spacing.sm,
  },
  syncErrorText: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  statusBadge: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statusBadgeActive: {
    backgroundColor: colors.successSoft,
  },
  statusBadgeText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
  },
  statusBadgeTextActive: {
    color: colors.success,
  },
  outlineButton: {
    alignItems: 'center',
    borderColor: colors.primary,
    borderRadius: radii.md,
    borderWidth: 1,
    justifyContent: 'center',
    marginTop: 14,
    minHeight: 44,
    paddingHorizontal: 14,
  },
  outlineButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  primaryButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.midnight,
    borderRadius: radii.md,
    justifyContent: 'center',
    marginTop: 13,
    minHeight: 44,
    paddingHorizontal: 15,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  linkButton: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: 14,
  },
  linkButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
    marginRight: 7,
  },
  pendingPolicyBox: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warm,
    borderRadius: radii.md,
    borderWidth: 1,
    marginTop: 13,
    padding: 11,
  },
  pendingPolicyText: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 18,
  },
  dangerSection: {
    borderBottomColor: colors.danger,
  },
  dangerTitle: {
    color: colors.danger,
    fontSize: 17,
    fontWeight: '800',
  },
  dangerButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.danger,
    borderRadius: radii.md,
    justifyContent: 'center',
    marginTop: 14,
    minHeight: 44,
    paddingHorizontal: 15,
  },
  dangerButtonText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
});
