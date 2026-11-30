export const NUMEROLOGY_CALCULATION_VERSION = 'pythagorean_es_v2';
export const NUMEROLOGY_CONTENT_VERSION = 2;
export const NUMEROLOGY_MASTER_NUMBERS = [11, 22, 33];
export const NUMEROLOGY_FOCUSES = [
  { id: 'general', label: 'Visión general' },
  { id: 'relationships', label: 'Relaciones' },
  { id: 'work_creativity', label: 'Trabajo y creatividad' },
  { id: 'growth', label: 'Crecimiento personal' },
];

const MASTER_NUMBER_SET = new Set(NUMEROLOGY_MASTER_NUMBERS);
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

const getVowelsForName = name => {
  const letters = normalizeNumerologyName(name).replace(/\s/g, '').split('');
  return letters.some(letter => VOWELS.has(letter))
    ? VOWELS
    : new Set([...VOWELS, 'Y']);
};

const NUMBER_ARCHETYPES = {
  1: {
    gift: 'iniciativa, autonomía y capacidad para abrir camino',
    growth: 'equilibrar la independencia con la escucha y la colaboración',
    focus: 'dar un primer paso concreto sin tener que controlarlo todo',
  },
  2: {
    gift: 'sensibilidad, cooperación y atención a los matices',
    growth: 'cuidar los límites propios sin evitar el desacuerdo',
    focus: 'escuchar con calma sin dejar en segundo plano tus necesidades',
  },
  3: {
    gift: 'expresión, creatividad y facilidad para compartir ideas',
    growth: 'dar continuidad y profundidad a lo que despierta entusiasmo',
    focus: 'convertir una idea en una forma visible y sencilla',
  },
  4: {
    gift: 'constancia, sentido práctico y capacidad para crear estructura',
    growth: 'dejar espacio a la flexibilidad cuando cambian las circunstancias',
    focus: 'ordenar una prioridad sin convertir el plan en una obligación rígida',
  },
  5: {
    gift: 'adaptabilidad, curiosidad y apertura a nuevas experiencias',
    growth: 'distinguir la libertad elegida de la dispersión o la huida',
    focus: 'explorar un cambio con un límite claro que te dé estabilidad',
  },
  6: {
    gift: 'cuidado, responsabilidad y búsqueda de armonía',
    growth: 'acompañar sin asumir cargas que corresponden a otras personas',
    focus: 'cuidar algo importante incluyendo también tu propio bienestar',
  },
  7: {
    gift: 'introspección, análisis y búsqueda de significado',
    growth: 'compartir lo comprendido sin aislarte ni esperar certeza total',
    focus: 'reservar silencio para observar y después contrastar con la realidad',
  },
  8: {
    gift: 'capacidad de organización, dirección y materialización',
    growth: 'relacionarte con el logro y el control sin medir tu valor por ellos',
    focus: 'usar tus recursos con intención, límites y responsabilidad',
  },
  9: {
    gift: 'perspectiva amplia, empatía y capacidad para cerrar ciclos',
    growth: 'soltar sin idealizar ni responsabilizarte de todo lo que ocurre',
    focus: 'reconocer qué merece continuidad y qué puede concluir con cuidado',
  },
  11: {
    gift: 'intuición, inspiración y sensibilidad hacia significados sutiles',
    growth: 'traducir la intensidad interior en acciones sostenibles y verificables',
    focus: 'aterrizar una intuición en una pregunta o gesto concreto',
  },
  22: {
    gift: 'visión amplia y capacidad para convertirla en una construcción útil',
    growth: 'avanzar por etapas sin cargar con expectativas desproporcionadas',
    focus: 'dividir una aspiración grande en el siguiente paso realizable',
  },
  33: {
    gift: 'vocación de cuidado, expresión compasiva y sentido de servicio',
    growth: 'ofrecer apoyo sin sacrificarte ni convertirte en responsable de todos',
    focus: 'practicar una forma de cuidado que incluya límites y reciprocidad',
  },
};

