/* eslint-disable require-jsdoc */
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const admin = require("firebase-admin");
const axios = require("axios");
const crypto = require("crypto");

const {
  obtenerLecturaDiariaChina,
  obtenerLecturaNatalChina,
  obtenerLecturaNumerologica,
  obtenerEmocionesDesdeContexto,
  obtenerInterpretacionSueno,
  obtenerPatronEmocional,
  obtenerRespuestaChat,
  obtenerResumenInterpretacion,
} = require("./openai");
const {
  ANIMALS: CHINESE_ZODIAC_ANIMALS,
  CALCULATION_VERSION: CHINESE_CALCULATION_VERSION,
  CONTENT_VERSION: CHINESE_CONTENT_VERSION,
  buildDailyFallback,
  buildNatalFallback,
  calculateDailyContext,
  calculateNatalProfile,
  parseDateParts,
} = require("./chineseAstrology");
const {
  CALCULATION_VERSION: NUMEROLOGY_CALCULATION_VERSION,
  CONTENT_VERSION: NUMEROLOGY_CONTENT_VERSION,
  buildNumerologyFallback,
  sanitizeNumerologyChart,
} = require("./numerology");

const REGION = "europe-west1";
const PROJECT_ID = "post-it-72f0b";
// Play Integrity validado con una build instalada desde Google Play.
const ENFORCE_APP_CHECK = true;
const ANONYMOUS_ACCOUNT_TTL_DAYS = 30;
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DREAM_INTERPRETATION_RESERVATION_TTL_MS = 10 * 60 * 1000;
const GUEST_INTERPRETATION_LIMIT = 1;
const FREE_INTERPRETATION_LIMIT = 3;
const PREMIUM_MONTHLY_INTERPRETATION_LIMIT = 15;
const CLOSED_BETA_PROGRAM_ID = "google-play-closed-test-2026-10-free";
const CLOSED_BETA_INTERPRETATION_LIMIT = 30;
const CLOSED_BETA_MAX_ACTIVATIONS = 30;
const CLOSED_BETA_HARD_END_AT_MS = Date.parse("2027-03-31T23:59:59Z");
const MONTHLY_EMOTIONAL_ANALYSIS_MIN_DREAMS = 6;
const DEEP_PATTERN_ANALYSIS_COOLDOWN_MS = 30 * DAY_IN_MS;
const MONTHLY_EMOTIONAL_ANALYSIS_RESERVATION_TTL_MS = 10 * 60 * 1000;
const RECENT_AUTH_MAX_AGE_MS = 15 * 60 * 1000;
const REVENUECAT_API_URL = "https://api.revenuecat.com/v1";
const REVENUECAT_ENTITLEMENT_ID =
  process.env.REVENUECAT_ENTITLEMENT_ID || "Premium";
const PRODUCT_EVENT_NAMES = new Set([
  "account_conversion_completed",
  "account_cta_clicked",
  "beta_access_activated",
  "beta_access_failed",
  "beta_access_started",
  "chinese_daily_opened",
  "chinese_horoscope_opened",
  "chinese_natal_completed",
  "chinese_profile_saved",
  "numerology_opened",
  "numerology_profile_saved",
  "numerology_reading_completed",
  "numerology_daily_opened",
  "numerology_reflection_saved",
  "pulse_opened",
  "pulse_observation_completed",
  "pulse_saved",
  "personal_sky_opened",
  "personal_sky_profile_saved",
  "personal_sky_daily_opened",
  "personal_sky_reflection_saved",
  "integrated_review_opened",
  "dream_interpretation_completed",
  "guest_demo_completed",
  "home_primary_cta_clicked",
  "manual_dream_saved",
  "monthly_analysis_generated",
  "paywall_dismissed",
  "paywall_shown",
  "plan_option_selected",
  "plan_screen_opened",
  "plan_screen_viewed",
  "purchase_failed",
  "purchase_started",
  "purchase_succeeded",
  "restore_failed",
  "restore_started",
  "restore_succeeded",
]);
const PRODUCT_EVENT_PROPERTY_NAMES = new Set([
  "accountType",
  "analyzedDreamCount",
  "code",
  "dreamCount",
  "method",
  "monthlyDreams",
  "offerId",
  "offerType",
  "packageId",
  "previousDreamAgeDays",
  "recentContextUsed",
  "reason",
  "source",
  "totalDreams",
  "animalId",
  "completeness",
  "date",
  "yearBoundary",
  "hasPreferredName",
  "lifePath",
  "readingSource",
  "actionCompleted",
]);
const PRODUCT_EVENT_HOURLY_LIMIT = 120;
const AI_CONTENT_REPORT_FEATURES = new Set([
  "chinese-daily-reading",
  "chinese-natal-reading",
  "dream-follow-up",
  "dream-interpretation",
  "monthly-analysis",
  "numerology-reading",
  "saved-dream-interpretation",
]);
const AI_CONTENT_REPORT_REASONS = new Set([
  "harmful-or-offensive",
  "misleading-or-inappropriate",
]);
const AI_CONTENT_REPORT_DAILY_LIMIT = 10;
const CHINESE_DAILY_CACHE_RETENTION_DAYS = 45;
const CHINESE_FALLBACK_RETRY_MS = 6 * 60 * 60 * 1000;
const NUMEROLOGY_FALLBACK_RETRY_MS = 6 * 60 * 60 * 1000;
const openaiApiKey = defineSecret("OPENAI_API_KEY");
const revenueCatRestApiKey = defineSecret("REVENUECAT_REST_API_KEY");
const revenueCatWebhookAuth = defineSecret("REVENUECAT_WEBHOOK_AUTH");

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: PROJECT_ID,
});

function requireAuth(request) {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError(
        "unauthenticated",
        "Debes iniciar sesión para usar esta función.",
    );
  }
}

function requireRecentAuthentication(request) {
  const authTimeSeconds = Number(request.auth?.token?.auth_time);
  const authTimeMs = authTimeSeconds * 1000;
  const authAgeMs = Date.now() - authTimeMs;

  if (
    !Number.isFinite(authTimeMs) ||
    authAgeMs < 0 ||
    authAgeMs > RECENT_AUTH_MAX_AGE_MS
  ) {
    throw new HttpsError(
        "failed-precondition",
        "Vuelve a iniciar sesion antes de eliminar tu cuenta.",
        {reason: "recent-login-required"},
    );
  }
}

function readString(data, key, options = {}) {
  const {required = false, maxLength = 12000} = options;
  const value = data ? data[key] : undefined;

  if (required && typeof value !== "string") {
    throw new HttpsError(
        "invalid-argument",
        `El campo ${key} es obligatorio.`,
    );
  }

  if (value === undefined || value === null) return "";

  if (typeof value !== "string") {
    throw new HttpsError(
        "invalid-argument",
        `El campo ${key} debe ser texto.`,
    );
  }

  const trimmed = value.trim();
  if (required && !trimmed) {
    throw new HttpsError(
        "invalid-argument",
        `El campo ${key} no puede estar vacío.`,
    );
  }

  if (trimmed.length > maxLength) {
    throw new HttpsError(
        "invalid-argument",
        `El campo ${key} es demasiado largo.`,
    );
  }

  return trimmed;
}

function readStringArray(data, key, options = {}) {
  const {required = false, maxItems = 20, maxItemLength = 6000} = options;
  const value = data ? data[key] : undefined;

  if (required && !Array.isArray(value)) {
    throw new HttpsError(
        "invalid-argument",
        `El campo ${key} debe ser una lista.`,
    );
  }

  if (!value) return [];

  if (!Array.isArray(value) || value.length > maxItems) {
    throw new HttpsError(
        "invalid-argument",
        `El campo ${key} no tiene un formato válido.`,
    );
  }

  return value.map((item) => {
    if (typeof item !== "string" || item.length > maxItemLength) {
      throw new HttpsError(
          "invalid-argument",
          `Cada elemento de ${key} debe ser texto válido.`,
      );
    }
    return item.trim();
  }).filter(Boolean);
}

function readEventProperties(data) {
  const rawProperties = data?.properties;
  if (!rawProperties || typeof rawProperties !== "object" ||
      Array.isArray(rawProperties)) {
    return {};
  }

  const entries = Object.entries(rawProperties)
      .filter(([key]) => PRODUCT_EVENT_PROPERTY_NAMES.has(key))
      .slice(0, 12);
  return Object.fromEntries(entries.map(([key, value]) => {
    const safeKey = String(key)
        .replace(/[^a-zA-Z0-9_]/g, "_")
        .slice(0, 60) || "value";
    const safeValue = typeof value === "number" ||
      typeof value === "boolean" ?
      value :
      String(value ?? "").slice(0, 240);
    return [safeKey, safeValue];
  }));
}

function getSignInProvider(authToken) {
  return authToken?.firebase?.sign_in_provider || "";
}

function isAnonymousAuthToken(authToken) {
  return getSignInProvider(authToken) === "anonymous";
}

function isAnonymousUserRecord(userRecord) {
  return Array.isArray(userRecord.providerData) &&
    userRecord.providerData.length === 0;
}

function getConfiguredStorageBucketName() {
  try {
    const firebaseConfig = JSON.parse(process.env.FIREBASE_CONFIG || "{}");
    return firebaseConfig.storageBucket || "";
  } catch (error) {
    console.warn("No se pudo leer FIREBASE_CONFIG:", error);
    return "";
  }
}

function isNotFoundStorageError(error) {
  const message = error?.message || "";
  return error?.code === 404 ||
    error?.code === "storage/bucket-not-found" ||
    message.includes("Bucket name not specified") ||
    message.includes("No such object") ||
    message.includes("Not Found") ||
    message.includes("not found");
}

