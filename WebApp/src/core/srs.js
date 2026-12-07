/**
 * Anki-style SM-2 scheduler.
 *
 * Card states:  new → learning → review ⇄ relearning
 * Ratings:      1 Again · 2 Hard · 3 Good · 4 Easy
 *
 * Pure module: every function takes `now` explicitly so it is deterministic
 * and unit-testable. Times are epoch milliseconds.
 */

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const Rating = Object.freeze({ Again: 1, Hard: 2, Good: 3, Easy: 4 });

export const DEFAULT_SRS_CONFIG = Object.freeze({
  learningSteps: [1, 10], // minutes
  relearningSteps: [10], // minutes
  graduatingInterval: 1, // days
  easyInterval: 4, // days
  startingEase: 2.5,
  minimumEase: 1.3,
  easyBonus: 1.3,
  hardMultiplier: 1.2,
  intervalModifier: 1.0,
  lapseMultiplier: 0, // new interval after a lapse = old * this (min 1 day)
  maximumInterval: 36500, // days
  rolloverHour: 4, // a "day" starts at 04:00 local time, like Anki
  fuzz: true,
});

/** Fresh scheduling fields for a newly created card. */
export function newCardSchedule(now, config = DEFAULT_SRS_CONFIG) {
  return {
    state: 'new',
    step: 0,
    ease: config.startingEase,
    interval: 0,
    due: now,
    reps: 0,
    lapses: 0,
    lastReview: null,
  };
}

/** Start of the scheduling day containing `now` (respects rollover hour). */
export function dayStart(now, rolloverHour = 4) {
  const d = new Date(now);
  d.setHours(rolloverHour, 0, 0, 0);
  if (d.getTime() > now) d.setDate(d.getDate() - 1);
  return d.getTime();
}

