import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AppIcon from '../components/AppIcon';
import {
  getPersonalSkyDaily,
  loadPersonalSkyState,
  savePersonalSkyReflection,
} from '../services/personalSkyRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const RESONANCE_OPTIONS = [
  { id: 'yes', label: 'Me resultó reconocible' },
  { id: 'partly', label: 'En parte' },
  { id: 'no', label: 'No me resultó reconocible' },
];

const formatPosition = position =>
  `${position.degree}° ${String(position.minute).padStart(2, '0')}′`;

const formatWindow = insight => insight.startsOn === insight.endsOn
  ? insight.startsOn
  : `${insight.startsOn} — ${insight.endsOn}`;

export default function PersonalSkyReading({ navigation, route, personalSkyReminder }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [state, setState] = useState(null);
  const [insight, setInsight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resonance, setResonance] = useState('');
  const [note, setNote] = useState('');
  const [savedResonance, setSavedResonance] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [reminderPromptDismissed, setReminderPromptDismissed] = useState(false);

  const load = async () => {
    try {
      const current = await loadPersonalSkyState();
      if (!current.chart) {
        navigation.replace('ConfigurarCieloPersonal');
        return;
      }
      const result = await getPersonalSkyDaily();
      const entry = current.dailyReflections?.[result.insight.dateKey];
      setState(result.state);
      setInsight(result.insight);
      setResonance(entry?.resonance || '');
      setSavedResonance(entry?.resonance || '');
      setNote(entry?.note || '');
      setSavedNote(entry?.note || '');
      trackProductEvent('personal_sky_daily_opened', {
        date: result.insight.dateKey,
        source: route?.params?.source || 'direct',
      });
    } catch (error) {
      console.error('No se pudo cargar Cielo personal:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const focusSubscription = navigation.addListener('focus', load);
    const appStateSubscription = AppState.addEventListener('change', next => {
      if (next === 'active') load();
    });
    return () => {
      focusSubscription();
      appStateSubscription.remove();
    };
  }, [navigation, route?.params?.refreshToken]);

  const handleSave = async () => {
    if (saving || !insight) return;
    setSaving(true);
    try {
      const result = await savePersonalSkyReflection(insight, { resonance, note });
      setState(result.state);
      setSavedResonance(result.entry.resonance);
      setSavedNote(result.entry.note);
      trackProductEvent('personal_sky_reflection_saved', {
        date: insight.dateKey,
      });
      Alert.alert('Observación guardada', 'Queda cifrada en este dispositivo y podrá aparecer en tu espejo mensual.');
    } catch (error) {
      Alert.alert('No pudimos guardar tu observación', 'Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const enableReminder = async () => {
    try {
      const status = await personalSkyReminder?.setEnabled?.(true);
      setReminderPromptDismissed(true);
      Alert.alert(
        status?.enabled ? 'Recordatorio activado' : 'Notificaciones desactivadas',
        status?.enabled
          ? `Te avisaremos a las ${status.reminderTimeLabel}.`
          : 'Puedes permitirlas en los ajustes del teléfono.'
      );
    } catch {
      Alert.alert('No pudimos activar el recordatorio', 'Inténtalo desde Ajustes.');
    }
  };

  if (loading || !state?.chart || !insight) {
    return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
  }

  const { chart } = state;
  const hasChanges = resonance !== savedResonance || note.trim() !== savedNote;
  const mainPositions = [
    chart.positions.find(position => position.id === 'sun'),
    chart.positions.find(position => position.id === 'moon'),
    chart.ascendant,
  ].filter(Boolean);

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>TU CIELO HOY</Text>
        <Text style={styles.title}>{insight.headline}</Text>
        <View style={styles.metaRow}>
          <View style={styles.metaPill}><Text style={styles.metaText}>{insight.strength === 'exact' ? 'EXACTO' : insight.strength === 'strong' ? 'FUERTE' : 'DE FONDO'}</Text></View>
          <Text style={styles.metaDate}>{formatWindow(insight)}</Text>
        </View>
        <Text style={styles.overview}>{insight.overview}</Text>
      </View>

      <View style={styles.promptCard}>
        <AppIcon name="sparkles" size={19} color={colors.primary} />
        <Text style={styles.promptLabel}>PREGUNTA PARA CONTRASTAR</Text>
        <Text style={styles.promptText}>{insight.reflectionQuestion}</Text>
        <View style={styles.actionBox}>
          <Text style={styles.actionLabel}>MICROACCIÓN</Text>
          <Text style={styles.actionText}>{insight.microAction}</Text>
        </View>
      </View>

      <View style={styles.reflectionCard}>
        <Text style={styles.sectionTitle}>¿Lo reconociste en tu día?</Text>
        <Text style={styles.sectionIntro}>También puedes marcar que no. Esa respuesta evita que Lunentra convierta cualquier frase en una coincidencia.</Text>
        {RESONANCE_OPTIONS.map(option => {
          const selected = resonance === option.id;
          return (
            <TouchableOpacity
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.id}
              onPress={() => setResonance(option.id)}
              style={[styles.resonanceOption, selected && styles.resonanceOptionSelected]}
            >
              <View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioInner} /> : null}</View>
              <Text style={[styles.resonanceText, selected && styles.resonanceTextSelected]}>{option.label}</Text>
            </TouchableOpacity>
          );
        })}
        <TextInput
          accessibilityLabel="Nota opcional sobre el cielo de hoy"
          maxLength={600}
          multiline
          onChangeText={setNote}
          placeholder="¿Qué ocurrió realmente? (opcional)"
          placeholderTextColor={colors.subtle}
          style={styles.textArea}
          value={note}
        />
        <TouchableOpacity disabled={!hasChanges || saving} onPress={handleSave} style={[styles.saveButton, (!hasChanges || saving) && styles.disabled]}>
          {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.saveButtonText}>Guardar observación</Text>}
        </TouchableOpacity>
      </View>

      {route?.params?.showReminderPrompt && !personalSkyReminder?.enabled && !reminderPromptDismissed ? (
        <View style={styles.reminderCard}>
          <View style={styles.reminderCopy}>
            <Text style={styles.reminderTitle}>Tu cielo cambia cada día</Text>
            <Text style={styles.reminderText}>Activa un aviso local sin datos natales ni predicciones en la notificación.</Text>
          </View>
          <TouchableOpacity onPress={enableReminder} style={styles.outlineButton}><Text style={styles.outlineButtonText}>Activar</Text></TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.natalSection}>
        <Text style={styles.eyebrow}>TU BASE NATAL</Text>
        <Text style={styles.natalTitle}>{chart.reading.title}</Text>
        <Text style={styles.natalSummary}>{chart.reading.summary}</Text>

        <View style={styles.positionGrid}>
          {mainPositions.map(position => (
            <View key={position.id} style={styles.positionCard}>
              <Text style={styles.positionLabel}>{position.label}</Text>
              <Text style={styles.positionSign}>{position.signLabel}</Text>
              <Text style={styles.positionDegree}>{formatPosition(position)}{position.house ? ` · casa ${position.house}` : ''}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.subheading}>Posiciones</Text>
        {chart.positions.map(position => (
          <View key={position.id} style={styles.dataRow}>
            <Text style={styles.dataLabel}>{position.label}</Text>
            <Text style={styles.dataValue}>{position.signLabel} · {formatPosition(position)}{position.retrograde ? ' ℞' : ''}</Text>
          </View>
        ))}

        <Text style={styles.subheading}>Aspectos principales</Text>
        {chart.aspects.slice(0, 6).map(aspect => (
          <View key={aspect.id} style={styles.aspectRow}>
            <Text style={styles.aspectTitle}>{aspect.firstLabel} {aspect.aspectLabel} {aspect.secondLabel}</Text>
            <Text style={styles.aspectMeta}>Orbe {aspect.orb}° · {aspect.nature}</Text>
          </View>
        ))}

        <Text style={styles.methodNote}>{chart.reading.methodNote}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('ConfigurarCieloPersonal')} style={styles.editButton}>
          <AppIcon name="settings" size={16} color={colors.primary} />
          <Text style={styles.editText}>Revisar datos y cálculo</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  loading: { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center' },
  container: { padding: screenPadding, paddingBottom: 44 },
  hero: { backgroundColor: colors.midnight, borderRadius: radii.lg, padding: spacing.xl },
  eyebrow: { ...typography.eyebrow, color: colors.lavender },
  title: { color: colors.white, fontSize: 26, fontWeight: '800', lineHeight: 32, marginTop: spacing.sm },
  metaRow: { alignItems: 'center', flexDirection: 'row', marginTop: spacing.md },
  metaPill: { backgroundColor: '#303A4A', borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: 5 },
  metaText: { color: colors.lavender, fontSize: 9, fontWeight: '900' },
  metaDate: { color: '#AEB7C5', fontSize: 11, marginLeft: spacing.sm },
  overview: { color: '#D5DBE5', fontSize: 14, lineHeight: 22, marginTop: spacing.lg },
  promptCard: { backgroundColor: colors.primarySoft, borderRadius: radii.lg, marginTop: spacing.xl, padding: spacing.lg },
  promptLabel: { ...typography.eyebrow, color: colors.primary, marginTop: spacing.sm },
  promptText: { color: colors.ink, fontSize: 17, fontWeight: '700', lineHeight: 25, marginTop: spacing.sm },
  actionBox: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: spacing.lg, paddingTop: spacing.md },
  actionLabel: { color: colors.primary, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  actionText: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: spacing.xs },
  reflectionCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, marginTop: spacing.xl, padding: spacing.lg },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink },
  sectionIntro: { color: colors.muted, fontSize: 12, lineHeight: 18, marginBottom: spacing.md, marginTop: spacing.xs },
  resonanceOption: { alignItems: 'center', borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', marginTop: spacing.sm, minHeight: 46, paddingHorizontal: spacing.md },
  resonanceOptionSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  radio: { alignItems: 'center', borderColor: colors.line, borderRadius: 9, borderWidth: 2, height: 18, justifyContent: 'center', width: 18 },
  radioSelected: { borderColor: colors.primary },
  radioInner: { backgroundColor: colors.primary, borderRadius: 4, height: 8, width: 8 },
  resonanceText: { color: colors.muted, fontSize: 13, fontWeight: '700', marginLeft: spacing.md },
  resonanceTextSelected: { color: colors.primaryDark },
  textArea: { backgroundColor: colors.surfaceSoft, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.ink, marginTop: spacing.md, minHeight: 90, padding: spacing.md, textAlignVertical: 'top' },
  saveButton: { alignItems: 'center', backgroundColor: colors.midnight, borderRadius: radii.md, justifyContent: 'center', marginTop: spacing.md, minHeight: 48 },
  saveButtonText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  reminderCard: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', marginTop: spacing.xl, padding: spacing.lg },
  reminderCopy: { flex: 1, paddingRight: spacing.md },
  reminderTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  reminderText: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 3 },
  outlineButton: { borderColor: colors.primary, borderRadius: radii.md, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  outlineButtonText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  natalSection: { marginTop: spacing.xxxl },
  natalTitle: { ...typography.title, color: colors.ink, fontSize: 24, lineHeight: 30, marginTop: spacing.sm },
  natalSummary: { ...typography.body, color: colors.muted, marginTop: spacing.sm },
  positionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xl },
  positionCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexGrow: 1, minWidth: '30%', padding: spacing.md },
  positionLabel: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  positionSign: { color: colors.ink, fontSize: 16, fontWeight: '900', marginTop: 3 },
  positionDegree: { color: colors.subtle, fontSize: 10, marginTop: 2 },
  subheading: { ...typography.sectionTitle, color: colors.ink, marginTop: spacing.xxxl },
  dataRow: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.md },
  dataLabel: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  dataValue: { color: colors.muted, fontSize: 12 },
  aspectRow: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, marginTop: spacing.sm, padding: spacing.md },
  aspectTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  aspectMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  methodNote: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: spacing.xl },
  editButton: { alignItems: 'center', flexDirection: 'row', marginTop: spacing.lg },
  editText: { color: colors.primary, fontSize: 13, fontWeight: '800', marginLeft: spacing.sm },
});