async function touchUserActivity(uid, authToken) {
  await admin.firestore()
      .collection("users")
      .doc(uid)
      .set(
          {
            isAnonymous: isAnonymousAuthToken(authToken),
            lastSeenAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          {merge: true},
      );
}

async function deleteUserFirestoreTree(uid) {
  const userRef = admin.firestore().collection("users").doc(uid);
  await admin.firestore().recursiveDelete(userRef);
}

async function deleteDocumentsByUid(collectionName, uid) {
  const pageSize = 400;
  let hasMore = true;

  while (hasMore) {
    const snapshot = await admin.firestore()
        .collection(collectionName)
        .where("uid", "==", uid)
        .limit(pageSize)
        .get();

    if (snapshot.empty) return;

    const batch = admin.firestore().batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    hasMore = snapshot.size === pageSize;
  }
}

async function deleteUserStorageFiles(uid) {
  const bucketName = getConfiguredStorageBucketName();
  let bucket;

  try {
    bucket = bucketName ?
      admin.storage().bucket(bucketName) :
      admin.storage().bucket();

    await bucket.deleteFiles({prefix: `users/${uid}/`});
  } catch (error) {
    if (isNotFoundStorageError(error)) {
      console.warn(`No hay bucket/archivos de Storage para ${uid}.`);
      return;
    }

    throw error;
  }
}

async function deleteAuthUser(uid) {
  try {
    await admin.auth().deleteUser(uid);
  } catch (error) {
    if (error?.code === "auth/user-not-found") return;
    throw error;
  }
}

async function deletePrivateUserState(uid) {
  const productEventRateRef = admin.firestore()
      .collection("privateProductEventRate")
      .doc(uid);
  const aiContentReportRateRef = admin.firestore()
      .collection("privateAiContentReportRate")
      .doc(uid);
  const migrationsRef = admin.firestore()
      .collection("privateAnonymousMigrations");
  const [targetMigrations, sourceMigration] = await Promise.all([
    migrationsRef.where("targetUid", "==", uid).get(),
    migrationsRef.doc(uid).get(),
  ]);
  const migrationRefs = new Map();

  targetMigrations.docs.forEach((doc) => {
    migrationRefs.set(doc.ref.path, doc.ref);
  });
  if (sourceMigration.exists) {
    migrationRefs.set(sourceMigration.ref.path, sourceMigration.ref);
  }

  await deleteUserFirestoreTree(uid);
  await Promise.all([
    getAiUsageRef(uid).delete(),
    getChineseNatalReadingRef(uid).delete(),
    getNumerologyReadingRef(uid).delete(),
    getPrivateEntitlementRef(uid).delete(),
    admin.firestore().recursiveDelete(productEventRateRef),
    admin.firestore().recursiveDelete(aiContentReportRateRef),
    deleteDocumentsByUid("privateProductEvents", uid),
    deleteDocumentsByUid("privateAiContentReports", uid),
    ...Array.from(migrationRefs.values()).map((ref) => ref.delete()),
  ]);
}

async function deleteUserAccount(uid, revenueCatApiKey = "") {
  if (revenueCatApiKey) {
    await deleteRevenueCatCustomer(revenueCatApiKey, uid);
  }

  await deletePrivateUserState(uid);
  await deleteUserStorageFiles(uid);
  await deleteAuthUser(uid);
}

async function deleteAnonymousAccount(uid) {
  await deleteUserAccount(uid);
}

function getUserMetadataTime(userRecord) {
  const rawTime = userRecord.metadata.lastSignInTime ||
    userRecord.metadata.creationTime ||
    "";
  const time = Date.parse(rawTime);

  return Number.isFinite(time) ? time : null;
}

function getTimestampMillis(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
  if (typeof timestamp === "number") return timestamp;
  if (timestamp instanceof Date) return timestamp.getTime();
  return null;
}

async function isStaleAnonymousUser(userRecord, cutoffMs) {
  if (!isAnonymousUserRecord(userRecord)) return false;

  const authTime = getUserMetadataTime(userRecord);
  if (authTime && authTime >= cutoffMs) return false;

  const userSnapshot = await admin.firestore()
      .collection("users")
      .doc(userRecord.uid)
      .get();
  const lastSeenAt = getTimestampMillis(userSnapshot.get("lastSeenAt"));

  return !lastSeenAt || lastSeenAt < cutoffMs;
}

const getDreamSessionRef = (uid, dreamSessionId) =>
  admin.firestore()
      .collection("users")
      .doc(uid)
      .collection("dreamSessions")
      .doc(dreamSessionId);

const getAiUsageRef = (uid) =>
  admin.firestore()
      .collection("privateAiUsage")
      .doc(uid);

const getChineseNatalReadingRef = (uid) =>
  admin.firestore()
      .collection("privateChineseNatalReadings")
      .doc(uid);

const getChineseDailyReadingRef = (dateKey) =>
  admin.firestore()
      .collection("privateChineseDailyReadings")
      .doc(dateKey);

const getNumerologyReadingRef = (uid) =>
  admin.firestore()
      .collection("privateNumerologyReadings")
      .doc(uid);

const getPrivateEntitlementRef = (uid) =>
  admin.firestore()
      .collection("privateEntitlements")
      .doc(uid);

const getClosedBetaProgramRef = () =>
  admin.firestore()
      .collection("privateBetaPrograms")
      .doc(CLOSED_BETA_PROGRAM_ID);

const getInstallationTrialRef = (installationId) => {
  if (!installationId) return null;
  const installationHash = crypto
      .createHash("sha256")
      .update(installationId)
      .digest("hex");
  return admin.firestore()
      .collection("privateInstallationTrials")
      .doc(installationHash);
};

function toTimestamp(millis) {
  return admin.firestore.Timestamp.fromMillis(millis);
}

function createResourceExhaustedError(message, details = {}) {
  throw new HttpsError("resource-exhausted", message, details);
}

function createAccountRequiredError(message, feature) {
  throw new HttpsError("failed-precondition", message, {
    reason: "account-required",
    accountRequired: true,
    feature,
  });
}

function createPremiumRequiredError(message, feature) {
  createResourceExhaustedError(message, {
    reason: "premium-required",
    premiumRequired: true,
    feature,
  });
}

function getCount(value) {
  const count = Number(value || 0);
  return Number.isFinite(count) ? count : 0;
}

function getOpenAiUsageMetrics(usage) {
  const usageReported = usage && typeof usage === "object";
  return {
    cachedInputTokens: getCount(usage?.input_tokens_details?.cached_tokens),
    callCount: 1,
    inputTokens: getCount(usage?.input_tokens),
    outputTokens: getCount(usage?.output_tokens),
    reasoningTokens:
      getCount(usage?.output_tokens_details?.reasoning_tokens),
    totalTokens: getCount(usage?.total_tokens),
    unreportedCallCount: usageReported ? 0 : 1,
  };
}

function getOpenAiUsageIncrements(metrics) {
  return Object.fromEntries(
      Object.entries(metrics).map(([key, value]) => [
        key,
        admin.firestore.FieldValue.increment(value),
      ]),
  );
}

function getOpenAiDimensionKey(value) {
  return String(value || "unknown")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 80) || "unknown";
}

async function recordOpenAiUsage(uid, operation, responseUsage) {
  const model = String(responseUsage?.model || "unknown").slice(0, 120);
  const operationName = String(operation || "unknown").slice(0, 120);
  const modelKey = getOpenAiDimensionKey(model);
  const operationKey = getOpenAiDimensionKey(operationName);
  const monthKey = getUtcMonthKey();
  const metrics = getOpenAiUsageMetrics(responseUsage?.usage);
  const totalIncrements = getOpenAiUsageIncrements(metrics);
  const monthIncrements = getOpenAiUsageIncrements(metrics);
  const modelIncrements = getOpenAiUsageIncrements(metrics);
  const operationIncrements = getOpenAiUsageIncrements(metrics);
  const timestamp = admin.firestore.FieldValue.serverTimestamp();

  await getAiUsageRef(uid).set({
    openAi: {
      lastModel: model,
      lastOperation: operationName,
      lastRecordedAt: timestamp,
      months: {
        [monthKey]: {
          ...monthIncrements,
          lastModel: model,
          lastOperation: operationName,
          lastRecordedAt: timestamp,
          models: {
            [modelKey]: modelIncrements,
          },
          operations: {
            [operationKey]: operationIncrements,
          },
        },
      },
      totals: totalIncrements,
    },
    updatedAt: timestamp,
  }, {merge: true});
}

function createOpenAiUsageRecorder(uid, operation) {
  return (responseUsage) => recordOpenAiUsage(uid, operation, responseUsage);
}

function mergeOpenAiUsageStats(sourceValue, targetValue) {
  if (typeof sourceValue === "number" && typeof targetValue === "number") {
    return sourceValue + targetValue;
  }

  const sourceIsPlainObject = sourceValue &&
    Object.getPrototypeOf(sourceValue) === Object.prototype;
  const targetIsPlainObject = targetValue &&
    Object.getPrototypeOf(targetValue) === Object.prototype;

  if (sourceIsPlainObject || targetIsPlainObject) {
    const sourceObject = sourceIsPlainObject ? sourceValue : {};
    const targetObject = targetIsPlainObject ? targetValue : {};
    return Object.fromEntries(
        Array.from(new Set([
          ...Object.keys(sourceObject),
          ...Object.keys(targetObject),
        ])).map((key) => [
          key,
          mergeOpenAiUsageStats(sourceObject[key], targetObject[key]),
        ]),
    );
  }

  return targetValue ?? sourceValue;
}

function getUtcMonthKey(millis = Date.now()) {
  return new Date(millis).toISOString().slice(0, 7);
}

function getNextUtcMonthMillis(millis = Date.now()) {
  const date = new Date(millis);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}

function getMonthlyAnalysisResetMillis(usage, nowMs = Date.now()) {
  const storedNextAvailableAt = getTimestampMillis(
      usage.nextMonthlyAnalysisAvailableAt,
  );
  if (storedNextAvailableAt && storedNextAvailableAt > nowMs) {
    return storedNextAvailableAt;
  }

  const lastAnalysisAt = getTimestampMillis(usage.lastMonthlyAnalysisAt);
  if (!lastAnalysisAt) return null;

  const nextAvailableAt = lastAnalysisAt + DEEP_PATTERN_ANALYSIS_COOLDOWN_MS;
  return nextAvailableAt > nowMs ? nextAvailableAt : null;
}

function getActivePremiumState(entitlementData) {
  if (!entitlementData?.isPremium) return false;

  const premiumExpiresAt = getTimestampMillis(
      entitlementData.premiumExpiresAt,
  );

  return !premiumExpiresAt || premiumExpiresAt > Date.now();
}

function getClosedBetaEndsAtMs(programData = {}) {
  const configuredEndsAt = getTimestampMillis(programData.endsAt);
  if (!configuredEndsAt) return CLOSED_BETA_HARD_END_AT_MS;

  return Math.min(configuredEndsAt, CLOSED_BETA_HARD_END_AT_MS);
}

function getClosedBetaMaxActivations(programData = {}) {
  const configuredLimit = Math.floor(getCount(programData.maxActivations));
  if (configuredLimit <= 0) return CLOSED_BETA_MAX_ACTIVATIONS;

  return Math.min(configuredLimit, CLOSED_BETA_MAX_ACTIVATIONS);
}

