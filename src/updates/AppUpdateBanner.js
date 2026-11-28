import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppIcon from '../components/AppIcon';
import { radii, spacing } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';
import { useAppUpdates } from './AppUpdateContext';

const getCopy = ({ source, status, progress }) => {
  if (status === 'available') {
    return {
      title: 'Nueva versión disponible',
      body: 'Incluye correcciones y mejoras.',
      action: 'Actualizar ahora',
    };
  }

  if (status === 'requesting') {
    return {
      title: 'Abriendo Google Play…',
      body: 'Confirma la actualización cuando Google Play te lo solicite.',
      action: '',
    };
  }

  if (status === 'downloading') {
    return {
      title: `Descargando… ${Math.round(progress * 100)} %`,
      body: source === 'ota'
        ? 'Puedes seguir usando Lunentra mientras se prepara la corrección.'
        : 'Puedes seguir usando Lunentra mientras Google Play descarga la versión.',
      action: '',
    };
  }

  if (status === 'downloaded') {
    return {
      title: 'Actualización lista',
      body: 'Reinicia Lunentra para aplicar las mejoras.',
      action: 'Reiniciar y actualizar',
    };
  }

  return {
    title: 'Instalando actualización…',
    body: 'Lunentra se reiniciará en unos segundos.',
    action: '',
  };
};

export default function AppUpdateBanner() {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const updates = useAppUpdates();

  if (!updates.isPromptVisible) return null;

  const copy = getCopy(updates);
  const isBusy = ['requesting', 'downloading', 'installing']
    .includes(updates.status);
  const canDismiss = ['available', 'downloaded'].includes(updates.status);
  const handleAction = updates.status === 'available'
    ? updates.startPlayUpdate
    : updates.source === 'ota'
      ? updates.restartForOtaUpdate
      : updates.completePlayUpdate;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { paddingTop: insets.top + spacing.sm }]}
    >
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={styles.card}
      >
        <View style={styles.iconBox}>
          {isBusy ? (
            <ActivityIndicator color={colors.primary} size="small" />
          ) : (
            <AppIcon name="refresh" color={colors.primary} size={21} />
          )}
        </View>

        <View style={styles.copy}>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.body}>{copy.body}</Text>
          {!!updates.error && (
            <Text style={styles.error}>{updates.error}</Text>
          )}

          {updates.status === 'downloading' ? (
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.max(3, Math.round(updates.progress * 100))}%` },
                ]}
              />
            </View>
          ) : null}

          {!!copy.action && (
            <View style={styles.actions}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={handleAction}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>{copy.action}</Text>
              </TouchableOpacity>
              {canDismiss ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={updates.dismissPrompt}
                  style={styles.laterButton}
                >
                  <Text style={styles.laterButtonText}>Más tarde</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  overlay: {
    left: 0,
    paddingHorizontal: spacing.md,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 1000,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.lg,
    borderWidth: 1,
    elevation: 8,
    flexDirection: 'row',
    padding: spacing.md,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
  },
  iconBox: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.pill,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  copy: {
    flex: 1,
    marginLeft: spacing.md,
  },
  title: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  body: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 17,
    marginTop: spacing.xs,
  },
  progressTrack: {
    backgroundColor: colors.line,
    borderRadius: radii.pill,
    height: 5,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    height: '100%',
  },
  actions: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  laterButton: {
    marginLeft: spacing.md,
    paddingHorizontal: spacing.xs,
    paddingVertical: 9,
  },
  laterButtonText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
});
