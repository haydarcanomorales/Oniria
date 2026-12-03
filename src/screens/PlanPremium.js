import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppIcon from '../components/AppIcon';
import { useSubscriptionAccess } from '../subscriptions/SubscriptionContext';
import { openSubscriptionManagement } from '../services/subscriptionManagement';
import { trackProductEvent } from '../services/productAnalytics';
import { radii, screenPadding, spacing, typography } from '../theme/tokens';
import { useAppTheme, useThemeStyles } from '../theme/ThemeContext';

const BETA_OPTION_ID = 'closed-beta';

const formatAvailability = (timestamp) => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'long',
  });
};

const isPackageType = (purchasePackage, type) => {
  const identifier = purchasePackage?.identifier?.toLowerCase() || '';
  return purchasePackage?.packageType === type ||
    identifier.includes(type.toLowerCase());
};

const getPackageTitle = (purchasePackage) => {
  if (isPackageType(purchasePackage, 'ANNUAL')) return 'Plan anual';
  if (isPackageType(purchasePackage, 'MONTHLY')) return 'Plan mensual';
  if (isPackageType(purchasePackage, 'LIFETIME')) return 'Acceso de por vida';

  return purchasePackage?.product?.title ||
    purchasePackage?.identifier ||
    'Lunentra Premium';
};

const getPackagePeriod = (purchasePackage) => {
  if (isPackageType(purchasePackage, 'ANNUAL')) return '/ año';
  if (isPackageType(purchasePackage, 'MONTHLY')) return '/ mes';
  if (isPackageType(purchasePackage, 'WEEKLY')) return '/ semana';
  return '';
};

const getPackageDetail = (purchasePackage) => {
  if (
    isPackageType(purchasePackage, 'ANNUAL') &&
    purchasePackage?.product?.pricePerMonthString
  ) {
    return `Equivale a ${purchasePackage.product.pricePerMonthString} al mes`;
  }

  if (isPackageType(purchasePackage, 'MONTHLY')) {
    return 'Facturación mensual. Cancela cuando quieras.';
  }

  return purchasePackage?.product?.description ||
    'La renovación se gestiona desde tu tienda.';
};

const getContextCopy = (reason) => {
  if (reason === 'free-interpretation-limit') {
    return {
      eyebrow: 'SIGUE INTERPRETANDO',
      title: 'Tus lecturas de bienvenida ya cumplieron su misión',
      subtitle: 'Compara las opciones y elige cómo quieres continuar con tus próximos sueños.',
    };
  }

  if (reason === 'monthly-analysis') {
    return {
      eyebrow: 'LECTURA PROFUNDA',
      title: 'Conecta los patrones de tu historia',
      subtitle: 'Premium desbloquea la lectura profunda de los cambios y repeticiones de tus sueños recientes.',
    };
  }

  if (reason === 'closed-beta') {
    return {
      eyebrow: 'PRUEBA CERRADA',
      title: 'Explora la experiencia Premium completa',
      subtitle: 'Durante esta fase puedes activar Premium gratis, sin cobro ni renovación.',
    };
  }

  return {
    eyebrow: 'PLANES Y PREMIUM',
    title: 'Elige el nivel de profundidad que necesitas',
    subtitle: 'Compara límites, funciones y precios antes de decidir. Sin pasos intermedios.',
  };
};

function ComparisonRow({ label, freeValue, premiumValue, last = false }) {
  const styles = useThemeStyles(createStyles);

  return (
    <View style={[styles.comparisonRow, last && styles.comparisonRowLast]}>
      <Text style={styles.comparisonLabel}>{label}</Text>
      <Text style={styles.comparisonFree}>{freeValue}</Text>
      <Text style={styles.comparisonPremium}>{premiumValue}</Text>
    </View>
  );
}