function buildClosedBetaProgramState(
    programData,
    entitlementData,
    {isAnonymous, isStorePremium, nowMs = Date.now()},
) {
  const betaAccess = entitlementData?.closedBeta || {};
  const isCurrentProgram =
    betaAccess.programId === CLOSED_BETA_PROGRAM_ID;
  const claimed = Boolean(isCurrentProgram && betaAccess.activatedAt);
  const endsAtMillis = getClosedBetaEndsAtMs(programData);
  const grantedExpiresAt = getTimestampMillis(betaAccess.expiresAt);
  const accessExpiresAtMillis = grantedExpiresAt ?
    Math.min(grantedExpiresAt, endsAtMillis) :
    endsAtMillis;
  const accessEnabled = programData.accessEnabled !== false;
  const active = Boolean(
      isCurrentProgram &&
      betaAccess.active &&
      accessEnabled &&
      accessExpiresAtMillis > nowMs,
  );
  const activationCount = getCount(programData.activationCount);
  const maxActivations = getClosedBetaMaxActivations(programData);
  const enabled = accessEnabled &&
    programData.enabled !== false &&
    endsAtMillis > nowMs;
  const hasCapacity = activationCount < maxActivations;

  return {
    active,
    canActivate: Boolean(
        !isAnonymous &&
        !isStorePremium &&
        !claimed &&
        enabled &&
        hasCapacity,
    ),
    claimed,
    enabled,
    endsAtMillis,
    hasCapacity,
    maxActivations,
  };
}

async function readUserAccess(uid, authToken) {
  const isAnonymous = isAnonymousAuthToken(authToken);
  const [entitlementSnapshot, betaProgramSnapshot] = await Promise.all([
    getPrivateEntitlementRef(uid).get(),
    getClosedBetaProgramRef().get(),
  ]);
  const entitlementData = entitlementSnapshot.exists ?
    entitlementSnapshot.data() :
    {};
  const betaProgramData = betaProgramSnapshot.exists ?
    betaProgramSnapshot.data() :
    {};
  const isStorePremium = getActivePremiumState(entitlementData);
  const betaProgram = buildClosedBetaProgramState(
      betaProgramData,
      entitlementData,
      {isAnonymous, isStorePremium},
  );
  const isBeta = betaProgram.active && !isStorePremium;

  return {
    betaProgram,
    isAnonymous,
    isBeta,
    isPremium: isStorePremium || isBeta,
    isStorePremium,
  };
}

async function getUserAccess(uid, authToken) {
  const currentAccess = await readUserAccess(uid, authToken);

  if (!currentAccess.betaProgram.canActivate) return currentAccess;

  try {
    await activateClosedBetaForUser(uid, authToken, "automatic");
    return readUserAccess(uid, authToken);
  } catch (error) {
    console.error("No se pudo activar automaticamente la prueba:", error);
    return currentAccess;
  }
}

async function buildUserAccessStatus(
    uid,
    authToken,
    installationId,
) {
  const installationTrialRef = getInstallationTrialRef(installationId);
  const [access, usageSnapshot, installationSnapshot] = await Promise.all([
    getUserAccess(uid, authToken),
    getAiUsageRef(uid).get(),
    installationTrialRef ? installationTrialRef.get() : Promise.resolve(null),
  ]);
  const usage = usageSnapshot.exists ? usageSnapshot.data() : {};
  const installationTrial = installationSnapshot?.exists ?
    installationSnapshot.data() :
    {};
  const nowMs = Date.now();
  const interpretationCount = getCount(usage.interpretationCount);
  const monthKey = getUtcMonthKey(nowMs);
  const premiumMonthlyUsed = usage.premiumMonthKey === monthKey ?
    getCount(usage.premiumMonthInterpretationCount) :
    0;
  const betaInterpretationUsed =
    usage.closedBetaProgramId === CLOSED_BETA_PROGRAM_ID ?
      getCount(usage.closedBetaInterpretationCount) :
      0;

  let interpretationLimit = FREE_INTERPRETATION_LIMIT;
  let interpretationRemaining = Math.max(
      FREE_INTERPRETATION_LIMIT - interpretationCount,
      0,
  );
  let blockedReason = "";
  let retryAtMillis = null;

  if (access.isAnonymous) {
    interpretationLimit = GUEST_INTERPRETATION_LIMIT;
    interpretationRemaining = Math.max(
        GUEST_INTERPRETATION_LIMIT - interpretationCount,
        0,
    );
    if (interpretationRemaining === 0 || installationTrial.guestDemoUsed) {
      interpretationRemaining = 0;
      blockedReason = "guest-demo-used";
    }
  } else if (access.isBeta) {
    interpretationLimit = CLOSED_BETA_INTERPRETATION_LIMIT;
    interpretationRemaining = Math.max(
        CLOSED_BETA_INTERPRETATION_LIMIT - betaInterpretationUsed,
        0,
    );
    if (interpretationRemaining === 0) {
      blockedReason = "closed-beta-interpretation-limit";
    }
  } else if (access.isPremium) {
    interpretationLimit = PREMIUM_MONTHLY_INTERPRETATION_LIMIT;
    interpretationRemaining = Math.max(
        PREMIUM_MONTHLY_INTERPRETATION_LIMIT - premiumMonthlyUsed,
        0,
    );
    if (interpretationRemaining === 0) {
      blockedReason = "premium-monthly-limit";
      retryAtMillis = getNextUtcMonthMillis(nowMs);
    }
  } else if (interpretationRemaining === 0) {
    blockedReason = "free-interpretation-limit";
  }

  const nextMonthlyAnalysisAt = getMonthlyAnalysisResetMillis(usage, nowMs);

  return {
    accountType: access.isAnonymous ?
      "guest" :
      access.isBeta ? "beta" :
        access.isPremium ? "premium" : "free",
    betaProgram: {
      active: access.betaProgram.active,
      canActivate: access.betaProgram.canActivate,
      enabled: access.betaProgram.enabled,
      endsAt: new Date(access.betaProgram.endsAtMillis).toISOString(),
      endsAtMillis: access.betaProgram.endsAtMillis,
      hasCapacity: access.betaProgram.hasCapacity,
      interpretationLimit: CLOSED_BETA_INTERPRETATION_LIMIT,
      programId: CLOSED_BETA_PROGRAM_ID,
    },
    isGuest: access.isAnonymous,
    isBeta: access.isBeta,
    isPremium: access.isPremium,
    limits: {
      closedBetaInterpretations: CLOSED_BETA_INTERPRETATION_LIMIT,
      freeInterpretations: FREE_INTERPRETATION_LIMIT,
      guestInterpretations: GUEST_INTERPRETATION_LIMIT,
      premiumMonthlyInterpretations: PREMIUM_MONTHLY_INTERPRETATION_LIMIT,
    },
    interpretations: {
      blockedReason,
      canInterpret: !blockedReason,
      limit: interpretationLimit,
      remaining: interpretationRemaining,
      retryAt: retryAtMillis ? new Date(retryAtMillis).toISOString() : null,
      retryAtMillis,
      totalUsed: interpretationCount,
      betaUsed: betaInterpretationUsed,
      premiumMonthlyUsed,
      periodKey: access.isBeta ? CLOSED_BETA_PROGRAM_ID :
        access.isPremium ? monthKey : null,
      resetsAt: access.isBeta ? null : access.isPremium ?
        new Date(getNextUtcMonthMillis(nowMs)).toISOString() :
        null,
      resetsAtMillis: access.isBeta ? null :
        access.isPremium ? getNextUtcMonthMillis(nowMs) : null,
    },
    monthlyAnalysis: {
      minimumDreams: MONTHLY_EMOTIONAL_ANALYSIS_MIN_DREAMS,
      canGenerate: access.isPremium &&
        (!nextMonthlyAnalysisAt || nextMonthlyAnalysisAt <= nowMs),
      nextAvailableAt: nextMonthlyAnalysisAt ?
        new Date(nextMonthlyAnalysisAt).toISOString() :
        null,
      nextAvailableAtMillis: nextMonthlyAnalysisAt,
    },
  };
}

