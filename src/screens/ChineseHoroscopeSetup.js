import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AppIcon from '../components/AppIcon';
import {
  acceptChineseHoroscopeAiPrivacyNotice,
  hasAcceptedChineseHoroscopeAiPrivacyNotice,
} from '../services/privacyRepository';
import {
  createChineseNatalReading,
  loadChineseHoroscopeState,
} from '../services/chineseHoroscopeRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const YEAR_BOUNDARIES = [
  {
    id: 'lunar_new_year',
    title: 'Año Nuevo lunar',
    text: 'La convención popular para identificar tu animal principal.',
  },
  {
    id: 'li_chun',
    title: 'Li Chun',
    text: 'La convención usada para el pilar anual de la carta BaZi.',
  },
];

const getDefaultTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
  } catch (error) {
    return 'Europe/Madrid';
  }
};

const isValidDate = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const today = new Date();

  return year >= 1900 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getTime() <= today.getTime();
};

const getErrorMessage = error => {
  const details = error?.details || error?.customData?.details || {};
  if (details.reason === 'chinese-natal-daily-limit') {
    return 'Has actualizado tu carta varias veces hoy. Podrás volver a hacerlo mañana.';
  }
  if (details.reason === 'invalid-birth-date') {
    return 'Revisa la fecha de nacimiento.';
  }
  if (details.reason === 'invalid-birth-time') {
    return 'Revisa la hora de nacimiento.';
  }
  return 'No se pudo crear la carta ahora. Comprueba tu conexión e inténtalo de nuevo.';
};