const FOCUS_QUESTIONS = {
  general: '¿Qué parte de esta lectura merece más atención en tu momento actual?',
  relationships: '¿Qué necesidad o límite podrías expresar con más claridad en tus vínculos?',
  work_creativity: '¿Qué condición concreta te ayudaría a trabajar o crear con más intención?',
  growth: '¿Qué cualidad quieres practicar de forma pequeña y sostenible?',
};

const FOCUS_GUIDANCE = {
  general: 'En una visión general, observa qué cualidad aparece en más de un ámbito de tu vida y cuál necesita contexto antes de convertirla en conclusión.',
  relationships: 'En relaciones, esta combinación invita a expresar necesidades y límites sin usar los números para suponer lo que otra persona siente o piensa.',
  work_creativity: 'En trabajo y creatividad, contrasta estas tendencias con tus habilidades, recursos y condiciones reales antes de elegir una dirección.',
  growth: 'En crecimiento personal, elige una cualidad pequeña que puedas practicar y comprobar, en lugar de intentar encarnar toda la lectura.',
};

const DAILY_ACTIONS = {
  1: [
    'Escribe durante dos minutos el primer paso de algo que quieras iniciar.',
    'Elige una decisión pequeña que dependa de ti y déjala encaminada hoy.',
    'Pon nombre a una intención propia antes de consultar la opinión de otras personas.',
  ],
  2: [
    'Escucha durante dos minutos sin preparar tu respuesta y anota qué matiz descubriste.',
    'Formula una petición concreta que cuide a la vez el vínculo y tu propio límite.',
    'Haz una pausa breve antes de responder a un mensaje que admita más de una lectura.',
  ],
  3: [
    'Escribe tres frases libres sobre una idea que quieras expresar con más claridad.',
    'Comparte una idea sencilla con alguien de confianza, sin exigir que esté terminada.',
    'Dedica dos minutos a dar una forma visible a algo creativo: un título, un boceto o una nota.',
  ],
  4: [
    'Ordena durante tres minutos un espacio pequeño que te ayude a concentrarte.',
    'Convierte una tarea difusa en el siguiente paso concreto y realizable.',
    'Revisa una rutina y elimina una exigencia que no sea realmente necesaria.',
  ],
  5: [
    'Introduce una variación pequeña y segura en una rutina que hoy sientas automática.',
    'Explora durante tres minutos una alternativa antes de comprometerte con ella.',
    'Anota qué cambio deseas y qué límite te ayudaría a probarlo sin dispersarte.',
  ],
  6: [
    'Haz un gesto breve de cuidado que no te obligue a resolver la vida de nadie.',
    'Pregunta qué necesita la otra persona antes de ofrecer ayuda o consejo.',
    'Reserva dos minutos para cuidar algo propio que sueles posponer por atender a los demás.',
  ],
  7: [
    'Guarda tres minutos de silencio y escribe una observación, no una conclusión.',
    'Separa en una nota lo que sabes, lo que supones y lo que todavía necesitas comprobar.',
    'Lee de nuevo una idea importante y formula una pregunta que la haga más precisa.',
  ],
  8: [
    'Revisa durante dos minutos un recurso —tiempo, dinero o energía— y decide su próximo uso consciente.',
    'Define un resultado pequeño para hoy y el límite que evitará convertirlo en presión.',
    'Reconoce una responsabilidad real y distingue qué parte no te corresponde controlar.',
  ],
  9: [
    'Cierra una tarea mínima o decide conscientemente dejarla para otro momento.',
    'Escribe qué quieres conservar de una etapa y qué ya puedes soltar con cuidado.',
    'Dedica dos minutos a agradecer lo aprendido sin obligarte a mantener lo que ya terminó.',
  ],
};

