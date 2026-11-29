const ELEMENT_GENERATES = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood',
};

const ELEMENT_CONTROLS = {
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
  metal: 'wood',
};

const getLocalDateKey = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatBirthDateInput = value => {
  const text = String(value || '').trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;

  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

export const birthDateInputToIso = (value, now = new Date()) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || ''));
  if (!match) return '';

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const iso = `${match[3]}-${match[2]}-${match[1]}`;

  if (
    year < 1900 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    iso > getLocalDateKey(now)
  ) {
    return '';
  }

  return iso;
};

export const formatChineseDateKey = dateKey => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!match) return String(dateKey || '');
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  ).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
  });
};

export const getPersonalDailyInsight = (chart, context) => {
  const master = chart?.dayMaster;
  const day = context?.day;
  if (!master?.elementId || !day?.elementId) return null;

  const prefix = `Tu maestro del día es ${master.element} ${master.polarity}`;
  if (master.elementId === day.elementId) {
    return {
      label: 'Resonancia elemental',
      text: `${prefix}. Al coincidir con el elemento ${day.element} de hoy, sus cualidades pueden sentirse más visibles; úsalas con intención y sin forzar el ritmo.`,
    };
  }

  if (ELEMENT_GENERATES[day.elementId] === master.elementId) {
    return {
      label: 'Energía de apoyo',
      text: `${prefix}. En el ciclo simbólico de los elementos, ${day.element} alimenta a ${master.element}; puede ser un buen momento para reconocer apoyos y recibir antes de exigirte más.`,
    };
  }

  if (ELEMENT_GENERATES[master.elementId] === day.elementId) {
    return {
      label: 'Energía de expresión',
      text: `${prefix}. Simbólicamente, ${master.element} nutre a ${day.element}; observa dónde conviene expresar una idea o convertir intención en una acción pequeña.`,
    };
  }

  if (ELEMENT_CONTROLS[day.elementId] === master.elementId) {
    return {
      label: 'Energía de regulación',
      text: `${prefix}. La relación con ${day.element} invita a revisar límites y presión externa. Prioriza hechos, margen de maniobra y pausas antes de responder.`,
    };
  }

  return {
    label: 'Energía de dirección',
    text: `${prefix}. La relación con ${day.element} puede ayudarte a ordenar prioridades, siempre que dirección no se convierta en rigidez o exceso de control.`,
  };
};
