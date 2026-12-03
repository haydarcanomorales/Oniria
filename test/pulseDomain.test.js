import assert from 'node:assert/strict';
import {
  buildPulseWeeklyReview,
  createPulseRecord,
  getPulseAction,
  getPulseDateKey,
  validatePulseDraft,
} from '../src/domain/pulse.js';

const draft = {
  emotion: 'ansiedad',
  intensityBefore: 4,
  energy: 2,
  context: 'work',
  need: 'calm',
};

assert.equal(validatePulseDraft(draft).valid, true);
assert.equal(validatePulseDraft({ ...draft, emotion: '' }).reason, 'emotion');
assert.equal(getPulseDateKey(new Date(2026, 11, 3, 10)), '2026-12-03');
assert.deepEqual(
  getPulseAction({ need: 'calm', emotion: 'ansiedad', dateKey: '2026-12-03' }),
  getPulseAction({ need: 'calm', emotion: 'ansiedad', dateKey: '2026-12-03' })
);

const record = createPulseRecord(draft, {
  actionCompleted: true,
  intensityAfter: 2,
  helpful: 'yes',
  note: 'Me ayudó a bajar el ritmo.',
}, new Date(2026, 11, 3, 10));
assert.equal(record.dateKey, '2026-12-03');
assert.equal(record.intensityAfter, 2);
assert.equal(record.actionCompleted, true);

const review = buildPulseWeeklyReview([
  record,
  createPulseRecord(draft, { actionCompleted: true, intensityAfter: 3, helpful: 'partly' }, new Date(2026, 11, 2, 10)),
  createPulseRecord({ ...draft, emotion: 'cansancio' }, { actionCompleted: false }, new Date(2026, 11, 1, 10)),
], new Date(2026, 11, 3, 12));
assert.equal(review.enoughData, true);
assert.equal(review.observationCount, 3);
assert.equal(review.dominantEmotion, 'Ansiedad');
assert.equal(review.averageIntensityChange, -1.5);

console.log('Pulse domain checks passed.');