/** Due timestamp for a review card `days` scheduling-days from now. */
function dueInDays(now, days, rolloverHour) {
  const d = new Date(dayStart(now, rolloverHour));
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Small deterministic hash so preview and committed intervals match. */
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** Anki-like fuzz to spread out cards imported in bulk. */
function applyFuzz(interval, seedKey, config) {
  if (!config.fuzz || interval < 3) return interval;
  const range = interval < 7 ? 1 : interval < 30 ? Math.max(2, Math.round(interval * 0.15)) : Math.max(4, Math.round(interval * 0.05));
  const offset = Math.round((hashSeed(seedKey) * 2 - 1) * range);
  return Math.max(2, interval + offset);
}

function clampInterval(days, config) {
  return Math.min(config.maximumInterval, Math.max(1, Math.round(days)));
}

/** Delay for "Hard" while in (re)learning steps — Anki's rule. */
function hardStepDelay(steps, step) {
  const current = steps[Math.min(step, steps.length - 1)];
  if (step === 0 && steps.length > 1) return (steps[0] + steps[1]) / 2;
  if (step === 0 && steps.length === 1) return Math.min(current * 1.5, current + 24 * 60);
  return current;
}

/**
 * Computes the next scheduling state for a card. Does not mutate input.
 * @param {object} card card with scheduling fields (see newCardSchedule)
 * @param {1|2|3|4} rating
 * @param {number} now epoch ms
 * @param {object} [config]
 * @returns {object} new scheduling fields
 */
export function schedule(card, rating, now, config = DEFAULT_SRS_CONFIG) {
  const cfg = { ...DEFAULT_SRS_CONFIG, ...config };
  const seed = `${card.id ?? ''}:${card.reps ?? 0}:${rating}`;
  const next = {
    state: card.state ?? 'new',
    step: card.step ?? 0,
    ease: card.ease ?? cfg.startingEase,
    interval: card.interval ?? 0,
    due: card.due ?? now,
    reps: (card.reps ?? 0) + 1,
    lapses: card.lapses ?? 0,
    lastReview: now,
  };

  const graduate = (days) => {
    const interval = clampInterval(applyFuzz(days, seed, cfg), cfg);
    next.state = 'review';
    next.step = 0;
    next.interval = interval;
    next.due = dueInDays(now, interval, cfg.rolloverHour);
  };

  const stepTo = (minutes) => {
    next.due = now + Math.round(minutes * MINUTE);
  };

  if (next.state === 'new' || next.state === 'learning') {
    const steps = cfg.learningSteps.length ? cfg.learningSteps : [1];
    next.state = 'learning';
    switch (rating) {
      case Rating.Again:
        next.step = 0;
        stepTo(steps[0]);
        break;
      case Rating.Hard:
        stepTo(hardStepDelay(steps, next.step));
        break;
      case Rating.Good:
        if (next.step + 1 >= steps.length) graduate(cfg.graduatingInterval);
        else {
          next.step += 1;
          stepTo(steps[next.step]);
        }
        break;
      case Rating.Easy:
        graduate(cfg.easyInterval);
        break;
      default:
        throw new RangeError(`Unknown rating: ${rating}`);
    }
    return next;
  }

  if (next.state === 'relearning') {
    const steps = cfg.relearningSteps.length ? cfg.relearningSteps : [10];
    switch (rating) {
      case Rating.Again:
        next.step = 0;
        stepTo(steps[0]);
        break;
      case Rating.Hard:
        stepTo(hardStepDelay(steps, next.step));
        break;
      case Rating.Good:
        if (next.step + 1 >= steps.length) graduate(Math.max(1, next.interval));
        else {
          next.step += 1;
          stepTo(steps[next.step]);
        }
        break;
      case Rating.Easy:
        graduate(Math.max(1, next.interval) + 1);
        break;
      default:
        throw new RangeError(`Unknown rating: ${rating}`);
    }
    return next;
  }

  // Review state
  const current = Math.max(1, next.interval);
  const daysLate = Math.max(0, (now - next.due) / DAY);
  const mod = cfg.intervalModifier;

  switch (rating) {
    case Rating.Again: {
      next.lapses += 1;
      next.ease = Math.max(cfg.minimumEase, next.ease - 0.2);
      next.interval = clampInterval(current * cfg.lapseMultiplier, cfg);
      if (cfg.relearningSteps.length) {
        next.state = 'relearning';
        next.step = 0;
        stepTo(cfg.relearningSteps[0]);
      } else {
        next.due = dueInDays(now, next.interval, cfg.rolloverHour);
      }
      break;
    }
    case Rating.Hard: {
      next.ease = Math.max(cfg.minimumEase, next.ease - 0.15);
      const days = Math.max(current + 1, current * cfg.hardMultiplier * mod);
      graduate(days);
      break;
    }
    case Rating.Good: {
      const hard = Math.max(current + 1, current * cfg.hardMultiplier * mod);
      const days = Math.max(hard + 1, (current + daysLate / 2) * next.ease * mod);
      graduate(days);
      break;
    }
    case Rating.Easy: {
      const hard = Math.max(current + 1, current * cfg.hardMultiplier * mod);
      const good = Math.max(hard + 1, (current + daysLate / 2) * next.ease * mod);
      next.ease = next.ease + 0.15;
      const days = Math.max(good + 1, (current + daysLate) * next.ease * cfg.easyBonus * mod);
      graduate(days);
      break;
    }
    default:
      throw new RangeError(`Unknown rating: ${rating}`);
  }
  return next;
}

/** Next-due preview for all four ratings — shown above the rating buttons. */
export function previewIntervals(card, now, config = DEFAULT_SRS_CONFIG) {
  const result = {};
  for (const r of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    const next = schedule(card, r, now, config);
    result[r] = { due: next.due, state: next.state, interval: next.interval, label: formatDelay(next.due - now, next.state === 'review' ? next.interval : null) };
  }
  return result;
}

/**
 * Human label for a delay, HUD-style: 1m, 10m, 3h, 4d, 2.1mo, 1.3y
 * @param {number} ms
 * @param {number|null} intervalDays when the card is in review, show whole days
 */
export function formatDelay(ms, intervalDays = null) {
  if (intervalDays != null) {
    if (intervalDays < 30) return `${intervalDays}d`;
    if (intervalDays < 365) return `${(intervalDays / 30).toFixed(1).replace(/\.0$/, '')}mo`;
    return `${(intervalDays / 365).toFixed(1).replace(/\.0$/, '')}y`;
  }
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${hours.toFixed(1).replace(/\.0$/, '')}h`;
  return `${Math.round(hours / 24)}d`;
}

/**
 * Builds today's study queue.
 * Order: due learning/relearning first, then reviews, then new cards.
 * @param {Array<object>} cards all non-deleted cards for the deck(s)
 * @param {object} opts
 * @param {number} opts.now
 * @param {number} opts.newLimit remaining new cards allowed today
 * @param {number} opts.reviewLimit remaining reviews allowed today
 * @param {number} [opts.learnAheadMinutes=20]
 * @param {number} [opts.rolloverHour=4]
 */
export function buildQueue(cards, { now, newLimit, reviewLimit, learnAheadMinutes = 20, rolloverHour = 4 }) {
  const endOfDay = dayStart(now, rolloverHour) + DAY;
  const learnCutoff = now + learnAheadMinutes * MINUTE;

  const learning = [];
  const review = [];
  const fresh = [];
  for (const c of cards) {
    if (c.suspended) continue;
    if (c.state === 'learning' || c.state === 'relearning') {
      if (c.due <= learnCutoff) learning.push(c);
    } else if (c.state === 'review') {
      if (c.due < endOfDay) review.push(c);
    } else if (c.state === 'new') {
      fresh.push(c);
    }
  }
  learning.sort((a, b) => a.due - b.due);
  review.sort((a, b) => a.due - b.due);
  fresh.sort((a, b) => (a.order ?? a.createdAt ?? 0) - (b.order ?? b.createdAt ?? 0));

  return {
    learning,
    review: review.slice(0, Math.max(0, reviewLimit)),
    fresh: fresh.slice(0, Math.max(0, newLimit)),
  };
}

/**
 * Picks the next card to show from a queue built by buildQueue.
 * Learning cards whose step timer has elapsed come first; new cards are
 * interleaved with reviews so a session doesn't front-load all new words.
 */
export function pickNext(queue, now, reviewsSinceNew = 0) {
  const dueLearning = queue.learning.filter((c) => c.due <= now).sort((a, b) => a.due - b.due);
  if (dueLearning.length) return { card: dueLearning[0], source: 'learning' };
  const preferNew = queue.fresh.length && (reviewsSinceNew >= 4 || !queue.review.length);
  if (preferNew) return { card: queue.fresh[0], source: 'fresh' };
  if (queue.review.length) return { card: queue.review[0], source: 'review' };
  if (queue.fresh.length) return { card: queue.fresh[0], source: 'fresh' };
  // Nothing else left: pull a waiting learning card forward (learn-ahead)
  const waiting = [...queue.learning].sort((a, b) => a.due - b.due);
  if (waiting.length) return { card: waiting[0], source: 'learning' };
  return { card: null, source: null };
}
