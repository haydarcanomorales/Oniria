import React, { useEffect, useRef, useState } from 'react';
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
import ReportAiContentButton from '../components/ReportAiContentButton';
import {
  NUMEROLOGY_FOCUSES,
  buildNumerologyDailyInsight,
  buildNumerologyWeeklyReview,
} from '../domain/numerology';
import { requestNumerologyAiConsent } from '../services/numerologyConsent';
import {
  enhanceNumerologyReading,
  loadNumerologyState,
  saveNumerologyDailyReflection,
  serializeNumerologyReadingForReport,
} from '../services/numerologyRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const NUMBER_LABELS = [
  ['lifePath', 'Camino de vida'],
  ['expression', 'Expresión'],
  ['soulUrge', 'Impulso del alma'],
  ['personality', 'Personalidad'],
  ['birthday', 'Nacimiento'],
  ['maturity', 'Madurez'],
];

const RESONANCE_LABELS = {
  yes: 'Me resultó reconocible',
  partly: 'Me resultó reconocible en parte',
  no: 'No me resultó reconocible',
};

const formatReflectionDate = dateKey => {
  const [year, month, day] = String(dateKey || '').split('-').map(Number);
  if (!year || !month || !day) return String(dateKey || '');
  return new Date(year, month - 1, day, 12, 0, 0).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
};

function ReadingBlock({ title, children }) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.readingBlock}>
      <Text style={styles.readingTitle}>{title}</Text>
      <Text style={styles.readingText}>{children}</Text>
    </View>
  );
}

