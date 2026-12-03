import * as Astronomy from 'astronomy-engine';

export const PERSONAL_SKY_CALCULATION_VERSION = 'tropical_astronomy_engine_v1';
export const PERSONAL_SKY_CONTENT_VERSION = 1;

const SIGNS = [
  { id: 'aries', label: 'Aries', gift: 'iniciativa', growth: 'regular el impulso' },
  { id: 'taurus', label: 'Tauro', gift: 'constancia', growth: 'aceptar el cambio' },
  { id: 'gemini', label: 'Géminis', gift: 'curiosidad', growth: 'sostener el foco' },
  { id: 'cancer', label: 'Cáncer', gift: 'cuidado', growth: 'proteger sin cerrarse' },
  { id: 'leo', label: 'Leo', gift: 'expresión', growth: 'compartir el centro' },
  { id: 'virgo', label: 'Virgo', gift: 'discernimiento', growth: 'soltar la perfección' },
  { id: 'libra', label: 'Libra', gift: 'reciprocidad', growth: 'decidir sin perderse' },
  { id: 'scorpio', label: 'Escorpio', gift: 'profundidad', growth: 'confiar sin controlar' },
  { id: 'sagittarius', label: 'Sagitario', gift: 'perspectiva', growth: 'atender los matices' },
  { id: 'capricorn', label: 'Capricornio', gift: 'responsabilidad', growth: 'descansar sin culpa' },
  { id: 'aquarius', label: 'Acuario', gift: 'originalidad', growth: 'seguir conectado' },
  { id: 'pisces', label: 'Piscis', gift: 'sensibilidad', growth: 'poner límites claros' },
];

const PLANETS = [
  { id: 'sun', body: Astronomy.Body.Sun, label: 'Sol', focus: 'identidad y dirección consciente', weight: 5 },
  { id: 'moon', body: Astronomy.Body.Moon, label: 'Luna', focus: 'necesidades emocionales y refugio', weight: 5 },
  { id: 'mercury', body: Astronomy.Body.Mercury, label: 'Mercurio', focus: 'pensamiento, aprendizaje y palabra', weight: 4 },
  { id: 'venus', body: Astronomy.Body.Venus, label: 'Venus', focus: 'vínculos, valores y placer', weight: 4 },
  { id: 'mars', body: Astronomy.Body.Mars, label: 'Marte', focus: 'deseo, acción y límites', weight: 4 },
  { id: 'jupiter', body: Astronomy.Body.Jupiter, label: 'Júpiter', focus: 'expansión, confianza y sentido', weight: 3 },
  { id: 'saturn', body: Astronomy.Body.Saturn, label: 'Saturno', focus: 'estructura, compromiso y límites', weight: 4 },
  { id: 'uranus', body: Astronomy.Body.Uranus, label: 'Urano', focus: 'cambio, libertad y ruptura de hábitos', weight: 2 },
  { id: 'neptune', body: Astronomy.Body.Neptune, label: 'Neptuno', focus: 'imaginación, sensibilidad e idealización', weight: 2 },
  { id: 'pluto', body: Astronomy.Body.Pluto, label: 'Plutón', focus: 'transformación, poder y regeneración', weight: 2 },
];

const ASPECTS = [
  { id: 'conjunction', angle: 0, label: 'conjunción', nature: 'concentración', orb: 7 },
  { id: 'sextile', angle: 60, label: 'sextil', nature: 'oportunidad', orb: 4 },
  { id: 'square', angle: 90, label: 'cuadratura', nature: 'fricción creativa', orb: 6 },
  { id: 'trine', angle: 120, label: 'trígono', nature: 'fluidez', orb: 6 },
  { id: 'opposition', angle: 180, label: 'oposición', nature: 'polaridad', orb: 7 },
];

const TRANSIT_ORBS = {
  moon: 2.5,
  sun: 2,
  mercury: 2,
  venus: 2,
  mars: 2,
  jupiter: 1.5,
  saturn: 1.5,
  uranus: 1.25,
  neptune: 1.25,
  pluto: 1.25,
};

const pad = value => String(value).padStart(2, '0');
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const toRadians = degrees => degrees * Math.PI / 180;
const toDegrees = radians => radians * 180 / Math.PI;
const normalizeDegrees = value => ((value % 360) + 360) % 360;
const signedDegrees = value => {
  const normalized = normalizeDegrees(value);
  return normalized > 180 ? normalized - 360 : normalized;
};

