import assert from 'node:assert/strict';
import {
  buildNumerologyFallback,
  buildNumerologyDailyInsight,
  buildNumerologyWeeklyReview,
  calculateNumerologyCycles,
  calculateNumerologyChart,
  getLetterValue,
  getPublicNumerologyChart,
  normalizeNumerologyName,
  reduceNumerologyNumber,
  validateNumerologyProfile,
} from '../src/domain/numerology.js';

assert.equal(normalizeNumerologyName('  María-José  Muñoz '), 'MARIA JOSE MUNOZ');
assert.equal(getLetterValue('A'), 1);
assert.equal(getLetterValue('I'), 9);
assert.equal(getLetterValue('J'), 1);
assert.equal(getLetterValue('Ñ'), 5);
assert.equal(reduceNumerologyNumber(29), 11);
assert.equal(reduceNumerologyNumber(38), 11);
assert.equal(reduceNumerologyNumber(33), 33);

const chart = calculateNumerologyChart({
  birthDate: '1990-06-15',
  birthName: 'Ana Cano',
  focus: 'relationships',
  preferredName: 'Ana C.',
}, { calendarYear: 2026 });

assert.equal(chart.core.lifePath, 4);
assert.equal(chart.core.birthday, 6);
assert.equal(chart.core.expression, 22);
assert.equal(chart.core.soulUrge, 9);
assert.equal(chart.core.personality, 4);
assert.equal(chart.core.maturity, 8);
assert.equal(chart.core.activeName, 1);
assert.equal(chart.cycle.personalYear, 4);
assert.equal(chart.cycle.personalYearCompound.display, '13/4');
assert.equal(chart.cycle.calendarYear, 2026);
assert.equal(chart.compounds.lifePath.display, '13/4');
assert.equal(chart.compounds.birthday.display, '15/6');
assert.equal(chart.compounds.expression.display, '22');
assert.equal(chart.compounds.maturity.display, '26/8');
assert.equal(chart.compounds.activeName.display, '10/1');
assert.equal(chart.completeness, 'birth_and_active_name');
assert.equal(chart.readingFocus, 'relationships');

const reading = buildNumerologyFallback(chart);
[
  'title',
  'summary',
  'coreSynthesis',
  'innerWorld',
  'outerExpression',
  'birthday',
  'maturity',
  'activeName',
  'relationships',
  'workCreativity',
  'personalCycle',
  'methodNote',
].forEach(key => assert.equal(typeof reading[key], 'string'));
assert.equal(reading.strengths.length, 3);
assert.equal(reading.growthEdges.length, 3);
assert.equal(reading.reflectionQuestions.length, 3);

const publicChart = getPublicNumerologyChart(chart);
assert.equal('details' in publicChart, false);
assert.equal(JSON.stringify(publicChart).includes('Ana'), false);
assert.equal(JSON.stringify(publicChart).includes('1990-06-15'), false);
assert.equal(publicChart.compounds.lifePath.display, '13/4');

const cycles = calculateNumerologyCycles(
  '1990-06-15',
  new Date(2026, 10, 30, 12, 0, 0)
);
assert.equal(cycles.dateKey, '2026-11-30');
assert.equal(cycles.personalYear, 4);
assert.equal(cycles.personalMonth, 6);
assert.equal(cycles.personalDay, 9);
assert.equal(cycles.personalDayCompound.display, '36/9');

const masterCycle = calculateNumerologyCycles(
  '1992-01-09',
  new Date(2026, 0, 10, 12, 0, 0)
);
assert.equal(masterCycle.personalYearCompound.display, '11/2');
assert.equal(masterCycle.personalYear, 2);

for (let month = 1; month <= 12; month += 1) {
  for (let day = 1; day <= 31; day += 1) {
    const birthDate = `1992-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    try {
      const cycle = calculateNumerologyCycles(
        birthDate,
        new Date(2026, 10, 30, 12, 0, 0)
      );
      assert.ok(cycle.personalYear >= 1 && cycle.personalYear <= 9);
      assert.ok(cycle.personalMonth >= 1 && cycle.personalMonth <= 9);
      assert.ok(cycle.personalDay >= 1 && cycle.personalDay <= 9);
    } catch (error) {
      if (!/No se pudieron calcular/.test(error.message)) throw error;
    }
  }
}

const daily = buildNumerologyDailyInsight(
  chart,
  '1990-06-15',
  new Date(2026, 10, 30, 12, 0, 0)
);
assert.equal(daily.cycle.personalDay, 9);
assert.equal(typeof daily.microAction, 'string');
assert.equal(typeof daily.reflectionQuestion, 'string');

const weekly = buildNumerologyWeeklyReview(chart, {
  '2026-11-30': {
    dateKey: '2026-11-30',
    note: 'He observado que necesito cerrar una tarea.',
    personalDay: 9,
    resonance: 'partly',
  },
}, new Date(2026, 10, 30, 12, 0, 0));
assert.equal(weekly.count, 1);
assert.match(weekly.summary, /una observación/);

assert.equal(validateNumerologyProfile({
  birthDate: '2030-01-01',
  birthName: 'Ana Cano',
}, new Date('2026-11-29T12:00:00Z')).valid, false);
assert.equal(validateNumerologyProfile({
  birthDate: '1990-01-01',
  birthName: 'Ae Io',
}).valid, true);
assert.equal(validateNumerologyProfile({
  birthDate: '1990-01-01',
  birthName: '李',
}).valid, false);
assert.equal(validateNumerologyProfile({
  birthDate: '1990-01-01',
  birthName: 'Lynn',
}).valid, true);
assert.throws(() => calculateNumerologyChart({
  birthDate: '1990-02-30',
  birthName: 'Ana Cano',
}));

console.log('Numerology domain checks passed.');
