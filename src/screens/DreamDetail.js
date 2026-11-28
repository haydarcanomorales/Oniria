import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Markdown from 'react-native-markdown-display';
import AppIcon from '../components/AppIcon';
import ReportAiContentButton from '../components/ReportAiContentButton';
import {
  getDreamId,
  getDreamInterpretation,
  getDreamTimestamp,
} from '../domain/dreams';
import { loadSavedDreams } from '../services/dreamRepository';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

export default function DreamDetail({ navigation, route }) {
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const markdownStyles = useThemeStyles(createMarkdownStyles);
  const dreamId = route.params?.dreamId;
  const [dream, setDream] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDream = async () => {
      try {
        const dreams = await loadSavedDreams();
        const selectedDream = dreams.find(item => getDreamId(item) === dreamId);
        setDream(selectedDream || null);
      } finally {
        setLoading(false);
      }
    };

    loadDream();
    const unsubscribe = navigation.addListener('focus', loadDream);
    return unsubscribe;
  }, [dreamId, navigation]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} size="small" />
      </View>
    );
  }

  if (!dream) {
    return (
      <View style={styles.loading}>
        <Text style={styles.emptyTitle}>Este registro ya no está disponible.</Text>
      </View>
    );
  }

  const interpretation = getDreamInterpretation(dream);
  const createdAt = new Date(getDreamTimestamp(dream));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
        <Text style={styles.eyebrow}>
          {createdAt.toLocaleDateString('es-ES', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }).toUpperCase()}
        </Text>
        <Text style={styles.title}>Lo que soñaste</Text>
        <Text style={styles.dreamText}>{dream.description}</Text>

        {dream.wakingEmotion || dream.wakingContext ? (
          <View style={styles.contextBlock}>
            {dream.wakingEmotion ? (
              <View style={styles.contextRow}>
                <Text style={styles.contextLabel}>Al despertar</Text>
                <Text style={styles.contextValue}>{dream.wakingEmotion}</Text>
              </View>
            ) : null}
            {dream.wakingContext ? (
              <View style={styles.contextRowColumn}>
                <Text style={styles.contextLabel}>Tu asociación</Text>
                <Text style={styles.contextParagraph}>{dream.wakingContext}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.divider} />

        {interpretation ? (
          <View>
            <Text style={styles.eyebrow}>LECTURA ORIENTATIVA</Text>
            <Text style={styles.sectionTitle}>Una posibilidad para explorar</Text>
            <Markdown style={markdownStyles}>{interpretation}</Markdown>
            <ReportAiContentButton
              content={interpretation}
              feature="saved-dream-interpretation"
            />
          </View>
        ) : (
          <View style={styles.manualBlock}>
            <View style={styles.manualIcon}>
              <AppIcon name="moon" size={20} color={colors.primary} />
            </View>
            <View style={styles.manualCopy}>
              <Text style={styles.manualTitle}>Guardado sin lectura de IA</Text>
              <Text style={styles.manualText}>
                Este sueño ya forma parte de tu recorrido y puedes interpretarlo cuando quieras.
              </Text>
              <TouchableOpacity
                style={styles.inlineAction}
                onPress={() => navigation.navigate('NuevoSueno', { manualDream: dream })}
              >
                <Text style={styles.inlineActionText}>Interpretar este sueño</Text>
                <AppIcon name="arrowRight" size={17} color={colors.primary} />
              </TouchableOpacity>
            </View>
          </View>
        )}

    </ScrollView>
  );
}

const createMarkdownStyles = colors => ({
  body: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 23,
  },
  paragraph: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 23,
    marginBottom: 13,
  },
  heading1: {
    color: colors.ink,
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 18,
  },
  heading2: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 7,
    marginTop: 16,
  },
  strong: {
    fontWeight: '800',
  },
});

const createStyles = colors => StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  container: {
    paddingBottom: 48,
    paddingHorizontal: screenPadding,
    paddingTop: spacing.lg,
  },
  loading: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: 'center',
    padding: screenPadding,
  },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.ink, marginTop: spacing.sm },
  dreamText: {
    color: colors.ink,
    fontSize: 17,
    lineHeight: 27,
    marginTop: spacing.lg,
  },
  contextBlock: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.md,
    marginTop: spacing.xxl,
    padding: spacing.lg,
  },
  contextRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  contextRowColumn: { marginTop: spacing.md },
  contextLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  contextValue: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  contextParagraph: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 5,
  },
  divider: {
    backgroundColor: colors.line,
    height: 1,
    marginVertical: spacing.xxxl,
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.ink,
    marginTop: 5,
  },
  manualBlock: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    flexDirection: 'row',
    padding: spacing.lg,
  },
  manualIcon: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 11,
    height: 40,
    justifyContent: 'center',
    marginRight: spacing.md,
    width: 40,
  },
  manualCopy: { flex: 1 },
  manualTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  manualText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  inlineAction: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  inlineActionText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '800',
    marginRight: 5,
  },
});
