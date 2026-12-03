import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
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
  formatUtcOffset,
  validatePersonalSkyProfile,
} from '../domain/personalSky';
import { loadChineseHoroscopeState } from '../services/chineseHoroscopeRepository';
import { loadNumerologyState } from '../services/numerologyRepository';
import {
  createPersonalSkyChart,
  loadPersonalSkyState,
} from '../services/personalSkyRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const getValidationMessage = reason => ({
  'invalid-birth-date': 'Escribe una fecha real con formato DD/MM/AAAA.',
  'invalid-birth-time': 'Escribe la hora con formato de 24 horas, por ejemplo 09:30.',
  'invalid-utc-offset': 'Escribe el desfase UTC al nacer como +01:00 o -05:30.',
  'invalid-coordinates': 'La latitud debe estar entre -90 y 90, sin incluir los polos exactos, y la longitud entre -180 y 180.',
  'coordinates-without-time': 'Para usar coordenadas también necesitamos la hora de nacimiento.',
}[reason] || 'Revisa los datos de nacimiento.');

export default function PersonalSkySetup({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [hasExistingProfile, setHasExistingProfile] = useState(false);
  const [birthDate, setBirthDate] = useState('');
  const [birthTimeKnown, setBirthTimeKnown] = useState(false);
  const [birthTime, setBirthTime] = useState('');
  const [utcOffset, setUtcOffset] = useState(formatUtcOffset(-new Date().getTimezoneOffset()));
  const [birthPlace, setBirthPlace] = useState('');
  const [preciseLocation, setPreciseLocation] = useState(false);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  useEffect(() => {
    Promise.all([
      loadPersonalSkyState(),
      loadChineseHoroscopeState(),
      loadNumerologyState(),
    ]).then(([skyState, chineseState, numerologyState]) => {
      if (skyState.profile) {
        const profile = skyState.profile;
        setHasExistingProfile(true);
        setBirthDate(formatBirthDateInput(profile.birthDate));
        setBirthTimeKnown(Boolean(profile.birthTime));
        setBirthTime(profile.birthTime || '');
        setUtcOffset(formatUtcOffset(profile.utcOffsetMinutes));
        setBirthPlace(profile.birthPlace || '');
        setPreciseLocation(profile.latitude !== null && profile.longitude !== null);
        setLatitude(profile.latitude === null ? '' : String(profile.latitude));
        setLongitude(profile.longitude === null ? '' : String(profile.longitude));
        return;
      }
      const sourceProfile = chineseState.profile || numerologyState.profile;
      if (sourceProfile?.birthDate) {
        setBirthDate(formatBirthDateInput(sourceProfile.birthDate));
      }
      if (chineseState.profile?.birthTime) {
        setBirthTimeKnown(true);
        setBirthTime(chineseState.profile.birthTime);
      }
    }).catch(error => {
      console.error('No se pudo preparar Cielo personal:', error);
    }).finally(() => setLoading(false));
  }, []);

  const handleSubmit = async () => {
    if (submitting) return;
    const profile = {
      birthDate: birthDateInputToIso(birthDate),
      birthTime: birthTimeKnown ? birthTime : '',
      utcOffset,
      birthPlace,
      latitude: birthTimeKnown && preciseLocation ? latitude : '',
      longitude: birthTimeKnown && preciseLocation ? longitude : '',
    };
    const validation = validatePersonalSkyProfile(profile);
    if (!validation.valid) {
      Alert.alert('Revisa tu cielo natal', getValidationMessage(validation.reason));
      return;
    }
    setSubmitting(true);
    try {
      const state = await createPersonalSkyChart(validation.profile);
      trackProductEvent('personal_sky_profile_saved', {
        completeness: state.chart.completeness,
      });
      navigation.replace('CieloPersonal', { showReminderPrompt: !hasExistingProfile });
    } catch (error) {
      console.error('No se pudo crear Cielo personal:', error);
      Alert.alert('Carta no disponible', 'No pudimos calcularla con estos datos. Revisa la información e inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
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
          <View style={styles.heroIcon}><AppIcon name="orbit" size={27} color={colors.primary} /></View>
          <Text style={styles.eyebrow}>CIELO PERSONAL</Text>
          <Text style={styles.title}>
            {hasExistingProfile ? 'Actualiza tu cielo natal' : 'Descubre tu cielo natal'}
          </Text>
          <Text style={styles.intro}>
            Calcularemos posiciones astronómicas y las traduciremos en un lenguaje
            simbólico. El cálculo no depende de la IA.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Fecha de nacimiento</Text>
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

          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={styles.label}>Conozco la hora</Text>
              <Text style={styles.hint}>Mejora la Luna y permite calcular el Ascendente si añades coordenadas.</Text>
            </View>
            <Switch
              accessibilityLabel="Conozco mi hora de nacimiento"
              onValueChange={setBirthTimeKnown}
              thumbColor={birthTimeKnown ? colors.white : colors.muted}
              trackColor={{ false: colors.line, true: colors.primary }}
              value={birthTimeKnown}
            />
          </View>

          {birthTimeKnown ? (
            <>
              <Text style={styles.label}>Hora local de nacimiento</Text>
              <TextInput
                accessibilityLabel="Hora de nacimiento"
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                onChangeText={setBirthTime}
                placeholder="09:30"
                placeholderTextColor={colors.subtle}
                style={styles.input}
                value={birthTime}
              />
              <Text style={styles.label}>Desfase UTC en ese lugar y fecha</Text>
              <TextInput
                accessibilityLabel="Desfase UTC al nacer"
                autoCapitalize="none"
                maxLength={6}
                onChangeText={setUtcOffset}
                placeholder="+01:00"
                placeholderTextColor={colors.subtle}
                style={styles.input}
                value={utcOffset}
              />
              <View style={styles.warningBox}>
                <AppIcon name="info" size={17} color={colors.warning} />
                <Text style={styles.warningText}>
                  Comprueba el desfase histórico: puede ser distinto al actual por horario de verano o por haber nacido en otro país.
                </Text>
              </View>
            </>
          ) : null}

          <Text style={styles.label}>Lugar de nacimiento (opcional)</Text>
          <TextInput
            accessibilityLabel="Lugar de nacimiento"
            maxLength={100}
            onChangeText={setBirthPlace}
            placeholder="Ciudad, país"
            placeholderTextColor={colors.subtle}
            style={styles.input}
            value={birthPlace}
          />

          {birthTimeKnown ? (
            <View style={styles.switchRow}>
              <View style={styles.switchCopy}>
                <Text style={styles.label}>Calcular Ascendente y casas</Text>
                <Text style={styles.hint}>Requiere latitud y longitud del lugar. No usamos geolocalización.</Text>
              </View>
              <Switch
                accessibilityLabel="Añadir coordenadas de nacimiento"
                onValueChange={setPreciseLocation}
                thumbColor={preciseLocation ? colors.white : colors.muted}
                trackColor={{ false: colors.line, true: colors.primary }}
                value={preciseLocation}
              />
            </View>
          ) : null}

          {birthTimeKnown && preciseLocation ? (
            <View style={styles.coordinateRow}>
              <View style={styles.coordinateField}>
                <Text style={styles.label}>Latitud</Text>
                <TextInput
                  accessibilityLabel="Latitud del lugar de nacimiento"
                  keyboardType="numbers-and-punctuation"
                  onChangeText={setLatitude}
                  placeholder="40.4168"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                  value={latitude}
                />
              </View>
              <View style={styles.coordinateField}>
                <Text style={styles.label}>Longitud</Text>
                <TextInput
                  accessibilityLabel="Longitud del lugar de nacimiento"
                  keyboardType="numbers-and-punctuation"
                  onChangeText={setLongitude}
                  placeholder="-3.7038"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                  value={longitude}
                />
              </View>
            </View>
          ) : null}

          <TouchableOpacity disabled={submitting} onPress={handleSubmit} style={styles.primaryButton}>
            {submitting ? <ActivityIndicator color={colors.white} /> : (
              <>
                <Text style={styles.primaryButtonText}>Calcular mi cielo</Text>
                <AppIcon name="arrowRight" size={18} color={colors.white} />
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.privacyCard}>
          <AppIcon name="lock" size={18} color={colors.muted} />
          <Text style={styles.privacyText}>
            Fecha, hora, lugar, coordenadas, carta y reflexiones se guardan cifrados
            en este dispositivo. Cielo personal funciona sin enviar estos datos a una IA.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  loading: { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center' },
  container: { padding: screenPadding, paddingBottom: 40 },
  hero: { marginBottom: spacing.xxl },
  heroIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 24, height: 48, justifyContent: 'center', marginBottom: spacing.md, width: 48 },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.ink, marginTop: spacing.xs },
  intro: { ...typography.body, color: colors.muted, marginTop: spacing.sm },
  card: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, padding: spacing.lg },
  label: { color: colors.ink, fontSize: 13, fontWeight: '800', marginBottom: spacing.xs, marginTop: spacing.lg },
  input: { backgroundColor: colors.surfaceSoft, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.ink, fontSize: 15, minHeight: 48, paddingHorizontal: spacing.md },
  hint: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 2 },
  switchRow: { alignItems: 'center', borderTopColor: colors.line, borderTopWidth: 1, flexDirection: 'row', marginTop: spacing.xl, paddingTop: spacing.md },
  switchCopy: { flex: 1, paddingRight: spacing.md },
  warningBox: { alignItems: 'flex-start', backgroundColor: colors.warningSoft, borderRadius: radii.md, flexDirection: 'row', marginTop: spacing.md, padding: spacing.md },
  warningText: { color: colors.warning, flex: 1, fontSize: 11, lineHeight: 17, marginLeft: spacing.sm },
  coordinateRow: { flexDirection: 'row', gap: spacing.md },
  coordinateField: { flex: 1 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.midnight, borderRadius: radii.md, flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xxl, minHeight: 50 },
  primaryButtonText: { color: colors.white, fontSize: 14, fontWeight: '800', marginRight: spacing.sm },
  privacyCard: { alignItems: 'flex-start', backgroundColor: colors.surfaceSoft, borderRadius: radii.md, flexDirection: 'row', marginTop: spacing.xl, padding: spacing.lg },
  privacyText: { color: colors.muted, flex: 1, fontSize: 11, lineHeight: 17, marginLeft: spacing.sm },
});

