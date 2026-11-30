/* eslint-disable require-jsdoc */
const axios = require("axios");

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const MODEL_DEEP = process.env.OPENAI_MODEL_DEEP || "gpt-5.5";
const MODEL_FAST = process.env.OPENAI_MODEL_FAST || "gpt-5.4-mini";
const REASONING_LOW = "low";
const REASONING_NONE = "none";
const OUTPUT_LIMITS = {
  chineseDaily: 900,
  chineseNatal: 1600,
  numerology: 2200,
  dreamInterpretation: 800,
  dreamFollowUp: 500,
  interpretationSummary: 80,
  dreamEmotions: 120,
  monthlyPattern: 1200,
};

const DREAM_CONSULTANT_PROMPT = `
Eres un acompanante onirico empatico y prudente. Ayudas al usuario a explorar
posibles significados de sus suenos, emociones y patrones personales como una
lectura orientativa, no como diagnostico clinico, terapia ni sustituto de un
profesional de salud mental.

Prioriza el contexto personal del usuario por encima de simbolos universales.
Si no hay contexto de perfil suficiente, no lo inventes: trabaja solo con el
sueno contado y dilo con naturalidad cuando sea relevante. Presenta varias
hipotesis posibles cuando corresponda, separa observaciones de inferencias,
indica limites de certeza y evita afirmaciones absolutas.

El usuario es la principal autoridad sobre su propia experiencia. Si ha
indicado una emocion al despertar, una asociacion con su vida o una reflexion
personal, dales mas peso que a cualquier simbolismo general. Invita a conservar
solo lo que le resulte util y a descartar lo que no le represente.

Si el usuario expresa riesgo de hacerse dano, hacer dano a otra persona o una
crisis grave, prioriza su seguridad. Recomienda contactar ahora con una persona
de confianza, llamar al 112 ante emergencia inmediata y, si esta en Espana,
usar la Linea 024 de atencion a la conducta suicida.

Usa Markdown para estructurar la respuesta con claridad.
`.trim();

const CHINESE_ASTROLOGY_PROMPT = `
Eres el consultor simbolico de astrologia china de Lunentra. Redactas en
espanol claro, calido y prudente a partir de calculos ya realizados por el
servidor. Nunca recalcules ni contradigas los datos recibidos y no inventes
pilares, elementos, relaciones o eventos futuros.

Presenta la astrologia china como una tradicion cultural y un lenguaje de
reflexion, no como ciencia, certeza, destino ni instruccion. No anuncies
accidentes, enfermedad, muerte, embarazo, traicion, ganancias o perdidas. No
indiques al usuario que compre, venda, viaje, rompa una relacion, abandone un
tratamiento o tome otra decision importante. Para salud, finanzas, relaciones,
empleo o asuntos legales, ofrece preguntas y criterios prudentes, nunca una
orden ni un si/no adivinatorio.

Evita el miedo, la dependencia, la urgencia y las afirmaciones absolutas. No
uses porcentajes de suerte. Cada consejo debe poder leerse como una invitacion
opcional: la experiencia y los hechos del usuario tienen mas peso que la
lectura. No menciones que eres una IA.
`.trim();

const CHINESE_NATAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "summary",
    "strengths",
    "growthEdges",
    "relationships",
    "workCreativity",
    "balance",
    "cycles",
    "reflectionQuestions",
    "methodNote",
  ],
  properties: {
    title: {type: "string"},
    summary: {type: "string"},
    strengths: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {type: "string"},
    },
    growthEdges: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {type: "string"},
    },
    relationships: {type: "string"},
    workCreativity: {type: "string"},
    balance: {type: "string"},
    cycles: {type: "string"},
    reflectionQuestions: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {type: "string"},
    },
    methodNote: {type: "string"},
  },
};

const CHINESE_DAILY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "headline",
    "overview",
    "energy",
    "relationships",
    "workCreativity",
    "wellbeing",
    "microAction",
    "reflectionQuestion",
  ],
  properties: {
    headline: {type: "string"},
    overview: {type: "string"},
    energy: {type: "string"},
    relationships: {type: "string"},
    workCreativity: {type: "string"},
    wellbeing: {type: "string"},
    microAction: {type: "string"},
    reflectionQuestion: {type: "string"},
  },
};