export default function PlanPremium({ navigation, route }) {
  const subscription = useSubscriptionAccess();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const styles = useThemeStyles(createStyles);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const reason = route?.params?.reason || '';
  const source = route?.params?.source || (reason ? 'contextual' : 'account-center');
  const status = subscription.accessStatus;
  const usage = status?.interpretations;
  const limits = status?.limits;
  const monthlyLimit = limits?.premiumMonthlyInterpretations || 15;
  const betaLimit = limits?.closedBetaInterpretations || 15;
  const freeLimit = limits?.freeInterpretations || 3;
  const betaProgram = status?.betaProgram;
  const betaOfferAvailable = Boolean(betaProgram?.canActivate);
  const packages = subscription.packages || [];
  const contextCopy = getContextCopy(reason);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      subscription.refresh();
      trackProductEvent('plan_screen_viewed', {
        reason: reason || 'plan-center',
        source,
      });
    });
    return unsubscribe;
  }, [navigation, reason, source, subscription.refresh]);

  const annualSavings = useMemo(() => {
    const monthlyPackage = packages.find(item =>
      isPackageType(item, 'MONTHLY')
    );
    const annualPackage = packages.find(item =>
      isPackageType(item, 'ANNUAL')
    );
    const monthlyPrice = Number(monthlyPackage?.product?.price || 0);
    const annualPrice = Number(annualPackage?.product?.price || 0);

    if (!monthlyPrice || !annualPrice || annualPrice >= monthlyPrice * 12) {
      return 0;
    }

    return Math.round((1 - annualPrice / (monthlyPrice * 12)) * 100);
  }, [packages]);

  const defaultOfferId = betaOfferAvailable
    ? BETA_OPTION_ID
    : packages[0]?.identifier || '';
  const selectedOfferIsValid = selectedOfferId === BETA_OPTION_ID
    ? betaOfferAvailable
    : packages.some(item => item.identifier === selectedOfferId);
  const effectiveOfferId = selectedOfferIsValid
    ? selectedOfferId
    : defaultOfferId;
  const betaSelected = effectiveOfferId === BETA_OPTION_ID;
  const selectedPackage = packages.find(
    item => item.identifier === effectiveOfferId
  ) || null;

  const planLabel = subscription.isGuest
    ? 'Sesión invitada'
    : subscription.isBeta
      ? 'Premium de prueba'
      : subscription.isPremium
        ? 'Lunentra Premium'
        : 'Cuenta gratuita';
  const remaining = usage?.remaining ?? (subscription.isGuest ? 1 : freeLimit);
  const resetLabel = formatAvailability(usage?.resetsAtMillis);
  const betaEndLabel = formatAvailability(betaProgram?.endsAtMillis);
  const actionReason = reason || 'plan-center';
  const shouldReturnAfterActivation = Boolean(reason && navigation.canGoBack());
  const purchaseDisabled = subscription.loading || (
    !subscription.isGuest &&
    !betaSelected &&
    (!selectedPackage || !subscription.configured)
  );

  const selectOffer = (offerId, offerType) => {
    setSelectedOfferId(offerId);
    trackProductEvent('plan_option_selected', {
      offerId,
      offerType,
      reason: actionReason,
      source,
    });
  };

  const handlePrimaryAction = async () => {
    if (subscription.isGuest) {
      subscription.showPaywall('account-required');
      return;
    }

    if (betaSelected) {
      const result = await subscription.activateBetaAccess(actionReason);
      if (!result) return;

      Alert.alert(
        'Premium de prueba activado',
        `Ya tienes ${betaLimit} lecturas para explorar Lunentra. No hay cobros ni renovación.`,
        [
          {
            text: 'Continuar',
            onPress: () => {
              if (shouldReturnAfterActivation) navigation.goBack();
            },
          },
        ]
      );
      return;
    }

    if (!selectedPackage || purchaseDisabled) return;
    const result = await subscription.purchasePackage(
      selectedPackage,
      actionReason
    );

    if (result?.activated && shouldReturnAfterActivation) {
      navigation.goBack();
    }
  };

  const actionLabel = subscription.isGuest
    ? 'Crear cuenta gratuita y continuar'
    : betaSelected
      ? 'Activar Premium gratis'
      : selectedPackage
        ? `Suscribirme · ${selectedPackage.product?.priceString || ''}`
        : 'Oferta no disponible';
  const hasStickyAction = !subscription.isPremium;
  const scrollBottomPadding = hasStickyAction
    ? 118 + insets.bottom
    : spacing.xxxl + insets.bottom;

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.container,
          {
            paddingBottom: scrollBottomPadding,
            paddingLeft: screenPadding + insets.left,
            paddingRight: screenPadding + insets.right,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>{contextCopy.eyebrow}</Text>
        <Text style={styles.title}>{contextCopy.title}</Text>
        <Text style={styles.subtitle}>{contextCopy.subtitle}</Text>

        <View style={styles.planCard}>
          <View style={styles.planHeader}>
            <View style={styles.planHeaderCopy}>
              <Text style={styles.planLabel}>PLAN ACTUAL</Text>
              <Text style={styles.planName}>{planLabel}</Text>
            </View>
            {subscription.loading ? (
              <ActivityIndicator color={colors.lavender} size="small" />
            ) : (
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>
                  {subscription.isBeta
                    ? 'BETA'
                    : subscription.isPremium ? 'ACTIVO' : 'GRATIS'}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.usageValue}>
            {remaining}
            <Text style={styles.usageTotal}>
              {' '}de {subscription.isBeta ? betaLimit :
                subscription.isPremium ? monthlyLimit :
                  subscription.isGuest ? 1 : freeLimit}
            </Text>
          </Text>
          <Text style={styles.usageLabel}>
            {subscription.isBeta
              ? 'lecturas disponibles durante la prueba'
              : subscription.isPremium
                ? 'lecturas disponibles este mes'
                : subscription.isGuest
                  ? 'lectura demo disponible'
                  : 'lecturas de bienvenida disponibles'}
          </Text>
          {(subscription.isPremium || subscription.isBeta) && (
            <Text style={styles.usageHint}>
              {subscription.isBeta
                ? betaEndLabel
                  ? `Tu acceso gratuito termina el ${betaEndLabel}`
                  : 'Acceso temporal de la prueba cerrada'
                : resetLabel
                  ? `Tus ${monthlyLimit} lecturas se renuevan el ${resetLabel}`
                  : 'Tus lecturas se renuevan al comenzar el próximo mes'}
            </Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Compara los planes</Text>
          <Text style={styles.sectionSubtitle}>
            Las funciones compartidas siguen disponibles; Premium añade más
            lecturas y análisis acumulado.
          </Text>
          <View style={styles.comparisonTable}>
            <View style={styles.comparisonHeader}>
              <Text style={styles.comparisonHeaderSpacer}>FUNCIÓN</Text>
              <Text style={styles.comparisonHeaderFree}>GRATIS</Text>
              <Text style={styles.comparisonHeaderPremium}>PREMIUM</Text>
            </View>
            <ComparisonRow
              label="Lecturas con IA"
              freeValue={`${freeLimit} de bienvenida`}
              premiumValue={`${monthlyLimit} al mes`}
            />
            <ComparisonRow
              label="Ampliación por lectura"
              freeValue="Incluida"
              premiumValue="Incluida"
            />
            <ComparisonRow
              label="Historial visual"
              freeValue="Incluido"
              premiumValue="Incluido"
            />
            <ComparisonRow
              label="Pulso y cartas simbólicas"
              freeValue="Incluidos"
              premiumValue="Incluidos"
            />
            <ComparisonRow
              label="Espejo mensual cruzado"
              freeValue="Resumen"
              premiumValue="Cruces completos"
            />
            <ComparisonRow
              label="Lectura profunda"
              freeValue="—"
              premiumValue="Desde 6 sueños"
              last
            />
          </View>
        </View>

        {!subscription.isPremium && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Elige cómo continuar</Text>
            <Text style={styles.sectionSubtitle}>
              Selecciona una opción y confirma desde el botón inferior.
            </Text>

            {subscription.isGuest ? (
              <View style={styles.accountNotice}>
                <AppIcon name="profile" size={20} color={colors.primary} />
                <Text style={styles.accountNoticeText}>
                  Primero crea una cuenta gratuita. Al terminar volverás aquí
                  para continuar sin repetir pasos.
                </Text>
              </View>
            ) : (
              <>
                {betaOfferAvailable && (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: betaSelected }}
                    onPress={() => selectOffer(BETA_OPTION_ID, 'beta')}
                    style={[
                      styles.offerCard,
                      styles.betaOfferCard,
                      betaSelected && styles.offerCardSelected,
                    ]}
                  >
                    <View style={styles.offerRadioColumn}>
                      <View
                        style={[
                          styles.radioOuter,
                          betaSelected && styles.radioOuterSelected,
                        ]}
                      >
                        {betaSelected ? <View style={styles.radioInner} /> : null}
                      </View>
                    </View>
                    <View style={styles.offerCopy}>
                      <View style={styles.offerTitleRow}>
                        <Text style={styles.offerTitle}>Premium de prueba</Text>
                        <View style={styles.betaBadge}>
                          <Text style={styles.betaBadgeText}>GRATIS</Text>
                        </View>
                      </View>
                      <Text style={styles.offerDescription}>
                        {betaLimit} lecturas y todas las funciones Premium
                        durante la prueba cerrada. Sin cobro ni renovación
                        {betaEndLabel ? `; disponible hasta el ${betaEndLabel}.` : '.'}
                      </Text>
                    </View>
                  </Pressable>
                )}

                {betaOfferAvailable && packages.length > 0 ? (
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>o elige una suscripción</Text>
                    <View style={styles.dividerLine} />
                  </View>
                ) : null}

                {packages.map(item => {
                  const selected = selectedPackage?.identifier === item.identifier;
                  const isAnnual = isPackageType(item, 'ANNUAL');

                  return (
                    <Pressable
                      key={item.identifier}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      onPress={() => selectOffer(item.identifier, 'paid')}
                      style={[
                        styles.offerCard,
                        selected && styles.offerCardSelected,
                      ]}
                    >
                      <View style={styles.offerRadioColumn}>
                        <View
                          style={[
                            styles.radioOuter,
                            selected && styles.radioOuterSelected,
                          ]}
                        >
                          {selected ? <View style={styles.radioInner} /> : null}
                        </View>
                      </View>
                      <View style={styles.offerCopy}>
                        <View style={styles.offerTitleRow}>
                          <Text style={styles.offerTitle}>
                            {getPackageTitle(item)}
                          </Text>
                          {isAnnual && annualSavings > 0 ? (
                            <View style={styles.savingsBadge}>
                              <Text style={styles.savingsBadgeText}>
                                AHORRA {annualSavings}%
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.offerDescription}>
                          {getPackageDetail(item)}
                        </Text>
                      </View>
                      <View style={styles.offerPriceColumn}>
                        <Text style={styles.offerPrice}>
                          {item.product?.priceString || ''}
                        </Text>
                        <Text style={styles.offerPeriod}>{getPackagePeriod(item)}</Text>
                      </View>
                    </Pressable>
                  );
                })}

                {!packages.length && !betaOfferAvailable && (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>
                      La oferta Premium todavía no está disponible en este dispositivo.
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {!!subscription.error && (
          <Text style={styles.errorText}>
            {subscription.error?.message || 'No se pudo actualizar tu plan.'}
          </Text>
        )}

        {!subscription.isGuest && !subscription.isBeta && (
          <TouchableOpacity
            style={styles.secondaryButton}
            disabled={subscription.loading || !subscription.configured}
            onPress={() => subscription.restorePurchases(actionReason)}
          >
            <Text style={styles.secondaryButtonText}>Restaurar compra</Text>
          </TouchableOpacity>
        )}

        {subscription.isPremium && !subscription.isBeta && (
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => openSubscriptionManagement().catch(() => null)}
          >
            <Text style={styles.secondaryButtonText}>
              Gestionar o cancelar suscripción
            </Text>
          </TouchableOpacity>
        )}

        {!subscription.isGuest && !subscription.isBeta && !betaSelected && (
          <Text style={styles.billingNote}>
            La suscripción se renueva automáticamente con el periodo indicado
            hasta que la canceles. El cobro se gestiona desde tu tienda.
          </Text>
        )}

        <View style={styles.privacyNote}>
          <AppIcon name="shield" size={18} color={colors.muted} />
          <Text style={styles.privacyText}>
            Tu historial sigue cifrado en este dispositivo. Crear una cuenta no
            crea automáticamente una copia en la nube.
          </Text>
        </View>
      </ScrollView>

      {hasStickyAction && (
        <View
          style={[
            styles.stickyFooter,
            {
              paddingBottom: Math.max(insets.bottom, spacing.md),
              paddingLeft: screenPadding + insets.left,
              paddingRight: screenPadding + insets.right,
            },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            disabled={purchaseDisabled}
            onPress={handlePrimaryAction}
            style={[
              styles.primaryButton,
              purchaseDisabled && styles.disabledButton,
            ]}
          >
            {subscription.loading ? (
              <ActivityIndicator color={colors.white} size="small" />
            ) : (
              <>
                <Text style={styles.primaryButtonText}>{actionLabel}</Text>
                <AppIcon name="arrowRight" size={18} color={colors.white} />
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const createStyles = colors => StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  scrollView: { flex: 1 },
  container: {
    alignSelf: 'center',
    maxWidth: 620,
    paddingTop: spacing.lg,
    width: '100%',
  },
  eyebrow: { ...typography.eyebrow, color: colors.primary },
  title: { ...typography.title, color: colors.ink, marginTop: spacing.sm },
  subtitle: { ...typography.body, color: colors.muted, marginTop: spacing.sm },
  planCard: {
    backgroundColor: colors.midnight,
    borderRadius: radii.lg,
    marginTop: spacing.xxl,
    padding: spacing.xl,
  },
  planHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  planHeaderCopy: { flex: 1, paddingRight: spacing.md },
  planLabel: {
    color: '#AEB7C5',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  planName: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
  },
  statusPill: {
    backgroundColor: '#303A4A',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillText: { color: colors.lavender, fontSize: 11, fontWeight: '800' },
  usageValue: {
    color: colors.white,
    fontSize: 34,
    fontWeight: '800',
    marginTop: spacing.xl,
  },
  usageTotal: { color: '#C7CEDB', fontSize: 18, fontWeight: '700' },
  usageLabel: { color: '#C7CEDB', fontSize: 14, marginTop: 1 },
  usageHint: { color: '#AEB7C5', fontSize: 12, marginTop: spacing.sm },
  section: { marginTop: spacing.xxxl },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: spacing.xs,
  },
  comparisonTable: {
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    marginTop: spacing.lg,
    overflow: 'hidden',
  },
  comparisonHeader: {
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  comparisonHeaderSpacer: {
    color: colors.subtle,
    flex: 1.2,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  comparisonHeaderFree: {
    color: colors.muted,
    flex: 0.85,
    fontSize: 9,
    fontWeight: '900',
    textAlign: 'center',
  },
  comparisonHeaderPremium: {
    color: colors.primary,
    flex: 0.95,
    fontSize: 9,
    fontWeight: '900',
    textAlign: 'center',
  },
  comparisonRow: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: 'row',
    minHeight: 58,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  comparisonRowLast: { borderBottomWidth: 0 },
  comparisonLabel: {
    color: colors.ink,
    flex: 1.2,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  comparisonFree: {
    color: colors.muted,
    flex: 0.85,
    fontSize: 11,
    lineHeight: 15,
    paddingHorizontal: 3,
    textAlign: 'center',
  },
  comparisonPremium: {
    color: colors.primaryDark,
    flex: 0.95,
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 15,
    paddingHorizontal: 3,
    textAlign: 'center',
  },
  accountNotice: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  accountNoticeText: {
    color: colors.primaryDark,
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    marginLeft: spacing.sm,
  },
  offerCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    marginTop: spacing.md,
    minHeight: 82,
    padding: spacing.md,
  },
  betaOfferCard: { backgroundColor: colors.primarySoft },
  offerCardSelected: { borderColor: colors.primary, borderWidth: 2, padding: 11 },
  offerRadioColumn: { marginRight: spacing.md },
  radioOuter: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 2,
    height: 20,
    justifyContent: 'center',
    width: 20,
  },
  radioOuterSelected: { borderColor: colors.primary },
  radioInner: {
    backgroundColor: colors.primary,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  offerCopy: { flex: 1, paddingRight: spacing.sm },
  offerTitleRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap' },
  offerTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  offerDescription: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  offerPriceColumn: { alignItems: 'flex-end', maxWidth: 86 },
  offerPrice: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  offerPeriod: { color: colors.muted, fontSize: 10, marginTop: 2 },
  betaBadge: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    marginLeft: spacing.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  betaBadgeText: { color: colors.white, fontSize: 9, fontWeight: '900' },
  savingsBadge: {
    backgroundColor: colors.successSoft,
    borderRadius: radii.pill,
    marginLeft: spacing.sm,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  savingsBadgeText: { color: colors.success, fontSize: 8, fontWeight: '900' },
  dividerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  dividerLine: { backgroundColor: colors.line, flex: 1, height: 1 },
  dividerText: { color: colors.subtle, fontSize: 10 },
  emptyBox: {
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.line,
    borderRadius: radii.md,
    borderWidth: 1,
    marginTop: spacing.lg,
    padding: spacing.lg,
  },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    minHeight: 44,
  },
  secondaryButtonText: { color: colors.primary, fontSize: 14, fontWeight: '800' },
  billingNote: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.lg,
    textAlign: 'center',
  },
  privacyNote: {
    alignItems: 'flex-start',
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.md,
    flexDirection: 'row',
    marginTop: spacing.xl,
    padding: spacing.lg,
  },
  privacyText: {
    color: colors.muted,
    flex: 1,
    fontSize: 11,
    lineHeight: 17,
    marginLeft: spacing.sm,
  },
  stickyFooter: {
    backgroundColor: colors.background,
    borderTopColor: colors.line,
    borderTopWidth: 1,
    bottom: 0,
    paddingTop: spacing.md,
    position: 'absolute',
    width: '100%',
  },
  primaryButton: {
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: colors.midnight,
    borderRadius: radii.md,
    flexDirection: 'row',
    justifyContent: 'center',
    maxWidth: 580,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    width: '100%',
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
    marginRight: spacing.sm,
  },
  disabledButton: { opacity: 0.48 },
});