const FOCUS_DAILY_QUESTIONS = {
  general: focus => `¿Dónde podría serte útil hoy ${focus}?`,
  relationships: focus =>
    `¿Cómo podrías llevar a un vínculo la idea de ${focus} sin dejar de escuchar tus límites?`,
  work_creativity: focus =>
    `¿Qué tarea o idea se beneficiaría hoy de ${focus}?`,
  growth: focus =>
    `¿Cómo podrías practicar hoy, de forma pequeña, la idea de ${focus}?`,
};

const sumDigits = value => String(Math.abs(Number(value) || 0))
  .split('')
  .reduce((sum, digit) => sum + Number(digit), 0);

export const reduceNumerologyNumber = (
  value,
  { preserveMasterNumbers = true } = {}
) => {
  let result = Math.abs(Number(value) || 0);

  while (result > 9) {
    if (preserveMasterNumbers && MASTER_NUMBER_SET.has(result)) return result;
    result = sumDigits(result);
  }

  return result;
};

export const reduceNumerologyCycleNumber = value =>
  reduceNumerologyNumber(value, { preserveMasterNumbers: false });

export const normalizeNumerologyName = value => String(value || '')
  .trim()
  .toUpperCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^A-Z]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export const cleanNumerologyDisplayName = value => String(value || '')
  .trim()
  .replace(/\s+/g, ' ')
  .slice(0, 120);

export const getLetterValue = letter => {
  const normalized = normalizeNumerologyName(letter).replace(/\s/g, '');
  if (normalized.length !== 1) return 0;
  return ((normalized.charCodeAt(0) - 65) % 9) + 1;
};

const calculateNameValue = (name, includeLetter) => {
  const letters = normalizeNumerologyName(name).replace(/\s/g, '').split('');
  const includedLetters = letters.filter(includeLetter);
  const total = includedLetters.reduce(
    (sum, letter) => sum + getLetterValue(letter),
    0
  );

  return {
    letterCount: includedLetters.length,
    number: reduceNumerologyNumber(total),
    total,
  };
};

const parseBirthDate = birthDate => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(birthDate || ''))) return null;
  const [year, month, day] = birthDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;

  return { day, month, year };
};

const getLocalDateParts = value => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return {
    day: date.getDate(),
    month: date.getMonth() + 1,
    year: date.getFullYear(),
  };
};

export const getNumerologyDateKey = (value = new Date()) => {
  const parts = getLocalDateParts(value);
  if (!parts) return '';
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
};

const buildCompound = (total, reduced) => ({
  display: total === reduced ? String(reduced) : `${total}/${reduced}`,
  reduced,
  total,
});

export const calculateNumerologyCycles = (
  birthDate,
  referenceDate = new Date()
) => {
  const birth = parseBirthDate(birthDate);
  const current = getLocalDateParts(referenceDate);
  if (!birth || !current) {
    throw new Error('No se pudieron calcular los ciclos numerológicos.');
  }

  const birthDay = reduceNumerologyCycleNumber(birth.day);
  const birthMonth = reduceNumerologyCycleNumber(birth.month);
  const universalYear = reduceNumerologyCycleNumber(current.year);
  const personalYearTotal = birthDay + birthMonth + universalYear;
  const personalYear = reduceNumerologyCycleNumber(personalYearTotal);
  const personalMonthTotal = personalYear + reduceNumerologyCycleNumber(current.month);
  const personalMonth = reduceNumerologyCycleNumber(personalMonthTotal);
  const personalDayTotal = personalMonth + current.day;
  const personalDay = reduceNumerologyCycleNumber(personalDayTotal);

  return {
    calendarDay: current.day,
    calendarMonth: current.month,
    calendarYear: current.year,
    dateKey: getNumerologyDateKey(referenceDate),
    personalDay,
    personalDayCompound: buildCompound(personalDayTotal, personalDay),
    personalMonth,
    personalMonthCompound: buildCompound(personalMonthTotal, personalMonth),
    personalYear,
    personalYearCompound: buildCompound(personalYearTotal, personalYear),
  };
};

