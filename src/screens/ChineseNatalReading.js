import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AppIcon from '../components/AppIcon';
import ReportAiContentButton from '../components/ReportAiContentButton';
import {
  loadChineseHoroscopeState,
  serializeChineseReadingForReport,
} from '../services/chineseHoroscopeRepository';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

function ReadingBlock({ title, children }) {
  const styles = useThemeStyles(createStyles);
  return (
    <View style={styles.readingBlock}>
      <Text style={styles.readingTitle}>{title}</Text>
      <Text style={styles.readingText}>{children}</Text>
    </View>
  );
}

export default function ChineseNatalReading({
  navigation,
  route,
  chineseHoroscopeReminder,
}) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reminderPromptDismissed, setReminderPromptDismissed] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const nextState = await loadChineseHoroscopeState();
        setState(nextState);
      } catch (error) {
        console.error('Error cargando la carta china:', error);
      } finally {
        setLoading(false);
      }
    };
    load();
    return navigation.addListener('focus', load);
  }, [navigation]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="small" />
      </View>
    );
  }

  const natal = state?.natal;
  if (!natal?.chart || !natal?.reading) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Todavía no has creado tu carta.</Text>
        <TouchableOpacity
          onPress={() => navigation.replace('ConfigurarHoroscopoChino')}
          style={styles.emptyButton}
        >
          <Text style={styles.emptyButtonText}>Crear mi perfil</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const { chart, reading } = natal;
  const pillars = Object.values(chart.pillars).filter(Boolean);
  const limitations = Array.from(new Set([
    ...(chart.limitations || []),
    'No se ajusta la zona geográfica. Si el nacimiento ocurrió muy cerca de Li Chun o de otro cambio de término solar, el resultado puede variar según la escuela y el lugar.',
  ]));
  const boundaryLabel = chart.convention.selectedYearBoundary === 'li_chun'
    ? 'Li Chun'
    : 'Año Nuevo lunar';
  const reportContent = serializeChineseReadingForReport(
    reading,
    chart.primary.label
  );
  const showReminderPrompt = Boolean(
    route.params?.showReminderPrompt &&
    !reminderPromptDismissed &&
    !chineseHoroscopeReminder?.enabled
  );

  const handleEnableReminder = async () => {
    if (!chineseHoroscopeReminder?.setEnabled || reminderBusy) return;
    setReminderBusy(true);
    try {
      const status = await chineseHoroscopeReminder.setEnabled(true);
      if (status.enabled) {
        setReminderPromptDismissed(true);
        Alert.alert(
          'Recordatorio activado',
          `Te avisaremos cada día a las ${status.reminderTimeLabel}. Puedes cambiarlo en Ajustes.`
        );
      } else {
        Alert.alert(
          'Las notificaciones están desactivadas',
          'Puedes permitirlas desde los ajustes del teléfono y activarlas después en Lunentra.'
        );
      }
    } catch (error) {
      Alert.alert('No pudimos activar el recordatorio', 'Inténtalo desde Ajustes.');
    } finally {
      setReminderBusy(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      style={styles.screen}
    >
      <View style={styles.hero}>
        <View style={styles.hanCircle}>
          <Text style={styles.han}>{chart.primary.animalHan}</Text>
        </View>
        <Text style={styles.heroEyebrow}>TU SIGNO PRINCIPAL</Text>
        <Text style={styles.heroTitle}>{chart.primary.label}</Text>
        <Text style={styles.heroMeta}>
          Convención: {boundaryLabel} · Maestro del día: {chart.dayMaster.element}{' '}
          {chart.dayMaster.polarity}
        </Text>
      </View>

      {showReminderPrompt ? (
        <View style={styles.reminderCard}>
          <View style={styles.reminderIcon}>
            <AppIcon name="calendar" size={20} color={colors.primary} />
          </View>
          <View style={styles.reminderCopy}>
            <Text style={styles.reminderTitle}>Vuelve a tu lectura diaria</Text>
            <Text style={styles.reminderText}>
              Si quieres, podemos avisarte cada día a las{' '}
              {chineseHoroscopeReminder?.reminderTimeLabel || '08:00'}. El aviso
              es local y no contiene datos natales.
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

      {chart.alternatives.boundaryChangesResult ? (
        <View style={styles.boundaryNote}>
          <AppIcon name="info" size={18} color={colors.warning} />
          <Text style={styles.boundaryNoteText}>
            Tu nacimiento cae en una zona donde las convenciones difieren:
            Año Nuevo lunar da {chart.alternatives.lunarNewYearAnimal} y Li
            Chun da {chart.alternatives.liChunAnimal}. Mostramos como principal
            la que elegiste y conservamos ambas.
          </Text>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.eyebrow}>LOS PILARES</Text>
        <Text style={styles.sectionTitle}>
          {chart.completeness === 'four_pillars'
            ? 'Tu carta de cuatro pilares'
            : 'Tu carta de tres pilares'}
        </Text>
      </View>
      <View style={styles.pillarsGrid}>
        {pillars.map(pillar => (
          <View key={pillar.label} style={styles.pillarCard}>
            <Text style={styles.pillarLabel}>{pillar.label.toUpperCase()}</Text>
            <Text style={styles.pillarValue}>{pillar.value}</Text>
            <Text style={styles.pillarMeta}>
              {pillar.stemElement} {pillar.polarity}
            </Text>
            <Text style={styles.pillarMeta}>{pillar.branchAnimal}</Text>
          </View>
        ))}
        {!chart.pillars.time ? (
          <View style={[styles.pillarCard, styles.pillarCardMissing]}>
            <Text style={styles.pillarLabel}>HORA</Text>
            <Text style={styles.pillarMissing}>Sin calcular</Text>
            <Text style={styles.pillarMeta}>No se indicó una hora</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.balanceCard}>
        <Text style={styles.sectionTitle}>Presencia de los cinco elementos</Text>
        <Text style={styles.balanceIntro}>
          Es un recuento descriptivo de los pilares visibles, no una medida de
          personalidad, salud o compatibilidad.
        </Text>
        {chart.elementBalance.map(element => (
          <View key={element.id} style={styles.balanceRow}>
            <View style={styles.balanceLabels}>
              <Text style={styles.balanceName}>{element.label}</Text>
              <Text style={styles.balanceCount}>{element.count}</Text>
            </View>
            <View style={styles.balanceTrack}>
              <View
                style={[
                  styles.balanceFill,
                  { width: `${Math.max(element.ratio * 100, element.count ? 8 : 0)}%` },
                ]}
              />
            </View>
          </View>
        ))}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.eyebrow}>LECTURA GENERAL</Text>
        <Text style={styles.sectionTitle}>{reading.title}</Text>
      </View>
      <Text style={styles.summary}>{reading.summary}</Text>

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
      <ReadingBlock title="Trabajo y creatividad">
        {reading.workCreativity}
      </ReadingBlock>
      <ReadingBlock title="Equilibrio personal">{reading.balance}</ReadingBlock>
      <ReadingBlock title="Cómo mirar los ciclos">{reading.cycles}</ReadingBlock>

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
          {limitations.map(item => (
            <Text key={item} style={styles.methodText}>• {item}</Text>
          ))}
        </View>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={() => navigation.navigate('ConfigurarHoroscopoChino')}
          style={styles.secondaryButton}
        >
          <AppIcon name="settings" size={17} color={colors.primary} />
          <Text style={styles.secondaryButtonText}>Editar datos</Text>
        </TouchableOpacity>
        <ReportAiContentButton
          content={reportContent}
          feature="chinese-natal-reading"
        />
      </View>

      <Text style={styles.disclaimer}>
        Una lectura simbólica no debe dirigir decisiones médicas, financieras,
        legales, laborales ni de pareja. Contrasta siempre con hechos y con las
        personas o profesionales adecuados.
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
  container: {
    paddingBottom: 52,
    paddingHorizontal: screenPadding,
    paddingTop: spacing.lg,
  },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    padding: spacing.xxl,
  },
  hanCircle: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 38,
    height: 76,
    justifyContent: 'center',
    width: 76,
  },
  han: { color: colors.white, fontSize: 36, fontWeight: '700' },
  heroEyebrow: {
    ...typography.eyebrow,
    color: colors.lavender,
    marginTop: spacing.lg,
  },
  heroTitle: {
    color: colors.white,
    fontSize: 25,
    fontWeight: '800',
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  heroMeta: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  boundaryNote: {
    alignItems: 'flex-start',
    backgroundColor: colors.warningSoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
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
  reminderText: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 4 },
  reminderActions: { alignItems: 'center', flexDirection: 'row', justifyContent: 'flex-end', marginTop: spacing.md },
  reminderSecondary: { color: colors.muted, fontSize: 11, fontWeight: '800', padding: spacing.sm },
  reminderPrimary: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    justifyContent: 'center',
    marginLeft: spacing.sm,
    minHeight: 36,
    minWidth: 82,
    paddingHorizontal: spacing.md,
  },
  reminderPrimaryText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  boundaryNoteText: {
    color: colors.ink,
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    marginLeft: spacing.sm,
  },
  sectionHeader: { marginTop: spacing.xxxl },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.ink,
    marginTop: spacing.xs,
  },
  pillarsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  pillarCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    minHeight: 132,
    padding: spacing.md,
    width: '48.5%',
  },
  pillarCardMissing: { borderStyle: 'dashed' },
  pillarLabel: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  pillarValue: { color: colors.ink, fontSize: 28, fontWeight: '800', marginTop: 8 },
  pillarMissing: { color: colors.muted, fontSize: 16, fontWeight: '800', marginTop: 13 },
  pillarMeta: { color: colors.muted, fontSize: 11, marginTop: 5 },
  balanceCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing.xxxl,
    padding: spacing.lg,
  },
  balanceIntro: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
  balanceRow: { marginTop: spacing.md },
  balanceLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  balanceName: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  balanceCount: { color: colors.muted, fontSize: 12 },
  balanceTrack: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.pill,
    height: 7,
    marginTop: 6,
    overflow: 'hidden',
  },
  balanceFill: { backgroundColor: colors.primary, height: '100%' },
  summary: { ...typography.body, color: colors.ink, marginTop: spacing.lg },
  listCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  listTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  listRow: { alignItems: 'flex-start', flexDirection: 'row', marginTop: spacing.md },
  listDot: {
    backgroundColor: colors.primary,
    borderRadius: 4,
    height: 7,
    marginRight: spacing.sm,
    marginTop: 7,
    width: 7,
  },
  listDotWarm: { backgroundColor: colors.warm },
  listText: { color: colors.ink, flex: 1, fontSize: 14, lineHeight: 21 },
  readingBlock: { marginTop: spacing.xxl },
  readingTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  readingText: { color: colors.ink, fontSize: 14, lineHeight: 22, marginTop: spacing.sm },
  questionsCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    marginTop: spacing.xxxl,
    padding: spacing.lg,
  },
  questionsTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  question: { color: colors.ink, fontSize: 14, lineHeight: 21, marginTop: spacing.md },
  methodCard: {
    alignItems: 'flex-start',
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    marginTop: spacing.xxl,
    padding: spacing.lg,
  },
  methodCopy: { flex: 1, marginLeft: spacing.sm },
  methodTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  methodText: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 4 },
  actionsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xxl,
  },
  secondaryButton: { alignItems: 'center', flexDirection: 'row', paddingVertical: 8 },
  secondaryButtonText: { color: colors.primary, fontSize: 12, fontWeight: '800', marginLeft: 6 },
  disclaimer: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 17,
    marginTop: spacing.xxl,
    textAlign: 'center',
  },
});
