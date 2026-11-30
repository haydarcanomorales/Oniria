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
  birthDateInputToIso,
  formatBirthDateInput,
} from '../domain/chineseHoroscope';
import {
  NUMEROLOGY_FOCUSES,
  validateNumerologyProfile,
} from '../domain/numerology';
import { loadChineseHoroscopeState } from '../services/chineseHoroscopeRepository';
import { requestNumerologyAiConsent } from '../services/numerologyConsent';
import {
  createNumerologyReading,
  loadNumerologyState,
} from '../services/numerologyRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const getErrorMessage = error => {
  const code = String(error?.code || '').replace('functions/', '');
  if (code === 'resource-exhausted') {
    return 'La lectura ampliada alcanzó su límite temporal. Tu carta básica sigue disponible.';
  }
  return 'No pudimos crear la carta. Revisa los datos e inténtalo de nuevo.';
};

const getEnhancementErrorMessage = error => {
  const code = String(error?.code || '').replace('functions/', '');
  if (code === 'resource-exhausted') {
    return 'La ampliación alcanzó su límite temporal. Podrás intentarlo más adelante.';
  }
  return 'No pudimos ampliar la redacción ahora. Puedes usar toda la carta y volver a intentarlo más tarde.';
};

export default function NumerologySetup({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [birthName, setBirthName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [preferredName, setPreferredName] = useState('');
  const [focus, setFocus] = useState('general');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [hasExistingProfile, setHasExistingProfile] = useState(false);

  useEffect(() => {
    Promise.all([loadNumerologyState(), loadChineseHoroscopeState()])
      .then(([state, chineseState]) => {
        if (state.profile) {
          setHasExistingProfile(true);
          setBirthName(state.profile.birthName || '');
          setBirthDate(formatBirthDateInput(state.profile.birthDate || ''));
          setPreferredName(state.profile.preferredName || '');
          setFocus(state.profile.focus || 'general');
          return;
        }
        if (chineseState.profile?.birthDate) {
          setBirthDate(formatBirthDateInput(chineseState.profile.birthDate));
        }
      })
      .catch(error => {
        console.error('Error cargando el perfil numerológico:', error);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async () => {
    if (submitting) return;
    const birthDateIso = birthDateInputToIso(birthDate);
    const validation = validateNumerologyProfile({
      birthDate: birthDateIso,
      birthName,
      focus,
      preferredName,
    });

    if (validation.reason === 'invalid-birth-name') {
      Alert.alert(
        'Revisa el nombre',
        'Escribe al menos dos letras del nombre con el que fuiste registrado. Si usa otro alfabeto, introdúcelo transliterado con letras latinas.'
      );
      return;
    }
    if (validation.reason === 'invalid-birth-date') {
      Alert.alert(
        'Revisa la fecha',
        'Escríbela como DD/MM/AAAA, por ejemplo 15/06/1990.'
      );
      return;
    }
    if (validation.reason === 'invalid-preferred-name') {
      Alert.alert(
        'Revisa el nombre habitual',
        'Déjalo vacío o escribe al menos dos letras.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const useAi = await requestNumerologyAiConsent();
      const result = await createNumerologyReading(validation.profile, { useAi });
      const { chart } = result.state;

      trackProductEvent('numerology_profile_saved', {
        hasPreferredName: Boolean(validation.profile.preferredName),
        lifePath: chart.core.lifePath,
      });
      trackProductEvent('numerology_reading_completed', {
        lifePath: chart.core.lifePath,
        readingSource: result.reading.source,
      });

      navigation.replace('LecturaNumerologia', {
        showReminderPrompt: !hasExistingProfile,
      });
      if (useAi && result.enhancementError) {
        Alert.alert(
          'Carta creada con lectura local',
          getEnhancementErrorMessage(result.enhancementError)
        );
      }
    } catch (error) {
      console.error('Error creando la carta numerológica:', error);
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
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Text style={styles.heroNumber}>11</Text>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>TU MAPA NUMÉRICO</Text>
            <Text style={styles.title}>
              {hasExistingProfile
                ? 'Actualiza tu carta numerológica'
                : 'Descubre tu carta numerológica'}
            </Text>
            <Text style={styles.intro}>
              Calcularemos tus números principales con el sistema pitagórico y
              los convertiremos en preguntas para conocerte mejor.
            </Text>
          </View>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.label}>Nombre completo al nacer</Text>
          <TextInput
            accessibilityLabel="Nombre completo al nacer"
            autoCapitalize="words"
            autoComplete="name"
            maxLength={120}
            onChangeText={setBirthName}
            placeholder="Nombres y apellidos"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            value={birthName}
          />
          <Text style={styles.hint}>
            Usa el nombre con el que fuiste registrado. Las tildes y la Ñ se
            normalizan solo para el cálculo; conservamos tu escritura original.
            Si está escrito en otro alfabeto, utiliza su transliteración habitual.
          </Text>

          <Text style={[styles.label, styles.nextLabel]}>Fecha de nacimiento</Text>
          <TextInput
            accessibilityLabel="Fecha de nacimiento"
            keyboardType="number-pad"
            maxLength={10}
            onChangeText={value => setBirthDate(formatBirthDateInput(value))}
            placeholder="DD/MM/AAAA"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            value={birthDate}
          />
          <Text style={styles.hint}>
            Se utiliza para el camino de vida, el día de nacimiento y tus ciclos
            anuales, mensuales y diarios.
          </Text>

          <Text style={[styles.label, styles.nextLabel]}>
            Nombre habitual <Text style={styles.optional}>(opcional)</Text>
          </Text>
          <TextInput
            accessibilityLabel="Nombre habitual opcional"
            autoCapitalize="words"
            maxLength={120}
            onChangeText={setPreferredName}
            placeholder="Cómo te presentas actualmente"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            value={preferredName}
          />
          <Text style={styles.hint}>
            Solo añade un número de expresión actual. No modifica tus números natales.
          </Text>

          <Text style={[styles.label, styles.nextLabel]}>
            ¿Qué quieres explorar? <Text style={styles.optional}>(opcional)</Text>
          </Text>
          <View style={styles.focusGrid}>
            {NUMEROLOGY_FOCUSES.map(item => {
              const selected = focus === item.id;
              return (
                <TouchableOpacity
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  key={item.id}
                  onPress={() => setFocus(item.id)}
                  style={[
                    styles.focusOption,
                    selected && styles.focusOptionSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.focusOptionText,
                      selected && styles.focusOptionTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.hint}>
            Orienta las preguntas finales, pero no modifica ninguno de tus números.
          </Text>
        </View>

        <View style={styles.explanationCard}>
          <Text style={styles.explanationTitle}>Qué recibirás</Text>
          {[
            'Camino de vida y número de nacimiento',
            'Expresión, impulso del alma y personalidad',
            'Nacimiento, madurez, nombre habitual y números compuestos',
            'Ciclos anual, mensual y diario con una microacción',
            'Reflexiones privadas y revisión de tus últimos siete días',
          ].map(item => (
            <View key={item} style={styles.explanationRow}>
              <AppIcon name="checkCircle" size={17} color={colors.success} />
              <Text style={styles.explanationText}>{item}</Text>
            </View>
          ))}
        </View>

        <View style={styles.privacyCard}>
          <AppIcon name="shield" size={19} color={colors.success} />
          <Text style={styles.privacyText}>
            Tu nombre y fecha se guardan cifrados en este teléfono. Si aceptas
            ampliar la lectura con IA, solo se enviarán los números calculados y
            el enfoque que hayas elegido.
          </Text>
        </View>

        <TouchableOpacity
          disabled={submitting}
          onPress={handleSubmit}
          style={[styles.primaryButton, submitting && styles.buttonDisabled]}
        >
          {submitting ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <>
              <Text style={styles.primaryButtonText}>
                {hasExistingProfile ? 'Actualizar mi carta' : 'Crear mi carta'}
              </Text>
              <AppIcon name="arrowRight" size={18} color={colors.white} />
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.disclaimer}>
          La numerología es una tradición simbólica, no una ciencia ni una
          evaluación psicológica. Conserva solo lo que te resulte útil.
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
    paddingTop: spacing.xl,
  },
  hero: {
    alignItems: 'flex-start',
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    flexDirection: 'row',
    padding: spacing.xl,
  },
  heroIcon: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    height: 54,
    justifyContent: 'center',
    marginRight: spacing.lg,
    width: 54,
  },
  heroNumber: { color: colors.white, fontSize: 19, fontWeight: '900' },
  heroCopy: { flex: 1 },
  eyebrow: { ...typography.eyebrow, color: colors.lavender },
  title: { color: colors.white, fontSize: 23, fontWeight: '800', lineHeight: 29, marginTop: 5 },
  intro: { color: '#D0D5DD', fontSize: 13, lineHeight: 20, marginTop: spacing.sm },
  formCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing.xl,
    padding: spacing.xl,
  },
  label: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  nextLabel: { marginTop: spacing.xl },
  optional: { color: colors.muted, fontWeight: '500' },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    marginTop: spacing.sm,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
  },
  hint: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: spacing.sm },
  focusGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  focusOption: {
    borderColor: colors.line,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  focusOptionSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  focusOptionText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  focusOptionTextSelected: { color: colors.primary },
  explanationCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  explanationTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginBottom: spacing.sm },
  explanationRow: { alignItems: 'center', flexDirection: 'row', marginTop: spacing.sm },
  explanationText: { color: colors.ink, flex: 1, fontSize: 13, marginLeft: spacing.sm },
  privacyCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.successSoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  privacyText: { color: colors.ink, flex: 1, fontSize: 12, lineHeight: 18, marginLeft: spacing.md },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.xl,
    minHeight: 54,
    paddingHorizontal: spacing.xl,
  },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: '800', marginRight: spacing.sm },
  buttonDisabled: { opacity: 0.65 },
  disclaimer: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: spacing.lg, textAlign: 'center' },
});

