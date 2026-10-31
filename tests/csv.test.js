import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseCSV, parseVocabularyFile, mapGoogleTranslateRows, markDuplicates, languageCode, frontKey } from '../src/core/csv.js';

test('parseCSV handles quotes, embedded commas and CRLF', () => {
  const text = '英文,中文 (繁體),get on my nerves,真讓我心煩\r\n英文,中文 (繁體),"great and all, but…",一切都很好，但是…\r\n';
  const rows = parseCSV(text);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1], ['英文', '中文 (繁體)', 'great and all, but…', '一切都很好，但是…']);
});

test('parseCSV handles escaped quotes and embedded newlines', () => {
  const rows = parseCSV('a,"say ""hi""",c\n英文,中文 (簡體),"pension\nacknowledge","养老金\n承认"\n');
  assert.deepEqual(rows[0], ['a', 'say "hi"', 'c']);
  assert.equal(rows[1][2], 'pension\nacknowledge');
});

test('parseCSV strips a BOM and ignores blank lines', () => {
  const rows = parseCSV('\ufeffa,b\n\n\nc,d');
  assert.deepEqual(rows, [['a', 'b'], ['c', 'd']]);
});

test('languageCode maps Google Translate names', () => {
  assert.equal(languageCode('英文'), 'en');
  assert.equal(languageCode('中文 (繁體)'), 'zh-TW');
  assert.equal(languageCode('中文 (簡體)'), 'zh-CN');
  assert.equal(languageCode('西班牙文'), 'es');
  assert.equal(languageCode('克林貢文'), 'und');
});

test('rows translated from Chinese are flipped so the foreign word is on the front', () => {
  const { drafts } = mapGoogleTranslateRows([['中文 (繁體)', '英文', '戀童癖', 'pedophilia']]);
  assert.equal(drafts[0].front, 'pedophilia');
  assert.equal(drafts[0].back, '戀童癖');
  assert.equal(drafts[0].frontLang, 'en');
});

test('multi-line cells with matching line counts split into separate cards', () => {
  const { drafts } = mapGoogleTranslateRows([['英文', '中文 (簡體)', 'pension\nacknowledge', '养老金\n承认']]);
  assert.equal(drafts.length, 2);
  assert.deepEqual(drafts.map((d) => [d.front, d.back]), [['pension', '养老金'], ['acknowledge', '承认']]);
});

test('trailing newline inside a quoted cell is trimmed', () => {
  const { drafts } = mapGoogleTranslateRows([['英文', '中文 (繁體)', 'nap\n', '小憩']]);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].front, 'nap');
});

test('short rows are reported as skipped', () => {
  const { drafts, skipped } = mapGoogleTranslateRows([['英文', '中文 (繁體)', 'only three']]);
  assert.equal(drafts.length, 0);
  assert.equal(skipped.length, 1);
});

test('two-column CSV falls back to front/back', () => {
  const result = parseVocabularyFile('apple,蘋果\nbanana,香蕉\n');
  assert.equal(result.format, 'two-column');
  assert.equal(result.drafts.length, 2);
});

test('markDuplicates flags in-file and existing duplicates', () => {
  const marked = markDuplicates([{ front: 'Crisis' }, { front: 'crisis ' }, { front: 'bribe' }], new Set([frontKey('bribe')]));
  assert.deepEqual(marked.map((d) => d.duplicate), [null, 'file', 'existing']);
});

// Smoke test against the user's real export when it exists locally (tmp/ is git-ignored)
const sample = new URL('../tmp/Robin_google_translate.csv', import.meta.url);
test('real Google Translate export parses without losing rows', { skip: !existsSync(sample) }, () => {
  const result = parseVocabularyFile(readFileSync(sample, 'utf8'));
  assert.equal(result.format, 'google-translate');
  assert.equal(result.skipped.length, 0, JSON.stringify(result.skipped.slice(0, 3)));
  assert.ok(result.drafts.length >= result.rowCount);
  assert.ok(result.drafts.every((d) => d.front && d.back));
});