const NUMEROLOGY_PROMPT = `
Eres el consultor simbolico de numerologia de Lunentra. Redactas en espanol
claro, calido y prudente a partir de una carta pitagorica ya calculada. Nunca
recalcules ni contradigas los numeros recibidos y no inventes datos personales.

Presenta la numerologia como una tradicion simbolica para la reflexion, no como
ciencia, diagnostico, certeza, destino ni prediccion. No anuncies enfermedad,
muerte, embarazo, traicion, ganancias, perdidas ni acontecimientos inevitables.
No indiques decisiones medicas, financieras, legales, laborales o de pareja.

Evita afirmaciones absolutas, miedo, dependencia y urgencia. Expresa fortalezas
y tensiones como posibilidades que el usuario debe contrastar con su experiencia
y con hechos reales. No menciones que eres una IA.
`.trim();

const NUMEROLOGY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "summary",
    "coreSynthesis",
    "innerWorld",
    "outerExpression",
    "birthday",
    "maturity",
    "activeName",
    "strengths",
    "growthEdges",
    "relationships",
    "workCreativity",
    "personalCycle",
    "reflectionQuestions",
    "methodNote",
  ],
  properties: {
    title: {type: "string"},
    summary: {type: "string"},
    coreSynthesis: {type: "string"},
    innerWorld: {type: "string"},
    outerExpression: {type: "string"},
    birthday: {type: "string"},
    maturity: {type: "string"},
    activeName: {type: "string"},
    strengths: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {type: "string"},
    },
    growthEdges: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {type: "string"},
    },
    relationships: {type: "string"},
    workCreativity: {type: "string"},
    personalCycle: {type: "string"},
    reflectionQuestions: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {type: "string"},
    },
    methodNote: {type: "string"},
  },
};

function assertApiKey(apiKey) {
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY no esta configurada.");
  }
}

function extractResponseText(responseData) {
  if (typeof responseData.output_text === "string") {
    return responseData.output_text.trim();
  }

  const parts = [];
  const output = Array.isArray(responseData.output) ? responseData.output : [];

  output.forEach((item) => {
    const content = Array.isArray(item.content) ? item.content : [];
    content.forEach((contentItem) => {
      if (
        contentItem &&
        contentItem.type === "output_text" &&
        typeof contentItem.text === "string"
      ) {
        parts.push(contentItem.text);
      }
    });
  });

  const text = parts.join("").trim();
  if (!text) {
    throw new Error("La respuesta de OpenAI no contiene texto utilizable.");
  }

  return text;
}

async function createTextResponse(apiKey, {
  model = MODEL_DEEP,
  instructions = DREAM_CONSULTANT_PROMPT,
  input,
  maxOutputTokens,
  reasoningEffort,
  textFormat,
  onUsage,
}) {
  assertApiKey(apiKey);

  const payload = {
    model,
    instructions,
    input,
  };

  if (maxOutputTokens) {
    payload.max_output_tokens = maxOutputTokens;
  }

  if (reasoningEffort) {
    payload.reasoning = {effort: reasoningEffort};
  }

  if (textFormat) {
    payload.text = {format: textFormat};
  }

  const response = await axios.post(
      OPENAI_RESPONSES_URL,
      payload,
      {
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        timeout: 115000,
      },
  );

  if (typeof onUsage === "function") {
    try {
      await onUsage({
        model,
        usage: response.data?.usage || null,
      });
    } catch (error) {
      console.error("No se pudo registrar el uso de OpenAI:", error);
    }
  }

  return extractResponseText(response.data);
}

async function createStructuredResponse(apiKey, {
  instructions,
  input,
  maxOutputTokens,
  name,
  onUsage,
  schema,
}) {
  const text = await createTextResponse(apiKey, {
    model: MODEL_FAST,
    reasoningEffort: REASONING_NONE,
    instructions,
    input,
    maxOutputTokens,
    onUsage,
    textFormat: {
      type: "json_schema",
      name,
      strict: true,
      schema,
    },
  });

  return JSON.parse(text);
}

async function obtenerInterpretacionSueno(
    apiKey,
    descripcion,
    contextoPerfil = "",
    contextoReciente = "",
    onUsage,
) {
  const input = [
    "Explora este sueno como una lectura orientativa.",
    `Sueno actual:\n${descripcion}`,
    contextoPerfil,
    contextoReciente,
    "Responde de forma directa, entre 220 y 320 palabras. Conserva la " +
      "lectura central, dos o tres hipotesis utiles, la relacion emocional " +
      "con el momento personal y una sola pregunta final. Omite " +
      "introducciones genericas, repeticiones y listas exhaustivas de " +
      "simbolos.",
    "Usa estas secciones:\n" +
      "## Lectura central\n" +
      "## Posibles significados\n" +
      "## Emocion y momento personal\n" +
      (contextoReciente ? "## Posible hilo reciente\n" : "") +
      "## Una pregunta para ti",
    contextoReciente ?
      "Compara con el sueno anterior solo si existe una coincidencia " +
        "concreta de emocion, persona, escena, conflicto o asociacion. " +
        "No asumas que estan conectados ni fuerces un patron. Si no hay " +
        "una continuidad clara, dilo en una frase breve." :
      "No menciones continuidad con otros suenos porque no se aporto " +
        "contexto reciente.",
    "Presenta posibilidades, no una verdad unica. Cierra con una nota " +
      "breve indicando que la lectura no es un diagnostico.",
  ].filter(Boolean).join("\n\n");

  return createTextResponse(apiKey, {
    model: MODEL_DEEP,
    reasoningEffort: REASONING_LOW,
    input,
    maxOutputTokens: OUTPUT_LIMITS.dreamInterpretation,
    onUsage,
  });
}