export const validateNumerologyProfile = (
  profile,
  comparisonDate = new Date()
) => {
  const birthName = cleanNumerologyDisplayName(profile?.birthName);
  const normalizedBirthName = normalizeNumerologyName(birthName);
  const birthNameLetters = normalizedBirthName.replace(/\s/g, '').split('');
  if (birthNameLetters.length < 2) {
    return { valid: false, reason: 'invalid-birth-name' };
  }

  const dateParts = parseBirthDate(profile?.birthDate);
  if (!dateParts || dateParts.year < 1900) {
    return { valid: false, reason: 'invalid-birth-date' };
  }

  const today = new Date(Date.UTC(
    comparisonDate.getUTCFullYear(),
    comparisonDate.getUTCMonth(),
    comparisonDate.getUTCDate()
  ));
  const birthDateValue = new Date(Date.UTC(
    dateParts.year,
    dateParts.month - 1,
    dateParts.day
  ));
  if (birthDateValue > today) {
    return { valid: false, reason: 'invalid-birth-date' };
  }

  const preferredName = cleanNumerologyDisplayName(profile?.preferredName);
  if (
    preferredName &&
    normalizeNumerologyName(preferredName).replace(/\s/g, '').length < 2
  ) {
    return { valid: false, reason: 'invalid-preferred-name' };
  }
  const focus = NUMEROLOGY_FOCUSES.some(item => item.id === profile?.focus)
    ? profile.focus
    : 'general';

  return {
    valid: true,
    profile: {
      birthDate: profile.birthDate,
      birthName,
      focus,
      preferredName,
    },
  };
};

export const calculateNumerologyChart = (
  profile,
  { calendarYear = new Date().getFullYear() } = {}
) => {
  const validation = validateNumerologyProfile(profile);
  if (!validation.valid) {
    throw new Error(`Perfil numerológico no válido: ${validation.reason}`);
  }

  const { birthDate, birthName, preferredName } = validation.profile;
  const { day, month, year } = parseBirthDate(birthDate);
  const dayComponent = reduceNumerologyNumber(day);
  const monthComponent = reduceNumerologyNumber(month);
  const yearComponent = reduceNumerologyNumber(year);
  const lifePath = reduceNumerologyNumber(
    dayComponent + monthComponent + yearComponent
  );
  const nameVowels = getVowelsForName(birthName);
  const expression = calculateNameValue(birthName, () => true);
  const soulUrge = calculateNameValue(
    birthName,
    letter => nameVowels.has(letter)
  );
  const personality = calculateNameValue(
    birthName,
    letter => !nameVowels.has(letter)
  );
  const activeName = preferredName &&
    normalizeNumerologyName(preferredName) !== normalizeNumerologyName(birthName)
    ? calculateNameValue(preferredName, () => true)
    : null;
  const referenceDate = new Date(Number(calendarYear), 0, 1, 12, 0, 0);
  const cycles = calculateNumerologyCycles(birthDate, referenceDate);
  const lifePathTotal = dayComponent + monthComponent + yearComponent;
  const maturityTotal = lifePath + expression.number;

  return {
    schemaVersion: 1,
    calculationVersion: NUMEROLOGY_CALCULATION_VERSION,
    contentVersion: NUMEROLOGY_CONTENT_VERSION,
    readingFocus: validation.profile.focus,
    convention: {
      accentedLetters: 'latin_base',
      compoundNumbers: 'shown_when_available',
      cycleMasterNumbers: 'reduce_to_1_9',
      enye: 'n',
      lifePathMethod: 'reduce_date_components',
      masterNumbers: NUMEROLOGY_MASTER_NUMBERS,
      personalYearBoundary: 'calendar_year',
      system: 'pythagorean',
      yTreatment: 'vowel_when_no_other_vowel',
    },
    core: {
      activeName: activeName?.number || null,
      birthday: reduceNumerologyNumber(day),
      expression: expression.number,
      lifePath,
      maturity: reduceNumerologyNumber(maturityTotal),
      personality: personality.number,
      soulUrge: soulUrge.number,
    },
    cycle: {
      calendarYear: Number(calendarYear),
      personalYear: cycles.personalYear,
      personalYearCompound: cycles.personalYearCompound,
    },
    compounds: {
      activeName: activeName
        ? buildCompound(activeName.total, activeName.number)
        : null,
      birthday: buildCompound(day, reduceNumerologyNumber(day)),
      expression: buildCompound(expression.total, expression.number),
      lifePath: buildCompound(lifePathTotal, lifePath),
      maturity: buildCompound(
        maturityTotal,
        reduceNumerologyNumber(maturityTotal)
      ),
      personality: buildCompound(personality.total, personality.number),
      soulUrge: buildCompound(soulUrge.total, soulUrge.number),
    },
    details: {
      activeNameTotal: activeName?.total || null,
      expressionTotal: expression.total,
      lifePathComponents: [monthComponent, dayComponent, yearComponent],
      lifePathTotal,
      maturityTotal,
      personalityTotal: personality.total,
      soulUrgeTotal: soulUrge.total,
    },
    completeness: activeName ? 'birth_and_active_name' : 'birth_name',
  };
};