const requestPrivacyConsent = async () => {
  if (await hasAcceptedChineseHoroscopeAiPrivacyNotice()) return true;

  return new Promise(resolve => {
    Alert.alert(
      'Privacidad de tu carta china',
      'Tu fecha, la hora si la conoces y la convención elegida se enviarán a nuestro servidor para calcular la carta. El proveedor de IA recibirá solo la carta derivada, no tu fecha ni tu hora. En este teléfono se guardarán cifradas. La lectura es cultural y simbólica, no una predicción.',
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        {
          text: 'Aceptar y continuar',
          onPress: async () => {
            try {
              await acceptChineseHoroscopeAiPrivacyNotice();
              resolve(true);
            } catch (error) {
              resolve(false);
            }
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
};

export default function ChineseHoroscopeSetup({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [birthDate, setBirthDate] = useState('');
  const [birthTime, setBirthTime] = useState('');
  const [birthTimeKnown, setBirthTimeKnown] = useState(false);
  const [birthTimezone, setBirthTimezone] = useState(getDefaultTimezone());
  const [yearBoundary, setYearBoundary] = useState('lunar_new_year');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadChineseHoroscopeState()
      .then(state => {
        if (!state.profile) return;
        setBirthDate(state.profile.birthDate || '');
        setBirthTime(state.profile.birthTime || '');
        setBirthTimeKnown(Boolean(state.profile.birthTime));
        setBirthTimezone(state.profile.birthTimezone || getDefaultTimezone());
        setYearBoundary(state.profile.yearBoundary || 'lunar_new_year');
      })
      .catch(error => {
        console.error('Error cargando el perfil de horóscopo chino:', error);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async () => {
    if (!isValidDate(birthDate)) {
      Alert.alert(
        'Revisa la fecha',
        'Escríbela como AAAA-MM-DD, por ejemplo 1990-06-15.'
      );
      return;
    }
    if (birthTimeKnown && !/^([01]\d|2[0-3]):[0-5]\d$/.test(birthTime)) {
      Alert.alert(
        'Revisa la hora',
        'Escríbela en formato de 24 horas, por ejemplo 09:30.'
      );
      return;
    }

    const accepted = await requestPrivacyConsent();
    if (!accepted) return;

    setSubmitting(true);
    try {
      const { natal } = await createChineseNatalReading({
        birthDate,
        birthTime: birthTimeKnown ? birthTime : '',
        birthTimezone,
        yearBoundary,
      });
      trackProductEvent('chinese_profile_saved', {
        animalId: natal.chart.primary.animalId,
        completeness: natal.chart.completeness,
        yearBoundary,
      });
      trackProductEvent('chinese_natal_completed', {
        animalId: natal.chart.primary.animalId,
        completeness: natal.chart.completeness,
      });
      navigation.replace('LecturaHoroscopoChino');
    } catch (error) {
      console.error('Error creando el perfil de horóscopo chino:', error);
      Alert.alert('Carta no disponible', getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="small" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>TU MAPA SIMBÓLICO</Text>
        <Text style={styles.title}>Crea tu perfil de horóscopo chino</Text>
        <Text style={styles.intro}>
          La fecha permite calcular el signo, el elemento y tres pilares. Si
          conoces la hora, añadiremos el cuarto sin hacer suposiciones.
        </Text>

        <View style={styles.formSection}>
          <Text style={styles.label}>Fecha de nacimiento</Text>
          <TextInput
            accessibilityLabel="Fecha de nacimiento"
            autoCapitalize="none"
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            onChangeText={setBirthDate}
            placeholder="AAAA-MM-DD"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            value={birthDate}
          />
          <Text style={styles.hint}>
            Importante para quienes nacieron cerca del Año Nuevo lunar.
          </Text>

          <Text style={[styles.label, styles.fieldSpacing]}>
            ¿Conoces la hora?
          </Text>
          <View style={styles.choiceRow}>
            <TouchableOpacity
              onPress={() => setBirthTimeKnown(false)}
              style={[
                styles.choiceButton,
                !birthTimeKnown && styles.choiceButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  !birthTimeKnown && styles.choiceTextActive,
                ]}
              >
                No la sé
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setBirthTimeKnown(true)}
              style={[
                styles.choiceButton,
                birthTimeKnown && styles.choiceButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.choiceText,
                  birthTimeKnown && styles.choiceTextActive,
                ]}
              >
                Sí
              </Text>
            </TouchableOpacity>
          </View>

          {birthTimeKnown ? (
            <>
              <TextInput
                accessibilityLabel="Hora de nacimiento"
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                onChangeText={setBirthTime}
                placeholder="HH:MM"
                placeholderTextColor={colors.subtle}
                style={[styles.input, styles.compactInput]}
                value={birthTime}
              />
              <Text style={styles.hint}>
                Usaremos la hora civil local. Zona detectada: {birthTimezone}.
              </Text>
            </>
          ) : (
            <Text style={styles.hint}>
              No asignaremos una hora por defecto ni inventaremos el pilar.
            </Text>
          )}
        </View>

        <View style={styles.boundarySection}>
          <Text style={styles.sectionTitle}>Convención para tu animal principal</Text>
          <Text style={styles.sectionIntro}>
            Verás las dos si producen resultados distintos. Puedes cambiarla
            después sin perder transparencia sobre el cálculo.
          </Text>
          {YEAR_BOUNDARIES.map(option => {
            const selected = yearBoundary === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => setYearBoundary(option.id)}
                style={[styles.boundaryCard, selected && styles.boundaryCardActive]}
              >
                <View style={styles.radioOuter}>
                  {selected ? <View style={styles.radioInner} /> : null}
                </View>
                <View style={styles.boundaryCopy}>
                  <Text style={styles.boundaryTitle}>{option.title}</Text>
                  <Text style={styles.boundaryText}>{option.text}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.privacyCard}>
          <AppIcon name="shield" size={19} color={colors.success} />
          <Text style={styles.privacyText}>
            Tus datos natales se guardan cifrados en este teléfono. El servidor
            conserva una copia de la lectura y una huella técnica de la carta
            calculada para evitar generaciones repetidas, no la fecha ni la hora.
          </Text>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          disabled={submitting}
          onPress={handleSubmit}
          style={[styles.primaryButton, submitting && styles.buttonDisabled]}
        >
          {submitting ? (
            <ActivityIndicator color="#172033" size="small" />
          ) : (
            <>
              <Text style={styles.primaryButtonText}>Crear mi carta</Text>
              <AppIcon name="arrowRight" size={18} color="#172033" />
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.disclaimer}>
          Esta experiencia presenta una tradición cultural como herramienta de
          reflexión. No demuestra rasgos personales ni predice acontecimientos.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  loading: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: 'center',
  },
  container: {
    paddingBottom: 52,
    paddingHorizontal: screenPadding,
    paddingTop: spacing.lg,
  },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.ink, marginTop: spacing.sm },
  intro: { ...typography.body, color: colors.muted, marginTop: spacing.sm },
  formSection: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing.xxl,
    padding: spacing.lg,
  },
  label: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  fieldSpacing: { marginTop: spacing.xl },
  input: {
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    marginTop: spacing.sm,
    minHeight: 50,
    paddingHorizontal: spacing.md,
  },
  compactInput: { marginTop: spacing.md },
  hint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  choiceRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  choiceButton: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: radii.pill,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 11,
  },
  choiceButtonActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  choiceText: { color: colors.muted, fontSize: 13, fontWeight: '800' },
  choiceTextActive: { color: colors.primary },
  boundarySection: { marginTop: spacing.xxxl },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink },
  sectionIntro: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: spacing.sm,
  },
  boundaryCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    marginTop: spacing.md,
    padding: spacing.lg,
  },
  boundaryCardActive: { borderColor: colors.primary },
  radioOuter: {
    alignItems: 'center',
    borderColor: colors.primary,
    borderRadius: 9,
    borderWidth: 1.5,
    height: 18,
    justifyContent: 'center',
    marginRight: spacing.md,
    marginTop: 2,
    width: 18,
  },
  radioInner: {
    backgroundColor: colors.primary,
    borderRadius: 5,
    height: 9,
    width: 9,
  },
  boundaryCopy: { flex: 1 },
  boundaryTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  boundaryText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },
  privacyCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.successSoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.xxl,
    padding: spacing.lg,
  },
  privacyText: {
    color: colors.ink,
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    marginLeft: spacing.sm,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.lavender,
    borderRadius: radii.md,
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.xxl,
    minHeight: 54,
    paddingHorizontal: spacing.xl,
  },
  primaryButtonText: {
    color: '#172033',
    fontSize: 16,
    fontWeight: '800',
    marginRight: spacing.sm,
  },
  buttonDisabled: { opacity: 0.66 },
  disclaimer: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 17,
    marginTop: spacing.xl,
    textAlign: 'center',
  },
});