export const getSkyDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const formatUtcOffset = minutes => {
  const value = Number(minutes);
  if (!Number.isFinite(value)) return '';
  const sign = value >= 0 ? '+' : '-';
  const absolute = Math.abs(Math.round(value));
  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
};

export const parseUtcOffset = value => {
  const match = /^([+-])(\d{2}):([0-5]\d)$/.exec(String(value || '').trim());
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  const signed = match[1] === '-' ? -minutes : minutes;
  return signed >= -720 && signed <= 840 ? signed : null;
};

const parseBirthDate = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return null;
  return { year, month, day };
};

const parseBirthTime = value => {
  if (!value) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value));
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
};

export const validatePersonalSkyProfile = profile => {
  const birth = parseBirthDate(profile?.birthDate);
  if (!birth) return { valid: false, reason: 'invalid-birth-date' };
  const birthTime = String(profile?.birthTime || '').trim();
  const time = parseBirthTime(birthTime);
  if (birthTime && !time) return { valid: false, reason: 'invalid-birth-time' };

  let utcOffsetMinutes = null;
  if (time) {
    const rawOffset = profile?.utcOffsetMinutes;
    utcOffsetMinutes = Number.isFinite(Number(rawOffset))
      ? Number(rawOffset)
      : parseUtcOffset(profile?.utcOffset);
    if (
      !Number.isInteger(utcOffsetMinutes) ||
      utcOffsetMinutes < -720 ||
      utcOffsetMinutes > 840
    ) return { valid: false, reason: 'invalid-utc-offset' };
  }

  const rawLatitude = String(profile?.latitude ?? '').trim();
  const rawLongitude = String(profile?.longitude ?? '').trim();
  const hasCoordinates = rawLatitude !== '' || rawLongitude !== '';
  const latitude = rawLatitude === '' ? null : Number(rawLatitude.replace(',', '.'));
  const longitude = rawLongitude === '' ? null : Number(rawLongitude.replace(',', '.'));
  if (
    hasCoordinates &&
    (
      !Number.isFinite(latitude) || latitude <= -90 || latitude >= 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    )
  ) return { valid: false, reason: 'invalid-coordinates' };
  if (hasCoordinates && !time) {
    return { valid: false, reason: 'coordinates-without-time' };
  }

  const normalized = {
    birthDate: profile.birthDate,
    birthTime: time ? birthTime : '',
    utcOffsetMinutes,
    birthPlace: String(profile?.birthPlace || '').trim().slice(0, 100),
    latitude: hasCoordinates ? latitude : null,
    longitude: hasCoordinates ? longitude : null,
  };
  return { valid: true, profile: normalized };
};

export const getBirthMomentUtc = profile => {
  const validation = validatePersonalSkyProfile(profile);
  if (!validation.valid) throw new Error(`Perfil natal no válido: ${validation.reason}.`);
  const birth = parseBirthDate(validation.profile.birthDate);
  const time = parseBirthTime(validation.profile.birthTime);
  if (!time) return new Date(Date.UTC(birth.year, birth.month - 1, birth.day, 12));
  return new Date(
    Date.UTC(birth.year, birth.month - 1, birth.day, time.hour, time.minute) -
      validation.profile.utcOffsetMinutes * 60 * 1000
  );
};

const getLongitude = (planet, date) => {
  if (planet.id === 'sun') return Astronomy.SunPosition(date).elon;
  if (planet.id === 'moon') return Astronomy.EclipticGeoMoon(date).lon;
  return Astronomy.Ecliptic(
    Astronomy.GeoVector(planet.body, date, true)
  ).elon;
};

const getSignPosition = longitude => {
  const normalized = normalizeDegrees(longitude);
  const signIndex = Math.floor(normalized / 30);
  return {
    sign: SIGNS[signIndex],
    signIndex,
    degree: Math.floor(normalized % 30),
    minute: Math.floor(((normalized % 30) % 1) * 60),
  };
};

const calculateAscendant = (date, latitude, longitude) => {
  const localSidereal = normalizeDegrees(Astronomy.SiderealTime(date) * 15 + longitude);
  const obliquity = Astronomy.e_tilt(Astronomy.MakeTime(date)).tobl;
  const theta = toRadians(localSidereal);
  const epsilon = toRadians(obliquity);
  const phi = toRadians(latitude);
  return normalizeDegrees(toDegrees(Math.atan2(
    -Math.cos(theta),
    Math.sin(theta) * Math.cos(epsilon) + Math.tan(phi) * Math.sin(epsilon)
  )) + 180);
};