async function activateClosedBetaForUser(
    uid,
    authToken,
    activationSource = "manual",
) {
  if (isAnonymousAuthToken(authToken)) {
    createAccountRequiredError(
        "Crea una cuenta para activar Premium durante la prueba.",
        "closed-beta-access",
    );
  }

  const entitlementRef = getPrivateEntitlementRef(uid);
  const programRef = getClosedBetaProgramRef();
  let activationResult = null;

  await admin.firestore().runTransaction(async (transaction) => {
    const [entitlementSnapshot, programSnapshot] = await Promise.all([
      transaction.get(entitlementRef),
      transaction.get(programRef),
    ]);
    const entitlementData = entitlementSnapshot.exists ?
      entitlementSnapshot.data() :
      {};
    const programData = programSnapshot.exists ?
      programSnapshot.data() :
      {};
    const isStorePremium = getActivePremiumState(entitlementData);
    const betaProgram = buildClosedBetaProgramState(
        programData,
        entitlementData,
        {isAnonymous: false, isStorePremium},
    );

    if (isStorePremium) {
      activationResult = {activated: false, alreadyPremium: true};
      return;
    }

    if (betaProgram.active) {
      activationResult = {activated: false, alreadyActive: true};
      return;
    }

    if (betaProgram.claimed) {
      throw new HttpsError(
          "failed-precondition",
          "Este acceso de prueba ya fue utilizado por la cuenta.",
          {reason: "closed-beta-already-claimed"},
      );
    }

    if (!betaProgram.enabled) {
      throw new HttpsError(
          "failed-precondition",
          "La activacion gratuita de la prueba cerrada ha terminado.",
          {reason: "closed-beta-ended"},
      );
    }

    if (!betaProgram.hasCapacity) {
      createResourceExhaustedError(
          "Ya se asignaron todos los accesos Premium de esta prueba.",
          {reason: "closed-beta-capacity-reached"},
      );
    }

    transaction.set(entitlementRef, {
      closedBeta: {
        active: true,
        activationSource,
        activatedAt: admin.firestore.FieldValue.serverTimestamp(),
        expiresAt: toTimestamp(betaProgram.endsAtMillis),
        interpretationLimit: CLOSED_BETA_INTERPRETATION_LIMIT,
        programId: CLOSED_BETA_PROGRAM_ID,
      },
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, {merge: true});

    const programUpdates = {
      activationCount: getCount(programData.activationCount) + 1,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (!programSnapshot.exists) {
      Object.assign(programUpdates, {
        accessEnabled: true,
        enabled: true,
        endsAt: toTimestamp(CLOSED_BETA_HARD_END_AT_MS),
        maxActivations: CLOSED_BETA_MAX_ACTIVATIONS,
        programId: CLOSED_BETA_PROGRAM_ID,
      });
    }
    transaction.set(programRef, programUpdates, {merge: true});
    activationResult = {
      activated: true,
      endsAtMillis: betaProgram.endsAtMillis,
    };
  });

  return activationResult;
}

function assertRegisteredAccount(access, feature) {
  if (!access?.isAnonymous) return;

  createAccountRequiredError(
      "Crea una cuenta para continuar con esta lectura.",
      feature,
  );
}

function assertPremiumAccess(access, feature) {
  assertRegisteredAccount(access, feature);

  if (access?.isPremium) return;

  createPremiumRequiredError(
      "Esta funcion requiere Lunentra Premium.",
      feature,
  );
}

function getRevenueCatAuthorizationHeader(apiKey) {
  return apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
}

async function fetchRevenueCatSubscriber(apiKey, appUserId) {
  if (!apiKey) {
    throw new HttpsError(
        "failed-precondition",
        "RevenueCat no esta configurado en el servidor.",
        {reason: "revenuecat-not-configured"},
    );
  }

  try {
    const response = await axios.get(
        `${REVENUECAT_API_URL}/subscribers/${encodeURIComponent(appUserId)}`,
        {
          headers: {
            "Authorization": getRevenueCatAuthorizationHeader(apiKey),
          },
          timeout: 15000,
        },
    );

    return response.data?.subscriber || null;
  } catch (error) {
    if (error?.response?.status === 404) return null;
    throw error;
  }
}

async function deleteRevenueCatCustomer(apiKey, appUserId) {
  if (!apiKey) {
    throw new HttpsError(
        "failed-precondition",
        "RevenueCat no esta configurado en el servidor.",
        {reason: "revenuecat-not-configured"},
    );
  }

  try {
    await axios.delete(
        `${REVENUECAT_API_URL}/subscribers/${encodeURIComponent(appUserId)}`,
        {
          headers: {
            "Authorization": getRevenueCatAuthorizationHeader(apiKey),
          },
          timeout: 15000,
        },
    );
  } catch (error) {
    if (error?.response?.status === 404) return;
    throw error;
  }
}

function getRevenueCatPremiumState(subscriber) {
  const entitlement =
    subscriber?.entitlements?.[REVENUECAT_ENTITLEMENT_ID] || null;
  const expiresDate = entitlement?.expires_date || "";
  const expiresAtMs = expiresDate ? Date.parse(expiresDate) : null;
  const hasValidExpiration =
    !expiresDate || (Number.isFinite(expiresAtMs) && expiresAtMs > Date.now());
  const isPremium = Boolean(entitlement && hasValidExpiration);

  return {
    isPremium,
    productIdentifier: entitlement?.product_identifier || "",
    premiumExpiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : null,
  };
}

async function writeRevenueCatPremiumState(uid, premiumState, source) {
  const payload = {
    entitlementId: REVENUECAT_ENTITLEMENT_ID,
    isPremium: premiumState.isPremium,
    productIdentifier: premiumState.productIdentifier || "",
    revenueCatAppUserId: uid,
    source,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  if (premiumState.premiumExpiresAtMs) {
    payload.premiumExpiresAt = toTimestamp(premiumState.premiumExpiresAtMs);
  } else {
    payload.premiumExpiresAt = admin.firestore.FieldValue.delete();
  }

  await getPrivateEntitlementRef(uid).set(payload, {merge: true});
}

async function refreshRevenueCatSubscriptionStatus(uid, apiKey, source) {
  const subscriber = await fetchRevenueCatSubscriber(apiKey, uid);
  const premiumState = getRevenueCatPremiumState(subscriber);

  await writeRevenueCatPremiumState(uid, premiumState, source);

  return {
    entitlementId: REVENUECAT_ENTITLEMENT_ID,
    isPremium: premiumState.isPremium,
    premiumExpiresAt: premiumState.premiumExpiresAtMs ?
      new Date(premiumState.premiumExpiresAtMs).toISOString() :
      null,
  };
}

function assertDreamSessionId(dreamSessionId) {
  if (!dreamSessionId) {
    throw new HttpsError(
        "invalid-argument",
        "Falta el identificador de la interpretacion.",
    );
  }
}

async function claimDreamInterpretationQuota(
    uid,
    dreamSessionId,
    access,
    installationId,
) {
  assertDreamSessionId(dreamSessionId);

  const usageRef = getAiUsageRef(uid);
  const nowMs = Date.now();
  const reservationExpiresAtMs =
    nowMs + DREAM_INTERPRETATION_RESERVATION_TTL_MS;
  const reservationId =
    `${dreamSessionId}_${nowMs}_${Math.random().toString(36).slice(2, 10)}`;
  const installationTrialRef = access?.isAnonymous ?
    getInstallationTrialRef(installationId) :
    null;

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    const installationSnapshot = installationTrialRef ?
      await transaction.get(installationTrialRef) :
      null;
    const usage = snapshot.exists ? snapshot.data() : {};
    const installationTrial = installationSnapshot?.exists ?
      installationSnapshot.data() :
      {};
    const activeReservation = usage.activeInterpretationReservation || null;
    const reservationExpiresAt = getTimestampMillis(
        activeReservation?.expiresAt,
    );

    if (reservationExpiresAt && reservationExpiresAt > nowMs) {
      createResourceExhaustedError(
          "Ya hay una interpretacion en curso. " +
            "Espera un momento antes de intentar otra vez.",
          {
            reason: "interpretation-in-progress",
            retryAt: new Date(reservationExpiresAt).toISOString(),
            retryAtMillis: reservationExpiresAt,
          },
      );
    }

    const installationReservationExpiresAt = getTimestampMillis(
        installationTrial.activeGuestDemoReservation?.expiresAt,
    );

    if (installationTrial.guestDemoUsed) {
      createResourceExhaustedError(
          "Ya se uso la interpretacion demo en esta instalacion.",
          {
            reason: "guest-demo-used",
            accountRequired: true,
            limit: GUEST_INTERPRETATION_LIMIT,
          },
      );
    }

    if (
      installationReservationExpiresAt &&
      installationReservationExpiresAt > nowMs
    ) {
      createResourceExhaustedError(
          "Ya hay una interpretacion demo en curso.",
          {
            reason: "interpretation-in-progress",
            retryAt: new Date(installationReservationExpiresAt).toISOString(),
            retryAtMillis: installationReservationExpiresAt,
          },
      );
    }

    const interpretationCount = getCount(usage.interpretationCount);
    const premiumMonthKey = getUtcMonthKey(nowMs);
    const premiumMonthlyUsed = usage.premiumMonthKey === premiumMonthKey ?
      getCount(usage.premiumMonthInterpretationCount) :
      0;
    const betaInterpretationUsed =
      usage.closedBetaProgramId === CLOSED_BETA_PROGRAM_ID ?
        getCount(usage.closedBetaInterpretationCount) :
        0;

    if (
      access?.isAnonymous &&
      interpretationCount >= GUEST_INTERPRETATION_LIMIT
    ) {
      createResourceExhaustedError(
          "Ya usaste tu interpretacion demo como invitado.",
          {
            reason: "guest-demo-used",
            accountRequired: true,
            limit: GUEST_INTERPRETATION_LIMIT,
          },
      );
    }

    if (
      !access?.isAnonymous &&
      !access?.isPremium &&
      interpretationCount >= FREE_INTERPRETATION_LIMIT
    ) {
      createResourceExhaustedError(
          "Ya usaste tus interpretaciones gratuitas.",
          {
            reason: "free-interpretation-limit",
            premiumRequired: true,
            limit: FREE_INTERPRETATION_LIMIT,
          },
      );
    }

    if (
      access?.isBeta &&
      betaInterpretationUsed >= CLOSED_BETA_INTERPRETATION_LIMIT
    ) {
      createResourceExhaustedError(
          "Ya usaste las lecturas incluidas en la prueba cerrada.",
          {
            reason: "closed-beta-interpretation-limit",
            limit: CLOSED_BETA_INTERPRETATION_LIMIT,
          },
      );
    }

    if (
      access?.isPremium &&
      !access?.isBeta &&
      premiumMonthlyUsed >= PREMIUM_MONTHLY_INTERPRETATION_LIMIT
    ) {
      const retryAtMillis = getNextUtcMonthMillis(nowMs);
      createResourceExhaustedError(
          "Ya usaste las lecturas Premium incluidas este mes.",
          {
            reason: "premium-monthly-limit",
            limit: PREMIUM_MONTHLY_INTERPRETATION_LIMIT,
            retryAt: new Date(retryAtMillis).toISOString(),
            retryAtMillis,
          },
      );
    }

    transaction.set(
        usageRef,
        {
          activeInterpretationReservation: {
            id: reservationId,
            dreamSessionId,
            createdAt: toTimestamp(nowMs),
            expiresAt: toTimestamp(reservationExpiresAtMs),
          },
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );

    if (installationTrialRef) {
      transaction.set(
          installationTrialRef,
          {
            activeGuestDemoReservation: {
              id: reservationId,
              createdAt: toTimestamp(nowMs),
              expiresAt: toTimestamp(reservationExpiresAtMs),
            },
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          {merge: true},
      );
    }
  });

  return reservationId;
}

async function completeDreamInterpretationQuota(
    uid,
    dreamSessionId,
    reservationId,
    access,
    installationId,
) {
  const usageRef = getAiUsageRef(uid);
  const sessionRef = getDreamSessionRef(uid, dreamSessionId);
  const nowMs = Date.now();
  const installationTrialRef = access?.isAnonymous ?
    getInstallationTrialRef(installationId) :
    null;

  await admin.firestore().runTransaction(async (transaction) => {
    const usageSnapshot = await transaction.get(usageRef);
    const installationSnapshot = installationTrialRef ?
      await transaction.get(installationTrialRef) :
      null;
    const usage = usageSnapshot.exists ? usageSnapshot.data() : {};
    const activeReservation = usage.activeInterpretationReservation || null;

    if (
      activeReservation?.id !== reservationId ||
      activeReservation?.dreamSessionId !== dreamSessionId
    ) {
      throw new HttpsError(
          "aborted",
          "La reserva de interpretacion ya no esta activa.",
      );
    }

    if (
      installationTrialRef &&
      installationSnapshot?.data()?.activeGuestDemoReservation?.id !==
        reservationId
    ) {
      throw new HttpsError(
          "aborted",
          "La reserva de demo ya no esta activa.",
      );
    }

    const premiumMonthKey = getUtcMonthKey(nowMs);
    const premiumMonthlyUsed = usage.premiumMonthKey === premiumMonthKey ?
      getCount(usage.premiumMonthInterpretationCount) :
      0;
    const betaInterpretationUsed =
      usage.closedBetaProgramId === CLOSED_BETA_PROGRAM_ID ?
        getCount(usage.closedBetaInterpretationCount) :
        0;
    const quotaUpdates = access?.isBeta ? {
      closedBetaInterpretationCount: betaInterpretationUsed + 1,
      closedBetaProgramId: CLOSED_BETA_PROGRAM_ID,
      nextInterpretationAvailableAt:
        admin.firestore.FieldValue.delete(),
    } : access?.isPremium ? {
      nextInterpretationAvailableAt:
        admin.firestore.FieldValue.delete(),
      premiumMonthKey,
      premiumMonthInterpretationCount: premiumMonthlyUsed + 1,
    } : {
      nextInterpretationAvailableAt:
        admin.firestore.FieldValue.delete(),
    };

    transaction.set(
        sessionRef,
        {
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          followUpUsed: false,
          summaryGenerated: false,
          emotionsExtracted: false,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );

    transaction.set(
        usageRef,
        {
          activeInterpretationReservation:
            admin.firestore.FieldValue.delete(),
          lastInterpretationAt: toTimestamp(nowMs),
          lastInterpretationPlan: access?.isBeta ?
            "closed-beta" : access?.isPremium ? "premium" :
            access?.isAnonymous ? "guest" : "free",
          ...quotaUpdates,
          interpretationCount: admin.firestore.FieldValue.increment(1),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );

    if (installationTrialRef) {
      transaction.set(
          installationTrialRef,
          {
            activeGuestDemoReservation:
              admin.firestore.FieldValue.delete(),
            guestDemoUsed: true,
            guestDemoUsedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          {merge: true},
      );
    }
  });
}

async function releaseDreamInterpretationQuota(
    uid,
    dreamSessionId,
    reservationId,
    access,
    installationId,
) {
  const usageRef = getAiUsageRef(uid);
  const installationTrialRef = access?.isAnonymous ?
    getInstallationTrialRef(installationId) :
    null;

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    const installationSnapshot = installationTrialRef ?
      await transaction.get(installationTrialRef) :
      null;
    if (!snapshot.exists) return;

    const activeReservation =
      snapshot.data().activeInterpretationReservation || null;

    if (
      activeReservation?.id !== reservationId ||
      activeReservation?.dreamSessionId !== dreamSessionId
    ) {
      return;
    }

    transaction.set(
        usageRef,
        {
          activeInterpretationReservation:
            admin.firestore.FieldValue.delete(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );

    if (
      installationTrialRef &&
      installationSnapshot?.data()?.activeGuestDemoReservation?.id ===
        reservationId
    ) {
      transaction.set(
          installationTrialRef,
          {
            activeGuestDemoReservation:
              admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          {merge: true},
      );
    }
  });
}

function assertMonthlyEmotionalAnalysisDreamCount(dreamCount) {
  if (dreamCount >= MONTHLY_EMOTIONAL_ANALYSIS_MIN_DREAMS) return;

  throw new HttpsError(
      "failed-precondition",
      "Necesitas mas suenos guardados para generar la lectura profunda.",
      {
        reason: "monthly-analysis-min-dreams",
        requiredDreams: MONTHLY_EMOTIONAL_ANALYSIS_MIN_DREAMS,
        currentDreams: dreamCount,
      },
  );
}

async function claimMonthlyEmotionalAnalysisQuota(uid) {
  const usageRef = getAiUsageRef(uid);
  const nowMs = Date.now();
  const reservationExpiresAtMs =
    nowMs + MONTHLY_EMOTIONAL_ANALYSIS_RESERVATION_TTL_MS;
  const reservationId =
    `monthly_${nowMs}_${Math.random().toString(36).slice(2, 10)}`;

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    const usage = snapshot.exists ? snapshot.data() : {};
    const activeReservation = usage.activeMonthlyAnalysisReservation || null;
    const reservationExpiresAt = getTimestampMillis(
        activeReservation?.expiresAt,
    );

    if (reservationExpiresAt && reservationExpiresAt > nowMs) {
      createResourceExhaustedError(
          "Ya hay una lectura profunda en curso.",
          {
            reason: "monthly-analysis-in-progress",
            retryAt: new Date(reservationExpiresAt).toISOString(),
            retryAtMillis: reservationExpiresAt,
          },
      );
    }

    const nextAvailableAt = getMonthlyAnalysisResetMillis(usage, nowMs);

    if (nextAvailableAt && nextAvailableAt > nowMs) {
      createResourceExhaustedError(
          "Ya generaste tu lectura profunda disponible.",
          {
            reason: "monthly-analysis-cooldown",
            retryAt: new Date(nextAvailableAt).toISOString(),
            retryAtMillis: nextAvailableAt,
          },
      );
    }

    transaction.set(
        usageRef,
        {
          activeMonthlyAnalysisReservation: {
            id: reservationId,
            createdAt: toTimestamp(nowMs),
            expiresAt: toTimestamp(reservationExpiresAtMs),
          },
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );
  });

  return reservationId;
}

async function completeMonthlyEmotionalAnalysisQuota(
    uid,
    reservationId,
    dreamCount,
) {
  const usageRef = getAiUsageRef(uid);
  const nowMs = Date.now();
  const nextAvailableAtMs = nowMs + DEEP_PATTERN_ANALYSIS_COOLDOWN_MS;

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    const usage = snapshot.exists ? snapshot.data() : {};
    const activeReservation = usage.activeMonthlyAnalysisReservation || null;

    if (activeReservation?.id !== reservationId) {
      throw new HttpsError(
          "aborted",
          "La reserva de la lectura profunda ya no esta activa.",
      );
    }

    transaction.set(
        usageRef,
        {
          activeMonthlyAnalysisReservation:
            admin.firestore.FieldValue.delete(),
          lastMonthlyAnalysisAt: toTimestamp(nowMs),
          nextMonthlyAnalysisAvailableAt: toTimestamp(nextAvailableAtMs),
          lastMonthlyAnalysisDreamCount: dreamCount,
          monthlyAnalysisCount: admin.firestore.FieldValue.increment(1),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );
  });

  return nextAvailableAtMs;
}

async function releaseMonthlyEmotionalAnalysisQuota(uid, reservationId) {
  const usageRef = getAiUsageRef(uid);

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    if (!snapshot.exists) return;

    const activeReservation =
      snapshot.data().activeMonthlyAnalysisReservation || null;

    if (activeReservation?.id !== reservationId) return;

    transaction.set(
        usageRef,
        {
          activeMonthlyAnalysisReservation:
            admin.firestore.FieldValue.delete(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );
  });
}

async function claimDreamFollowUp(uid, dreamSessionId) {
  assertDreamSessionId(dreamSessionId);

  const sessionRef = getDreamSessionRef(uid, dreamSessionId);

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(sessionRef);

    if (!snapshot.exists) {
      throw new HttpsError(
          "failed-precondition",
          "Primero debes iniciar una interpretacion.",
      );
    }

    const sessionData = snapshot.data();
    if (sessionData && sessionData.followUpUsed) {
      throw new HttpsError(
          "resource-exhausted",
          "Esta interpretacion ya uso su ampliacion.",
      );
    }

    transaction.set(
        sessionRef,
        {
          followUpUsed: true,
          followUpUsedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );
  });
}

async function releaseDreamFollowUp(uid, dreamSessionId) {
  await getDreamSessionRef(uid, dreamSessionId).set(
      {
        followUpUsed: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      {merge: true},
  );
}

async function claimDreamSessionAction(
    uid,
    dreamSessionId,
    actionField,
    exhaustedMessage,
) {
  assertDreamSessionId(dreamSessionId);

  const sessionRef = getDreamSessionRef(uid, dreamSessionId);

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(sessionRef);

    if (!snapshot.exists) {
      throw new HttpsError(
          "failed-precondition",
          "Primero debes iniciar una interpretacion.",
      );
    }

    const sessionData = snapshot.data();
    if (sessionData && sessionData[actionField]) {
      createResourceExhaustedError(exhaustedMessage, {
        reason: `${actionField}-already-used`,
      });
    }

    transaction.set(
        sessionRef,
        {
          [actionField]: true,
          [`${actionField}At`]:
            admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        {merge: true},
    );
  });
}

async function releaseDreamSessionAction(uid, dreamSessionId, actionField) {
  await getDreamSessionRef(uid, dreamSessionId).set(
      {
        [actionField]: false,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      {merge: true},
  );
}

function getUtcDateKey(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * DAY_IN_MS)
      .toISOString()
      .slice(0, 10);
}

function assertChineseBirthDate(dateKey) {
  try {
    const {year} = parseDateParts(dateKey);
    const todayKey = getUtcDateKey();
    if (year < 1900 || dateKey > todayKey) throw new Error("out-of-range");
  } catch (error) {
    throw new HttpsError(
        "invalid-argument",
        "Indica una fecha de nacimiento válida entre 1900 y hoy.",
        {reason: "invalid-birth-date"},
    );
  }
}

function assertChineseDailyDate(dateKey) {
  try {
    parseDateParts(dateKey);
    const allowedDates = new Set([
      getUtcDateKey(-1),
      getUtcDateKey(),
      getUtcDateKey(1),
    ]);
    if (!allowedDates.has(dateKey)) throw new Error("out-of-range");
  } catch (error) {
    throw new HttpsError(
        "invalid-argument",
        "La lectura diaria solo está disponible para la fecha local actual.",
        {reason: "invalid-daily-date"},
    );
  }
}

function readChineseYearBoundary(data) {
  const yearBoundary = readString(data, "yearBoundary", {maxLength: 30}) ||
    "lunar_new_year";
  if (!["lunar_new_year", "li_chun"].includes(yearBoundary)) {
    throw new HttpsError(
        "invalid-argument",
        "La convención del año chino no es válida.",
    );
  }
  return yearBoundary;
}

function readChineseBirthTime(data) {
  const birthTime = readString(data, "birthTime", {maxLength: 5});
  if (birthTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(birthTime)) {
    throw new HttpsError(
        "invalid-argument",
        "La hora de nacimiento debe usar el formato HH:MM.",
        {reason: "invalid-birth-time"},
    );
  }
  return birthTime;
}

function readChineseAnimalId(data) {
  const animalId = readString(data, "animalId", {
    required: true,
    maxLength: 20,
  });
  const isKnown = CHINESE_ZODIAC_ANIMALS.some(
      (animal) => animal.id === animalId,
  );
  if (!isKnown) {
    throw new HttpsError(
        "invalid-argument",
        "El signo chino no es válido.",
    );
  }
  return animalId;
}

function getPublicChineseChart(chart) {
  const publicChart = {...chart};
  delete publicChart.profileHash;
  return publicChart;
}

async function claimChineseNatalGeneration(uid) {
  const usageRef = getAiUsageRef(uid);
  const dayKey = getUtcDateKey();

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    const usage = snapshot.exists ? snapshot.data() : {};
    const count = usage.chineseNatalDayKey === dayKey ?
      getCount(usage.chineseNatalGenerationCount) : 0;

    if (count >= 3) {
      createResourceExhaustedError(
          "Has actualizado tu carta varias veces hoy. Inténtalo mañana.",
          {reason: "chinese-natal-daily-limit"},
      );
    }

    transaction.set(usageRef, {
      chineseNatalDayKey: dayKey,
      chineseNatalGenerationCount: count + 1,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, {merge: true});
  });
}

async function getOrGenerateChineseNatalReading({
  apiKey,
  chart,
  uid,
}) {
  const cacheRef = getChineseNatalReadingRef(uid);
  const cacheSnapshot = await cacheRef.get();
  const cache = cacheSnapshot.exists ? cacheSnapshot.data() : {};

  if (
    cache.profileHash === chart.profileHash &&
    cache.contentVersion === CHINESE_CONTENT_VERSION &&
    cache.reading &&
    (
      cache.source === "generated" ||
      Date.now() - getCount(cache.generatedAtMillis) <
        CHINESE_FALLBACK_RETRY_MS
    )
  ) {
    return {
      reading: cache.reading,
      source: cache.source || "generated",
      generatedAtMillis: getCount(cache.generatedAtMillis),
      cached: true,
    };
  }

  await claimChineseNatalGeneration(uid);
  const fallbackReading = buildNatalFallback(chart);
  let reading = fallbackReading;
  let source = "curated_fallback";

  try {
    reading = await obtenerLecturaNatalChina(
        apiKey,
        getPublicChineseChart(chart),
        fallbackReading,
        createOpenAiUsageRecorder(uid, "chineseNatalReading"),
    );
    source = "generated";
  } catch (error) {
    console.error("Error generando la carta china; se usa respaldo:", error);
  }

  const generatedAtMillis = Date.now();
  await cacheRef.set({
    calculationVersion: CHINESE_CALCULATION_VERSION,
    contentVersion: CHINESE_CONTENT_VERSION,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    generatedAtMillis,
    profileHash: chart.profileHash,
    reading,
    source,
    uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return {reading, source, generatedAtMillis, cached: false};
}

async function getOrGenerateChineseDailyReading({
  animalId,
  apiKey,
  dateKey,
  usageUid,
}) {
  const cacheRef = getChineseDailyReadingRef(dateKey);
  const cacheSnapshot = await cacheRef.get();
  const cached = cacheSnapshot.get(`readings.${animalId}`);

  if (
    cached?.contentVersion === CHINESE_CONTENT_VERSION &&
    cached?.calculationVersion === CHINESE_CALCULATION_VERSION &&
    (
      cached?.source === "generated" ||
      Date.now() - getCount(cached?.generatedAtMillis) <
        CHINESE_FALLBACK_RETRY_MS
    )
  ) {
    return {...cached, cached: true};
  }

  const context = calculateDailyContext(dateKey, animalId);
  const fallbackReading = buildDailyFallback(context);
  let reading = fallbackReading;
  let source = "curated_fallback";

  try {
    reading = await obtenerLecturaDiariaChina(
        apiKey,
        context,
        fallbackReading,
        createOpenAiUsageRecorder(usageUid, "chineseDailyReading"),
    );
    source = "generated";
  } catch (error) {
    console.error(
        `Error generando lectura china ${dateKey}/${animalId}; respaldo:`,
        error,
    );
  }

  const payload = {
    calculationVersion: CHINESE_CALCULATION_VERSION,
    contentVersion: CHINESE_CONTENT_VERSION,
    context,
    generatedAtMillis: Date.now(),
    reading,
    source,
  };
  await cacheRef.set({
    calculationVersion: CHINESE_CALCULATION_VERSION,
    contentVersion: CHINESE_CONTENT_VERSION,
    date: dateKey,
    readings: {[animalId]: payload},
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, {merge: true});

  return {...payload, cached: false};
}

function getNumerologyChartHash(chart) {
  return crypto.createHash("sha256")
      .update(JSON.stringify(chart))
      .digest("hex");
}

async function claimNumerologyGeneration(uid) {
  const usageRef = getAiUsageRef(uid);
  const dayKey = getUtcDateKey();

  await admin.firestore().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(usageRef);
    const usage = snapshot.exists ? snapshot.data() : {};
    const count = usage.numerologyDayKey === dayKey ?
      getCount(usage.numerologyGenerationCount) : 0;

    if (count >= 3) {
      createResourceExhaustedError(
          "Has actualizado tu lectura varias veces hoy. Inténtalo mañana.",
          {reason: "numerology-daily-limit"},
      );
    }

    transaction.set(usageRef, {
      numerologyDayKey: dayKey,
      numerologyGenerationCount: count + 1,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, {merge: true});
  });
}

async function getOrGenerateNumerologyReading({apiKey, chart, uid}) {
  const cacheRef = getNumerologyReadingRef(uid);
  const cacheSnapshot = await cacheRef.get();
  const cache = cacheSnapshot.exists ? cacheSnapshot.data() : {};
  const chartHash = getNumerologyChartHash(chart);

  if (
    cache.chartHash === chartHash &&
    cache.contentVersion === NUMEROLOGY_CONTENT_VERSION &&
    cache.reading &&
    (
      cache.source === "generated" ||
      Date.now() - getCount(cache.generatedAtMillis) <
        NUMEROLOGY_FALLBACK_RETRY_MS
    )
  ) {
    return {
      reading: cache.reading,
      source: cache.source || "generated",
      generatedAtMillis: getCount(cache.generatedAtMillis),
      cached: true,
    };
  }

  await claimNumerologyGeneration(uid);
  const fallbackReading = buildNumerologyFallback(chart);
  let reading = fallbackReading;
  let source = "curated_fallback";

  try {
    reading = await obtenerLecturaNumerologica(
        apiKey,
        chart,
        fallbackReading,
        createOpenAiUsageRecorder(uid, "numerologyReading"),
    );
    source = "generated";
  } catch (error) {
    console.error(
        "Error generando la lectura numerológica; se usa respaldo:",
        error,
    );
  }

  const generatedAtMillis = Date.now();
  await cacheRef.set({
    calculationVersion: NUMEROLOGY_CALCULATION_VERSION,
    chartHash,
    contentVersion: NUMEROLOGY_CONTENT_VERSION,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    generatedAtMillis,
    reading,
    source,
    uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return {reading, source, generatedAtMillis, cached: false};
}

async function removeExpiredChineseDailyReadings() {
  const cutoffKey = getUtcDateKey(-CHINESE_DAILY_CACHE_RETENTION_DAYS);
  const snapshot = await admin.firestore()
      .collection("privateChineseDailyReadings")
      .where("date", "<", cutoffKey)
      .limit(400)
      .get();
  if (snapshot.empty) return 0;

  const batch = admin.firestore().batch();
  snapshot.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();
  return snapshot.size;
}

function aiFunction(handler) {
  return onCall(
      {
        enforceAppCheck: ENFORCE_APP_CHECK,
        region: REGION,
        secrets: [openaiApiKey],
        timeoutSeconds: 120,
      },
      async (request) => {
        requireAuth(request);
        await touchUserActivity(
            request.auth.uid,
            request.auth.token,
        ).catch((error) => {
          console.error("Error registrando actividad de usuario:", error);
        });

        try {
          return await handler(
              request.data || {},
              openaiApiKey.value(),
              request.auth.uid,
              request.auth.token,
          );
        } catch (error) {
          if (error instanceof HttpsError) {
            throw error;
          }

          console.error("Error en función de IA:", error);
          throw new HttpsError(
              "internal",
              "No se pudo procesar la solicitud en este momento.",
          );
        }
      },
  );
}

exports.getAccessStatus = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 30,
    },
    async (request) => {
      requireAuth(request);
      const installationId = readString(
          request.data || {},
          "installationId",
          {maxLength: 160},
      );
      return buildUserAccessStatus(
          request.auth.uid,
          request.auth.token,
          installationId,
      );
    },
);

exports.activateClosedBetaAccess = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 30,
    },
    async (request) => {
      requireAuth(request);
      const installationId = readString(
          request.data || {},
          "installationId",
          {maxLength: 160},
      );

      try {
        const result = await activateClosedBetaForUser(
            request.auth.uid,
            request.auth.token,
        );
        await touchUserActivity(
            request.auth.uid,
            request.auth.token,
        ).catch((error) => {
          console.error("Error registrando actividad de beta:", error);
        });

        return {
          ...result,
          accessStatus: await buildUserAccessStatus(
              request.auth.uid,
              request.auth.token,
              installationId,
          ),
        };
      } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Error activando el acceso de prueba:", error);
        throw new HttpsError(
            "internal",
            "No se pudo activar Premium durante la prueba.",
        );
      }
    },
);

exports.trackProductEvent = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 15,
    },
    async (request) => {
      requireAuth(request);
      const name = readString(request.data || {}, "name", {
        required: true,
        maxLength: 80,
      });

      if (!PRODUCT_EVENT_NAMES.has(name)) {
        throw new HttpsError(
            "invalid-argument",
            "El evento de producto no esta permitido.",
        );
      }

      const now = new Date();
      const hourKey = now.toISOString().slice(0, 13);
      const rateRef = admin.firestore()
          .collection("privateProductEventRate")
          .doc(request.auth.uid);
      const eventRef = admin.firestore()
          .collection("privateProductEvents")
          .doc();

      await admin.firestore().runTransaction(async (transaction) => {
        const rateSnapshot = await transaction.get(rateRef);
        const rate = rateSnapshot.exists ? rateSnapshot.data() : {};
        const eventCount = rate.hourKey === hourKey ?
          getCount(rate.eventCount) :
          0;

        if (eventCount >= PRODUCT_EVENT_HOURLY_LIMIT) {
          createResourceExhaustedError(
              "Se alcanzo el limite de eventos de producto.",
              {reason: "product-event-rate-limit"},
          );
        }

        transaction.set(rateRef, {
          eventCount: eventCount + 1,
          hourKey,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, {merge: true});
        transaction.set(eventRef, {
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          isAnonymous: isAnonymousAuthToken(request.auth.token),
          name,
          properties: readEventProperties(request.data || {}),
          uid: request.auth.uid,
        });
      });

      return {tracked: true};
    },
);

exports.reportAiContent = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 15,
    },
    async (request) => {
      requireAuth(request);
      const data = request.data || {};
      const content = readString(data, "content", {
        required: true,
        maxLength: 12000,
      });
      const feature = readString(data, "feature", {
        required: true,
        maxLength: 60,
      });
      const reason = readString(data, "reason", {
        required: true,
        maxLength: 60,
      });

      if (!AI_CONTENT_REPORT_FEATURES.has(feature) ||
          !AI_CONTENT_REPORT_REASONS.has(reason)) {
        throw new HttpsError(
            "invalid-argument",
            "El reporte no tiene un formato válido.",
        );
      }

      const now = new Date();
      const dayKey = now.toISOString().slice(0, 10);
      const rateRef = admin.firestore()
          .collection("privateAiContentReportRate")
          .doc(request.auth.uid);
      const reportRef = admin.firestore()
          .collection("privateAiContentReports")
          .doc();

      await admin.firestore().runTransaction(async (transaction) => {
        const rateSnapshot = await transaction.get(rateRef);
        const rate = rateSnapshot.exists ? rateSnapshot.data() : {};
        const reportCount = rate.dayKey === dayKey ?
          getCount(rate.reportCount) :
          0;

        if (reportCount >= AI_CONTENT_REPORT_DAILY_LIMIT) {
          createResourceExhaustedError(
              "Se alcanzó el límite diario de reportes.",
              {reason: "ai-content-report-rate-limit"},
          );
        }

        transaction.set(rateRef, {
          dayKey,
          reportCount: reportCount + 1,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, {merge: true});
        transaction.set(reportRef, {
          content,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          feature,
          isAnonymous: isAnonymousAuthToken(request.auth.token),
          reason,
          status: "new",
          uid: request.auth.uid,
        });
      });

      return {reportId: reportRef.id, reported: true};
    },
);

