/* eslint-disable require-jsdoc */
const CALCULATION_VERSION = "pythagorean_es_v2";
const CONTENT_VERSION = 2;
const VALID_NUMBERS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22, 33]);
const VALID_CYCLE_NUMBERS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
const VALID_FOCUSES = new Set([
  "general",
  "relationships",
  "work_creativity",
  "growth",
]);

const NUMBER_ARCHETYPES = {
  1: ["iniciativa, autonomía y capacidad para abrir camino",
    "equilibrar independencia, escucha y colaboración"],
  2: ["sensibilidad, cooperación y atención a los matices",
    "cuidar los límites propios sin evitar el desacuerdo"],
  3: ["expresión, creatividad y facilidad para compartir ideas",
    "dar continuidad y profundidad a lo que despierta entusiasmo"],
  4: ["constancia, sentido práctico y capacidad para crear estructura",
    "dejar espacio a la flexibilidad cuando cambian las circunstancias"],
  5: ["adaptabilidad, curiosidad y apertura a nuevas experiencias",
    "distinguir la libertad elegida de la dispersión o la huida"],
  6: ["cuidado, responsabilidad y búsqueda de armonía",
    "acompañar sin asumir cargas que corresponden a otras personas"],
  7: ["introspección, análisis y búsqueda de significado",
    "compartir lo comprendido sin aislarte ni esperar certeza total"],
  8: ["organización, dirección y capacidad de materialización",
    "relacionarte con el logro sin medir tu valor por él"],
  9: ["perspectiva amplia, empatía y capacidad para cerrar ciclos",
    "soltar sin idealizar ni responsabilizarte de todo"],
  11: ["intuición, inspiración y sensibilidad hacia significados sutiles",
    "traducir la intensidad interior en acciones sostenibles"],
  22: ["visión amplia y capacidad para convertirla en algo útil",
    "avanzar por etapas sin cargar con expectativas desproporcionadas"],
  33: ["cuidado compasivo, expresión y sentido de servicio",
    "ofrecer apoyo sin sacrificarte ni responsabilizarte de todos"],
};

const FOCUS_QUESTIONS = {
  general: "¿Qué parte de esta lectura merece más atención ahora?",
  relationships: "¿Qué necesidad o límite puedes expresar con más claridad?",
  work_creativity: "¿Qué condición te ayudaría a trabajar o crear mejor?",
  growth: "¿Qué cualidad quieres practicar de forma sostenible?",
};
const FOCUS_GUIDANCE = {
  general: "Observa qué cualidad aparece en más de un ámbito y cuál " +
    "necesita contexto.",
  relationships: "En relaciones, expresa necesidades y límites sin usar " +
    "los números para suponer lo que otra persona piensa.",
  work_creativity: "En trabajo y creatividad, contrasta estas tendencias " +
    "con habilidades, recursos y condiciones reales.",
  growth: "En crecimiento personal, elige una cualidad pequeña que puedas " +
    "practicar y comprobar.",
};

function assertNumber(value, field, {nullable = false} = {}) {
  if (nullable && value === null) return null;
  if (!Number.isInteger(value) || !VALID_NUMBERS.has(value)) {
    throw new Error(`Número numerológico no válido: ${field}`);
  }
  return value;
}

function reduceNumber(value, preserveMasterNumbers = true) {
  let result = Math.abs(Number(value) || 0);
  while (result > 9) {
    if (preserveMasterNumbers && [11, 22, 33].includes(result)) return result;
    result = String(result).split("")
        .reduce((sum, digit) => sum + Number(digit), 0);
  }
  return result;
}