const getAngularSeparation = (first, second) => {
  const difference = Math.abs(normalizeDegrees(first) - normalizeDegrees(second));
  return difference > 180 ? 360 - difference : difference;
};

const getNearestAspect = (first, second) => {
  const separation = getAngularSeparation(first, second);
  return ASPECTS.map(aspect => ({
    ...aspect,
    separation,
    orbDistance: Math.abs(separation - aspect.angle),
  })).sort((a, b) => a.orbDistance - b.orbDistance)[0];
};

const calculateNatalAspects = positions => {
  const aspects = [];
  for (let firstIndex = 0; firstIndex < positions.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < positions.length; secondIndex += 1) {
      const first = positions[firstIndex];
      const second = positions[secondIndex];
      if (first.weight <= 2 && second.weight <= 2) continue;
      const aspect = getNearestAspect(first.longitude, second.longitude);
      const orb = aspect.orb + (first.id === 'sun' || first.id === 'moon' || second.id === 'sun' || second.id === 'moon' ? 1 : 0);
      if (aspect.orbDistance > orb) continue;
      aspects.push({
        id: `${first.id}_${aspect.id}_${second.id}`,
        firstId: first.id,
        firstLabel: first.label,
        secondId: second.id,
        secondLabel: second.label,
        aspectId: aspect.id,
        aspectLabel: aspect.label,
        nature: aspect.nature,
        orb: Math.round(aspect.orbDistance * 10) / 10,
        score: first.weight + second.weight + (orb - aspect.orbDistance),
      });
    }
  }
  return aspects.sort((a, b) => b.score - a.score || a.orb - b.orb).slice(0, 12);
};

const positionToReading = position =>
  `${position.label} en ${position.signLabel} combina ${position.focus} con una cualidad de ${position.signGift}. Su contrapunto consiste en ${position.signGrowth}.`;

export const calculatePersonalSkyChart = profileInput => {
  const validation = validatePersonalSkyProfile(profileInput);
  if (!validation.valid) throw new Error(`Perfil natal no válido: ${validation.reason}.`);
  const profile = validation.profile;
  const birthMomentUtc = getBirthMomentUtc(profile);
  const hasExactTime = Boolean(profile.birthTime);
  const hasLocation = hasExactTime && profile.latitude !== null && profile.longitude !== null;
  const positions = PLANETS.map(planet => {
    const longitude = getLongitude(planet, birthMomentUtc);
    const signPosition = getSignPosition(longitude);
    const longitudeTomorrow = getLongitude(
      planet,
      new Date(birthMomentUtc.getTime() + 24 * 60 * 60 * 1000)
    );
    return {
      id: planet.id,
      label: planet.label,
      focus: planet.focus,
      weight: planet.weight,
      longitude: Math.round(normalizeDegrees(longitude) * 1000) / 1000,
      signId: signPosition.sign.id,
      signLabel: signPosition.sign.label,
      signGift: signPosition.sign.gift,
      signGrowth: signPosition.sign.growth,
      degree: signPosition.degree,
      minute: signPosition.minute,
      retrograde: signedDegrees(longitudeTomorrow - longitude) < 0,
    };
  });

  let ascendant = null;
  if (hasLocation) {
    const longitude = calculateAscendant(
      birthMomentUtc,
      profile.latitude,
      profile.longitude
    );
    const signPosition = getSignPosition(longitude);
    ascendant = {
      id: 'ascendant',
      label: 'Ascendente',
      focus: 'forma de entrar en las situaciones y primera impresión',
      weight: 5,
      longitude: Math.round(longitude * 1000) / 1000,
      signId: signPosition.sign.id,
      signLabel: signPosition.sign.label,
      signGift: signPosition.sign.gift,
      signGrowth: signPosition.sign.growth,
      degree: signPosition.degree,
      minute: signPosition.minute,
    };
    positions.forEach(position => {
      position.house = ((SIGNS.findIndex(sign => sign.id === position.signId) - signPosition.signIndex + 12) % 12) + 1;
    });
  }

  const aspects = calculateNatalAspects(positions);
  const positionMap = Object.fromEntries(positions.map(position => [position.id, position]));
  const corePositions = [positionMap.sun, positionMap.moon, ascendant].filter(Boolean);
  const coreSummary = corePositions.map(positionToReading);

  return {
    calculationVersion: PERSONAL_SKY_CALCULATION_VERSION,
    contentVersion: PERSONAL_SKY_CONTENT_VERSION,
    zodiac: 'tropical',
    houseSystem: ascendant ? 'whole_sign' : null,
    calculatedAt: Date.now(),
    birthMomentUtc: birthMomentUtc.toISOString(),
    completeness: hasLocation ? 'time_and_location' : hasExactTime ? 'time_only' : 'date_only',
    positions,
    ascendant,
    aspects,
    reading: {
      title: ascendant
        ? `Tu cielo natal: ${positionMap.sun.signLabel}, ${positionMap.moon.signLabel} y ascendente ${ascendant.signLabel}`
        : `Tu cielo natal: Sol en ${positionMap.sun.signLabel} y Luna en ${positionMap.moon.signLabel}`,
      summary: coreSummary.join(' '),
      coreThemes: coreSummary,
      aspectThemes: aspects.slice(0, 5).map(aspect =>
        `${aspect.firstLabel} en ${aspect.aspectLabel} con ${aspect.secondLabel}: una dinámica de ${aspect.nature} entre ambas funciones.`
      ),
      methodNote: ascendant
        ? 'Carta tropical calculada astronómicamente. Las casas usan el sistema de signo completo. La interpretación es simbólica y no demuestra rasgos ni predice hechos.'
        : hasExactTime
          ? 'Carta tropical calculada con hora y desfase UTC. Sin coordenadas no se calculan Ascendente ni casas. La interpretación es simbólica.'
          : 'Carta tropical calculada al mediodía UTC porque no se aportó hora. La Luna puede cambiar de posición ese día y no se calculan Ascendente ni casas.',
    },
  };
};