exports.migrateAnonymousServerState = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 120,
    },
    async (request) => {
      requireAuth(request);
      if (isAnonymousAuthToken(request.auth.token)) {
        createAccountRequiredError(
            "Primero inicia sesion con tu cuenta.",
            "anonymous-migration",
        );
      }

      const anonymousIdToken = readString(
          request.data || {},
          "anonymousIdToken",
          {required: true, maxLength: 5000},
      );
      const decodedToken = await admin.auth().verifyIdToken(anonymousIdToken);
      const sourceUid = decodedToken.uid;
      const targetUid = request.auth.uid;

      if (sourceUid === targetUid || !isAnonymousAuthToken(decodedToken)) {
        throw new HttpsError(
            "invalid-argument",
            "La sesion de origen no es una cuenta invitada valida.",
        );
      }

      const sourceUser = await admin.auth().getUser(sourceUid);
      if (!isAnonymousUserRecord(sourceUser)) {
        throw new HttpsError(
            "failed-precondition",
            "La cuenta de origen ya no es invitada.",
        );
      }

      const migrationRef = admin.firestore()
          .collection("privateAnonymousMigrations")
          .doc(sourceUid);
      let migrationComplete = false;

      await admin.firestore().runTransaction(async (transaction) => {
        const migrationSnapshot = await transaction.get(migrationRef);
        if (migrationSnapshot.exists) {
          const migration = migrationSnapshot.data();
          if (migration.targetUid !== targetUid) {
            throw new HttpsError(
                "permission-denied",
                "Esta sesion invitada ya se vinculo a otra cuenta.",
            );
          }
          migrationComplete = migration.status === "complete";
          return;
        }

        transaction.set(migrationRef, {
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          sourceUid,
          status: "in_progress",
          targetUid,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      });

      if (migrationComplete) {
        return {alreadyMigrated: true, migrated: true};
      }

      const sourceSessionsRef = admin.firestore()
          .collection("users")
          .doc(sourceUid)
          .collection("dreamSessions");
      const targetSessionsRef = admin.firestore()
          .collection("users")
          .doc(targetUid)
          .collection("dreamSessions");
      const sourceSessions = await sourceSessionsRef.get();
      const sessionBatch = admin.firestore().batch();
      sourceSessions.docs.forEach((sessionDoc) => {
        sessionBatch.set(
            targetSessionsRef.doc(sessionDoc.id),
            sessionDoc.data(),
            {merge: true},
        );
      });
      if (!sourceSessions.empty) await sessionBatch.commit();

      const sourceUsageRef = getAiUsageRef(sourceUid);
      const targetUsageRef = getAiUsageRef(targetUid);
      await admin.firestore().runTransaction(async (transaction) => {
        const [sourceUsageSnapshot, targetUsageSnapshot] = await Promise.all([
          transaction.get(sourceUsageRef),
          transaction.get(targetUsageRef),
        ]);
        const sourceUsage = sourceUsageSnapshot.exists ?
          sourceUsageSnapshot.data() :
          {};
        const targetUsage = targetUsageSnapshot.exists ?
          targetUsageSnapshot.data() :
          {};
        const sourceNextAt = getTimestampMillis(
            sourceUsage.nextInterpretationAvailableAt,
        );
        const targetNextAt = getTimestampMillis(
            targetUsage.nextInterpretationAvailableAt,
        );
        const mergedNextAt = Math.max(sourceNextAt || 0, targetNextAt || 0);
        const mergedOpenAiUsage = mergeOpenAiUsageStats(
            sourceUsage.openAi,
            targetUsage.openAi,
        );
        const usageUpdate = {
          interpretationCount:
            getCount(sourceUsage.interpretationCount) +
            getCount(targetUsage.interpretationCount),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        if (mergedOpenAiUsage) {
          usageUpdate.openAi = mergedOpenAiUsage;
        }

        if (mergedNextAt) {
          usageUpdate.nextInterpretationAvailableAt = toTimestamp(mergedNextAt);
        }

        transaction.set(targetUsageRef, usageUpdate, {merge: true});
        transaction.set(migrationRef, {
          completedAt: admin.firestore.FieldValue.serverTimestamp(),
          status: "complete",
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, {merge: true});
      });

      await deleteAnonymousAccount(sourceUid);
      return {
        migrated: true,
        migratedDreamSessions: sourceSessions.size,
      };
    },
);

exports.deleteAnonymousUserData = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 120,
    },
    async (request) => {
      requireAuth(request);

      const userRecord = await admin.auth().getUser(request.auth.uid);
      const isAnonymous = isAnonymousAuthToken(request.auth.token) ||
        isAnonymousUserRecord(userRecord);

      if (!isAnonymous) {
        throw new HttpsError(
            "permission-denied",
            "Solo las cuentas invitadas pueden usar esta limpieza.",
        );
      }

      try {
        await deleteAnonymousAccount(request.auth.uid);
        return {deleted: true};
      } catch (error) {
        console.error("Error borrando cuenta invitada:", error);
        throw new HttpsError(
            "internal",
            "No se pudieron borrar los datos de la cuenta invitada.",
        );
      }
    },
);

exports.deleteUserAccountData = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      secrets: [revenueCatRestApiKey],
      timeoutSeconds: 120,
    },
    async (request) => {
      requireAuth(request);

      const userRecord = await admin.auth().getUser(request.auth.uid);
      const isAnonymous = isAnonymousAuthToken(request.auth.token) ||
        isAnonymousUserRecord(userRecord);

      if (!isAnonymous) {
        requireRecentAuthentication(request);
      }

      try {
        await deleteUserAccount(
            request.auth.uid,
            isAnonymous ? "" : revenueCatRestApiKey.value(),
        );
        return {deleted: true};
      } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Error borrando cuenta de usuario:", error);
        throw new HttpsError(
            "internal",
            "No se pudo eliminar la cuenta completa.",
        );
      }
    },
);

