import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
  formatChineseDateKey,
  getPersonalDailyInsight,
} from '../domain/chineseHoroscope';
import { requestChineseHoroscopeAiConsent } from '../services/chineseHoroscopeConsent';
import {
  getLocalDateKey,
  loadChineseHoroscopeState,
  loadOrCreateChineseDailyReading,
  saveChineseDailyReflection,
  serializeChineseReadingForReport,
} from '../services/chineseHoroscopeRepository';
import { hasAcceptedChineseHoroscopeAiPrivacyNotice } from '../services/privacyRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const DAILY_SECTIONS = [
  ['Energía y ritmo', 'energy'],
  ['Relaciones', 'relationships'],
  ['Trabajo y creatividad', 'workCreativity'],
  ['Cuidado personal', 'wellbeing'],
];

const formatToday = () => new Date().toLocaleDateString('es-ES', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export default function ChineseHoroscope({ navigation, route }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const refreshToken = route.params?.refreshToken;
  const openSource = route.params?.source || 'horoscope-hub';
  const [state, setState] = useState(null);
  const [daily, setDaily] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyError, setDailyError] = useState('');
  const [aiConsent, setAiConsent] = useState(false);
  const [reflection, setReflection] = useState('');
  const [savedReflection, setSavedReflection] = useState('');
  const [savingReflection, setSavingReflection] = useState(false);
  const [expandedHistoryDate, setExpandedHistoryDate] = useState('');
  const trackedDailyKeysRef = useRef(new Set());
  const lastOpenTrackingKeyRef = useRef('');

  const loadDaily = useCallback(async (
    nextState,
    { allowNetwork = true } = {}
  ) => {
    if (!nextState?.natal?.chart) return;
    const dateKey = getLocalDateKey();
    const localDaily = nextState.dailyByDate?.[dateKey] || null;
    setDaily(localDaily);
    setReflection(localDaily?.reflection || '');
    setSavedReflection(localDaily?.reflection || '');

    if (!allowNetwork) {
      setDailyLoading(false);
      setDailyError('');
      return;
    }

    setDailyLoading(!localDaily);
    setDailyError('');
    try {
      const result = await loadOrCreateChineseDailyReading({ state: nextState });
      setState(result.state);
      setDaily(result.daily);
      setReflection(result.daily.reflection || '');
      setSavedReflection(result.daily.reflection || '');
      const trackingKey = `${dateKey}:${result.daily.context.animal.id}`;
      if (!trackedDailyKeysRef.current.has(trackingKey)) {
        trackedDailyKeysRef.current.add(trackingKey);
        trackProductEvent('chinese_daily_opened', {
          animalId: result.daily.context.animal.id,
          date: dateKey,
        });
      }
    } catch (error) {
      console.error('Error cargando el horóscopo chino diario:', error);
      if (!localDaily) {
        setDailyError('No pudimos preparar la lectura de hoy. Inténtalo de nuevo.');
      }
    } finally {
      setDailyLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [nextState, hasConsent] = await Promise.all([
        loadChineseHoroscopeState(),
        hasAcceptedChineseHoroscopeAiPrivacyNotice(),
      ]);
      setState(nextState);
      setAiConsent(hasConsent);
      if (nextState.natal?.chart) {
        await loadDaily(nextState, { allowNetwork: hasConsent });
      }
    } catch (error) {
      console.error('Error cargando el horóscopo chino:', error);
      setDailyError('No pudimos abrir tus lecturas. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [loadDaily]);

  useEffect(() => {
    const trackingKey = `${openSource}:${refreshToken || 'screen'}`;
    if (lastOpenTrackingKeyRef.current === trackingKey) return;
    lastOpenTrackingKeyRef.current = trackingKey;
    trackProductEvent('chinese_horoscope_opened', { source: openSource });
  }, [openSource, refreshToken]);

  useEffect(() => {
    load();
    const unsubscribeFocus = navigation.addListener('focus', load);
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') load();
    });

    return () => {
      unsubscribeFocus();
      appStateSubscription.remove();
    };
  }, [load, navigation, refreshToken]);

  const handleRequestConsent = async () => {
    const accepted = await requestChineseHoroscopeAiConsent();
    if (!accepted) return;
    setAiConsent(true);
    await loadDaily(state, { allowNetwork: true });
  };

  const handleSaveReflection = async () => {
    if (!daily || savingReflection) return;
    setSavingReflection(true);
    try {
      const result = await saveChineseDailyReflection(
        getLocalDateKey(),
        reflection
      );
      setState(result.state);
      setDaily(result.daily);
      setReflection(result.daily.reflection || '');
      setSavedReflection(result.daily.reflection || '');
    } catch (error) {
      console.error('Error guardando la reflexión diaria:', error);
      Alert.alert('No pudimos guardar tu reflexión', 'Inténtalo de nuevo.');
    } finally {
      setSavingReflection(false);
    }
  };

  const historyEntries = useMemo(() => {
    const todayKey = getLocalDateKey();
    return Object.entries(state?.dailyByDate || {})
      .filter(([dateKey, item]) =>
        dateKey !== todayKey && item?.context && item?.reading
      )
      .sort(([first], [second]) => second.localeCompare(first))
      .slice(0, 7);
  }, [state]);

  const personalInsight = useMemo(
    () => getPersonalDailyInsight(state?.natal?.chart, daily?.context),
    [daily?.context, state?.natal?.chart]
  );

  if (loading && !state) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="small" />
      </View>
    );
  }

  if (!state?.natal?.chart) {
    return (
      <ScrollView
        contentContainerStyle={styles.emptyContainer}
        showsVerticalScrollIndicator={false}
        style={styles.screen}
      >
        <View style={styles.emptyHero}>
          <View style={styles.emptySymbol}>
            <Text style={styles.emptySymbolText}>十二</Text>
          </View>
          <Text style={styles.heroEyebrow}>HORÓSCOPO CHINO</Text>
          <Text style={styles.emptyTitle}>Un mapa para observar tus ciclos</Text>
          <Text style={styles.emptyText}>
            Descubre tu animal, elemento y pilares; después vuelve cada día para
            una lectura simbólica breve construida sobre el calendario chino.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => navigation.navigate('ConfigurarHoroscopoChino')}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>Crear mi perfil</Text>
            <AppIcon name="arrowRight" size={18} color="#172033" />
          </TouchableOpacity>
        </View>

        <View style={styles.whatYouGet}>
          <Text style={styles.sectionTitle}>Qué encontrarás</Text>
          {[
            ['calendar', 'Una carta reproducible', 'Los pilares se calculan; no se inventan con IA.'],
            ['sparkles', 'Una lectura general', 'Fortalezas, tensiones y preguntas de reflexión.'],
            ['moon', 'Una guía diaria', 'Cambia con el pilar del día y se conserva para tu signo.'],
          ].map(([icon, title, text]) => (
            <View key={title} style={styles.featureRow}>
              <View style={styles.featureIcon}>
                <AppIcon name={icon} size={19} color={colors.primary} />
              </View>
              <View style={styles.featureCopy}>
                <Text style={styles.featureTitle}>{title}</Text>
                <Text style={styles.featureText}>{text}</Text>
              </View>
            </View>
          ))}
        </View>

        <Text style={styles.disclaimer}>
          Es una experiencia cultural y simbólica. No adivina el futuro ni debe
          sustituir hechos, criterio personal o asesoramiento profesional.
        </Text>
      </ScrollView>
    );
  }

  const chart = state.natal.chart;
  const reading = daily?.reading;
  const context = daily?.context;
  const reportContent = serializeChineseReadingForReport(
    reading,
    `${formatToday()} · ${chart.primary.label}`
  );

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
      style={styles.screen}
    >
      <View style={styles.profileHeader}>
        <View style={styles.signMark}>
          <Text style={styles.signHan}>{chart.primary.animalHan}</Text>
        </View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileEyebrow}>TU PERFIL</Text>
          <Text style={styles.profileTitle}>{chart.primary.label}</Text>
          <Text style={styles.profileMeta}>
            Maestro del día: {chart.dayMaster.element} {chart.dayMaster.polarity}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityLabel="Editar perfil de horóscopo chino"
          onPress={() => navigation.navigate('ConfigurarHoroscopoChino')}
          style={styles.iconButton}
        >
          <AppIcon name="settings" size={19} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => navigation.navigate('LecturaHoroscopoChino')}
        style={styles.natalLink}
      >
        <View style={styles.natalLinkIcon}>
          <AppIcon name="sparkles" size={19} color={colors.primary} />
        </View>
        <View style={styles.natalLinkCopy}>
          <Text style={styles.natalLinkTitle}>Tu lectura general</Text>
          <Text style={styles.natalLinkText}>
            Revisa tus pilares, elementos y preguntas personales
          </Text>
        </View>
        <AppIcon name="arrowRight" size={18} color={colors.muted} />
      </TouchableOpacity>

      <View style={styles.dailyHeader}>
        <Text style={styles.eyebrow}>TU LECTURA DE HOY</Text>
        <Text style={styles.today}>{formatToday()}</Text>
      </View>

      {!aiConsent && !reading ? (
        <View style={styles.consentCard}>
          <AppIcon name="shield" size={21} color={colors.primary} />
          <View style={styles.consentCopy}>
            <Text style={styles.consentTitle}>Activa la lectura de hoy</Text>
            <Text style={styles.consentText}>
              Tu carta ya está guardada. Para preparar una lectura nueva necesitamos
              tu permiso para usar con IA únicamente el contexto simbólico derivado.
            </Text>
            <TouchableOpacity onPress={handleRequestConsent}>
              <Text style={styles.consentAction}>Revisar y continuar</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : dailyLoading && !reading ? (
        <View style={styles.dailyLoadingCard}>
          <ActivityIndicator color={colors.primary} size="small" />
          <Text style={styles.dailyLoadingText}>
            Combinando tu signo con el pilar del día…
          </Text>
        </View>
      ) : dailyError && !reading ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{dailyError}</Text>
          <TouchableOpacity onPress={() => loadDaily(state)}>
            <Text style={styles.retryText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : reading && context ? (
        <>
          <View style={styles.dailyHero}>
            <View style={styles.dailyMetaRow}>
              <Text style={styles.dailyRelation}>
                {context.relation.label.toUpperCase()}
              </Text>
              <Text style={styles.dailyPillar}>
                Día {context.day.pillar} · {context.day.animal}
              </Text>
            </View>
            <Text style={styles.dailyTitle}>{reading.headline}</Text>
            <Text style={styles.dailyOverview}>{reading.overview}</Text>
            <View style={styles.symbolicRow}>
              <View style={styles.symbolicChip}>
                <Text style={styles.symbolicLabel}>FOCO</Text>
                <Text style={styles.symbolicValue}>{context.symbolism.focus}</Text>
              </View>
              <View style={styles.symbolicChip}>
                <Text style={styles.symbolicLabel}>COLOR</Text>
                <Text style={styles.symbolicValue}>{context.symbolism.color}</Text>
              </View>
              <View style={styles.symbolicChip}>
                <Text style={styles.symbolicLabel}>CLAVE</Text>
                <Text style={styles.symbolicValue}>{context.symbolism.number}</Text>
              </View>
            </View>
            <Text style={styles.symbolicMethod}>
              El foco, el color y la clave son apoyos editoriales para observar el
              día; no son números de la suerte ni predicciones.
            </Text>
          </View>

          {personalInsight ? (
            <View style={styles.personalCard}>
              <Text style={styles.personalEyebrow}>MATIZ DE TU CARTA</Text>
              <Text style={styles.personalTitle}>{personalInsight.label}</Text>
              <Text style={styles.personalText}>{personalInsight.text}</Text>
            </View>
          ) : null}

          {DAILY_SECTIONS.map(([title, key]) => (
            <View key={key} style={styles.dailySection}>
              <Text style={styles.dailySectionTitle}>{title}</Text>
              <Text style={styles.dailySectionText}>{reading[key]}</Text>
            </View>
          ))}

          <View style={styles.actionCard}>
            <View style={styles.actionIcon}>
              <AppIcon name="checkCircle" size={21} color={colors.success} />
            </View>
            <View style={styles.actionCopy}>
              <Text style={styles.actionEyebrow}>UNA ACCIÓN PEQUEÑA</Text>
              <Text style={styles.actionText}>{reading.microAction}</Text>
            </View>
          </View>

          <View style={styles.questionCard}>
            <Text style={styles.questionEyebrow}>PREGUNTA PARA HOY</Text>
            <Text style={styles.questionText}>{reading.reflectionQuestion}</Text>
          </View>

          <View style={styles.reflectionCard}>
            <Text style={styles.reflectionTitle}>Tu nota de hoy</Text>
            <Text style={styles.reflectionIntro}>
              Guarda una frase sobre lo que te resultó útil o reconocible.
            </Text>
            <TextInput
              accessibilityLabel="Reflexión personal sobre la lectura de hoy"
              maxLength={600}
              multiline
              onChangeText={setReflection}
              placeholder="Hoy quiero observar…"
              placeholderTextColor={colors.subtle}
              style={styles.reflectionInput}
              textAlignVertical="top"
              value={reflection}
            />
            <View style={styles.reflectionFooter}>
              <Text style={styles.reflectionPrivacy}>
                Se guarda cifrada solo en este dispositivo.
              </Text>
              <TouchableOpacity
                disabled={
                  savingReflection || reflection.trim() === savedReflection
                }
                onPress={handleSaveReflection}
                style={[
                  styles.reflectionButton,
                  (savingReflection || reflection.trim() === savedReflection) &&
                    styles.reflectionButtonDisabled,
                ]}
              >
                {savingReflection ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.reflectionButtonText}>Guardar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.reportRow}>
            <Text style={styles.reportHint}>
              ¿Algo de esta lectura te parece dañino o engañoso?
            </Text>
            <ReportAiContentButton
              content={reportContent}
              feature="chinese-daily-reading"
            />
          </View>

          {!aiConsent ? (
            <View style={styles.pausedCard}>
              <Text style={styles.pausedText}>
                Esta lectura ya estaba guardada. Las nuevas lecturas permanecen
                pausadas hasta que vuelvas a dar permiso.
              </Text>
              <TouchableOpacity onPress={handleRequestConsent}>
                <Text style={styles.pausedAction}>Reactivar</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </>
      ) : null}

      <View style={styles.historySection}>
        <Text style={styles.eyebrow}>TUS ÚLTIMOS DÍAS</Text>
        <Text style={styles.historyTitle}>Lecturas recientes</Text>
        {historyEntries.length ? historyEntries.map(([dateKey, item]) => {
          const expanded = expandedHistoryDate === dateKey;
          return (
            <View key={dateKey} style={styles.historyCard}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setExpandedHistoryDate(
                  expanded ? '' : dateKey
                )}
                style={styles.historyHeader}
              >
                <View style={styles.historyHeaderCopy}>
                  <Text style={styles.historyDate}>
                    {formatChineseDateKey(dateKey)}
                  </Text>
                  <Text style={styles.historyHeadline} numberOfLines={2}>
                    {item.reading.headline}
                  </Text>
                </View>
                <AppIcon
                  name={expanded ? 'chevronUp' : 'chevronDown'}
                  size={18}
                  color={colors.primary}
                />
              </TouchableOpacity>
              {expanded ? (
                <View style={styles.historyBody}>
                  <Text style={styles.historyText}>{item.reading.overview}</Text>
                  <Text style={styles.historyQuestion}>
                    {item.reading.reflectionQuestion}
                  </Text>
                  {item.reflection ? (
                    <View style={styles.savedReflection}>
                      <Text style={styles.savedReflectionLabel}>TU NOTA</Text>
                      <Text style={styles.savedReflectionText}>
                        {item.reflection}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        }) : (
          <Text style={styles.historyEmpty}>
            Cuando vuelvas en próximos días, aquí podrás releer hasta siete
            lecturas recientes y las notas que decidas guardar.
          </Text>
        )}
      </View>

      <View style={styles.safetyCard}>
        <AppIcon name="shield" size={18} color={colors.success} />
        <Text style={styles.safetyText}>
          Usa esta lectura para formular preguntas, no para delegar decisiones.
          Tu situación real y tu propio criterio tienen prioridad.
        </Text>
      </View>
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
  emptyContainer: {
    paddingBottom: 52,
    paddingHorizontal: screenPadding,
    paddingTop: spacing.lg,
  },
  emptyHero: {
    alignItems: 'center',
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    padding: spacing.xxl,
  },
  emptySymbol: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 38,
    height: 76,
    justifyContent: 'center',
    width: 76,
  },
  emptySymbolText: { color: colors.white, fontSize: 25, fontWeight: '800' },
  heroEyebrow: {
    ...typography.eyebrow,
    color: colors.lavender,
    marginTop: spacing.lg,
  },
  emptyTitle: {
    color: colors.white,
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 31,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.lavender,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: 14,
  },
  primaryButtonText: {
    color: '#172033',
    fontSize: 15,
    fontWeight: '800',
    marginRight: spacing.sm,
  },
  whatYouGet: { marginTop: spacing.xxxl },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink },
  featureRow: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingVertical: spacing.lg,
  },
  featureIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
    height: 40,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 40,
  },
  featureCopy: { flex: 1 },
  featureTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  featureText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  disclaimer: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 17,
    marginTop: spacing.xxl,
    textAlign: 'center',
  },
  container: {
    paddingBottom: 52,
    paddingHorizontal: screenPadding,
    paddingTop: spacing.lg,
  },
  profileHeader: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: 'row',
    padding: spacing.lg,
  },
  signMark: {
    alignItems: 'center',
    backgroundColor: colors.midnight,
    borderRadius: 25,
    height: 50,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 50,
  },
  signHan: { color: colors.lavender, fontSize: 24, fontWeight: '800' },
  profileCopy: { flex: 1 },
  profileEyebrow: { ...typography.eyebrow, color: colors.primary },
  profileTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', marginTop: 3 },
  profileMeta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  iconButton: { padding: spacing.sm },
  natalLink: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.md,
    padding: spacing.lg,
  },
  natalLinkIcon: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 9,
    height: 36,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 36,
  },
  natalLinkCopy: { flex: 1, marginRight: spacing.sm },
  natalLinkTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  natalLinkText: { color: colors.muted, fontSize: 11, marginTop: 3 },
  dailyHeader: { marginTop: spacing.xxxl },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  today: { ...typography.sectionTitle, color: colors.ink, marginTop: spacing.xs },
  dailyLoadingCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    marginTop: spacing.lg,
    padding: spacing.xxl,
  },
  dailyLoadingText: { color: colors.muted, fontSize: 13, marginTop: spacing.md },
  errorCard: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.md,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  errorText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  retryText: { color: colors.primary, fontWeight: '800', marginTop: spacing.md },
  consentCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  consentCopy: { flex: 1, marginLeft: spacing.md },
  consentTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  consentText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  consentAction: { color: colors.primary, fontSize: 12, fontWeight: '800', marginTop: spacing.md },
  dailyHero: {
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    marginTop: spacing.lg,
    padding: spacing.xl,
  },
  dailyMetaRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  dailyRelation: { color: colors.lavender, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  dailyPillar: { color: colors.muted, fontSize: 10 },
  dailyTitle: { color: colors.white, fontSize: 23, fontWeight: '800', lineHeight: 29, marginTop: spacing.lg },
  dailyOverview: { color: colors.white, fontSize: 14, lineHeight: 22, marginTop: spacing.md },
  symbolicRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xl },
  symbolicChip: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    flex: 1,
    minHeight: 60,
    padding: spacing.sm,
  },
  symbolicLabel: { color: colors.muted, fontSize: 8, fontWeight: '900' },
  symbolicValue: { color: colors.ink, fontSize: 12, fontWeight: '800', marginTop: 5, textTransform: 'capitalize' },
  symbolicMethod: { color: colors.muted, fontSize: 9, lineHeight: 14, marginTop: spacing.md },
  personalCard: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  personalEyebrow: { ...typography.eyebrow, color: colors.primary },
  personalTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: spacing.xs },
  personalText: { color: colors.ink, fontSize: 13, lineHeight: 20, marginTop: spacing.sm },
  dailySection: { borderBottomColor: colors.line, borderBottomWidth: 1, paddingVertical: spacing.xl },
  dailySectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  dailySectionText: { color: colors.ink, fontSize: 14, lineHeight: 22, marginTop: spacing.sm },
  actionCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.successSoft,
    borderRadius: radii.lg,
    flexDirection: 'row',
    marginTop: spacing.xxl,
    padding: spacing.lg,
  },
  actionIcon: { marginRight: spacing.md, marginTop: 2 },
  actionCopy: { flex: 1 },
  actionEyebrow: { ...typography.eyebrow, color: colors.success },
  actionText: { color: colors.ink, fontSize: 14, lineHeight: 21, marginTop: spacing.sm },
  questionCard: { backgroundColor: colors.primarySoft, borderRadius: radii.lg, marginTop: spacing.lg, padding: spacing.lg },
  questionEyebrow: { ...typography.eyebrow, color: colors.primary },
  questionText: { color: colors.ink, fontSize: 17, fontWeight: '700', lineHeight: 24, marginTop: spacing.sm },
  reflectionCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  reflectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  reflectionIntro: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  reflectionInput: {
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.md,
    minHeight: 88,
    padding: spacing.md,
  },
  reflectionFooter: { alignItems: 'center', flexDirection: 'row', marginTop: spacing.md },
  reflectionPrivacy: { color: colors.subtle, flex: 1, fontSize: 9, lineHeight: 13, marginRight: spacing.sm },
  reflectionButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    justifyContent: 'center',
    minHeight: 36,
    minWidth: 84,
    paddingHorizontal: spacing.md,
  },
  reflectionButtonDisabled: { opacity: 0.45 },
  reflectionButtonText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  reportRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xl },
  reportHint: { color: colors.subtle, flex: 1, fontSize: 10, lineHeight: 15, marginRight: spacing.md },
  pausedCard: {
    alignItems: 'center',
    backgroundColor: colors.warningSoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.md,
  },
  pausedText: { color: colors.ink, flex: 1, fontSize: 10, lineHeight: 15, marginRight: spacing.md },
  pausedAction: { color: colors.primary, fontSize: 11, fontWeight: '800' },
  historySection: { marginTop: spacing.xxxl },
  historyTitle: { ...typography.sectionTitle, color: colors.ink, marginTop: spacing.xs },
  historyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  historyHeader: { alignItems: 'center', flexDirection: 'row', padding: spacing.lg },
  historyHeaderCopy: { flex: 1, marginRight: spacing.md },
  historyDate: { color: colors.primary, fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  historyHeadline: { color: colors.ink, fontSize: 14, fontWeight: '800', lineHeight: 19, marginTop: 4 },
  historyBody: { borderTopColor: colors.line, borderTopWidth: 1, padding: spacing.lg },
  historyText: { color: colors.ink, fontSize: 12, lineHeight: 19 },
  historyQuestion: { color: colors.primary, fontSize: 13, fontWeight: '700', lineHeight: 19, marginTop: spacing.md },
  savedReflection: { backgroundColor: colors.primarySoft, borderRadius: radii.sm, marginTop: spacing.md, padding: spacing.md },
  savedReflectionLabel: { ...typography.eyebrow, color: colors.primary },
  savedReflectionText: { color: colors.ink, fontSize: 12, lineHeight: 18, marginTop: 4 },
  historyEmpty: { color: colors.muted, fontSize: 12, lineHeight: 19, marginTop: spacing.md },
  safetyCard: {
    alignItems: 'flex-start',
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    marginTop: spacing.xxxl,
    padding: spacing.lg,
  },
  safetyText: { color: colors.muted, flex: 1, fontSize: 11, lineHeight: 17, marginLeft: spacing.sm },
});
