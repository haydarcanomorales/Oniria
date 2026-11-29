/* eslint-disable require-jsdoc, max-len */
const crypto = require("crypto");
const {Solar} = require("lunar-typescript");

const CALCULATION_VERSION = "lunisolar_v1_8_7";
const CONTENT_VERSION = "chinese_consultant_v2";

const ANIMALS = [
  {id: "rat", han: "鼠", branch: "子", label: "Rata"},
  {id: "ox", han: "牛", branch: "丑", label: "Buey"},
  {id: "tiger", han: "虎", branch: "寅", label: "Tigre"},
  {id: "rabbit", han: "兔", branch: "卯", label: "Conejo"},
  {id: "dragon", han: "龙", branch: "辰", label: "Dragón"},
  {id: "snake", han: "蛇", branch: "巳", label: "Serpiente"},
  {id: "horse", han: "马", branch: "午", label: "Caballo"},
  {id: "goat", han: "羊", branch: "未", label: "Cabra"},
  {id: "monkey", han: "猴", branch: "申", label: "Mono"},
  {id: "rooster", han: "鸡", branch: "酉", label: "Gallo"},
  {id: "dog", han: "狗", branch: "戌", label: "Perro"},
  {id: "pig", han: "猪", branch: "亥", label: "Cerdo"},
];

const ANIMAL_BY_HAN = new Map(ANIMALS.map((animal) => [animal.han, animal]));
const ANIMAL_BY_BRANCH = new Map(
    ANIMALS.map((animal) => [animal.branch, animal]),
);
const ANIMAL_BY_ID = new Map(ANIMALS.map((animal) => [animal.id, animal]));

const STEMS = {
  "甲": {elementId: "wood", element: "Madera", polarity: "yang"},
  "乙": {elementId: "wood", element: "Madera", polarity: "yin"},
  "丙": {elementId: "fire", element: "Fuego", polarity: "yang"},
  "丁": {elementId: "fire", element: "Fuego", polarity: "yin"},
  "戊": {elementId: "earth", element: "Tierra", polarity: "yang"},
  "己": {elementId: "earth", element: "Tierra", polarity: "yin"},
  "庚": {elementId: "metal", element: "Metal", polarity: "yang"},
  "辛": {elementId: "metal", element: "Metal", polarity: "yin"},
  "壬": {elementId: "water", element: "Agua", polarity: "yang"},
  "癸": {elementId: "water", element: "Agua", polarity: "yin"},
};

const ELEMENT_BY_HAN = {
  "木": "wood",
  "火": "fire",
  "土": "earth",
  "金": "metal",
  "水": "water",
};

const ELEMENT_LABELS = {
  wood: "Madera",
  fire: "Fuego",
  earth: "Tierra",
  metal: "Metal",
  water: "Agua",
};

const ELEMENT_SYMBOLISM = {
  wood: {
    color: "verde jade",
    focus: "crecimiento",
    gift: "iniciativa, adaptación y deseo de desarrollar lo que importa",
    balance: "combinar el impulso de crecer con paciencia y límites claros",
  },
  fire: {
    color: "coral",
    focus: "expresión",
    gift: "calidez, presencia y capacidad de movilizar entusiasmo",
    balance: "regular la intensidad antes de comprometer energía de más",
  },
  earth: {
    color: "ocre",
    focus: "estabilidad",
    gift: "constancia, sentido práctico y capacidad de sostener procesos",
    balance: "dejar espacio al cambio sin perder el centro",
  },
  metal: {
    color: "blanco perla",
    focus: "discernimiento",
    gift: "claridad, precisión y disposición para ordenar prioridades",
    balance: "permitir matices sin convertir el criterio en rigidez",
  },
  water: {
    color: "azul profundo",
    focus: "escucha",
    gift: "intuición, observación y capacidad de encontrar caminos alternativos",
    balance: "dar forma concreta a lo percibido antes de dispersarse",
  },
};

