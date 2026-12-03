import assert from 'node:assert/strict';
import { buildIntegratedMonthlyReview } from '../src/domain/integratedInsights.js';

const review = buildIntegratedMonthlyReview({
  referenceDate: new Date(2026, 11, 20, 12),
  pulses: [
    { dateKey: '2026-12-01', createdAt: new Date(2026, 11, 1, 10).getTime(), emotion: 'ansiedad' },
    { dateKey: '2026-12-02', createdAt: new Date(2026, 11, 2, 10).getTime(), emotion: 'calma' },
    { dateKey: '2026-12-03', createdAt: new Date(2026, 11, 3, 10).getTime(), emotion: 'ansiedad' },
  ],
  dreams: [
    { createdAt: Date.parse('2026-12-01T22:00:00Z'), emotions: ['miedo'] },
  ],
  skyReflections: {
    '2026-12-01': { dateKey: '2026-12-01', resonance: 'yes', natalPointId: 'moon' },
    '2026-12-04': { dateKey: '2026-12-04', resonance: 'no', natalPointId: 'sun' },
  },
  numerologyReflections: {
    '2026-12-02': { dateKey: '2026-12-02', resonance: 'partly', personalDay: 4 },
  },
  chineseDaily: {
    '2026-12-05': { reflection: 'Hoy observé paciencia.' },
  },
});

assert.equal(review.monthKey, '2026-12');
assert.equal(review.totals.pulses, 3);
assert.equal(review.totals.dreams, 1);
assert.equal(review.connections.find(item => item.id === 'pulse_sky').count, 1);
assert.equal(review.connections.find(item => item.id === 'pulse_dream').count, 1);
assert.equal(review.sky.topNatalPoint, 'moon');
assert.equal(review.observationDays, 5);
assert.equal(review.enoughData, true);

console.log('Integrated insights checks passed.');