const getTransitPointLongitude = (point, date) => {
  const planet = PLANETS.find(item => item.id === point.id);
  return planet ? getLongitude(planet, date) : point.longitude;
};

const getTransitOrbAt = (transitPlanet, natalPoint, aspect, date) => {
  const longitude = getLongitude(transitPlanet, date);
  return Math.abs(
    getAngularSeparation(longitude, natalPoint.longitude) - aspect.angle
  );
};

const findTransitWindow = (transitPlanet, natalPoint, aspect, referenceDate, allowedOrb) => {
  const stepHours = transitPlanet.id === 'moon' ? 3 :
    ['sun', 'mercury', 'venus', 'mars'].includes(transitPlanet.id) ? 12 : 24;
  const maxSteps = transitPlanet.id === 'moon' ? 16 :
    ['sun', 'mercury', 'venus', 'mars'].includes(transitPlanet.id) ? 24 : 45;
  const stepMs = stepHours * 60 * 60 * 1000;
  const findBoundary = direction => {
    let boundary = referenceDate;
    for (let index = 1; index <= maxSteps; index += 1) {
      const candidate = new Date(referenceDate.getTime() + direction * index * stepMs);
      if (getTransitOrbAt(transitPlanet, natalPoint, aspect, candidate) > allowedOrb) break;
      boundary = candidate;
    }
    return boundary;
  };
  return {
    startsOn: getSkyDateKey(findBoundary(-1)),
    endsOn: getSkyDateKey(findBoundary(1)),
  };
};

const buildTransitCopy = (transitPlanet, natalPoint, aspect) => {
  const challenging = aspect.id === 'square' || aspect.id === 'opposition';
  const concentrated = aspect.id === 'conjunction';
  const tone = challenging
    ? 'puede volver visible una tensión que merece espacio antes de actuar'
    : concentrated
      ? 'concentra la atención y puede hacer más evidente este tema'
      : 'puede facilitar una manera distinta de ensayar este tema';
  return {
    overview: `${transitPlanet.label} en ${aspect.label} con tu ${natalPoint.label} natal relaciona ${transitPlanet.focus} con ${natalPoint.focus}. Simbólicamente, ${tone}.`,
    reflectionQuestion: `¿Dónde notas hoy el encuentro entre ${transitPlanet.focus} y ${natalPoint.focus}, y qué parte procede de hechos observables?`,
    microAction: challenging
      ? 'Antes de responder, separa en una nota el hecho, tu interpretación y la necesidad que quieres cuidar.'
      : 'Elige una acción pequeña que exprese este tema y comprueba al final del día si te resultó útil.',
  };
};