const getArchetype = number => NUMBER_ARCHETYPES[number] || NUMBER_ARCHETYPES[1];

export const buildNumerologyFallback = chart => {
  const lifePath = getArchetype(chart.core.lifePath);
  const expression = getArchetype(chart.core.expression);
  const soul = getArchetype(chart.core.soulUrge);
  const personality = getArchetype(chart.core.personality);
  const maturity = getArchetype(chart.core.maturity);
  const cycle = getArchetype(chart.cycle.personalYear);
  const birthday = getArchetype(chart.core.birthday);
  const activeName = chart.core.activeName
    ? getArchetype(chart.core.activeName)
    : null;
  const focusQuestion = FOCUS_QUESTIONS[chart.readingFocus] || FOCUS_QUESTIONS.general;
  const focusGuidance = FOCUS_GUIDANCE[chart.readingFocus] || FOCUS_GUIDANCE.general;
  const lifePathDisplay = chart.compounds?.lifePath?.display || chart.core.lifePath;
  const expressionDisplay = chart.compounds?.expression?.display || chart.core.expression;

  return {
    title: `Tu mapa numerológico: camino ${lifePathDisplay}`,
    summary: `En la numerología pitagórica, tu camino de vida ${lifePathDisplay} se asocia simbólicamente con ${lifePath.gift}. Tu número de expresión ${expressionDisplay} añade una tendencia hacia ${expression.gift}. No define quién eres: ofrece un vocabulario para observar patrones y contrastarlos con tu experiencia.`,
    coreSynthesis: `La combinación entre camino ${lifePathDisplay} y expresión ${expressionDisplay} invita a unir ${lifePath.focus} con ${expression.focus}. Puede haber etapas en las que ambas tendencias se apoyen y otras en las que necesiten más equilibrio consciente. ${focusGuidance}`,
    innerWorld: `El impulso del alma ${chart.core.soulUrge} se vincula con ${soul.gift}. Una cuestión útil es cómo atender ese deseo interior sin perder de vista ${soul.growth}.`,
    outerExpression: `La personalidad ${chart.core.personality} puede hacer que otras personas perciban en ti ${personality.gift}. Es una lectura de estilo expresivo, no una descripción completa ni fija de cómo te ven.`,
    birthday: `Tu número de nacimiento ${chart.compounds?.birthday?.display || chart.core.birthday} simboliza un recurso concreto relacionado con ${birthday.gift}. Puede acompañar a tu camino de vida como una habilidad disponible, no como una obligación de comportarte siempre así.`,
    maturity: `El número de madurez ${chart.compounds?.maturity?.display || chart.core.maturity} surge al combinar camino de vida y expresión. Se asocia con ${maturity.gift} como una cualidad que puedes desarrollar con la experiencia, sin fijar una edad ni un destino.`,
    activeName: activeName
      ? `El nombre que utilizas actualmente añade una expresión ${chart.compounds?.activeName?.display || chart.core.activeName}, vinculada a ${activeName.gift}. Es un matiz de presentación cotidiana y no sustituye tu expresión natal ${expressionDisplay}.`
      : 'No has añadido un nombre habitual distinto, así que la lectura conserva únicamente la expresión de tu nombre al nacer.',
    strengths: [
      `El camino ${chart.core.lifePath} puede aportar ${lifePath.gift}.`,
      `La expresión ${chart.core.expression} señala recursos relacionados con ${expression.gift}.`,
      `La madurez ${chart.core.maturity} invita a desarrollar ${maturity.gift}.`,
    ],
    growthEdges: [
      lifePath.growth,
      expression.growth,
      `En tu mundo interior puede ser importante ${soul.growth}.`,
    ],
    relationships: `En los vínculos, la combinación ${chart.core.soulUrge}/${chart.core.personality} invita a diferenciar lo que necesitas internamente de lo que expresas al exterior. Preguntar, explicar límites y comprobar supuestos aporta más claridad que esperar que los números describan a otra persona.`,
    workCreativity: `Tu expresión ${chart.core.expression} puede servir como pregunta sobre las condiciones en las que despliegas mejor ${expression.gift}. No señala una profesión predestinada: contrástalo con tus habilidades, circunstancias y objetivos reales.`,
    personalCycle: `Tu año personal ${chart.cycle.personalYear} para ${chart.cycle.calendarYear} se relaciona simbólicamente con ${cycle.gift}. Puedes usarlo para priorizar ${cycle.focus}, sin tratarlo como predicción ni calendario obligatorio.`,
    reflectionQuestions: [
      `¿Dónde reconoces hoy la cualidad de ${lifePath.focus}?`,
      `¿Qué parte de “${expression.growth}” te resulta más útil observar?`,
      focusQuestion,
    ],
    methodNote: `Cálculo pitagórico ${NUMEROLOGY_CALCULATION_VERSION}. En la carta natal se reducen por separado día, mes y año y se conservan 11, 22 y 33; los ciclos temporales siguen una secuencia de 1 a 9 y el año personal comienza el 1 de enero. Los números compuestos se muestran para hacer visible el recorrido del cálculo. Las tildes se normalizan, la Ñ se trata como N y la Y actúa como vocal solo cuando el nombre no contiene otra vocal.`,
  };
};

