import assert from 'node:assert/strict';
import {
  buildPersonalSkyDailyInsight,
  calculatePersonalSkyChart,
  formatUtcOffset,
  getBirthMomentUtc,
  parseUtcOffset,
  validatePersonalSkyProfile,
} from '../src/domain/personalSky.js';

assert.equal(parseUtcOffset('+01:00'), 60);
assert.equal(parseUtcOffset('-05:30'), -330);
assert.equal(parseUtcOffset('01:00'), null);
assert.equal(formatUtcOffset(-330), '-05:30');

const profile = {
  birthDate: '1990-06-15',
  birthTime: '09:30',
  utcOffset: '+02:00',
  birthPlace: 'Madrid',
  latitude: '40.4168',
  longitude: '-3.7038',
};
assert.equal(validatePersonalSkyProfile(profile).valid, true);
assert.equal(
  getBirthMomentUtc(profile).toISOString(),
  '1990-06-15T07:30:00.000Z'
);

const chart = calculatePersonalSkyChart(profile);
assert.equal(chart.positions.length, 10);
assert.equal(chart.completeness, 'time_and_location');
assert.equal(chart.houseSystem, 'whole_sign');
assert.ok(chart.ascendant);
assert.ok(chart.positions.every(position => position.longitude >= 0 && position.longitude < 360));
assert.ok(chart.positions.every(position => position.house >= 1 && position.house <= 12));
assert.ok(chart.aspects.length > 0);

const dateOnly = calculatePersonalSkyChart({ birthDate: '1990-06-15' });
assert.equal(dateOnly.completeness, 'date_only');
assert.equal(dateOnly.ascendant, null);

const referenceChart = calculatePersonalSkyChart({
  birthDate: '2000-01-01',
  birthTime: '12:00',
  utcOffset: '+00:00',
  birthPlace: 'Greenwich',
  latitude: '51.4779',
  longitude: '0',
});
assert.ok(Math.abs(referenceChart.positions.find(item => item.id === 'sun').longitude - 280.369) < 0.01);
assert.ok(Math.abs(referenceChart.ascendant.longitude - 24.266) < 0.05);
assert.equal(referenceChart.ascendant.signLabel, 'Aries');

const daily = buildPersonalSkyDailyInsight(chart, new Date('2026-12-03T12:00:00Z'));
assert.equal(daily.dateKey, '2026-12-03');
assert.equal(typeof daily.headline, 'string');
assert.equal(typeof daily.reflectionQuestion, 'string');
assert.equal(typeof daily.methodNote, 'string');
assert.ok(['natal_transit', 'moon_sign'].includes(daily.kind));
const sameLocalDay = buildPersonalSkyDailyInsight(
  chart,
  new Date(2026, 11, 3, 23, 45, 0)
);
const sameLocalMorning = buildPersonalSkyDailyInsight(
  chart,
  new Date(2026, 11, 3, 6, 15, 0)
);
assert.equal(sameLocalDay.id, sameLocalMorning.id);

console.log('Personal sky domain checks passed.');