const ANIMAL_SYMBOLISM = {
  rat: {
    gifts: ["ingenio", "curiosidad", "lectura rápida del entorno"],
    growth: "distinguir una oportunidad real de la urgencia por anticiparlo todo",
  },
  ox: {
    gifts: ["constancia", "fiabilidad", "paciencia para construir"],
    growth: "flexibilizar el plan cuando la realidad pide otro ritmo",
  },
  tiger: {
    gifts: ["coraje", "iniciativa", "intensidad protectora"],
    growth: "dar tiempo a la estrategia antes de actuar por impulso",
  },
  rabbit: {
    gifts: ["sensibilidad", "diplomacia", "atención a los matices"],
    growth: "expresar los límites antes de que el malestar se acumule",
  },
  dragon: {
    gifts: ["visión", "presencia", "capacidad de inspirar movimiento"],
    growth: "convertir la ambición en pasos sostenibles y compartidos",
  },
  snake: {
    gifts: ["profundidad", "intuición", "pensamiento estratégico"],
    growth: "contrastar lo intuido y no cargar en silencio con todas las dudas",
  },
  horse: {
    gifts: ["vitalidad", "independencia", "capacidad de avanzar"],
    growth: "sostener la atención cuando la novedad pierde intensidad",
  },
  goat: {
    gifts: ["creatividad", "empatía", "sentido de armonía"],
    growth: "proteger el propio espacio sin esperar aprobación constante",
  },
  monkey: {
    gifts: ["inventiva", "versatilidad", "humor ante lo complejo"],
    growth: "profundizar en una opción antes de saltar a la siguiente",
  },
  rooster: {
    gifts: ["franqueza", "organización", "atención al detalle"],
    growth: "usar el criterio para orientar sin exigir perfección",
  },
  dog: {
    gifts: ["lealtad", "sentido de justicia", "cuidado de los vínculos"],
    growth: "no confundir responsabilidad con tener que sostenerlo todo",
  },
  pig: {
    gifts: ["generosidad", "honestidad", "capacidad de disfrutar y acoger"],
    growth: "conservar la apertura sin ignorar señales que piden cautela",
  },
};

const SIX_HARMONIES = [
  ["rat", "ox"],
  ["tiger", "pig"],
  ["rabbit", "dog"],
  ["dragon", "rooster"],
  ["snake", "monkey"],
  ["horse", "goat"],
];

const CLASHES = [
  ["rat", "horse"],
  ["ox", "goat"],
  ["tiger", "monkey"],
  ["rabbit", "rooster"],
  ["dragon", "dog"],
  ["snake", "pig"],
];

const HARMS = [
  ["rat", "goat"],
  ["ox", "horse"],
  ["tiger", "snake"],
  ["rabbit", "dragon"],
  ["monkey", "pig"],
  ["rooster", "dog"],
];

const TRINES = [
  ["rat", "dragon", "monkey"],
  ["ox", "snake", "rooster"],
  ["tiger", "horse", "dog"],
  ["rabbit", "goat", "pig"],
];

const DAILY_RELATIONS = {
  harmony: {
    label: "armonía",
    tone: "fluid",
    guidance: "favorece cooperar, escuchar y aprovechar apoyos naturales",
  },
  trine: {
    label: "afinidad",
    tone: "expansive",
    guidance: "puede facilitar ideas, conexiones y movimiento con propósito",
  },
  same: {
    label: "resonancia",
    tone: "focused",
    guidance: "acentúa rasgos propios; conviene usarlos con conciencia y medida",
  },
  harm: {
    label: "fricción sutil",
    tone: "reflective",
    guidance: "invita a comprobar supuestos y atender lo que normalmente se omite",
  },
  clash: {
    label: "contraste",
    tone: "mixed",
    guidance: "aconseja flexibilidad, pausas y decisiones basadas en hechos",
  },
  neutral: {
    label: "ritmo estable",
    tone: "steady",
    guidance: "deja más espacio a las elecciones concretas que a una tendencia dominante",
  },
};

function getAnimalByHan(han) {
  const animal = ANIMAL_BY_HAN.get(han);
  if (!animal) throw new Error(`Animal chino no reconocido: ${han}`);
  return animal;
}

function getStemProfile(pillar) {
  const stem = STEMS[String(pillar || "").charAt(0)];
  if (!stem) throw new Error(`Tronco celeste no reconocido: ${pillar}`);
  return stem;
}

function getAnimalByBranch(branch) {
  const animal = ANIMAL_BY_BRANCH.get(branch);
  if (!animal) throw new Error(`Rama terrestre no reconocida: ${branch}`);
  return animal;
}

