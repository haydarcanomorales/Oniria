export const PULSE_SCHEMA_VERSION = 1;

export const PULSE_EMOTIONS = [
  { id: 'calma', label: 'Calma' },
  { id: 'alegria', label: 'Alegría' },
  { id: 'esperanza', label: 'Esperanza' },
  { id: 'cansancio', label: 'Cansancio' },
  { id: 'ansiedad', label: 'Ansiedad' },
  { id: 'tristeza', label: 'Tristeza' },
  { id: 'ira', label: 'Ira' },
  { id: 'sobrecarga', label: 'Sobrecarga' },
  { id: 'soledad', label: 'Soledad' },
];

export const PULSE_NEEDS = [
  { id: 'calm', label: 'Calma' },
  { id: 'clarity', label: 'Claridad' },
  { id: 'energy', label: 'Energía' },
  { id: 'connection', label: 'Conexión' },
  { id: 'rest', label: 'Descanso' },
];

export const PULSE_CONTEXTS = [
  { id: 'work', label: 'Trabajo o estudios' },
  { id: 'relationships', label: 'Relaciones' },
  { id: 'health', label: 'Cuerpo o salud' },
  { id: 'home', label: 'Hogar o familia' },
  { id: 'future', label: 'Futuro o decisiones' },
  { id: 'unknown', label: 'No lo tengo claro' },
];

const ACTIONS = {
  calm: [
    {
      id: 'calm_exhale',
      title: 'Alarga la exhalación',
      durationMinutes: 2,
      instruction: 'Apoya ambos pies. Inhala sin forzar y deja que cada exhalación dure un poco más. Repite seis veces.',
    },
    {
      id: 'calm_senses',
      title: 'Vuelve a los sentidos',
      durationMinutes: 2,
      instruction: 'Nombra tres cosas que ves, dos sonidos que oyes y una sensación física. No necesitas cambiar nada.',
    },
    {
      id: 'calm_unclench',
      title: 'Suelta tres zonas',
      durationMinutes: 1,
      instruction: 'Afloja mandíbula, hombros y manos. Observa si la intensidad cambia aunque sea un punto.',
    },
  ],
  clarity: [
    {
      id: 'clarity_fact',
      title: 'Separa hecho e interpretación',
      durationMinutes: 3,
      instruction: 'Escribe una frase con lo que sabes y otra con lo que estás suponiendo. Elige solo el siguiente paso verificable.',
    },
    {
      id: 'clarity_one_question',
      title: 'Reduce la pregunta',
      durationMinutes: 2,
      instruction: 'Completa: “Lo que realmente necesito decidir ahora es…”. Si aparecen varias cosas, elige la más pequeña.',
    },
    {
      id: 'clarity_control',
      title: 'Dibuja tu margen',
      durationMinutes: 2,
      instruction: 'Divide una nota en “depende de mí” y “no depende de mí”. Actúa solo sobre la primera columna.',
    },
  ],
  energy: [
    {
      id: 'energy_move',
      title: 'Activa el cuerpo',
      durationMinutes: 2,
      instruction: 'Camina, estira brazos y espalda o cambia de habitación durante dos minutos. Después elige una tarea mínima.',
    },
    {
      id: 'energy_tiny_start',
      title: 'Empieza durante un minuto',
      durationMinutes: 1,
      instruction: 'Abre lo que necesitas y haz únicamente el primer movimiento. Al terminar el minuto, decide libremente si continúas.',
    },
    {
      id: 'energy_light',
      title: 'Busca luz y agua',
      durationMinutes: 3,
      instruction: 'Acércate a una ventana o sal un momento y bebe agua. Observa tu energía antes de exigirte rendimiento.',
    },
  ],
  connection: [
    {
      id: 'connection_message',
      title: 'Envía un mensaje sencillo',
      durationMinutes: 2,
      instruction: 'Escribe a alguien seguro: “Hoy me vendría bien hablar un momento. ¿Estás disponible?”. No necesitas explicarlo todo.',
    },
    {
      id: 'connection_name_need',
      title: 'Nombra lo que necesitas',
      durationMinutes: 2,
      instruction: 'Completa en privado: “Me siento… y me ayudaría…”. Pide algo concreto, pequeño y posible.',
    },
    {
      id: 'connection_listen',
      title: 'Escucha sin preparar respuesta',
      durationMinutes: 3,
      instruction: 'En tu próxima conversación, escucha durante un momento sin preparar la respuesta. Busca un matiz que no habías visto.',
    },
  ],
  rest: [
    {
      id: 'rest_permission',
      title: 'Haz una pausa con final',
      durationMinutes: 3,
      instruction: 'Pon un temporizador de tres minutos. Cierra los ojos o mira un punto fijo y no resuelvas nada hasta que termine.',
    },
    {
      id: 'rest_reduce',
      title: 'Quita una exigencia',
      durationMinutes: 2,
      instruction: 'Elige una cosa que hoy puede quedar suficientemente bien en vez de perfecta. Anota qué versión mínima aceptarás.',
    },
    {
      id: 'rest_transition',
      title: 'Crea una transición',
      durationMinutes: 2,
      instruction: 'Apaga una pantalla, baja la luz o cambia de postura. Señala al cuerpo que una parte del día ha terminado.',
    },
  ],
};

