import { getDreamTimestamp } from './dreams.js';
import { PULSE_CONTEXTS, PULSE_EMOTIONS } from './pulse.js';

const pad = value => String(value).padStart(2, '0');

export const getMonthKey = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

const countTop = values => {
  const counts = values.filter(Boolean).reduce((result, value) => {
    result[value] = (result[value] || 0) + 1;
    return result;
  }, {});
  return Object.entries(counts).sort(
    (first, second) => second[1] - first[1] || first[0].localeCompare(second[0])
  )[0] || ['', 0];
};

const getDreamDateKey = dream => {
  const timestamp = Number(getDreamTimestamp(dream));
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const buildIntegratedMonthlyReview = ({
  pulses = [],
  dreams = [],
  skyReflections = {},
  numerologyReflections = {},
  chineseDaily = {},
  referenceDate = new Date(),
} = {}) => {
  const monthKey = getMonthKey(referenceDate);
  const monthPulses = pulses.filter(record =>
    String(record?.dateKey || '').startsWith(monthKey)
  );
  const monthDreams = dreams.filter(dream =>
    getDreamDateKey(dream).startsWith(monthKey)
  );
  const skyEntries = Object.values(skyReflections || {}).filter(entry =>
    String(entry?.dateKey || '').startsWith(monthKey)
  );
  const numerologyEntries = Object.values(numerologyReflections || {}).filter(entry =>
    String(entry?.dateKey || '').startsWith(monthKey)
  );
  const chineseEntries = Object.entries(chineseDaily || {})
    .filter(([dateKey, entry]) => dateKey.startsWith(monthKey) && entry?.reflection)
    .map(([dateKey, entry]) => ({ dateKey, ...entry }));

  const pulseDates = new Set(monthPulses.map(record => record.dateKey));
  const dreamDates = new Set(monthDreams.map(getDreamDateKey));
  const resonantSkyEntries = skyEntries.filter(entry =>
    entry.resonance === 'yes' || entry.resonance === 'partly'
  );
  const skyDates = new Set(resonantSkyEntries.map(entry => entry.dateKey));
  const intersectCount = (first, second) =>
    [...first].filter(value => second.has(value)).length;

  const [topSkyPoint, topSkyPointCount] = countTop(
    resonantSkyEntries.map(entry => entry.natalPointId)
  );
  const [topNumerologyDay, topNumerologyDayCount] = countTop(
    numerologyEntries
      .filter(entry => entry.resonance === 'yes' || entry.resonance === 'partly')
      .map(entry => String(entry.personalDay || ''))
  );
  const dreamEmotions = monthDreams.flatMap(dream =>
    Array.isArray(dream?.emotions) ? dream.emotions : []
  );
  const [topDreamEmotion, topDreamEmotionCount] = countTop(dreamEmotions);
  const [topPulseEmotion] = countTop(monthPulses.map(record => record.emotion));
  const [topPulseContext] = countTop(monthPulses.map(record => record.context));
  const ratedPulses = monthPulses.filter(record =>
    Number.isInteger(record.intensityBefore) && Number.isInteger(record.intensityAfter)
  );
  const averageIntensityChange = ratedPulses.length
    ? Math.round((ratedPulses.reduce(
      (total, record) => total + record.intensityAfter - record.intensityBefore,
      0
    ) / ratedPulses.length) * 10) / 10
    : null;
  const usefulActions = monthPulses.filter(record =>
    record.action?.id && (record.helpful === 'yes' || record.helpful === 'partly')
  );
  const [topActionId] = countTop(usefulActions.map(record => record.action.id));
  const usefulAction = usefulActions.find(record => record.action.id === topActionId)?.action || null;
  const observationDays = new Set([
    ...monthPulses.map(record => record.dateKey),
    ...monthDreams.map(getDreamDateKey),
    ...skyEntries.map(entry => entry.dateKey),
    ...numerologyEntries.map(entry => entry.dateKey),
    ...chineseEntries.map(entry => entry.dateKey),
  ]).size;

  const connections = [
    {
      id: 'pulse_sky',
      count: intersectCount(pulseDates, skyDates),
      title: 'Pulso y cielo personal',
      description: 'Días en los que registraste cómo estabas y además reconociste total o parcialmente el tema del cielo.',
    },
    {
      id: 'pulse_dream',
      count: intersectCount(pulseDates, dreamDates),
      title: 'Día y sueño',
      description: 'Días con una observación emocional y un sueño guardado. La coincidencia temporal no demuestra que estén relacionados.',
    },
    {
      id: 'dream_sky',
      count: intersectCount(dreamDates, skyDates),
      title: 'Sueño y cielo personal',
      description: 'Días con un sueño y un tránsito que marcaste como reconocible. Se presenta como pista para revisar, no como causa.',
    },
  ];

  const enoughData = observationDays >= 5;
  const highlights = [
    monthPulses.length
      ? `${monthPulses.length} pulsos en ${new Set(monthPulses.map(item => item.dateKey)).size} días.`
      : '',
    monthDreams.length ? `${monthDreams.length} sueños guardados.` : '',
    skyEntries.length ? `${skyEntries.length} observaciones del cielo personal.` : '',
    numerologyEntries.length ? `${numerologyEntries.length} reflexiones numerológicas.` : '',
  ].filter(Boolean);

  return {
    monthKey,
    observationDays,
    enoughData,
    totals: {
      pulses: monthPulses.length,
      dreams: monthDreams.length,
      sky: skyEntries.length,
      numerology: numerologyEntries.length,
      chinese: chineseEntries.length,
    },
    highlights,
    pulse: {
      dominantEmotion: PULSE_EMOTIONS.find(item => item.id === topPulseEmotion)?.label || '',
      commonContext: PULSE_CONTEXTS.find(item => item.id === topPulseContext)?.label || '',
      averageIntensityChange,
      usefulAction,
    },
    dreams: {
      topEmotion: topDreamEmotion,
      topEmotionCount: topDreamEmotionCount,
    },
    sky: {
      resonantCount: resonantSkyEntries.length,
      topNatalPoint: topSkyPoint,
      topNatalPointCount: topSkyPointCount,
    },
    numerology: {
      topPersonalDay: topNumerologyDay,
      topPersonalDayCount: topNumerologyDayCount,
    },
    connections,
    reflectionPrompt: enoughData
      ? '¿Qué tema apareció en más de una lente y qué evidencia real, a favor o en contra, encontraste en tu mes?'
      : 'Sigue observando sin forzar conclusiones. Cinco días distintos ofrecen una base más útil para tu primer espejo mensual.',
    limitation: 'Este informe resume registros y coincidencias temporales. No establece diagnósticos, causalidad ni predicciones.',
  };
};