export const buildPersonalSkyDailyInsight = (
  chart,
  referenceDate = new Date()
) => {
  if (!chart?.positions?.length) throw new Error('La carta personal no está disponible.');
  const calculationDate = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0,
    0
  );
  const natalPoints = [
    ...chart.positions.filter(position =>
      ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(position.id)
    ),
    ...(chart.ascendant ? [chart.ascendant] : []),
  ];
  const candidates = [];

  PLANETS.forEach(transitPlanet => {
    const transitLongitude = getLongitude(transitPlanet, calculationDate);
    natalPoints.forEach(natalPoint => {
      if (transitPlanet.id === natalPoint.id && transitPlanet.id === 'sun') return;
      const aspect = getNearestAspect(transitLongitude, natalPoint.longitude);
      const allowedOrb = TRANSIT_ORBS[transitPlanet.id];
      if (aspect.orbDistance > allowedOrb) return;
      const nextOrb = getTransitOrbAt(
        transitPlanet,
        natalPoint,
        aspect,
        new Date(calculationDate.getTime() + 6 * 60 * 60 * 1000)
      );
      candidates.push({
        transitPlanet,
        natalPoint,
        aspect,
        allowedOrb,
        applying: nextOrb < aspect.orbDistance,
        score: (allowedOrb - aspect.orbDistance) * 10 + natalPoint.weight + transitPlanet.weight,
      });
    });
  });

  candidates.sort((a, b) => b.score - a.score || a.aspect.orbDistance - b.aspect.orbDistance);
  const selected = candidates[0];
  const dateKey = getSkyDateKey(calculationDate);
  if (!selected) {
    const moonLongitude = getLongitude(
      PLANETS.find(planet => planet.id === 'moon'),
      calculationDate
    );
    const moonPosition = getSignPosition(moonLongitude);
    return {
      id: `${dateKey}_moon_${moonPosition.sign.id}`,
      dateKey,
      kind: 'moon_sign',
      headline: `Luna en ${moonPosition.sign.label}: observa ${moonPosition.sign.gift}`,
      overview: `Hoy no hay un aspecto principal dentro del orbe estricto usado por Lunentra. La Luna en ${moonPosition.sign.label} ofrece un tema colectivo breve relacionado con ${moonPosition.sign.gift}.`,
      reflectionQuestion: `¿Dónde puedes dar espacio a ${moonPosition.sign.gift} sin dejar de ${moonPosition.sign.growth}?`,
      microAction: 'Haz una observación concreta al final del día y marca si este lenguaje te resultó reconocible o no.',
      strength: 'background',
      startsOn: dateKey,
      endsOn: dateKey,
      methodNote: 'Clima lunar colectivo; no es una predicción ni un tránsito natal exacto.',
    };
  }

  const { transitPlanet, natalPoint, aspect, allowedOrb, applying } = selected;
  const copy = buildTransitCopy(transitPlanet, natalPoint, aspect);
  const window = findTransitWindow(
    transitPlanet,
    natalPoint,
    aspect,
    calculationDate,
    allowedOrb
  );
  const roundedOrb = Math.round(aspect.orbDistance * 10) / 10;
  return {
    id: `${dateKey}_${transitPlanet.id}_${aspect.id}_${natalPoint.id}`,
    dateKey,
    kind: 'natal_transit',
    headline: `${transitPlanet.label} en ${aspect.label} con tu ${natalPoint.label}`,
    ...copy,
    transitPlanetId: transitPlanet.id,
    transitPlanetLabel: transitPlanet.label,
    natalPointId: natalPoint.id,
    natalPointLabel: natalPoint.label,
    aspectId: aspect.id,
    aspectLabel: aspect.label,
    orb: roundedOrb,
    applying,
    strength: roundedOrb <= 0.5 ? 'exact' : roundedOrb <= 1.25 ? 'strong' : 'background',
    ...window,
    methodNote: `Aspecto tropical calculado con un orbe de ${allowedOrb}°. Está ${applying ? 'acercándose a' : 'separándose de'} su mayor exactitud. Es un lenguaje simbólico para observar, no una predicción.`,
  };
};

export const getPersonalSkyReferenceData = () => ({
  signs: SIGNS.map(sign => ({ ...sign })),
  planets: PLANETS.map(({ body, ...planet }) => ({ ...planet })),
  aspects: ASPECTS.map(aspect => ({ ...aspect })),
});

