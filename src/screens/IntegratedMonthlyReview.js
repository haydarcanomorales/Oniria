import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AppIcon from '../components/AppIcon';
import { buildIntegratedMonthlyReview } from '../domain/integratedInsights';
import { loadSavedDreams } from '../services/dreamRepository';
import { loadPulseRecords } from '../services/pulseRepository';
import { loadPersonalSkyState } from '../services/personalSkyRepository';
import { loadNumerologyState } from '../services/numerologyRepository';
import { loadChineseHoroscopeState } from '../services/chineseHoroscopeRepository';
import { trackProductEvent } from '../services/productAnalytics';
import { useSubscriptionAccess } from '../subscriptions/SubscriptionContext';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const NATAL_POINT_LABELS = {
  sun: 'Sol',
  moon: 'Luna',
  mercury: 'Mercurio',
  venus: 'Venus',
  mars: 'Marte',
  jupiter: 'Júpiter',
  saturn: 'Saturno',
  ascendant: 'Ascendente',
};

export default function IntegratedMonthlyReview({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const subscription = useSubscriptionAccess();
  const [loading, setLoading] = useState(true);
  const [sources, setSources] = useState(null);
  const referenceDate = new Date();

  const load = async () => {
    setLoading(true);
    try {
      const [pulses, dreams, sky, numerology, chinese] = await Promise.all([
        loadPulseRecords(),
        loadSavedDreams(),
        loadPersonalSkyState(),
        loadNumerologyState(),
        loadChineseHoroscopeState(),
      ]);
      setSources({ pulses, dreams, sky, numerology, chinese });
      trackProductEvent('integrated_review_opened', {
        source: 'patterns',
      });
    } catch (error) {
      console.error('No se pudo preparar el espejo mensual:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation]);

  const review = useMemo(() => sources ? buildIntegratedMonthlyReview({
    pulses: sources.pulses,
    dreams: sources.dreams,
    skyReflections: sources.sky.dailyReflections,
    numerologyReflections: sources.numerology.dailyReflections,
    chineseDaily: sources.chinese.dailyByDate,
    referenceDate,
  }) : null, [sources]);

  if (loading || !review) {
    return <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>;
  }

  const premium = subscription.isPremium || subscription.isBeta;
  const monthLabel = referenceDate.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false} style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>ESPEJO MENSUAL</Text>
        <Text style={styles.title}>Tu mes visto desde varias lentes</Text>
        <Text style={styles.subtitle}>
          {monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1)} · {review.observationDays} días observados
        </Text>
      </View>

      <View style={styles.totalGrid}>
        {[
          ['Pulso', review.totals.pulses],
          ['Sueños', review.totals.dreams],
          ['Cielo', review.totals.sky],
          ['Números', review.totals.numerology],
        ].map(([label, value]) => (
          <View key={label} style={styles.totalCard}>
            <Text style={styles.totalValue}>{value}</Text>
            <Text style={styles.totalLabel}>{label}</Text>
          </View>
        ))}
      </View>

      {!review.enoughData ? (
        <View style={styles.noticeCard}>
          <AppIcon name="info" size={19} color={colors.warning} />
          <Text style={styles.noticeText}>
            Con cinco días diferentes de observaciones aparecerán cruces más útiles.
            No hace falta registrar todo ni mantener una racha.
          </Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Lo que sí podemos resumir</Text>
        {review.pulse.dominantEmotion ? (
          <View style={styles.findingCard}>
            <Text style={styles.findingLabel}>PULSO</Text>
            <Text style={styles.findingTitle}>{review.pulse.dominantEmotion} fue tu emoción más registrada</Text>
            <Text style={styles.findingText}>
              {review.pulse.commonContext ? `Apareció con más frecuencia junto a “${review.pulse.commonContext}”. ` : ''}
              Esto describe tus registros; no afirma por qué ocurrió.
            </Text>
          </View>
        ) : null}
        {review.dreams.topEmotion ? (
          <View style={styles.findingCard}>
            <Text style={styles.findingLabel}>SUEÑOS</Text>
            <Text style={styles.findingTitle}>{review.dreams.topEmotion} apareció en {review.dreams.topEmotionCount} registros</Text>
            <Text style={styles.findingText}>Es una frecuencia del diario, no una valoración clínica de tu estado.</Text>
          </View>
        ) : null}
        {review.sky.resonantCount ? (
          <View style={styles.findingCard}>
            <Text style={styles.findingLabel}>CIELO PERSONAL</Text>
            <Text style={styles.findingTitle}>{review.sky.resonantCount} temas te resultaron reconocibles</Text>
            <Text style={styles.findingText}>
              {review.sky.topNatalPoint
                ? `${NATAL_POINT_LABELS[review.sky.topNatalPoint] || review.sky.topNatalPoint} fue el punto natal más repetido entre esas observaciones.`
                : 'Marcaste coincidencias y también puedes conservar las que no encajaron.'}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Cruces entre lentes</Text>
        <Text style={styles.sectionIntro}>
          Solo contamos coincidencias de fecha confirmadas por tus registros. No las tratamos como causas.
        </Text>
        {premium ? review.connections.map(connection => (
          <View key={connection.id} style={styles.connectionRow}>
            <View style={styles.connectionCount}><Text style={styles.connectionCountText}>{connection.count}</Text></View>
            <View style={styles.connectionCopy}>
              <Text style={styles.connectionTitle}>{connection.title}</Text>
              <Text style={styles.connectionText}>{connection.description}</Text>
            </View>
          </View>
        )) : (
          <View style={styles.lockedCard}>
            <AppIcon name="lock" size={22} color={colors.primary} />
            <Text style={styles.lockedTitle}>La lectura cruzada es Premium</Text>
            <Text style={styles.lockedText}>
              El registro, tus cartas y los resúmenes básicos siguen disponibles.
              Premium conecta únicamente la información que ya decidiste guardar.
            </Text>
            <TouchableOpacity onPress={() => subscription.showPaywall('integrated-review')} style={styles.premiumButton}>
              <Text style={styles.premiumButtonText}>Ver opciones Premium</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.reflectionCard}>
        <AppIcon name="sparkles" size={20} color={colors.lavender} />
        <Text style={styles.reflectionLabel}>PREGUNTA DEL MES</Text>
        <Text style={styles.reflectionText}>{review.reflectionPrompt}</Text>
      </View>

      <Text style={styles.limitation}>{review.limitation}</Text>
    </ScrollView>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  loading: { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center' },
  container: { padding: screenPadding, paddingBottom: 44 },
  hero: { marginBottom: spacing.xxl },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.ink, marginTop: spacing.sm },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: spacing.sm },
  totalGrid: { flexDirection: 'row', gap: spacing.sm },
  totalCard: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, flex: 1, paddingVertical: spacing.md },
  totalValue: { color: colors.ink, fontSize: 22, fontWeight: '900' },
  totalLabel: { color: colors.muted, fontSize: 10, fontWeight: '700', marginTop: 2 },
  noticeCard: { alignItems: 'flex-start', backgroundColor: colors.warningSoft, borderRadius: radii.md, flexDirection: 'row', marginTop: spacing.xl, padding: spacing.md },
  noticeText: { color: colors.warning, flex: 1, fontSize: 12, lineHeight: 18, marginLeft: spacing.sm },
  section: { marginTop: spacing.xxxl },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink },
  sectionIntro: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
  findingCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radii.md, borderWidth: 1, marginTop: spacing.md, padding: spacing.lg },
  findingLabel: { ...typography.eyebrow, color: colors.primary },
  findingTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', lineHeight: 21, marginTop: spacing.xs },
  findingText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs },
  connectionRow: { alignItems: 'flex-start', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', paddingVertical: spacing.lg },
  connectionCount: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
  connectionCountText: { color: colors.primary, fontSize: 15, fontWeight: '900' },
  connectionCopy: { flex: 1, marginLeft: spacing.md },
  connectionTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  connectionText: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 3 },
  lockedCard: { alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radii.lg, marginTop: spacing.lg, padding: spacing.xl },
  lockedTitle: { color: colors.ink, fontSize: 16, fontWeight: '800', marginTop: spacing.sm },
  lockedText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: spacing.xs, textAlign: 'center' },
  premiumButton: { backgroundColor: colors.midnight, borderRadius: radii.md, marginTop: spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  premiumButtonText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  reflectionCard: { backgroundColor: colors.midnight, borderRadius: radii.lg, marginTop: spacing.xxxl, padding: spacing.xl },
  reflectionLabel: { ...typography.eyebrow, color: colors.lavender, marginTop: spacing.sm },
  reflectionText: { color: colors.white, fontSize: 17, fontWeight: '700', lineHeight: 25, marginTop: spacing.sm },
  limitation: { color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: spacing.lg, textAlign: 'center' },
});