function buildPillar(value, wuXing, naYin, label) {
  if (!value) return null;
  const stem = getStemProfile(value);
  const branchAnimal = getAnimalByBranch(String(value).charAt(1));

  return {
    label,
    value,
    stemElement: stem.element,
    stemElementId: stem.elementId,
    polarity: stem.polarity,
    branchAnimal: branchAnimal.label,
    branchAnimalId: branchAnimal.id,
    wuXing,
    naYin,
  };
}

function buildElementBalance(pillars) {
  const counts = {wood: 0, fire: 0, earth: 0, metal: 0, water: 0};

  pillars.filter(Boolean).forEach((pillar) => {
    String(pillar.wuXing || "").split("").forEach((symbol) => {
      const elementId = ELEMENT_BY_HAN[symbol];
      if (elementId) counts[elementId] += 1;
    });
  });

  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return Object.entries(counts).map(([id, count]) => ({
    id,
    label: ELEMENT_LABELS[id],
    count,
    ratio: total ? Number((count / total).toFixed(3)) : 0,
  }));
}

function profileHash({
  yearBoundary,
  primaryAnimalId,
  primaryYearPillar,
  yearPillar,
  monthPillar,
  dayPillar,
  timePillar,
}) {
  return crypto.createHash("sha256")
      .update(JSON.stringify({
        yearBoundary,
        primaryAnimalId,
        primaryYearPillar,
        yearPillar: yearPillar.value,
        monthPillar: monthPillar.value,
        dayPillar: dayPillar.value,
        timePillar: timePillar?.value || "unknown",
        calculationVersion: CALCULATION_VERSION,
      }))
      .digest("hex");
}

function parseDateParts(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ""));
  if (!match) throw new Error("La fecha debe usar el formato YYYY-MM-DD.");

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const check = new Date(Date.UTC(year, month - 1, day));

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error("La fecha indicada no existe.");
  }

  return {year, month, day};
}

function parseTimeParts(time) {
  if (!time) return {known: false, hour: 12, minute: 0};
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match) throw new Error("La hora debe usar el formato HH:MM.");
  return {known: true, hour: Number(match[1]), minute: Number(match[2])};
}

function calculateNatalProfile(profileInput) {
  const {year, month, day} = parseDateParts(profileInput.birthDate);
  const time = parseTimeParts(profileInput.birthTime);
  const solar = Solar.fromYmdHms(year, month, day, time.hour, time.minute, 0);
  const lunar = solar.getLunar();
  const eightChar = lunar.getEightChar();
  eightChar.setSect(2);

  const popularAnimal = getAnimalByHan(lunar.getYearShengXiao());
  const baziAnimal = getAnimalByHan(lunar.getYearShengXiaoByLiChun());
  const yearBoundary = profileInput.yearBoundary === "li_chun" ?
    "li_chun" : "lunar_new_year";
  const primaryAnimal = yearBoundary === "li_chun" ?
    baziAnimal : popularAnimal;
  const popularYearPillar = lunar.getYearInGanZhi();
  const baziYearPillar = eightChar.getYear();
  const primaryYearPillar = yearBoundary === "li_chun" ?
    baziYearPillar : popularYearPillar;
  const primaryStem = getStemProfile(primaryYearPillar);

  const yearPillar = buildPillar(
      eightChar.getYear(),
      eightChar.getYearWuXing(),
      eightChar.getYearNaYin(),
      "Año",
  );
  const monthPillar = buildPillar(
      eightChar.getMonth(),
      eightChar.getMonthWuXing(),
      eightChar.getMonthNaYin(),
      "Mes",
  );
  const dayPillar = buildPillar(
      eightChar.getDay(),
      eightChar.getDayWuXing(),
      eightChar.getDayNaYin(),
      "Día",
  );
  const timePillar = time.known ? buildPillar(
      eightChar.getTime(),
      eightChar.getTimeWuXing(),
      eightChar.getTimeNaYin(),
      "Hora",
  ) : null;
  const pillars = [yearPillar, monthPillar, dayPillar, timePillar];
  const dayMaster = getStemProfile(eightChar.getDay());

  return {
    schemaVersion: 1,
    calculationVersion: CALCULATION_VERSION,
    contentVersion: CONTENT_VERSION,
    profileHash: profileHash({
      yearBoundary,
      primaryAnimalId: primaryAnimal.id,
      primaryYearPillar,
      yearPillar,
      monthPillar,
      dayPillar,
      timePillar,
    }),
    convention: {
      selectedYearBoundary: yearBoundary,
      popularYearBoundary: "lunar_new_year",
      baziYearBoundary: "li_chun",
      dayBoundary: "midnight",
      timeMode: "local_civil_time",
    },
    primary: {
      animalId: primaryAnimal.id,
      animal: primaryAnimal.label,
      animalHan: primaryAnimal.han,
      elementId: primaryStem.elementId,
      element: primaryStem.element,
      polarity: primaryStem.polarity,
      label: `${primaryAnimal.label} de ${primaryStem.element} ${primaryStem.polarity}`,
    },
    alternatives: {
      lunarNewYearAnimal: popularAnimal.label,
      lunarNewYearAnimalId: popularAnimal.id,
      liChunAnimal: baziAnimal.label,
      liChunAnimalId: baziAnimal.id,
      boundaryChangesResult: popularAnimal.id !== baziAnimal.id,
    },
    pillars: {
      year: yearPillar,
      month: monthPillar,
      day: dayPillar,
      time: timePillar,
    },
    dayMaster: {
      elementId: dayMaster.elementId,
      element: dayMaster.element,
      polarity: dayMaster.polarity,
      stem: eightChar.getDayGan(),
    },
    elementBalance: buildElementBalance(pillars),
    completeness: time.known ? "four_pillars" : "three_pillars",
    limitations: [
      ...(time.known ? [
        "La carta usa la hora civil del lugar de nacimiento y no corrige el tiempo solar verdadero.",
      ] : [
        "Sin hora de nacimiento, el pilar de la hora queda sin calcular.",
        "La carta usa tres pilares y evita completar el cuarto con una hora supuesta.",
      ]),
      "No se ajusta la zona geográfica. Si el nacimiento ocurrió muy cerca de Li Chun o de otro cambio de término solar, el resultado puede variar según la escuela y el lugar.",
    ],
  };
}

