export const PROFILE_RESPONSE_MAX_LENGTH = 12000;

export const PROFILE_QUESTIONS = [
  {
    key: 'pregunta1',
    pregunta: '¿Cómo te has estado sintiendo últimamente?',
  },
  {
    key: 'pregunta2',
    pregunta: '¿Hay algo que te preocupe o te cause estrés ahora mismo?',
  },
  {
    key: 'pregunta3',
    pregunta: '¿Qué sueles hacer cuando sientes tristeza o frustración?',
  },
  {
    key: 'pregunta4',
    pregunta: '¿En qué momentos del día te sientes más tranquilo/a o en paz?',
  },
  {
    key: 'pregunta5',
    pregunta: '¿Te resulta fácil hablar de lo que sientes con otras personas? ¿Por qué?',
  },
  {
    key: 'pregunta6',
    pregunta: '¿Cómo te sientes con tus amigos y familiares?',
  },
  {
    key: 'pregunta7',
    pregunta: '¿Hay alguna experiencia del pasado que quieras compartir porque crees que influye en cómo te sientes hoy?',
  },
];

export const createEmptyProfileResponses = () =>
  PROFILE_QUESTIONS.reduce((responses, { key }) => ({
    ...responses,
    [key]: '',
  }), {});

export const buildProfileSnapshot = (respuestas = {}) =>
  PROFILE_QUESTIONS
    .map(({ pregunta, key }) => ({
      key,
      pregunta,
      respuesta: respuestas[key]?.trim() || '',
    }))
    .filter(item => item.respuesta);

export const buildProfileContext = (profileSnapshot) => {
  if (!profileSnapshot.length) return '';

  return [
    'Contexto del perfil:',
    ...profileSnapshot.map((item, index) =>
      `Pregunta ${index + 1}: ${item.pregunta}\nRespuesta: ${item.respuesta}`
    ),
  ].join('\n');
};
