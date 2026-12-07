/**
 * CSV parsing + Google Translate "saved phrases" export mapping.
 *
 * Google Translate exports rows as:  sourceLang, targetLang, sourceText, targetText
 * e.g.  英文,中文 (繁體),get on my nerves,真讓我心煩
 * Cells may be quoted, contain commas, escaped quotes ("") and even line breaks.
 *
 * Pure module: no DOM / IndexedDB access, so it can be unit-tested in Node.
 */

/**
 * RFC 4180-style CSV parser. Handles quoted fields, embedded commas,
 * escaped quotes, CRLF / LF line endings, embedded newlines and a UTF-8 BOM.
 * @param {string} text
 * @param {string} [delimiter=',']
 * @returns {string[][]}
 */
export function parseCSV(text, delimiter = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const len = src.length;

  while (i < len) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && field === '') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
      if (ch === '\r' && src[i + 1] === '\n') i++;
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop fully empty lines
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Guess the delimiter from the first line (tab vs comma). */
export function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const tabs = (firstLine.match(/\t/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  return tabs > commas ? '\t' : ',';
}

/**
 * Maps the language names Google Translate writes into the export
 * (Chinese or English UI) to BCP-47 codes usable by speechSynthesis.
 */
const LANGUAGE_CODES = {
  '英文': 'en',
  english: 'en',
  '中文 (繁體)': 'zh-TW',
  '中文（繁體）': 'zh-TW',
  'chinese (traditional)': 'zh-TW',
  '中文 (簡體)': 'zh-CN',
  '中文（簡體）': 'zh-CN',
  'chinese (simplified)': 'zh-CN',
  '日文': 'ja',
  japanese: 'ja',
  '韓文': 'ko',
  korean: 'ko',
  '西班牙文': 'es',
  spanish: 'es',
  '法文': 'fr',
  french: 'fr',
  '德文': 'de',
  german: 'de',
  '義大利文': 'it',
  italian: 'it',
  '葡萄牙文': 'pt',
  portuguese: 'pt',
  '俄文': 'ru',
  russian: 'ru',
  '羅馬尼亞文': 'ro',
  romanian: 'ro',
  '印尼文': 'id',
  indonesian: 'id',
  '越南文': 'vi',
  vietnamese: 'vi',
  '泰文': 'th',
  thai: 'th',
};

/** @param {string} name */
export function languageCode(name) {
  const key = String(name || '').trim();
  return LANGUAGE_CODES[key] || LANGUAGE_CODES[key.toLowerCase()] || 'und';
}

export function isChinese(code) {
  return typeof code === 'string' && code.startsWith('zh');
}

/** Collapses whitespace and strips stray wrapping quotes. */
export function cleanText(value) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** Key used to detect duplicates: case/space-insensitive front text. */
export function frontKey(front) {
  return cleanText(front).toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Converts parsed rows from a Google Translate export into card drafts.
 *
 * - The card front is always the language being learned: rows translated
 *   *from* Chinese are flipped so the foreign word stays on the front.
 * - A quoted cell holding several lines on both sides with the same number
 *   of lines (e.g. "pension\nacknowledge" → "养老金\n承认") is split into
 *   one card per line.
 * - Rows that do not look like the 4-column export are reported as skipped.
 *
 * @param {string[][]} rows
 * @returns {{ drafts: Array<{front:string, back:string, frontLang:string, backLang:string, pair:string, line:number}>, skipped: Array<{line:number, reason:string, raw:string[]}> }}
 */
export function mapGoogleTranslateRows(rows) {
  const drafts = [];
  const skipped = [];

  rows.forEach((raw, index) => {
    const line = index + 1;
    if (raw.length < 4) {
      skipped.push({ line, reason: '欄位不足 4 欄', raw });
      return;
    }
    const [srcName, tgtName, srcTextRaw, tgtTextRaw] = raw;
    const srcLang = languageCode(srcName);
    const tgtLang = languageCode(tgtName);
    if (srcLang === 'und' && tgtLang === 'und') {
      skipped.push({ line, reason: '無法辨識語言欄位', raw });
      return;
    }

    const srcLines = String(srcTextRaw).split(/\r?\n/).map(cleanText).filter(Boolean);
    const tgtLines = String(tgtTextRaw).split(/\r?\n/).map(cleanText).filter(Boolean);
    if (srcLines.length === 0 || tgtLines.length === 0) {
      skipped.push({ line, reason: '原文或譯文為空白', raw });
      return;
    }

    let pairs;
    if (srcLines.length > 1 && srcLines.length === tgtLines.length) {
      pairs = srcLines.map((s, i) => [s, tgtLines[i]]);
    } else {
      pairs = [[srcLines.join(' '), tgtLines.join(' ')]];
    }

    const flip = isChinese(srcLang) && !isChinese(tgtLang);
    for (const [s, t] of pairs) {
      drafts.push({
        front: flip ? t : s,
        back: flip ? s : t,
        frontLang: flip ? tgtLang : srcLang,
        backLang: flip ? srcLang : tgtLang,
        pair: `${cleanText(flip ? tgtName : srcName)} → ${cleanText(flip ? srcName : tgtName)}`,
        line,
      });
    }
  });

  return { drafts, skipped };
}

/**
 * Generic 2-column CSV (front, back) fallback for non-Google files.
 * @param {string[][]} rows
 */
export function mapTwoColumnRows(rows) {
  const drafts = [];
  const skipped = [];
  rows.forEach((raw, index) => {
    const line = index + 1;
    const front = cleanText(raw[0]);
    const back = cleanText(raw[1]);
    if (!front || !back) {
      skipped.push({ line, reason: '正面或背面為空白', raw });
      return;
    }
    drafts.push({ front, back, frontLang: 'en', backLang: 'zh-TW', pair: '雙欄 CSV', line });
  });
  return { drafts, skipped };
}

/**
 * Detects the file format and returns card drafts.
 * @param {string} text
 */
export function parseVocabularyFile(text) {
  const delimiter = detectDelimiter(text);
  const rows = parseCSV(text, delimiter);
  const looksLikeGoogle =
    rows.length > 0 &&
    rows.filter((r) => r.length >= 4 && (languageCode(r[0]) !== 'und' || languageCode(r[1]) !== 'und')).length >=
      Math.ceil(rows.length * 0.5);

  const result = looksLikeGoogle ? mapGoogleTranslateRows(rows) : mapTwoColumnRows(rows);
  return { format: looksLikeGoogle ? 'google-translate' : 'two-column', rowCount: rows.length, ...result };
}

/**
 * Marks duplicates: inside the file itself and against keys already stored.
 * @param {Array<{front:string}>} drafts
 * @param {Set<string>} existingKeys frontKey values already in the target deck
 */
export function markDuplicates(drafts, existingKeys = new Set()) {
  const seen = new Set();
  return drafts.map((d) => {
    const key = frontKey(d.front);
    let duplicate = null;
    if (existingKeys.has(key)) duplicate = 'existing';
    else if (seen.has(key)) duplicate = 'file';
    seen.add(key);
    return { ...d, key, duplicate };
  });
}