function includesPair(groups, first, second) {
  return groups.some((group) => group.includes(first) && group.includes(second));
}

function getDailyRelation(animalId, dayAnimalId) {
  let id = "neutral";
  if (animalId === dayAnimalId) id = "same";
  else if (includesPair(SIX_HARMONIES, animalId, dayAnimalId)) id = "harmony";
  else if (includesPair(TRINES, animalId, dayAnimalId)) id = "trine";
  else if (includesPair(CLASHES, animalId, dayAnimalId)) id = "clash";
  else if (includesPair(HARMS, animalId, dayAnimalId)) id = "harm";

  return {id, ...DAILY_RELATIONS[id]};
}

function calculateDailyContext(dateKey, animalId) {
  const animal = ANIMAL_BY_ID.get(animalId);
  if (!animal) throw new Error(`Signo chino no reconocido: ${animalId}`);
  const {year, month, day} = parseDateParts(dateKey);
  const lunar = Solar.fromYmdHms(year, month, day, 12, 0, 0).getLunar();
  const dayAnimal = getAnimalByHan(lunar.getDayShengXiao());
  const dayPillar = lunar.getDayInGanZhiExact2();
  const stem = getStemProfile(dayPillar);
  const relation = getDailyRelation(animalId, dayAnimal.id);
  const element = ELEMENT_SYMBOLISM[stem.elementId];
  const symbolicNumber = (
    ANIMALS.findIndex((entry) => entry.id === animalId) +
    lunar.getDayGanIndexExact2() +
    lunar.getDayZhiIndexExact2()
  ) % 9 + 1;

  return {
    schemaVersion: 1,
    calculationVersion: CALCULATION_VERSION,
    contentVersion: CONTENT_VERSION,
    date: dateKey,
    animal,
    day: {
      pillar: dayPillar,
      animal: dayAnimal.label,
      animalId: dayAnimal.id,
      animalHan: dayAnimal.han,
      element: stem.element,
      elementId: stem.elementId,
      polarity: stem.polarity,
    },
    relation,
    symbolism: {
      color: element.color,
      focus: element.focus,
      method: "editorial_reflection",
      number: symbolicNumber,
    },
  };
}