exports.syncRevenueCatSubscription = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      secrets: [revenueCatRestApiKey],
      timeoutSeconds: 30,
    },
    async (request) => {
      requireAuth(request);

      if (isAnonymousAuthToken(request.auth.token)) {
        createAccountRequiredError(
            "Crea una cuenta para activar Premium.",
            "subscription-sync",
        );
      }

      try {
        return await refreshRevenueCatSubscriptionStatus(
            request.auth.uid,
            revenueCatRestApiKey.value(),
            "client-sync",
        );
      } catch (error) {
        if (error instanceof HttpsError) throw error;

        console.error("Error sincronizando RevenueCat:", error);
        throw new HttpsError(
            "internal",
            "No se pudo sincronizar el estado Premium.",
        );
      }
    },
);

exports.revenueCatWebhook = onRequest(
    {
      region: REGION,
      secrets: [revenueCatRestApiKey, revenueCatWebhookAuth],
      timeoutSeconds: 30,
    },
    async (request, response) => {
      if (request.method !== "POST") {
        response.status(405).send("Method not allowed");
        return;
      }

      const expectedAuth = revenueCatWebhookAuth.value();
      const receivedAuth = request.get("authorization") || "";
      const authMatches =
        expectedAuth &&
        (receivedAuth === expectedAuth ||
          receivedAuth === `Bearer ${expectedAuth}`);

      if (!authMatches) {
        response.status(401).send("Unauthorized");
        return;
      }

      const event = request.body?.event || request.body || {};
      const appUserId = event.app_user_id || event.original_app_user_id || "";

      if (!appUserId) {
        response.status(400).send("Missing app_user_id");
        return;
      }

      try {
        const result = await refreshRevenueCatSubscriptionStatus(
            appUserId,
            revenueCatRestApiKey.value(),
            "webhook",
        );

        response.status(200).json({ok: true, appUserId, result});
      } catch (error) {
        console.error("Error procesando webhook de RevenueCat:", error);
        response.status(500).send("Could not process webhook");
      }
    },
);

