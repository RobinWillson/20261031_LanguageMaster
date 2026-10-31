import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schedule, newCardSchedule, previewIntervals, buildQueue, pickNext, dayStart, formatDelay, Rating, DEFAULT_SRS_CONFIG, MINUTE, DAY } from '../src/core/srs.js';

// Fixed local time: 2026-10-31 10:00
const NOW = new Date(2026, 9, 31, 10, 0, 0).getTime();
const noFuzz = { ...DEFAULT_SRS_CONFIG, fuzz: false };
const fresh = () => ({ id: 'c1', ...newCardSchedule(NOW) });

test('new card: Again → 1 minute learning step', () => {
  const next = schedule(fresh(), Rating.Again, NOW, noFuzz);
  assert.equal(next.state, 'learning');
  assert.equal(next.due - NOW, 1 * MINUTE);
});

test('new card: Hard → average of first two steps (5.5m)', () => {
  const next = schedule(fresh(), Rating.Hard, NOW, noFuzz);
  assert.equal(next.due - NOW, 5.5 * MINUTE);
});

test('new card: Good → second step (10m), then Good graduates to 1 day', () => {
  const step1 = schedule(fresh(), Rating.Good, NOW, noFuzz);
  assert.equal(step1.step, 1);
  assert.equal(step1.due - NOW, 10 * MINUTE);
  const grad = schedule({ id: 'c1', ...step1 }, Rating.Good, NOW + 10 * MINUTE, noFuzz);
  assert.equal(grad.state, 'review');
  assert.equal(grad.interval, 1);
  const expectedDue = new Date(dayStart(NOW, 4));
  expectedDue.setDate(expectedDue.getDate() + 1);
  assert.equal(grad.due, expectedDue.getTime());
});

test('new card: Easy graduates immediately to 4 days', () => {
  const next = schedule(fresh(), Rating.Easy, NOW, noFuzz);
  assert.equal(next.state, 'review');
  assert.equal(next.interval, 4);
});

test('review card intervals grow with ease and are ordered Hard < Good < Easy', () => {
  const card = { id: 'c2', state: 'review', step: 0, ease: 2.5, interval: 10, due: NOW, reps: 5, lapses: 0 };
  const hard = schedule(card, Rating.Hard, NOW, noFuzz);
  const good = schedule(card, Rating.Good, NOW, noFuzz);
  const easy = schedule(card, Rating.Easy, NOW, noFuzz);
  assert.equal(hard.interval, 12);
  assert.equal(good.interval, 25);
  assert.ok(easy.interval > good.interval);
  assert.equal(hard.ease, 2.35);
  assert.equal(good.ease, 2.5);
  assert.equal(easy.ease, 2.65);
});

test('review lapse → relearning, ease drops, then relearn graduates at 1 day', () => {
  const card = { id: 'c3', state: 'review', step: 0, ease: 2.5, interval: 30, due: NOW, reps: 8, lapses: 0 };
  const lapse = schedule(card, Rating.Again, NOW, noFuzz);
  assert.equal(lapse.state, 'relearning');
  assert.equal(lapse.lapses, 1);
  assert.equal(lapse.ease, 2.3);
  assert.equal(lapse.due - NOW, 10 * MINUTE);
  const back = schedule({ id: 'c3', ...lapse }, Rating.Good, NOW + 10 * MINUTE, noFuzz);
  assert.equal(back.state, 'review');
  assert.equal(back.interval, 1);
});

test('ease never drops below the minimum', () => {
  let card = { id: 'c4', state: 'review', step: 0, ease: 1.35, interval: 5, due: NOW, reps: 3, lapses: 0 };
  card = { id: 'c4', ...schedule(card, Rating.Again, NOW, noFuzz) };
  assert.equal(card.ease, 1.3);
});

test('fuzz is deterministic so previews match the committed result', () => {
  const card = { id: 'fuzzy', state: 'review', step: 0, ease: 2.5, interval: 20, due: NOW, reps: 6, lapses: 0 };
  const preview = previewIntervals(card, NOW);
  const committed = schedule(card, Rating.Good, NOW);
  assert.equal(preview[Rating.Good].interval, committed.interval);
});

test('previewIntervals labels for a new card', () => {
  const p = previewIntervals(fresh(), NOW, noFuzz);
  assert.deepEqual([p[1].label, p[2].label, p[3].label, p[4].label], ['1m', '5.5m'.replace('5.5m', '6m'), '10m', '4d']);
});

test('formatDelay formats months and years', () => {
  assert.equal(formatDelay(0, 45), '1.5mo');
  assert.equal(formatDelay(0, 730), '2y');
  assert.equal(formatDelay(3 * 60 * MINUTE), '3h');
});

test('dayStart respects the 04:00 rollover', () => {
  const at2am = new Date(2026, 9, 31, 2, 0).getTime();
  assert.equal(dayStart(at2am, 4), new Date(2026, 9, 30, 4, 0).getTime());
});

test('buildQueue respects limits and pickNext prioritises due learning cards', () => {
  const cards = [
    { id: 'n1', ...newCardSchedule(NOW), createdAt: 1 },
    { id: 'n2', ...newCardSchedule(NOW), createdAt: 2 },
    { id: 'r1', state: 'review', due: NOW - DAY, interval: 3, ease: 2.5, reps: 2 },
    { id: 'l1', state: 'learning', step: 1, due: NOW - MINUTE, ease: 2.5, reps: 1 },
    { id: 'future', state: 'review', due: NOW + 5 * DAY, interval: 6, ease: 2.5, reps: 3 },
  ];
  const q = buildQueue(cards, { now: NOW, newLimit: 1, reviewLimit: 100 });
  assert.equal(q.fresh.length, 1);
  assert.equal(q.review.length, 1);
  assert.equal(q.learning.length, 1);
  assert.equal(pickNext(q, NOW).card.id, 'l1');
});