function buildNatalFallback(chart) {
  const animal = ANIMAL_SYMBOLISM[chart.primary.animalId];
  const element = ELEMENT_SYMBOLISM[chart.primary.elementId];
  const dayElement = ELEMENT_SYMBOLISM[chart.dayMaster.elementId];
  const completenessNote = chart.completeness === "four_pillars" ?
    "La hora aportada permite observar los cuatro pilares." :
    "La hora no se conoce, así que esta lectura conserva tres pilares y no inventa el cuarto.";

  return {
    title: `Tu mapa simbólico: ${chart.primary.label}`,
    summary: `En la tradición del zodiaco chino, ${chart.primary.animal} aporta una tendencia hacia ${animal.gifts.join(", ")}. El elemento ${chart.primary.element} matiza esa expresión con ${element.gift}. Es un lenguaje simbólico para observarte, no una definición cerrada de tu personalidad.`,
    strengths: animal.gifts.map((gift) =>
      `La cualidad de ${gift} puede convertirse en un recurso cuando la usas de forma consciente.`,
    ),
    growthEdges: [
      animal.growth,
      element.balance,
      `Tu maestro del día es ${chart.dayMaster.element} ${chart.dayMaster.polarity}; puede ser útil observar cómo das espacio a la cualidad de ${dayElement.focus} en decisiones cotidianas.`,
    ],
    relationships: `Tu forma simbólica de vincularte combina las cualidades de ${chart.primary.animal} con ${chart.primary.element}. La lectura invita a comunicar necesidades y límites de forma explícita, sin asumir que los demás perciben tus ritmos internos.`,
    workCreativity: `La combinación favorece explorar tareas donde ${animal.gifts[0]} y ${element.focus} puedan traducirse en acciones concretas. No indica una profesión predestinada: sirve para identificar condiciones en las que sueles implicarte mejor.`,
    balance: `El equilibrio no consiste en corregir tu signo, sino en compensar sus excesos posibles. Una pregunta útil es cuándo ${animal.gifts[1]} te ayuda y cuándo necesita apoyarse en pausa, contraste o colaboración.`,
    cycles: "Los pilares describen ciclos simbólicos, no acontecimientos inevitables. Úsalos para reconocer cambios de ritmo y revisar tus decisiones con información real.",
    reflectionQuestions: [
      `¿Dónde estás usando mejor tu capacidad de ${animal.gifts[0]}?`,
      `¿Qué situación actual necesita más ${element.focus} y menos prisa?`,
      `¿Qué parte de “${animal.growth}” te resulta más reconocible ahora?`,
    ],
    methodNote: `${completenessNote} El animal principal se presenta con la convención elegida; la carta BaZi usa Li Chun para el pilar anual y medianoche como límite del día.`,
  };
}

function buildDailyFallback(context) {
  const animal = ANIMAL_SYMBOLISM[context.animal.id];
  const dayElement = ELEMENT_SYMBOLISM[context.day.elementId];

  return {
    headline: `${context.relation.label}: ${dayElement.focus} con intención`,
    overview: `El día ${context.day.pillar}, asociado a ${context.day.element} ${context.day.polarity}, forma una relación de ${context.relation.label} con ${context.animal.label}. Simbólicamente, ${context.relation.guidance}. Tómalo como una invitación para observar el día, no como una predicción.`,
    energy: `Puede ser útil combinar tu tendencia hacia ${animal.gifts[0]} con la cualidad de ${dayElement.focus}. Deja que el ritmo real de tus circunstancias tenga más peso que cualquier expectativa.`,
    relationships: "Pregunta antes de interpretar silencios o reacciones. Una conversación breve y concreta puede aportar más claridad que intentar anticipar lo que otra persona piensa.",
    workCreativity: `Elige una prioridad que puedas terminar y aplica ${dayElement.gift}. Si aparece fricción, revisa datos, tiempo disponible y ayuda necesaria antes de cambiar de rumbo.`,
    wellbeing: `Busca una pausa sencilla que apoye ${dayElement.balance}. No necesitas convertir el mensaje del día en una obligación ni en una decisión importante.`,
    microAction: `Dedica dos minutos a escribir una prioridad, un límite y una ayuda que podrías pedir hoy.`,
    reflectionQuestion: `¿Qué decisión de hoy mejoraría si añadieras un poco más de ${dayElement.focus}?`,
  };
}

module.exports = {
  ANIMALS,
  CALCULATION_VERSION,
  CONTENT_VERSION,
  buildDailyFallback,
  buildNatalFallback,
  calculateDailyContext,
  calculateNatalProfile,
  parseDateParts,
};