function assertCompound(value, reduced, field, preserveMasterNumbers = true) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Número compuesto no válido: ${field}`);
  }
  const total = Number(value.total);
  if (!Number.isInteger(total) || total < 1 || total > 2000) {
    throw new Error(`Total compuesto no válido: ${field}`);
  }
  if (reduceNumber(total, preserveMasterNumbers) !== reduced) {
    throw new Error(`Reducción compuesta incoherente: ${field}`);
  }
  return {
    display: total === reduced ? String(reduced) : `${total}/${reduced}`,
    reduced,
    total,
  };
}

function sanitizeNumerologyChart(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("La carta numerológica no es válida.");
  }
  if (JSON.stringify(value).length > 6000) {
    throw new Error("La carta numerológica es demasiado extensa.");
  }
  if (value.calculationVersion !== CALCULATION_VERSION) {
    throw new Error("La versión de cálculo numerológico no es compatible.");
  }

  const calendarYear = Number(value.cycle?.calendarYear);
  const currentYear = new Date().getUTCFullYear();
  if (
    !Number.isInteger(calendarYear) ||
    Math.abs(calendarYear - currentYear) > 1
  ) {
    throw new Error("El ciclo numerológico solicitado no es válido.");
  }

  const completeness = value.completeness === "birth_and_active_name" ?
    "birth_and_active_name" : "birth_name";
  const readingFocus = VALID_FOCUSES.has(value.readingFocus) ?
    value.readingFocus : "general";

  const core = {
    activeName: assertNumber(
        value.core?.activeName ?? null,
        "activeName",
        {nullable: true},
    ),
    birthday: assertNumber(value.core?.birthday, "birthday"),
    expression: assertNumber(value.core?.expression, "expression"),
    lifePath: assertNumber(value.core?.lifePath, "lifePath"),
    maturity: assertNumber(value.core?.maturity, "maturity"),
    personality: assertNumber(value.core?.personality, "personality"),
    soulUrge: assertNumber(value.core?.soulUrge, "soulUrge"),
  };
  const personalYear = Number(value.cycle?.personalYear);
  if (
    !Number.isInteger(personalYear) ||
    !VALID_CYCLE_NUMBERS.has(personalYear)
  ) {
    throw new Error("El año personal no es válido.");
  }
  const compounds = {
    activeName: core.activeName === null ? null : assertCompound(
        value.compounds?.activeName,
        core.activeName,
        "activeName",
    ),
    birthday: assertCompound(
        value.compounds?.birthday,
        core.birthday,
        "birthday",
    ),
    expression: assertCompound(
        value.compounds?.expression,
        core.expression,
        "expression",
    ),
    lifePath: assertCompound(
        value.compounds?.lifePath,
        core.lifePath,
        "lifePath",
    ),
    maturity: assertCompound(
        value.compounds?.maturity,
        core.maturity,
        "maturity",
    ),
    personality: assertCompound(
        value.compounds?.personality,
        core.personality,
        "personality",
    ),
    soulUrge: assertCompound(
        value.compounds?.soulUrge,
        core.soulUrge,
        "soulUrge",
    ),
  };

  return {
    schemaVersion: 1,
    calculationVersion: CALCULATION_VERSION,
    contentVersion: CONTENT_VERSION,
    readingFocus,
    convention: {
      accentedLetters: "latin_base",
      compoundNumbers: "shown_when_available",
      cycleMasterNumbers: "reduce_to_1_9",
      enye: "n",
      lifePathMethod: "reduce_date_components",
      masterNumbers: [11, 22, 33],
      personalYearBoundary: "calendar_year",
      system: "pythagorean",
      yTreatment: "vowel_when_no_other_vowel",
    },
    core,
    compounds,
    cycle: {
      calendarYear,
      personalYear,
      personalYearCompound: assertCompound(
          value.cycle?.personalYearCompound,
          personalYear,
          "personalYear",
          false,
      ),
    },
    completeness,
  };
}

function archetype(number) {
  return NUMBER_ARCHETYPES[number] || NUMBER_ARCHETYPES[1];
}

function buildNumerologyFallback(chart) {
  const lifePath = archetype(chart.core.lifePath);
  const expression = archetype(chart.core.expression);
  const soul = archetype(chart.core.soulUrge);
  const personality = archetype(chart.core.personality);
  const maturity = archetype(chart.core.maturity);
  const cycle = archetype(chart.cycle.personalYear);
  const birthday = archetype(chart.core.birthday);
  const activeName = chart.core.activeName ?
    archetype(chart.core.activeName) : null;
  const lifePathDisplay = chart.compounds.lifePath.display;
  const expressionDisplay = chart.compounds.expression.display;
  const focusGuidance = FOCUS_GUIDANCE[chart.readingFocus] ||
    FOCUS_GUIDANCE.general;

  return {
    title: `Tu mapa numerológico: camino ${lifePathDisplay}`,
    summary: `En la numerología pitagórica, el camino ${lifePathDisplay} ` +
      `se asocia simbólicamente con ${lifePath[0]}. La expresión ` +
      `${expressionDisplay} añade una tendencia hacia ${expression[0]}. ` +
      "Es un vocabulario de reflexión, no una definición de tu identidad.",
    coreSynthesis: `La combinación ${lifePathDisplay} y ` +
      `${expressionDisplay} invita a observar cómo conviven ` +
      `${lifePath[0]} y ${expression[0]} en situaciones reales. ` +
      focusGuidance,
    innerWorld: `El impulso del alma ${chart.core.soulUrge} se relaciona con ` +
      `${soul[0]}. Puede ser útil observar cómo ${soul[1]}.`,
    outerExpression: `La personalidad ${chart.core.personality} se vincula ` +
      `simbólicamente con ${personality[0]}. No describe de forma fija cómo ` +
      "te perciben otras personas.",
    birthday: `El número de nacimiento ${chart.compounds.birthday.display} ` +
      `simboliza un recurso relacionado con ${birthday[0]}. Es una habilidad ` +
      "posible, no una obligación de comportarte siempre así.",
    maturity: `La madurez ${chart.compounds.maturity.display} surge de ` +
      "combinar " +
      `camino y expresión, y se vincula con ${maturity[0]}. Describe una ` +
      "cualidad a desarrollar, no una edad o un destino.",
    activeName: activeName ?
      "El nombre habitual añade una expresión " +
        `${chart.compounds.activeName.display}, ` +
        `relacionada con ${activeName[0]}; no sustituye la expresión natal ` +
        `${expressionDisplay}.` :
      "No se aportó un nombre habitual distinto; la lectura conserva la " +
        "expresión natal.",
    strengths: [
      `El camino ${chart.core.lifePath} puede aportar ${lifePath[0]}.`,
      `La expresión ${chart.core.expression} señala ${expression[0]}.`,
      `La madurez ${chart.core.maturity} invita a desarrollar ${maturity[0]}.`,
    ],
    growthEdges: [lifePath[1], expression[1], soul[1]],
    relationships:
      "En los vínculos, diferencia lo que necesitas internamente " +
      "de lo que muestras. Preguntar y explicar límites aporta más claridad " +
      "que usar los números para suponer lo que otra persona piensa.",
    workCreativity: `La expresión ${chart.core.expression} puede ayudarte a ` +
      `preguntarte dónde despliegas mejor ${expression[0]}. No indica una ` +
      "profesión predestinada.",
    personalCycle: `El año personal ${chart.cycle.personalYear} para ` +
      `${chart.cycle.calendarYear} se asocia con ${cycle[0]}. Úsalo para ` +
      "revisar prioridades, no como predicción o calendario obligatorio.",
    reflectionQuestions: [
      `¿Dónde reconoces hoy ${lifePath[0]}?`,
      `¿Qué te ayudaría a ${expression[1]}?`,
      FOCUS_QUESTIONS[chart.readingFocus] || FOCUS_QUESTIONS.general,
    ],
    methodNote: `Cálculo pitagórico ${CALCULATION_VERSION}. Día, mes y año ` +
      "se reducen por separado; en la carta natal se conservan 11, 22 y 33. " +
      "Los ciclos temporales van del 1 al 9 y el año personal comienza el " +
      "1 de enero. " +
      "Se muestran los números compuestos. Las tildes se " +
      "normalizan, la Ñ se trata como N y la Y es vocal solo cuando no hay " +
      "otra vocal en el nombre.",
  };
}

module.exports = {
  CALCULATION_VERSION,
  CONTENT_VERSION,
  buildNumerologyFallback,
  sanitizeNumerologyChart,
};