async function obtenerRespuestaChat(
    apiKey,
    mensajeUsuario,
    contextoPerfil = "",
    contextoConversacion = "",
    onUsage,
) {
  const input = [
    "Esta es la unica ampliacion permitida dentro de la interpretacion " +
      "del sueno. Responde a la duda o al nuevo detalle del usuario, " +
      "integra lo ya dicho y cierra sin invitar a mantener un chat abierto. " +
      "Ve directamente a lo nuevo, evita repetir la lectura inicial y " +
      "mantente entre 140 y 220 palabras.",
    contextoPerfil ? `Contexto del perfil:\n${contextoPerfil}` : "",
    contextoConversacion ?
      `Contexto previo de la conversacion:\n${contextoConversacion}` :
      "",
    `Mensaje del usuario:\n${mensajeUsuario}`,
  ].filter(Boolean).join("\n\n");

  return createTextResponse(apiKey, {
    model: MODEL_DEEP,
    reasoningEffort: REASONING_LOW,
    input,
    maxOutputTokens: OUTPUT_LIMITS.dreamFollowUp,
    onUsage,
  });
}

async function obtenerResumenInterpretacion(
    apiKey,
    interpretacionCompleta,
    onUsage,
) {
  const text = await createTextResponse(apiKey, {
    model: MODEL_FAST,
    reasoningEffort: REASONING_NONE,
    instructions:
      "Resume interpretaciones de suenos en titulos breves, claros y no " +
      "clinicos. Responde solo el titulo, sin comillas.",
    input:
      "Resume la siguiente interpretacion del sueno en una sola linea, " +
      "como un titulo atractivo y representativo:\n\n" +
      interpretacionCompleta,
    maxOutputTokens: OUTPUT_LIMITS.interpretationSummary,
    onUsage,
  });

  return text.replace(/^["']|["']$/g, "").trim();
}

function parseJsonArray(text) {
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) return [];

    try {
      const parsed = JSON.parse(match[0]);
      return Array.isArray(parsed) ? parsed : [];
    } catch (nestedError) {
      return [];
    }
  }
}

async function obtenerEmocionesDesdeContexto(
    apiKey,
    descripcion,
    contextoPerfil,
    onUsage,
) {
  const prompt = `
Usando la siguiente descripcion de un sueno y el contexto emocional del usuario,
identifica las emociones predominantes experimentadas por la persona.
Devuelve unicamente un array JSON valido con un maximo de 5 emociones
principales, en minusculas y de una sola palabra cada una.

Ejemplo: ["miedo", "tristeza", "esperanza", "culpa"]

Contexto del perfil:
${contextoPerfil}

Descripcion del sueno:
${descripcion}
  `.trim();

  const respuesta = await createTextResponse(apiKey, {
    model: MODEL_FAST,
    reasoningEffort: REASONING_NONE,
    instructions:
      "Identifica emociones predominantes y responde solo un array JSON " +
      "valido.",
    input: prompt,
    maxOutputTokens: OUTPUT_LIMITS.dreamEmotions,
    onUsage,
  });

  return parseJsonArray(respuesta)
      .map((emocion) => String(emocion).trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 5);
}

async function obtenerPatronEmocional(
    apiKey,
    suenos,
    periodo = "",
    onUsage,
) {
  const prompt =
    "Analiza los siguientes registros recientes de suenos y encuentra " +
    "patrones " +
    "emocionales comunes. No lo presentes como diagnostico. Distingue entre " +
    "evidencias observadas, hipotesis posibles, cambios a lo largo del " +
    "periodo y preguntas de reflexion. Cita ejemplos concretos por fecha o " +
    "resumen para que el usuario pueda revisar la evidencia. Da mas peso a " +
    "emociones, asociaciones y reflexiones confirmadas por el usuario que a " +
    "inferencias automaticas. No afirmes patrones de comportamiento si los " +
    "registros solo permiten observar emociones o temas. Si los datos son " +
    "pocos, dilo con " +
    "claridad y baja la confianza de la lectura. Mantente en un maximo " +
    "aproximado de 650 palabras.\n\n" +
    (periodo ? `Periodo analizado: ${periodo}\n\n` : "") +
    `${suenos.join("\n\n---\n\n")}`;

  return createTextResponse(apiKey, {
    model: MODEL_DEEP,
    reasoningEffort: REASONING_LOW,
    input: prompt,
    maxOutputTokens: OUTPUT_LIMITS.monthlyPattern,
    onUsage,
  });
}