exports.interpretDream = aiFunction(async (data, apiKey, uid, authToken) => {
  const descripcion = readString(data, "descripcion", {
    required: true,
    maxLength: 6000,
  });
  const contextoPerfil = readString(data, "contextoPerfil", {
    maxLength: 8000,
  });
  const contextoReciente = readString(data, "contextoReciente", {
    maxLength: 2500,
  });
  const dreamSessionId = readString(data, "dreamSessionId", {
    required: true,
    maxLength: 120,
  });
  const installationId = readString(data, "installationId", {
    maxLength: 160,
  });
  const access = await getUserAccess(uid, authToken);

  const reservationId = await claimDreamInterpretationQuota(
      uid,
      dreamSessionId,
      access,
      installationId,
  );

  try {
    const text = await obtenerInterpretacionSueno(
        apiKey,
        descripcion,
        contextoPerfil,
        contextoReciente,
        createOpenAiUsageRecorder(uid, "interpretDream"),
    );

    await completeDreamInterpretationQuota(
        uid,
        dreamSessionId,
        reservationId,
        access,
        installationId,
    );

    return {text};
  } catch (error) {
    try {
      await releaseDreamInterpretationQuota(
          uid,
          dreamSessionId,
          reservationId,
          access,
          installationId,
      );
    } catch (releaseError) {
      console.error(
          "Error liberando reserva de interpretacion:",
          releaseError,
      );
    }

    throw error;
  }
});