const getDailyVariant = (dateKey, personalDay, lifePath) => {
  const seed = String(dateKey || '')
    .replace(/\D/g, '')
    .split('')
    .reduce((sum, digit) => sum + Number(digit), 0);
  return (seed + personalDay + reduceNumerologyCycleNumber(lifePath)) % 3;
};

export const buildNumerologyDailyInsight = (
  chart,
  birthDate,
  referenceDate = new Date()
) => {
  if (!chart?.core?.lifePath) {
    throw new Error('La carta numerológica no está disponible.');
  }
  const cycles = calculateNumerologyCycles(birthDate, referenceDate);
  const day = getArchetype(cycles.personalDay);
  const month = getArchetype(cycles.personalMonth);
  const year = getArchetype(cycles.personalYear);
  const lifePath = getArchetype(chart.core.lifePath);
  const lifePathRoot = reduceNumerologyCycleNumber(chart.core.lifePath);
  const variant = getDailyVariant(
    cycles.dateKey,
    cycles.personalDay,
    chart.core.lifePath
  );
  const focusQuestion = FOCUS_DAILY_QUESTIONS[chart.readingFocus] ||
    FOCUS_DAILY_QUESTIONS.general;
  const bridge = lifePathRoot === cycles.personalDay
    ? `Tu camino ${chart.core.lifePath} y el día ${cycles.personalDay} comparten hoy una cualidad de ${lifePath.gift}. La coincidencia puede hacerla más visible, pero no obliga a actuar de una manera concreta.`
    : `Tu camino ${chart.core.lifePath} aporta ${lifePath.gift}; el día ${cycles.personalDay} propone combinarlo con ${day.gift}. Observa cuál de las dos cualidades necesita más espacio en la situación real.`;

  return {
    dateKey: cycles.dateKey,
    headline: `Día personal ${cycles.personalDay}: ${day.focus}`,
    lifePathBridge: bridge,
    microAction: DAILY_ACTIONS[cycles.personalDay][variant],
    monthContext: `Tu mes personal ${cycles.personalMonth} mantiene como fondo ${month.gift}. Úsalo como tema de observación, no como pronóstico.`,
    overview: `El día personal ${cycles.personalDay} se asocia simbólicamente con ${day.gift}. Su propuesta práctica es ${day.focus}, cuidando a la vez de ${day.growth}.`,
    reflectionQuestion: focusQuestion(day.focus),
    cycle: cycles,
    yearContext: `Tu año personal ${cycles.personalYear} sitúa este momento dentro de un ciclo relacionado con ${year.gift}.`,
  };
};

