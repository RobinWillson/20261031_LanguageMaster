import { getSetting } from '../db/db.js';

/**
 * Free translation via Google Translate gtx endpoint.
 * Zero-configuration, no API key needed.
 * @param {string} text
 * @param {string} [from='auto']
 * @param {string} [to='zh-TW']
 */
export async function translateFree(text, from = 'auto', to = 'zh-TW') {
  const query = encodeURIComponent(text.trim());
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${query}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Google 翻譯請求失敗: ${response.status}`);
  }
  const data = await response.json();
  // data[0] is array of [[translatedText, originalText], ...]
  const translated = data[0].map((item) => item[0]).join('');
  const detectedLang = data[2] || from;
  return {
    translated,
    detectedLang,
    sourceText: text,
  };
}

/**
 * Fetch English phonetic and dictionary definition from Free Dictionary API.
 * @param {string} word
 */
export async function fetchDictionaryInfo(word) {
  try {
    const cleaned = word.trim().toLowerCase();
    if (!/^[a-z\s-]+$/i.test(cleaned) || cleaned.split(/\s+/).length > 2) {
      return null;
    }
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !data[0]) return null;

    const entry = data[0];
    const phonetic = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text || '';
    const audioUrl = entry.phonetics?.find((p) => p.audio && p.audio.length > 0)?.audio || '';

    // Collect meanings
    const meanings = entry.meanings || [];
    const pos = meanings[0]?.partOfSpeech || '';
    const definition = meanings[0]?.definitions?.[0]?.definition || '';
    const example = meanings[0]?.definitions?.[0]?.example || '';

    return {
      phonetic,
      audioUrl,
      pos,
      definition,
      example,
    };
  } catch (err) {
    console.warn('Dictionary API error:', err);
    return null;
  }
}

const LANG_DISPLAY = {
  'zh-TW': '繁體中文',
  'en': '英文 (English)',
  'es': '西班牙文 (Español)',
  'ja': '日文 (日本語)',
};

/**
 * Gemini-based rich translation and enrichment.
 * If user provided a Gemini API Key in settings, this provides
 * contextual translation, IPA, part of speech, and bilingual examples.
 */
export async function translateWithGemini(text, apiKey, fromLang = 'en', targetLang = 'zh-TW') {
  const fromName = LANG_DISPLAY[fromLang] || fromLang;
  const toName = LANG_DISPLAY[targetLang] || targetLang;

  const prompt = `You are a linguistic analyzer for a flashcard app.
Translate the following vocabulary or sentence from ${fromName} into ${toName}:
"${text}"

Respond STRICTLY with a valid JSON object matching this schema:
{
  "translation": "Accurate translation in ${toName}",
  "phonetic": "IPA phonetic notation, e.g. /ˈkɹaɪsɪs/ or pronunciation guide",
  "pos": "part of speech, e.g. n., v., adj., idiom",
  "examples": [
    {
      "en": "Authentic example sentence in the source or target language",
      "zh": "Translation of the example sentence"
    }
  ],
  "mnemonic": "Brief memorable mnemonic, etymology, or usage tip in Traditional Chinese"
}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gemini API 請求失敗 (${response.status}): ${errorText}`);
  }

  const result = await response.json();
  const rawJson = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error('Gemini API 未回傳有效內容');
  }

  return JSON.parse(rawJson);
}

/**
 * Unified translation service:
 * Uses Gemini if API key is configured, otherwise uses Free Google Translate + DictionaryAPI.
 */
export async function translateAndEnrich(text, fromLang = 'en', targetLang = 'zh-TW') {
  const geminiApiKey = (await getSetting('geminiApiKey', ''))?.trim();

  if (geminiApiKey) {
    try {
      const geminiResult = await translateWithGemini(text, geminiApiKey, fromLang, targetLang);
      return {
        sourceText: text,
        fromLang,
        targetLang,
        translated: geminiResult.translation,
        phonetic: geminiResult.phonetic || '',
        pos: geminiResult.pos || '',
        examples: geminiResult.examples || [],
        notes: geminiResult.mnemonic ? `【記憶提示】${geminiResult.mnemonic}` : '',
        provider: 'Gemini AI',
      };
    } catch (e) {
      console.warn('Gemini translation failed, falling back to free translator:', e);
    }
  }

  // Free translation fallback
  const freeResult = await translateFree(text, fromLang, targetLang);
  
  let dictInfo = null;
  if (fromLang === 'en') {
    dictInfo = await fetchDictionaryInfo(text);
  } else if (targetLang === 'en' && freeResult.translated) {
    dictInfo = await fetchDictionaryInfo(freeResult.translated);
  }

  const examples = [];
  if (dictInfo?.example) {
    examples.push({
      en: dictInfo.example,
      zh: '',
    });
  }

  return {
    sourceText: text,
    fromLang,
    targetLang,
    translated: freeResult.translated,
    phonetic: dictInfo?.phonetic || '',
    pos: dictInfo?.pos || '',
    examples,
    notes: dictInfo?.definition ? `【釋義】${dictInfo.definition}` : '',
    provider: 'Google 翻譯',
  };
}
