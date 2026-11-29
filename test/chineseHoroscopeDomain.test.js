import assert from 'node:assert/strict';
import {
  birthDateInputToIso,
  formatBirthDateInput,
  getPersonalDailyInsight,
} from '../src/domain/chineseHoroscope.js';

assert.equal(formatBirthDateInput('15061990'), '15/06/1990');
assert.equal(formatBirthDateInput('1990-06-15'), '15/06/1990');
assert.equal(
  birthDateInputToIso('15/06/1990', new Date('2026-11-29T12:00:00Z')),
  '1990-06-15'
);
assert.equal(birthDateInputToIso('31/02/1990'), '');

const chart = {
  dayMaster: { element: 'Madera', elementId: 'wood', polarity: 'yang' },
};
const support = getPersonalDailyInsight(chart, {
  day: { element: 'Agua', elementId: 'water' },
});
const expression = getPersonalDailyInsight(chart, {
  day: { element: 'Fuego', elementId: 'fire' },
});

assert.equal(support.label, 'Energía de apoyo');
assert.equal(expression.label, 'Energía de expresión');
assert.equal(getPersonalDailyInsight({}, {}), null);

console.log('Chinese horoscope domain checks passed.');
