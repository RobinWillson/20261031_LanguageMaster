import Dexie from 'dexie';
import { newCardSchedule } from '../core/srs.js';

export const db = new Dexie('LanguageMasterDB');

// Define database schema
// Version 1
db.version(1).stores({
  decks: 'id, name, isDefault, createdAt, updatedAt',
  cards: 'id, deckId, state, due, front, *tags, createdAt, updatedAt, sync_status, is_deleted',
  reviewLogs: 'id, cardId, rating, reviewTime',
  settings: 'key',
});

/**
 * Generate a random UUID
 */
export function generateId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

/**
 * Initialize default deck and default settings if they do not exist yet.
 */
export async function initializeDatabase() {
  const deckCount = await db.decks.count();
  if (deckCount === 0) {
    const defaultDeckId = 'deck-default';
    await db.decks.add({
      id: defaultDeckId,
      name: '預設卡組 / DEFAULT SQUADRON',
      description: '預設字卡收藏與日常複習卡組',
      isDefault: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Provide default initial settings
    const defaultSettings = [
      { key: 'dailyNewLimit', value: 20 },
      { key: 'dailyReviewLimit', value: 100 },
      { key: 'soundEffects', value: true },
      { key: 'autoPronounce', value: true },
      { key: 'geminiApiKey', value: '' },
    ];
    await db.settings.bulkPut(defaultSettings);
  }
}

/**
 * Get setting value by key with optional fallback
 */
export async function getSetting(key, fallback = null) {
  const item = await db.settings.get(key);
  return item ? item.value : fallback;
}

/**
 * Set setting value
 */
export async function setSetting(key, value) {
  await db.settings.put({ key, value });
}

/**
 * Card repository helpers
 */
export const CardRepo = {
  async createCard(deckId, { front, back, frontLang = 'en', backLang = 'zh-TW', phonetic = '', pos = '', examples = [], notes = '', tags = [] }) {
    const now = Date.now();
    const id = generateId();
    const card = {
      id,
      deckId,
      front: front.trim(),
      back: back.trim(),
      frontLang,
      backLang,
      phonetic,
      pos,
      examples, // array of { en, zh }
      notes,
      tags: Array.isArray(tags) ? tags : [],
      createdAt: now,
      updatedAt: now,
      sync_status: 'pending',
      is_deleted: false,
      suspended: false,
      ...newCardSchedule(now),
    };
    await db.cards.add(card);
    return card;
  },

  async bulkCreateCards(deckId, drafts, defaultTags = ['GoogleTranslate']) {
    const now = Date.now();
    const cards = drafts.map((d, index) => ({
      id: generateId(),
      deckId,
      front: d.front.trim(),
      back: d.back.trim(),
      frontLang: d.frontLang || 'en',
      backLang: d.backLang || 'zh-TW',
      phonetic: d.phonetic || '',
      pos: d.pos || '',
      examples: d.examples || [],
      notes: d.notes || (d.pair ? `來源：${d.pair}` : ''),
      tags: d.tags || [...defaultTags],
      createdAt: now + index,
      updatedAt: now + index,
      sync_status: 'pending',
      is_deleted: false,
      suspended: false,
      ...newCardSchedule(now + index),
    }));
    await db.cards.bulkAdd(cards);
    return cards;
  },

  async getCardsByDeck(deckId) {
    return await db.cards
      .where('deckId')
      .equals(deckId)
      .and((c) => !c.is_deleted)
      .toArray();
  },

  async getAllActiveCards() {
    return await db.cards
      .filter((c) => !c.is_deleted)
      .toArray();
  },

  async getCardById(id) {
    return await db.cards.get(id);
  },

  async updateCard(id, changes) {
    const now = Date.now();
    await db.cards.update(id, {
      ...changes,
      updatedAt: now,
      sync_status: 'pending',
    });
    return await db.cards.get(id);
  },

  async softDeleteCard(id) {
    return await this.updateCard(id, { is_deleted: true });
  },

  async recordReview(cardId, rating, nextSchedule, durationMs = 0) {
    const now = Date.now();
    await db.transaction('rw', db.cards, db.reviewLogs, async () => {
      await db.cards.update(cardId, {
        ...nextSchedule,
        updatedAt: now,
        sync_status: 'pending',
      });
      await db.reviewLogs.add({
        id: generateId(),
        cardId,
        rating,
        state: nextSchedule.state,
        interval: nextSchedule.interval,
        ease: nextSchedule.ease,
        reviewTime: now,
        durationMs,
      });
    });
  },

  async getReviewLogs(sinceTimestamp = 0) {
    return await db.reviewLogs
      .where('reviewTime')
      .aboveOrEqual(sinceTimestamp)
      .toArray();
  },
};

/**
 * Deck repository helpers
 */
export const DeckRepo = {
  async getAllDecks() {
    return await db.decks.toArray();
  },

  async getDefaultDeck() {
    let deck = await db.decks.filter((d) => d.isDefault).first();
    if (!deck) {
      deck = await db.decks.toCollection().first();
    }
    return deck;
  },

  async createDeck(name, description = '') {
    const now = Date.now();
    const id = generateId();
    const deck = {
      id,
      name: name.trim(),
      description: description.trim(),
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.decks.add(deck);
    return deck;
  },

  async deleteDeck(id) {
    await db.transaction('rw', db.decks, db.cards, async () => {
      await db.decks.delete(id);
      await db.cards.where('deckId').equals(id).modify({ is_deleted: true, updatedAt: Date.now(), sync_status: 'pending' });
    });
  },
};
