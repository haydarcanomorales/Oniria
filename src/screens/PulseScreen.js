import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AppIcon from '../components/AppIcon';
import {
  PULSE_CONTEXTS,
  PULSE_EMOTIONS,
  PULSE_NEEDS,
  buildPulseWeeklyReview,
  getPulseAction,
  getPulseDateKey,
  validatePulseDraft,
} from '../domain/pulse';
import {
  loadPulseRecords,
  savePulse,
  subscribeToPulseRecords,
} from '../services/pulseRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const DEFAULT_DRAFT = {
  emotion: '',
  intensityBefore: 3,
  energy: 3,
  context: '',
  need: '',
};

const HELPFUL_OPTIONS = [
  { id: 'yes', label: 'Sí' },
  { id: 'partly', label: 'En parte' },
  { id: 'no', label: 'No' },
];

const getLabel = (items, id) => items.find(item => item.id === id)?.label || id;

function ChoiceGrid({ items, value, onChange, compact = false }) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.choiceGrid}>
      {items.map(item => {
        const selected = value === item.id;
        return (
          <TouchableOpacity
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            key={item.id}
            onPress={() => onChange(item.id)}
            style={[
              styles.choice,
              compact && styles.choiceCompact,
              selected && styles.choiceSelected,
            ]}
          >
            <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Scale({ value, onChange, lowLabel, highLabel }) {
  const styles = useThemeStyles(createStyles);
  return (
    <View>
      <View style={styles.scaleRow}>
        {[1, 2, 3, 4, 5].map(number => {
          const selected = value === number;
          return (
            <TouchableOpacity
              accessibilityLabel={`${number} de 5`}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={number}
              onPress={() => onChange(number)}
              style={[styles.scaleButton, selected && styles.scaleButtonSelected]}
            >
              <Text style={[styles.scaleText, selected && styles.scaleTextSelected]}>
                {number}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={styles.scaleLabels}>
        <Text style={styles.scaleLabel}>{lowLabel}</Text>
        <Text style={styles.scaleLabel}>{highLabel}</Text>
      </View>
    </View>
  );
}

export default function PulseScreen({ navigation, route, pulseReminder }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState('observe');
  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [actionCompleted, setActionCompleted] = useState(false);
  const [intensityAfter, setIntensityAfter] = useState(3);
  const [helpful, setHelpful] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [reminderPromptDismissed, setReminderPromptDismissed] = useState(false);

  const load = async () => {
    try {
      setRecords(await loadPulseRecords());
    } catch (error) {
      console.error('No se pudieron cargar los pulsos:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const focusSubscription = navigation.addListener('focus', load);
    const recordSubscription = subscribeToPulseRecords(load);
    return () => {
      focusSubscription();
      recordSubscription.remove();
    };
  }, [navigation, route?.params?.refreshToken]);

  useEffect(() => {
    trackProductEvent('pulse_opened', { source: route?.params?.source || 'direct' });
  }, []);

  const weeklyReview = useMemo(
    () => buildPulseWeeklyReview(records),
    [records]
  );
  const action = draft.need && draft.emotion
    ? getPulseAction({
      need: draft.need,
      emotion: draft.emotion,
      dateKey: getPulseDateKey(),
    })
    : null;

  const continueToAction = () => {
    const validation = validatePulseDraft(draft);
    if (!validation.valid) {
      const messages = {
        emotion: 'Elige la emoción que más se acerca a cómo estás.',
        intensity: 'Indica la intensidad entre 1 y 5.',
        energy: 'Indica tu energía entre 1 y 5.',
        need: 'Elige qué te vendría mejor ahora.',
      };
      Alert.alert('Completa tu observación', messages[validation.reason]);
      return;
    }
    setIntensityAfter(draft.intensityBefore);
    setPhase('action');
    trackProductEvent('pulse_observation_completed');
  };

  const reset = () => {
    setDraft(DEFAULT_DRAFT);
    setActionCompleted(false);
    setIntensityAfter(3);
    setHelpful('');
    setNote('');
    setPhase('observe');
  };

  const handleSave = async ({ observationOnly = false } = {}) => {
    if (saving) return;
    setSaving(true);
    try {
      const record = await savePulse(draft, {
        actionCompleted: observationOnly ? false : actionCompleted,
        intensityAfter: observationOnly || !actionCompleted ? null : intensityAfter,
        helpful: observationOnly || !actionCompleted ? '' : helpful,
        note,
      });
      trackProductEvent('pulse_saved', {
        actionCompleted: record.actionCompleted,
      });
      await load();
      reset();
      Alert.alert(
        'Pulso guardado',
        'Tu observación queda cifrada en este dispositivo y contará para tu revisión.'
      );
    } catch (error) {
      console.error('No se pudo guardar el pulso:', error);
      Alert.alert('No pudimos guardar tu pulso', 'Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const enableReminder = async () => {
    if (!pulseReminder?.setEnabled) return;
    try {
      const status = await pulseReminder.setEnabled(true);
      setReminderPromptDismissed(true);
      Alert.alert(
        status.enabled ? 'Recordatorio activado' : 'Notificaciones desactivadas',
        status.enabled
          ? `Te avisaremos a las ${status.reminderTimeLabel}. Puedes cambiarlo en Ajustes.`
          : 'Puedes permitir las notificaciones desde los ajustes del teléfono.'
      );
    } catch {
      Alert.alert('No pudimos activar el recordatorio', 'Inténtalo desde Ajustes.');
    }
  };

  if (loading) {
    return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={styles.screen}
    >
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <AppIcon name="pulse" size={24} color={colors.primary} />
        </View>
        <Text style={styles.eyebrow}>PULSO DIARIO</Text>
        <Text style={styles.title}>¿Cómo estás ahora?</Text>
        <Text style={styles.intro}>
          Obsérvate en menos de un minuto. Lunentra te propondrá una acción breve
          y aprenderá únicamente de lo que tú confirmes.
        </Text>
      </View>

      {phase === 'observe' ? (
        <View style={styles.card}>
          <Text style={styles.step}>1 · OBSERVA</Text>
          <Text style={styles.sectionTitle}>¿Qué emoción se acerca más?</Text>
          <ChoiceGrid
            items={PULSE_EMOTIONS}
            onChange={emotion => setDraft(current => ({ ...current, emotion }))}
            value={draft.emotion}
          />

          <Text style={styles.fieldLabel}>Intensidad</Text>
          <Scale
            highLabel="Muy intensa"
            lowLabel="Suave"
            onChange={intensityBefore => setDraft(current => ({ ...current, intensityBefore }))}
            value={draft.intensityBefore}
          />

          <Text style={styles.fieldLabel}>Energía disponible</Text>
          <Scale
            highLabel="Alta"
            lowLabel="Muy baja"
            onChange={energy => setDraft(current => ({ ...current, energy }))}
            value={draft.energy}
          />

          <Text style={styles.fieldLabel}>¿Con qué puede estar relacionado? (opcional)</Text>
          <ChoiceGrid
            compact
            items={PULSE_CONTEXTS}
            onChange={context => setDraft(current => ({
              ...current,
              context: current.context === context ? '' : context,
            }))}
            value={draft.context}
          />

          <Text style={styles.fieldLabel}>¿Qué te vendría mejor?</Text>
          <ChoiceGrid
            items={PULSE_NEEDS}
            onChange={need => setDraft(current => ({ ...current, need }))}
            value={draft.need}
          />

          <TouchableOpacity onPress={continueToAction} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Ver mi microacción</Text>
            <AppIcon name="arrowRight" size={18} color={colors.white} />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.step}>2 · PRUEBA Y COMPRUEBA</Text>
          <Text style={styles.actionTitle}>{action?.title}</Text>
          <View style={styles.durationPill}>
            <AppIcon name="clock" size={14} color={colors.primary} />
            <Text style={styles.durationText}>{action?.durationMinutes} min</Text>
          </View>
          <Text style={styles.actionInstruction}>{action?.instruction}</Text>

          <TouchableOpacity
            onPress={() => setActionCompleted(current => !current)}
            style={[styles.completeAction, actionCompleted && styles.completeActionSelected]}
          >
            <AppIcon
              name={actionCompleted ? 'checkCircle' : 'circle'}
              size={20}
              color={actionCompleted ? colors.success : colors.muted}
            />
            <Text style={[styles.completeActionText, actionCompleted && styles.completeActionTextSelected]}>
              Ya hice la microacción
            </Text>
          </TouchableOpacity>

          {actionCompleted ? (
            <>
              <Text style={styles.fieldLabel}>¿Cómo está ahora la intensidad?</Text>
              <Scale
                highLabel="Muy intensa"
                lowLabel="Suave"
                onChange={setIntensityAfter}
                value={intensityAfter}
              />
              <Text style={styles.fieldLabel}>¿Te ayudó?</Text>
              <ChoiceGrid items={HELPFUL_OPTIONS} onChange={setHelpful} value={helpful} />
            </>
          ) : null}

          <Text style={styles.fieldLabel}>¿Qué observaste? (opcional)</Text>
          <TextInput
            accessibilityLabel="Nota opcional del pulso"
            maxLength={500}
            multiline
            onChangeText={setNote}
            placeholder="Una frase es suficiente"
            placeholderTextColor={colors.subtle}
            style={styles.textArea}
            value={note}
          />

          <TouchableOpacity onPress={() => handleSave()} style={styles.primaryButton}>
            {saving ? <ActivityIndicator color={colors.white} /> : (
              <Text style={styles.primaryButtonText}>Guardar pulso</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity disabled={saving} onPress={() => handleSave({ observationOnly: true })}>
            <Text style={styles.textButton}>Guardar solo la observación</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={saving} onPress={() => setPhase('observe')}>
            <Text style={styles.backButton}>Volver y cambiar respuestas</Text>
          </TouchableOpacity>
        </View>
      )}

      {records.length > 0 && !pulseReminder?.enabled && !reminderPromptDismissed ? (
        <View style={styles.reminderCard}>
          <View style={styles.reminderCopy}>
            <Text style={styles.reminderTitle}>Observa sin perseguir una racha</Text>
            <Text style={styles.reminderText}>
              Un aviso diario amable puede ayudarte; tres observaciones por semana ya crean contexto.
            </Text>
          </View>
          <TouchableOpacity onPress={enableReminder} style={styles.outlineButton}>
            <Text style={styles.outlineButtonText}>Activar</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.reviewCard}>
        <Text style={styles.step}>TU SEMANA</Text>
        <Text style={[styles.sectionTitle, styles.reviewTitle]}>
          {weeklyReview.enoughData ? 'Lo que estás observando' : 'Construye tu primera revisión'}
        </Text>
        <Text style={styles.reviewLead}>
          {weeklyReview.observationCount} pulsos en {weeklyReview.observedDays} días.
          {!weeklyReview.enoughData ? ' Con tres observaciones aparecerán patrones básicos.' : ''}
        </Text>
        {weeklyReview.enoughData ? (
          <View style={styles.reviewRows}>
            <Text style={styles.reviewRow}>
              Emoción más registrada: <Text style={styles.reviewStrong}>{weeklyReview.dominantEmotion}</Text>
            </Text>
            {weeklyReview.commonContext ? (
              <Text style={styles.reviewRow}>
                Contexto frecuente: <Text style={styles.reviewStrong}>{weeklyReview.commonContext}</Text>
              </Text>
            ) : null}
            {weeklyReview.averageIntensityChange !== null ? (
              <Text style={styles.reviewRow}>
                Cambio medio tras comprobar: <Text style={styles.reviewStrong}>
                  {weeklyReview.averageIntensityChange > 0 ? '+' : ''}{weeklyReview.averageIntensityChange}
                </Text>
              </Text>
            ) : null}
            {weeklyReview.usefulAction ? (
              <Text style={styles.reviewRow}>
                Acción reconocida como útil: <Text style={styles.reviewStrong}>{weeklyReview.usefulAction.title}</Text>
              </Text>
            ) : null}
          </View>
        ) : null}
        <Text style={styles.limitation}>
          Son observaciones personales, no un diagnóstico ni una evaluación clínica.
        </Text>
      </View>

      {records.length ? (
        <View style={styles.historySection}>
          <Text style={styles.sectionTitle}>Observaciones recientes</Text>
          {records.slice(0, 5).map(record => (
            <View key={record.id} style={styles.historyRow}>
              <View style={styles.historyDot} />
              <View style={styles.historyCopy}>
                <Text style={styles.historyTitle}>
                  {getLabel(PULSE_EMOTIONS, record.emotion)} · {record.intensityBefore}/5
                </Text>
                <Text style={styles.historyMeta}>
                  {record.dateKey} · necesitabas {getLabel(PULSE_NEEDS, record.need).toLowerCase()}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  loading: { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center' },
  container: { padding: screenPadding, paddingBottom: 40 },
  hero: { marginBottom: spacing.xxl },
  heroIcon: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 22, height: 44, justifyContent: 'center', marginBottom: spacing.md, width: 44 },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.ink, marginTop: spacing.xs },
  intro: { ...typography.body, color: colors.muted, marginTop: spacing.sm },
  card: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, padding: spacing.lg },
  step: { ...typography.eyebrow, color: colors.primary, marginBottom: spacing.xs },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink },
  choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  choice: { backgroundColor: colors.surfaceSoft, borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, minHeight: 40, paddingHorizontal: 13, paddingVertical: 9 },
  choiceCompact: { paddingHorizontal: 11 },
  choiceSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  choiceText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  choiceTextSelected: { color: colors.primaryDark, fontWeight: '800' },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '800', marginTop: spacing.xxl },
  scaleRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  scaleButton: { alignItems: 'center', backgroundColor: colors.surfaceSoft, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flex: 1, height: 42, justifyContent: 'center' },
  scaleButtonSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  scaleText: { color: colors.muted, fontWeight: '800' },
  scaleTextSelected: { color: colors.white },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
  scaleLabel: { color: colors.subtle, fontSize: 10 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.midnight, borderRadius: radii.md, flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xxl, minHeight: 50, paddingHorizontal: spacing.lg },
  primaryButtonText: { color: colors.white, fontSize: 14, fontWeight: '800', marginRight: spacing.sm },
  actionTitle: { color: colors.ink, fontSize: 24, fontWeight: '800', lineHeight: 30, marginTop: spacing.sm },
  durationPill: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: colors.primarySoft, borderRadius: radii.pill, flexDirection: 'row', marginTop: spacing.sm, paddingHorizontal: 10, paddingVertical: 5 },
  durationText: { color: colors.primary, fontSize: 11, fontWeight: '800', marginLeft: 5 },
  actionInstruction: { ...typography.body, color: colors.ink, marginTop: spacing.lg },
  completeAction: { alignItems: 'center', borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', marginTop: spacing.xl, padding: spacing.md },
  completeActionSelected: { backgroundColor: colors.successSoft, borderColor: colors.success },
  completeActionText: { color: colors.muted, fontSize: 13, fontWeight: '700', marginLeft: spacing.sm },
  completeActionTextSelected: { color: colors.success },
  textArea: { backgroundColor: colors.surfaceSoft, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.ink, marginTop: spacing.sm, minHeight: 90, padding: spacing.md, textAlignVertical: 'top' },
  textButton: { color: colors.primary, fontSize: 13, fontWeight: '800', marginTop: spacing.lg, textAlign: 'center' },
  backButton: { color: colors.muted, fontSize: 12, marginTop: spacing.md, textAlign: 'center' },
  reminderCard: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radii.lg, flexDirection: 'row', marginTop: spacing.xxl, padding: spacing.lg },
  reminderCopy: { flex: 1, paddingRight: spacing.md },
  reminderTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  reminderText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  outlineButton: { borderColor: colors.primary, borderRadius: radii.md, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  outlineButtonText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  reviewCard: { backgroundColor: colors.midnight, borderRadius: radii.lg, marginTop: spacing.xxl, padding: spacing.lg },
  reviewLead: { color: '#C7CEDB', fontSize: 13, lineHeight: 20, marginTop: spacing.sm },
  reviewTitle: { color: colors.white },
  reviewRows: { borderTopColor: '#303A4A', borderTopWidth: 1, marginTop: spacing.lg, paddingTop: spacing.md },
  reviewRow: { color: '#C7CEDB', fontSize: 13, lineHeight: 20, marginBottom: spacing.xs },
  reviewStrong: { color: colors.white, fontWeight: '800' },
  limitation: { color: '#9CA6B7', fontSize: 10, lineHeight: 15, marginTop: spacing.md },
  historySection: { marginTop: spacing.xxxl },
  historyRow: { alignItems: 'flex-start', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', paddingVertical: spacing.md },
  historyDot: { backgroundColor: colors.primary, borderRadius: 4, height: 8, marginTop: 5, width: 8 },
  historyCopy: { flex: 1, marginLeft: spacing.md },
  historyTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  historyMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
});