const getRecentDateKeys = (referenceDate, count) => {
  const parts = getLocalDateParts(referenceDate);
  if (!parts) return [];
  return Array.from({ length: count }, (_, index) =>
    getNumerologyDateKey(new Date(
      parts.year,
      parts.month - 1,
      parts.day - index,
      12,
      0,
      0
    ))
  );
};

export const buildNumerologyWeeklyReview = (
  chart,
  dailyReflections = {},
  referenceDate = new Date()
) => {
  const dateKeys = getRecentDateKeys(referenceDate, 7);
  const entries = dateKeys
    .map(dateKey => dailyReflections?.[dateKey])
    .filter(Boolean);
  const meaningfulEntries = entries.filter(entry =>
    entry.note || entry.resonance
  );
  const count = meaningfulEntries.length;
  const resonanceCount = meaningfulEntries.filter(
    entry => entry.resonance === 'yes' || entry.resonance === 'partly'
  ).length;
  const latestNote = meaningfulEntries.find(entry => entry.note)?.note || '';

  if (!count) {
    return {
      count: 0,
      question: '¿Qué tema te gustaría observar durante los próximos siete días?',
      summary: 'Todavía no hay reflexiones de esta semana. Guarda una impresión breve cuando una lectura te resulte útil; el objetivo es reconocer tu experiencia, no completar una racha.',
      title: 'Tu semana empieza con una observación',
    };
  }

  return {
    count,
    question: '¿Qué se repitió en tu experiencia real, más allá del número que apareció?',
    summary: `Has dejado ${count === 1 ? 'una observación' : `${count} observaciones`} en los últimos siete días${resonanceCount ? ` y ${resonanceCount} te ${resonanceCount === 1 ? 'resultó' : 'resultaron'} total o parcialmente reconocible${resonanceCount === 1 ? '' : 's'}` : ''}. ${latestNote ? `Tu nota más reciente empieza por: “${latestNote.slice(0, 120)}${latestNote.length > 120 ? '…' : ''}”.` : 'Puedes añadir una nota para que la revisión se apoye en tus propias palabras.'}`,
    title: 'Lo que has observado esta semana',
  };
};

export const getPublicNumerologyChart = chart => ({
  schemaVersion: chart.schemaVersion,
  calculationVersion: chart.calculationVersion,
  contentVersion: chart.contentVersion,
  readingFocus: chart.readingFocus,
  convention: chart.convention,
  core: chart.core,
  compounds: chart.compounds,
  cycle: chart.cycle,
  completeness: chart.completeness,
});