export default function NumerologyReading({
  navigation,
  numerologyReminder,
  route,
}) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [enhancing, setEnhancing] = useState(false);
  const [reflection, setReflection] = useState('');
  const [savedReflection, setSavedReflection] = useState('');
  const [resonance, setResonance] = useState('');
  const [savedResonance, setSavedResonance] = useState('');
  const [savingReflection, setSavingReflection] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderPromptDismissed, setReminderPromptDismissed] = useState(false);
  const trackedDailyKeysRef = useRef(new Set());

  const load = async () => {
    try {
      const nextState = await loadNumerologyState();
      setState(nextState);
      if (nextState.chart && nextState.profile?.birthDate) {
        const insight = buildNumerologyDailyInsight(
          nextState.chart,
          nextState.profile.birthDate
        );
        const entry = nextState.dailyReflections?.[insight.dateKey];
        setReflection(entry?.note || '');
        setSavedReflection(entry?.note || '');
        setResonance(entry?.resonance || '');
        setSavedResonance(entry?.resonance || '');
        if (!trackedDailyKeysRef.current.has(insight.dateKey)) {
          trackedDailyKeysRef.current.add(insight.dateKey);
          trackProductEvent('numerology_daily_opened', {
            date: insight.dateKey,
            lifePath: nextState.chart.core.lifePath,
          });
        }
      }
      if (!nextState.chart) {
        navigation.replace('ConfigurarNumerologia');
      }
    } catch (error) {
      console.error('Error cargando la carta numerológica:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const unsubscribeFocus = navigation.addListener('focus', load);
    const appStateSubscription = AppState.addEventListener('change', appState => {
      if (appState === 'active') load();
    });
    return () => {
      unsubscribeFocus();
      appStateSubscription.remove();
    };
  }, [navigation, route?.params?.refreshToken]);

  const handleEnhance = async () => {
    if (enhancing) return;
    const accepted = await requestNumerologyAiConsent();
    if (!accepted) return;

    setEnhancing(true);
    try {
      const result = await enhanceNumerologyReading();
      setState(result.state);
      trackProductEvent('numerology_reading_completed', {
        lifePath: result.state.chart.core.lifePath,
        readingSource: result.reading.source,
      });
    } catch (error) {
      console.error('Error ampliando la lectura numerológica:', error);
      Alert.alert(
        'No pudimos ampliar la lectura',
        'Tu carta y la lectura local siguen disponibles. Inténtalo más tarde.'
      );
    } finally {
      setEnhancing(false);
    }
  };

  const handleSaveReflection = async dailyInsight => {
    if (!dailyInsight || savingReflection) return;
    setSavingReflection(true);
    try {
      const result = await saveNumerologyDailyReflection(
        dailyInsight.dateKey,
        {
          note: reflection,
          personalDay: dailyInsight.cycle.personalDay,
          resonance,
        }
      );
      setState(result.state);
      setReflection(result.entry.note);
      setSavedReflection(result.entry.note);
      setResonance(result.entry.resonance);
      setSavedResonance(result.entry.resonance);
      trackProductEvent('numerology_reflection_saved', {
        date: dailyInsight.dateKey,
        lifePath: result.state.chart.core.lifePath,
      });
    } catch (error) {
      console.error('Error guardando la reflexión numerológica:', error);
      Alert.alert('No pudimos guardar tu reflexión', 'Inténtalo de nuevo.');
    } finally {
      setSavingReflection(false);
    }
  };

  const handleEnableReminder = async () => {
    if (!numerologyReminder?.setEnabled || reminderBusy) return;
    setReminderBusy(true);
    try {
      const status = await numerologyReminder.setEnabled(true);
      if (status.enabled) {
        setReminderPromptDismissed(true);
        Alert.alert(
          'Recordatorio activado',
          `Te avisaremos cada día a las ${status.reminderTimeLabel}. Puedes cambiarlo en Ajustes.`
        );
      } else {
        Alert.alert(
          'Las notificaciones están desactivadas',
          'Puedes permitirlas en los ajustes del teléfono y activarlas después desde Lunentra.'
        );
      }
    } catch (error) {
      Alert.alert('No pudimos activar el recordatorio', 'Inténtalo desde Ajustes.');
    } finally {
      setReminderBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="small" />
      </View>
    );
  }

  const { chart, reading: readingState } = state || {};
  const reading = readingState?.reading;
  if (!chart || !reading || !state?.profile?.birthDate) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Todavía no has creado tu carta.</Text>
        <TouchableOpacity
          onPress={() => navigation.replace('ConfigurarNumerologia')}
          style={styles.emptyButton}
        >
          <Text style={styles.emptyButtonText}>Crear mi carta</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isAiReading = readingState.source === 'generated';
  const focusLabel = NUMEROLOGY_FOCUSES.find(
    item => item.id === chart.readingFocus
  )?.label || 'Visión general';
  const reportContent = serializeNumerologyReadingForReport(reading, chart);
  const dailyInsight = buildNumerologyDailyInsight(
    chart,
    state.profile.birthDate
  );
  const weeklyReview = buildNumerologyWeeklyReview(
    chart,
    state.dailyReflections
  );
  const recentReflections = Object.values(state.dailyReflections || {})
    .filter(entry =>
      entry?.dateKey !== dailyInsight.dateKey &&
      (entry?.note || entry?.resonance)
    )
    .sort((first, second) => second.dateKey.localeCompare(first.dateKey))
    .slice(0, 5);
  const reflectionChanged = reflection.trim() !== savedReflection ||
    resonance !== savedResonance;
  const showReminderPrompt = Boolean(
    route?.params?.showReminderPrompt &&
    !reminderPromptDismissed &&
    !numerologyReminder?.enabled
  );
  const todayLabel = new Date().toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      style={styles.screen}
    >
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>TU CAMINO DE VIDA</Text>
        <Text style={styles.heroNumber}>{chart.core.lifePath}</Text>
        <Text style={styles.heroTitle}>{reading.title}</Text>
        <Text style={styles.heroMeta}>
          Sistema pitagórico · Año personal {chart.cycle.personalYear} en{' '}
          {chart.cycle.calendarYear}
        </Text>
        <Text style={styles.focusLabel}>Enfoque: {focusLabel}</Text>
      </View>

      {showReminderPrompt ? (
        <View style={styles.reminderCard}>
          <View style={styles.reminderIcon}>
            <AppIcon name="calendar" size={20} color={colors.primary} />
          </View>
          <View style={styles.reminderCopy}>
            <Text style={styles.reminderTitle}>Vuelve a tu ritmo diario</Text>
            <Text style={styles.reminderText}>
              Si quieres, podemos avisarte cada día a las{' '}
              {numerologyReminder?.reminderTimeLabel || '09:00'}. El aviso es
              local y no incluye tu nombre, fecha ni números personales.
            </Text>
            <View style={styles.reminderActions}>
              <TouchableOpacity
                disabled={reminderBusy}
                onPress={() => setReminderPromptDismissed(true)}
              >
                <Text style={styles.reminderSecondary}>Ahora no</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={reminderBusy}
                onPress={handleEnableReminder}
                style={styles.reminderPrimary}
              >
                {reminderBusy ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.reminderPrimaryText}>Activar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.eyebrow}>TU RITMO DE HOY</Text>
        <Text style={styles.sectionTitle}>{todayLabel}</Text>
      </View>

      <View style={styles.dailyCard}>
        <View style={styles.cycleRow}>
          {[
            ['AÑO', dailyInsight.cycle.personalYear],
            ['MES', dailyInsight.cycle.personalMonth],
            ['DÍA', dailyInsight.cycle.personalDay],
          ].map(([label, value]) => (
            <View key={label} style={styles.cycleChip}>
              <Text style={styles.cycleLabel}>{label}</Text>
              <Text style={styles.cycleValue}>{value}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.dailyTitle}>{dailyInsight.headline}</Text>
        <Text style={styles.dailyText}>{dailyInsight.overview}</Text>
        <View style={styles.dailyDivider} />
        <Text style={styles.dailyContext}>{dailyInsight.yearContext}</Text>
        <Text style={styles.dailyContext}>{dailyInsight.monthContext}</Text>
        <Text style={styles.dailyContext}>{dailyInsight.lifePathBridge}</Text>
        <View style={styles.microActionCard}>
          <Text style={styles.microActionLabel}>MICROACCIÓN · 1–3 MINUTOS</Text>
          <Text style={styles.microActionText}>{dailyInsight.microAction}</Text>
        </View>
      </View>

      <View style={styles.reflectionCard}>
        <Text style={styles.reflectionTitle}>Una pregunta para hoy</Text>
        <Text style={styles.reflectionQuestion}>
          {dailyInsight.reflectionQuestion}
        </Text>
        <Text style={styles.reflectionLabel}>¿Te resultó reconocible?</Text>
        <View style={styles.resonanceRow}>
          {[
            ['yes', 'Sí'],
            ['partly', 'En parte'],
            ['no', 'No'],
          ].map(([value, label]) => {
            const selected = resonance === value;
            return (
              <TouchableOpacity
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                key={value}
                onPress={() => setResonance(value)}
                style={[
                  styles.resonanceButton,
                  selected && styles.resonanceButtonSelected,
                ]}
              >
                <Text
                  style={[
                    styles.resonanceText,
                    selected && styles.resonanceTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TextInput
          accessibilityLabel="Reflexión numerológica de hoy"
          maxLength={600}
          multiline
          onChangeText={setReflection}
          placeholder="Escribe una observación breve (opcional)"
          placeholderTextColor={colors.subtle}
          style={styles.reflectionInput}
          textAlignVertical="top"
          value={reflection}
        />
        <TouchableOpacity
          disabled={!reflectionChanged || savingReflection}
          onPress={() => handleSaveReflection(dailyInsight)}
          style={[
            styles.saveReflectionButton,
            (!reflectionChanged || savingReflection) && styles.buttonDisabled,
          ]}
        >
          {savingReflection ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <Text style={styles.saveReflectionText}>
              {savedReflection || savedResonance ? 'Guardar cambios' : 'Guardar reflexión'}
            </Text>
          )}
        </TouchableOpacity>
        {savedReflection || savedResonance ? (
          <Text style={styles.savedText}>Guardado de forma cifrada en este teléfono.</Text>
        ) : null}
      </View>

      <View style={styles.weeklyCard}>
        <Text style={styles.weeklyEyebrow}>REVISIÓN DE 7 DÍAS</Text>
        <Text style={styles.weeklyTitle}>{weeklyReview.title}</Text>
        <Text style={styles.weeklyText}>{weeklyReview.summary}</Text>
        <Text style={styles.weeklyQuestion}>{weeklyReview.question}</Text>
        {recentReflections.length ? (
          <View style={styles.recentList}>
            <Text style={styles.recentListTitle}>OBSERVACIONES RECIENTES</Text>
            {recentReflections.map(entry => (
              <View key={entry.dateKey} style={styles.recentEntry}>
                <View style={styles.recentEntryHeader}>
                  <Text style={styles.recentEntryDate}>
                    {formatReflectionDate(entry.dateKey)}
                  </Text>
                  <Text style={styles.recentEntryDay}>
                    Día personal {entry.personalDay}
                  </Text>
                </View>
                {entry.note ? (
                  <Text style={styles.recentEntryNote}>{entry.note}</Text>
                ) : null}
                {entry.resonance ? (
                  <Text style={styles.recentEntryResonance}>
                    {RESONANCE_LABELS[entry.resonance]}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.eyebrow}>TU CARTA</Text>
        <Text style={styles.sectionTitle}>Seis números principales</Text>
      </View>
      <View style={styles.numberGrid}>
        {NUMBER_LABELS.map(([key, label]) => (
          <View key={key} style={styles.numberCard}>
            <Text style={styles.numberValue}>
              {chart.compounds?.[key]?.display || chart.core[key]}
            </Text>
            <Text style={styles.numberLabel}>{label}</Text>
            {[11, 22, 33].includes(chart.core[key]) ? (
              <Text style={styles.masterLabel}>NÚMERO MAESTRO</Text>
            ) : null}
          </View>
        ))}
      </View>

      {chart.core.activeName ? (
        <View style={styles.activeNameCard}>
          <View style={styles.activeNameNumber}>
            <Text style={styles.activeNameValue}>{chart.core.activeName}</Text>
          </View>
          <View style={styles.activeNameCopy}>
            <Text style={styles.activeNameTitle}>Expresión del nombre habitual</Text>
            <Text style={styles.activeNameText}>
              Describe simbólicamente el nombre que usas ahora; no sustituye tu
              número de expresión natal {chart.core.expression}.
            </Text>
          </View>
        </View>
      ) : null}

      {!isAiReading ? (
        <View style={styles.enhanceCard}>
          <View style={styles.enhanceIcon}>
            <AppIcon name="sparkles" size={19} color={colors.primary} />
          </View>
          <View style={styles.enhanceCopy}>
            <Text style={styles.enhanceTitle}>Tienes una lectura privada y local</Text>
            <Text style={styles.enhanceText}>
              Puedes ampliar la lectura general con una redacción más conectada.
              Solo enviaremos estos números y el enfoque elegido; nunca tu nombre,
              tu fecha ni tus reflexiones diarias.
            </Text>
            <TouchableOpacity disabled={enhancing} onPress={handleEnhance}>
              {enhancing ? (
                <ActivityIndicator color={colors.primary} size="small" />
              ) : (
                <Text style={styles.enhanceAction}>Ampliar lectura con IA</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.sourceBadge}>
          <AppIcon name="checkCircle" size={16} color={colors.success} />
          <Text style={styles.sourceText}>Lectura ampliada a partir de tu carta numérica</Text>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.eyebrow}>LECTURA GENERAL</Text>
        <Text style={styles.sectionTitle}>{reading.title}</Text>
      </View>
      <Text style={styles.summary}>{reading.summary}</Text>

      <ReadingBlock title="Cómo se combinan tus números">
        {reading.coreSynthesis}
      </ReadingBlock>
      <ReadingBlock title="Tu mundo interior">{reading.innerWorld}</ReadingBlock>
      <ReadingBlock title="Cómo puedes mostrarte">{reading.outerExpression}</ReadingBlock>
      <ReadingBlock title="El recurso de tu día de nacimiento">
        {reading.birthday}
      </ReadingBlock>
      <ReadingBlock title="Lo que puede madurar con la experiencia">
        {reading.maturity}
      </ReadingBlock>
      {chart.core.activeName ? (
        <ReadingBlock title="El matiz de tu nombre habitual">
          {reading.activeName}
        </ReadingBlock>
      ) : null}

      <View style={styles.listCard}>
        <Text style={styles.listTitle}>Recursos simbólicos</Text>
        {reading.strengths.map((item, index) => (
          <View key={`${index}_${item}`} style={styles.listRow}>
            <View style={styles.listDot} />
            <Text style={styles.listText}>{item}</Text>
          </View>
        ))}
      </View>

      <View style={styles.listCard}>
        <Text style={styles.listTitle}>Aspectos para observar</Text>
        {reading.growthEdges.map((item, index) => (
          <View key={`${index}_${item}`} style={styles.listRow}>
            <View style={[styles.listDot, styles.listDotWarm]} />
            <Text style={styles.listText}>{item}</Text>
          </View>
        ))}
      </View>

      <ReadingBlock title="Relaciones">{reading.relationships}</ReadingBlock>
      <ReadingBlock title="Trabajo y creatividad">{reading.workCreativity}</ReadingBlock>
      <ReadingBlock title={`Tu ciclo de ${chart.cycle.calendarYear}`}>
        {reading.personalCycle}
      </ReadingBlock>

      <View style={styles.questionsCard}>
        <Text style={styles.questionsTitle}>Preguntas para ti</Text>
        {reading.reflectionQuestions.map((question, index) => (
          <Text key={`${index}_${question}`} style={styles.question}>
            {index + 1}. {question}
          </Text>
        ))}
      </View>

      <View style={styles.methodCard}>
        <AppIcon name="info" size={18} color={colors.primary} />
        <View style={styles.methodCopy}>
          <Text style={styles.methodTitle}>Cómo se construyó</Text>
          <Text style={styles.methodText}>{reading.methodNote}</Text>
          <Text style={styles.methodText}>
            • El sistema pitagórico no incluye originalmente la Ñ; esta versión
            la normaliza como N y lo mantiene estable en todos los cálculos.
          </Text>
          <Text style={styles.methodText}>
            • La Y se trata como vocal únicamente si el nombre no contiene otra vocal.
          </Text>
          <Text style={styles.methodText}>
            • En la carta natal se conservan 11, 22 y 33; en los ciclos diarios,
            mensuales y anuales se usa una secuencia continua del 1 al 9.
          </Text>
          <Text style={styles.methodText}>
            • El año personal comienza el 1 de enero. Las cifras como 29/11
            muestran el total compuesto y su reducción para que puedas revisar
            cómo se obtuvo el resultado.
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={() => navigation.navigate('ConfigurarNumerologia')}
          style={styles.secondaryButton}
        >
          <AppIcon name="settings" size={17} color={colors.primary} />
          <Text style={styles.secondaryButtonText}>Editar datos</Text>
        </TouchableOpacity>
        {isAiReading ? (
          <ReportAiContentButton
            content={reportContent}
            feature="numerology-reading"
          />
        ) : null}
      </View>

      <Text style={styles.disclaimer}>
        Esta lectura es simbólica y no debe dirigir decisiones médicas,
        financieras, legales, laborales ni de pareja. Contrástala con tu
        experiencia y con hechos reales.
      </Text>
    </ScrollView>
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
  empty: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: 'center',
    padding: screenPadding,
  },
  emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  emptyButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  emptyButtonText: { color: colors.white, fontWeight: '800' },
  container: { paddingBottom: 52, paddingHorizontal: screenPadding, paddingTop: spacing.xl },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    padding: spacing.xl,
  },
  heroEyebrow: { ...typography.eyebrow, color: colors.lavender },
  heroNumber: { color: colors.white, fontSize: 62, fontWeight: '900', lineHeight: 70, marginTop: spacing.sm },
  heroTitle: { color: colors.white, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  heroMeta: { color: '#D0D5DD', fontSize: 11, marginTop: spacing.sm, textAlign: 'center' },
  focusLabel: { color: colors.lavender, fontSize: 10, fontWeight: '800', marginTop: spacing.sm },
  reminderCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  reminderIcon: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    height: 40,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 40,
  },
  reminderCopy: { flex: 1 },
  reminderTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  reminderText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  reminderActions: { alignItems: 'center', flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md },
  reminderSecondary: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  reminderPrimary: { backgroundColor: colors.primary, borderRadius: radii.pill, minWidth: 78, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  reminderPrimaryText: { color: colors.white, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  sectionHeader: { marginTop: spacing.xxxl },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink, marginTop: spacing.xs },
  dailyCard: {
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    marginTop: spacing.lg,
    padding: spacing.xl,
  },
  cycleRow: { flexDirection: 'row', gap: spacing.sm },
  cycleChip: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: radii.md,
    flex: 1,
    paddingVertical: spacing.sm,
  },
  cycleLabel: { color: colors.lavender, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  cycleValue: { color: colors.white, fontSize: 24, fontWeight: '900', marginTop: 2 },
  dailyTitle: { color: colors.white, fontSize: 20, fontWeight: '900', lineHeight: 27, marginTop: spacing.xl },
  dailyText: { color: '#E4E7EC', fontSize: 14, lineHeight: 22, marginTop: spacing.sm },
  dailyDivider: { backgroundColor: 'rgba(255,255,255,0.13)', height: 1, marginVertical: spacing.lg },
  dailyContext: { color: '#D0D5DD', fontSize: 12, lineHeight: 19, marginTop: spacing.sm },
  microActionCard: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: radii.md, marginTop: spacing.lg, padding: spacing.lg },
  microActionLabel: { color: colors.lavender, fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
  microActionText: { color: colors.white, fontSize: 14, fontWeight: '700', lineHeight: 21, marginTop: spacing.sm },
  reflectionCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.lg, borderWidth: 1, marginTop: spacing.lg, padding: spacing.xl },
  reflectionTitle: { color: colors.primary, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  reflectionQuestion: { color: colors.ink, fontSize: 17, fontWeight: '800', lineHeight: 24, marginTop: spacing.sm },
  reflectionLabel: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: spacing.xl },
  resonanceRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  resonanceButton: { alignItems: 'center', borderColor: colors.line, borderRadius: radii.pill, borderWidth: 1, flex: 1, paddingVertical: 9 },
  resonanceButtonSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  resonanceText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  resonanceTextSelected: { color: colors.primary },
  reflectionInput: { backgroundColor: colors.surfaceSoft, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, color: colors.ink, fontSize: 13, lineHeight: 20, marginTop: spacing.md, minHeight: 96, padding: spacing.md },
  saveReflectionButton: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: radii.md, marginTop: spacing.md, minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
  saveReflectionText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  savedText: { color: colors.success, fontSize: 10, marginTop: spacing.sm, textAlign: 'center' },
  buttonDisabled: { opacity: 0.45 },
  weeklyCard: { backgroundColor: colors.primarySoft, borderRadius: radii.lg, marginTop: spacing.lg, padding: spacing.xl },
  weeklyEyebrow: { color: colors.primary, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  weeklyTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: spacing.sm },
  weeklyText: { color: colors.muted, fontSize: 12, lineHeight: 19, marginTop: spacing.sm },
  weeklyQuestion: { color: colors.ink, fontSize: 13, fontStyle: 'italic', lineHeight: 20, marginTop: spacing.md },
  recentList: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: spacing.lg, paddingTop: spacing.lg },
  recentListTitle: { color: colors.primary, fontSize: 9, fontWeight: '900', letterSpacing: 0.7 },
  recentEntry: { backgroundColor: colors.surface, borderRadius: radii.md, marginTop: spacing.sm, padding: spacing.md },
  recentEntryHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  recentEntryDate: { color: colors.ink, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  recentEntryDay: { color: colors.primary, fontSize: 10, fontWeight: '700' },
  recentEntryNote: { color: colors.ink, fontSize: 12, lineHeight: 18, marginTop: spacing.sm },
  recentEntryResonance: { color: colors.muted, fontSize: 10, marginTop: spacing.sm },
  numberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.lg },
  numberCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexBasis: '29%',
    flexGrow: 1,
    minHeight: 108,
    padding: spacing.md,
  },
  numberValue: { color: colors.primary, fontSize: 28, fontWeight: '900' },
  numberLabel: { color: colors.ink, fontSize: 11, fontWeight: '700', lineHeight: 15, marginTop: 3 },
  masterLabel: { color: colors.warm, fontSize: 8, fontWeight: '900', letterSpacing: 0.4, marginTop: spacing.sm },
  activeNameCard: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  activeNameNumber: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    height: 46,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 46,
  },
  activeNameValue: { color: colors.primary, fontSize: 20, fontWeight: '900' },
  activeNameCopy: { flex: 1 },
  activeNameTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  activeNameText: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 3 },
  enhanceCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    flexDirection: 'row',
    marginTop: spacing.xl,
    padding: spacing.lg,
  },
  enhanceIcon: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    height: 38,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 38,
  },
  enhanceCopy: { flex: 1 },
  enhanceTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  enhanceText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  enhanceAction: { color: colors.primary, fontSize: 12, fontWeight: '800', marginTop: spacing.md },
  sourceBadge: { alignItems: 'center', flexDirection: 'row', marginTop: spacing.xl },
  sourceText: { color: colors.success, fontSize: 11, fontWeight: '700', marginLeft: spacing.sm },
  summary: { color: colors.ink, fontSize: 15, lineHeight: 24, marginTop: spacing.md },
  readingBlock: { borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: spacing.xl },
  readingTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  readingText: { color: colors.ink, fontSize: 14, lineHeight: 22, marginTop: spacing.sm },
  listCard: { backgroundColor: colors.surface, borderRadius: radii.lg, marginTop: spacing.lg, padding: spacing.lg },
  listTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginBottom: spacing.sm },
  listRow: { alignItems: 'flex-start', flexDirection: 'row', marginTop: spacing.sm },
  listDot: { backgroundColor: colors.primary, borderRadius: radii.pill, height: 7, marginRight: spacing.md, marginTop: 7, width: 7 },
  listDotWarm: { backgroundColor: colors.warm },
  listText: { color: colors.ink, flex: 1, fontSize: 13, lineHeight: 20 },
  questionsCard: { backgroundColor: colors.midnight, borderRadius: radii.lg, marginTop: spacing.xl, padding: spacing.xl },
  questionsTitle: { color: colors.lavender, fontSize: 15, fontWeight: '800' },
  question: { color: colors.white, fontSize: 14, lineHeight: 21, marginTop: spacing.md },
  methodCard: { alignItems: 'flex-start', backgroundColor: colors.surfaceSoft, borderRadius: radii.lg, flexDirection: 'row', marginTop: spacing.xl, padding: spacing.lg },
  methodCopy: { flex: 1, marginLeft: spacing.md },
  methodTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  methodText: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: spacing.sm },
  actionsRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.xl },
  secondaryButton: { alignItems: 'center', borderColor: colors.primary, borderRadius: radii.md, borderWidth: 1, flexDirection: 'row', minHeight: 42, paddingHorizontal: spacing.lg },
  secondaryButtonText: { color: colors.primary, fontSize: 12, fontWeight: '800', marginLeft: spacing.sm },
  disclaimer: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: spacing.xl, textAlign: 'center' },
});