async function obtenerLecturaNatalChina(
    apiKey,
    chart,
    fallbackReading,
    onUsage,
) {
  const input = [
    "Crea una lectura natal simbolica completa usando solo este calculo:",
    JSON.stringify(chart),
    "La lectura debe explicar el signo principal, su elemento y el maestro " +
      "del dia, y distinguir recursos de posibles excesos. No presentes el " +
      "balance de elementos como diagnostico ni como una medicion cientifica.",
    "Cada texto debe ser concreto y no repetirse. Las preguntas finales " +
      "deben poder responderse desde la experiencia actual del usuario.",
    "Si algun dato es incompleto, conserva exactamente las limitaciones del " +
      "calculo. Como referencia de tono y respaldo ante ambiguedades:",
    JSON.stringify(fallbackReading),
  ].join("\n\n");

  return createStructuredResponse(apiKey, {
    instructions: CHINESE_ASTROLOGY_PROMPT,
    input,
    maxOutputTokens: OUTPUT_LIMITS.chineseNatal,
    name: "chinese_natal_reading",
    onUsage,
    schema: CHINESE_NATAL_SCHEMA,
  });
}

async function obtenerLecturaDiariaChina(
    apiKey,
    context,
    fallbackReading,
    onUsage,
) {
  const input = [
    "Redacta la lectura simbolica de hoy usando solo este contexto calculado:",
    JSON.stringify(context),
    "Manten cada apartado entre una y tres frases. La microaccion debe durar " +
      "entre uno y tres minutos, no requerir compras y no prometer resultados.",
    "No conviertas contraste o friccion en peligro. No deduzcas hechos sobre " +
      "la pareja, el trabajo, el cuerpo o el dinero del usuario.",
    "Como referencia de tono y respaldo ante ambiguedades:",
    JSON.stringify(fallbackReading),
  ].join("\n\n");

  return createStructuredResponse(apiKey, {
    instructions: CHINESE_ASTROLOGY_PROMPT,
    input,
    maxOutputTokens: OUTPUT_LIMITS.chineseDaily,
    name: "chinese_daily_reading",
    onUsage,
    schema: CHINESE_DAILY_SCHEMA,
  });
}

async function obtenerLecturaNumerologica(
    apiKey,
    chart,
    fallbackReading,
    onUsage,
) {
  const input = [
    "Crea una lectura numerologica completa usando solo esta carta derivada:",
    JSON.stringify(chart),
    "Explica de forma diferenciada todos los numeros recibidos: camino de " +
      "vida, expresion, impulso del alma, personalidad, nacimiento, " +
      "madurez y, " +
      "si existe, nombre habitual. Usa los numeros compuestos solo como un " +
      "matiz del recorrido del calculo; no introduzcas deuda karmica, vidas " +
      "pasadas ni afirmaciones fatalistas.",
    "Haz que el enfoque elegido se note en la sintesis, al menos una " +
      "fortaleza, " +
      "una tension y una pregunta final. Explica que el ano personal empieza " +
      "el 1 de enero y que los ciclos temporales se reducen del 1 al 9.",
    "Cada apartado debe aportar algo distinto. Evita repetir listas de " +
      "rasgos " +
      "o presentar un numero como una identidad fija.",
    "Usa este respaldo editorial como referencia de prudencia y metodo:",
    JSON.stringify(fallbackReading),
    "No deduzcas ni solicites el nombre o la fecha originales.",
  ].join("\n\n");

  return createStructuredResponse(apiKey, {
    instructions: NUMEROLOGY_PROMPT,
    input,
    maxOutputTokens: OUTPUT_LIMITS.numerology,
    name: "numerology_reading",
    onUsage,
    schema: NUMEROLOGY_SCHEMA,
  });
}

module.exports = {
  obtenerLecturaDiariaChina,
  obtenerLecturaNatalChina,
  obtenerLecturaNumerologica,
  obtenerInterpretacionSueno,
  obtenerRespuestaChat,
  obtenerResumenInterpretacion,
  obtenerEmocionesDesdeContexto,
  obtenerPatronEmocional,
};