exports.continueDreamChat = aiFunction(async (data, apiKey, uid, authToken) => {
  const mensajeUsuario = readString(data, "mensajeUsuario", {
    required: true,
    maxLength: 6000,
  });
  const contextoPerfil = readString(data, "contextoPerfil", {
    maxLength: 8000,
  });
  const contextoConversacion = readString(data, "contextoConversacion", {
    maxLength: 16000,
  });
  const dreamSessionId = readString(data, "dreamSessionId", {
    required: true,
    maxLength: 120,
  });
  const access = await getUserAccess(uid, authToken);

  assertRegisteredAccount(access, "dream-follow-up");

  await claimDreamFollowUp(uid, dreamSessionId);

  try {
    const text = await obtenerRespuestaChat(
        apiKey,
        mensajeUsuario,
        contextoPerfil,
        contextoConversacion,
        createOpenAiUsageRecorder(uid, "continueDreamChat"),
    );
    return {text};
  } catch (error) {
    try {
      await releaseDreamFollowUp(uid, dreamSessionId);
    } catch (releaseError) {
      console.error("Error liberando ampliacion de sueno:", releaseError);
    }
    throw error;
  }
});

exports.summarizeInterpretation = aiFunction(async (data, apiKey, uid) => {
  const interpretacionCompleta = readString(data, "interpretacionCompleta", {
    required: true,
    maxLength: 16000,
  });
  const dreamSessionId = readString(data, "dreamSessionId", {
    required: true,
    maxLength: 120,
  });

  await claimDreamSessionAction(
      uid,
      dreamSessionId,
      "summaryGenerated",
      "Esta interpretacion ya genero su resumen.",
  );

  try {
    const text = await obtenerResumenInterpretacion(
        apiKey,
        interpretacionCompleta,
        createOpenAiUsageRecorder(uid, "summarizeInterpretation"),
    );
    return {text};
  } catch (error) {
    try {
      await releaseDreamSessionAction(uid, dreamSessionId, "summaryGenerated");
    } catch (releaseError) {
      console.error("Error liberando resumen de sueno:", releaseError);
    }
    throw error;
  }
});

exports.extractDreamEmotions = aiFunction(async (data, apiKey, uid) => {
  const descripcion = readString(data, "descripcion", {
    required: true,
    maxLength: 6000,
  });
  const contextoPerfil = readString(data, "contextoPerfil", {
    maxLength: 8000,
  });
  const dreamSessionId = readString(data, "dreamSessionId", {
    required: true,
    maxLength: 120,
  });

  await claimDreamSessionAction(
      uid,
      dreamSessionId,
      "emotionsExtracted",
      "Esta interpretacion ya extrajo sus emociones.",
  );

  try {
    const emociones = await obtenerEmocionesDesdeContexto(
        apiKey,
        descripcion,
        contextoPerfil,
        createOpenAiUsageRecorder(uid, "extractDreamEmotions"),
    );
    return {emociones};
  } catch (error) {
    try {
      await releaseDreamSessionAction(uid, dreamSessionId, "emotionsExtracted");
    } catch (releaseError) {
      console.error("Error liberando emociones de sueno:", releaseError);
    }
    throw error;
  }
});

exports.findEmotionalPattern = aiFunction(async (
    data,
    apiKey,
    uid,
    authToken,
) => {
  const suenos = readStringArray(data, "suenos", {
    required: true,
    maxItems: 45,
    maxItemLength: 2500,
  });
  const periodo = readString(data, "periodo", {
    maxLength: 120,
  });
  const access = await getUserAccess(uid, authToken);

  assertPremiumAccess(access, "monthly-analysis");
  assertMonthlyEmotionalAnalysisDreamCount(suenos.length);

  const reservationId = await claimMonthlyEmotionalAnalysisQuota(uid);

  try {
    const text = await obtenerPatronEmocional(
        apiKey,
        suenos,
        periodo,
        createOpenAiUsageRecorder(uid, "findEmotionalPattern"),
    );
    const nextAvailableAtMillis =
      await completeMonthlyEmotionalAnalysisQuota(
          uid,
          reservationId,
          suenos.length,
      );
    return {
      text,
      nextAvailableAt:
        new Date(nextAvailableAtMillis).toISOString(),
      nextAvailableAtMillis,
    };
  } catch (error) {
    try {
      await releaseMonthlyEmotionalAnalysisQuota(uid, reservationId);
    } catch (releaseError) {
      console.error("Error liberando la lectura profunda:", releaseError);
    }
    throw error;
  }
});

exports.getChineseNatalReading = aiFunction(async (
    data,
    apiKey,
    uid,
) => {
  const birthDate = readString(data, "birthDate", {
    required: true,
    maxLength: 10,
  });
  const birthTime = readChineseBirthTime(data);
  const yearBoundary = readChineseYearBoundary(data);
  assertChineseBirthDate(birthDate);

  let chart;
  try {
    chart = calculateNatalProfile({
      birthDate,
      birthTime,
      yearBoundary,
    });
  } catch (error) {
    console.error("Error calculando la carta china:", error);
    throw new HttpsError(
        "invalid-argument",
        "No se pudo calcular la carta con esos datos.",
        {reason: "invalid-chinese-profile"},
    );
  }

  const result = await getOrGenerateChineseNatalReading({
    apiKey,
    chart,
    uid,
  });

  return {
    ...result,
    chart: getPublicChineseChart(chart),
    generatedAt: result.generatedAtMillis || Date.now(),
  };
});

exports.getChineseDailyReading = aiFunction(async (
    data,
    apiKey,
    uid,
) => {
  const dateKey = readString(data, "date", {
    required: true,
    maxLength: 10,
  });
  const animalId = readChineseAnimalId(data);
  assertChineseDailyDate(dateKey);

  const result = await getOrGenerateChineseDailyReading({
    animalId,
    apiKey,
    dateKey,
    usageUid: "_system_chinese_daily",
  });

  return {
    ...result,
    generatedAt: result.generatedAtMillis || Date.now(),
  };
});

exports.getNumerologyReading = aiFunction(async (
    data,
    apiKey,
    uid,
) => {
  let chart;
  try {
    chart = sanitizeNumerologyChart(data?.chart);
  } catch (error) {
    console.error("Carta numerológica no válida:", error);
    throw new HttpsError(
        "invalid-argument",
        "No se pudo validar la carta numerológica.",
        {reason: "invalid-numerology-chart"},
    );
  }

  const result = await getOrGenerateNumerologyReading({
    apiKey,
    chart,
    uid,
  });

  return {
    ...result,
    generatedAt: result.generatedAtMillis || Date.now(),
  };
});

exports.deleteNumerologyData = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 30,
    },
    async (request) => {
      requireAuth(request);
      const uid = request.auth.uid;

      try {
        await Promise.all([
          getNumerologyReadingRef(uid).delete(),
          getAiUsageRef(uid).set({
            numerologyDayKey: admin.firestore.FieldValue.delete(),
            numerologyGenerationCount: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, {merge: true}),
        ]);
        return {deleted: true};
      } catch (error) {
        console.error("Error borrando los datos numerológicos:", error);
        throw new HttpsError(
            "internal",
            "No se pudieron eliminar los datos numerológicos.",
        );
      }
    },
);

exports.deleteChineseHoroscopeData = onCall(
    {
      enforceAppCheck: ENFORCE_APP_CHECK,
      region: REGION,
      timeoutSeconds: 30,
    },
    async (request) => {
      requireAuth(request);
      const uid = request.auth.uid;

      try {
        await Promise.all([
          getChineseNatalReadingRef(uid).delete(),
          getAiUsageRef(uid).set({
            chineseNatalDayKey: admin.firestore.FieldValue.delete(),
            chineseNatalGenerationCount: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, {merge: true}),
        ]);
        return {deleted: true};
      } catch (error) {
        console.error("Error borrando los datos del horóscopo chino:", error);
        throw new HttpsError(
            "internal",
            "No se pudieron eliminar los datos del horóscopo chino.",
        );
      }
    },
);

exports.generateChineseDailyReadings = onSchedule(
    {
      schedule: "15 1 * * *",
      timeZone: "UTC",
      region: REGION,
      secrets: [openaiApiKey],
      timeoutSeconds: 540,
    },
    async () => {
      const dates = [getUtcDateKey(), getUtcDateKey(1)];
      let generatedCount = 0;

      for (const dateKey of dates) {
        for (let index = 0; index < CHINESE_ZODIAC_ANIMALS.length; index += 3) {
          const group = CHINESE_ZODIAC_ANIMALS.slice(index, index + 3);
          const results = await Promise.all(group.map((animal) =>
            getOrGenerateChineseDailyReading({
              animalId: animal.id,
              apiKey: openaiApiKey.value(),
              dateKey,
              usageUid: "_system_chinese_daily",
            }),
          ));
          generatedCount += results.filter((result) => !result.cached).length;
        }
      }

      const deletedCount = await removeExpiredChineseDailyReadings();
      console.log(
          `Horóscopos chinos preparados: ${generatedCount}; ` +
          `cachés antiguos eliminados: ${deletedCount}.`,
      );
      return null;
    },
);

exports.cleanupStaleAnonymousUsers = onSchedule(
    {
      schedule: "every 24 hours",
      timeZone: "UTC",
      region: REGION,
      timeoutSeconds: 540,
    },
    async () => {
      const cutoffMs = Date.now() -
        (ANONYMOUS_ACCOUNT_TTL_DAYS * DAY_IN_MS);
      let pageToken;
      let deletedCount = 0;

      do {
        const result = await admin.auth().listUsers(1000, pageToken);
        pageToken = result.pageToken;

        for (const userRecord of result.users) {
          try {
            const shouldDelete = await isStaleAnonymousUser(
                userRecord,
                cutoffMs,
            );

            if (!shouldDelete) continue;

            await deleteAnonymousAccount(userRecord.uid);
            deletedCount += 1;
          } catch (error) {
            console.error(
                `Error limpiando invitado ${userRecord.uid}:`,
                error,
            );
          }
        }
      } while (pageToken);

      console.log(
          `Cuentas invitadas antiguas borradas: ${deletedCount}.`,
      );

      return null;
    },
);