const pad = value => String(value).padStart(2, '0');

export const getPulseDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const hashText = value => String(value || '').split('').reduce(
  (total, character) => (total * 31 + character.charCodeAt(0)) >>> 0,
  2166136261
);

export const getPulseAction = ({ need, emotion, dateKey = getPulseDateKey() }) => {
  const actions = ACTIONS[need];
  if (!actions) throw new Error('La necesidad elegida no es válida.');
  const index = hashText(`${dateKey}:${emotion}:${need}`) % actions.length;
  return actions[index];
};

export const validatePulseDraft = draft => {
  const emotion = PULSE_EMOTIONS.some(item => item.id === draft?.emotion)
    ? draft.emotion
    : '';
  const need = PULSE_NEEDS.some(item => item.id === draft?.need)
    ? draft.need
    : '';
  const context = PULSE_CONTEXTS.some(item => item.id === draft?.context)
    ? draft.context
    : '';
  const intensityBefore = Number(draft?.intensityBefore);
  const energy = Number(draft?.energy);

  if (!emotion) return { valid: false, reason: 'emotion' };
  if (!Number.isInteger(intensityBefore) || intensityBefore < 1 || intensityBefore > 5) {
    return { valid: false, reason: 'intensity' };
  }
  if (!Number.isInteger(energy) || energy < 1 || energy > 5) {
    return { valid: false, reason: 'energy' };
  }
  if (!need) return { valid: false, reason: 'need' };

  return {
    valid: true,
    value: { emotion, need, context, energy, intensityBefore },
  };
};

export const createPulseRecord = (draft, completion = {}, now = new Date()) => {
  const validation = validatePulseDraft(draft);
  if (!validation.valid) throw new Error(`Pulso incompleto: ${validation.reason}.`);

  const dateKey = getPulseDateKey(now);
  const action = getPulseAction({
    dateKey,
    emotion: validation.value.emotion,
    need: validation.value.need,
  });
  const intensityAfterValue = Number(completion.intensityAfter);
  const intensityAfter = Number.isInteger(intensityAfterValue) &&
    intensityAfterValue >= 1 && intensityAfterValue <= 5
    ? intensityAfterValue
    : null;
  const helpful = ['yes', 'partly', 'no'].includes(completion.helpful)
    ? completion.helpful
    : '';
  const timestamp = now.getTime();

  return {
    id: `pulse_${timestamp}_${hashText(`${timestamp}:${dateKey}`).toString(36)}`,
    schemaVersion: PULSE_SCHEMA_VERSION,
    dateKey,
    createdAt: timestamp,
    ...validation.value,
    action,
    actionCompleted: completion.actionCompleted === true,
    intensityAfter,
    helpful,
    note: String(completion.note || '').trim().slice(0, 500),
  };
};

const getLabel = (items, id) => items.find(item => item.id === id)?.label || id;

export const buildPulseWeeklyReview = (records, referenceDate = new Date()) => {
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    23, 59, 59, 999
  ).getTime();
  const start = end - 6 * 24 * 60 * 60 * 1000;
  const recent = (Array.isArray(records) ? records : []).filter(record => {
    const timestamp = Number(record?.createdAt || 0);
    return timestamp >= start && timestamp <= end;
  });
  const countBy = field => recent.reduce((counts, record) => {
    const value = record?.[field];
    if (value) counts[value] = (counts[value] || 0) + 1;
    return counts;
  }, {});
  const topKey = counts => Object.entries(counts).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  )[0]?.[0] || '';
  const dominantEmotion = topKey(countBy('emotion'));
  const commonContext = topKey(countBy('context'));
  const completed = recent.filter(record => record.actionCompleted);
  const rated = recent.filter(record => Number.isInteger(record.intensityAfter));
  const totalChange = rated.reduce(
    (total, record) => total + (record.intensityAfter - record.intensityBefore),
    0
  );
  const helpfulActions = completed.filter(record =>
    record.helpful === 'yes' || record.helpful === 'partly'
  );
  const actionCounts = helpfulActions.reduce((counts, record) => {
    const id = record.action?.id;
    if (id) counts[id] = (counts[id] || 0) + 1;
    return counts;
  }, {});
  const usefulActionId = topKey(actionCounts);
  const usefulAction = helpfulActions.find(record =>
    record.action?.id === usefulActionId
  )?.action || null;

  return {
    observationCount: recent.length,
    observedDays: new Set(recent.map(record => record.dateKey)).size,
    dominantEmotion: dominantEmotion
      ? getLabel(PULSE_EMOTIONS, dominantEmotion)
      : '',
    commonContext: commonContext
      ? getLabel(PULSE_CONTEXTS, commonContext)
      : '',
    actionCompletionCount: completed.length,
    usefulAction,
    averageIntensityChange: rated.length
      ? Math.round((totalChange / rated.length) * 10) / 10
      : null,
    enoughData: recent.length >= 3,
  };
};

