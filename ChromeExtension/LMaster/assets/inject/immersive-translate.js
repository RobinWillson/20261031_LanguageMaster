// LanguageMaster On-Demand Immersive Web Translator & Selection Popup
// Injected strictly via activeTab + chrome.scripting.executeScript (never auto-injected).
(() => {
  const MARK_ATTR = "data-lm-translated";
  const TID_ATTR = "data-lm-tid";
  const BLOCK_CLASS = "lm-bilingual-block";
  const CACHE_KEY = "lm_translation_cache";
  const MAX_CACHE = 500;

  async function getTargetLang() {
    try {
      const res = await chrome.storage.local.get("lm_settings");
      return res.lm_settings?.targetLang || "zh-TW";
    } catch {
      return "zh-TW";
    }
  }

  async function loadCache() {
    try {
      const res = await chrome.storage.local.get(CACHE_KEY);
      return res[CACHE_KEY] || {};
    } catch {
      return {};
    }
  }

  async function saveCache(cache) {
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE) {
      for (const k of keys.slice(0, keys.length - MAX_CACHE)) {
        delete cache[k];
      }
    }
    try {
      await chrome.storage.local.set({ [CACHE_KEY]: cache });
    } catch {
      // Ignore storage quota issues
    }
  }

  function renderTranslation(el, translatedText) {
    if (!el || el.querySelector(`.${BLOCK_CLASS}`)) return;
    const block = document.createElement("div");
    block.className = BLOCK_CLASS;
    block.style.cssText =
      "margin-top:4px;padding:4px 10px;border-left:3px solid #2563eb;background:rgba(37,99,235,0.06);font-size:0.92em;line-height:1.5;color:inherit;border-radius:0 6px 6px 0;";
    block.textContent = translatedText;
    el.appendChild(block);
  }

  function showSelectionBubble(originalText, translatedText) {
    const existing = document.getElementById("lm-selection-translator-host");
    if (existing) existing.remove();

    const host = document.createElement("div");
    host.id = "lm-selection-translator-host";
    host.style.cssText =
      "position:fixed;bottom:24px;right:24px;z-index:2147483647;";
    const shadow = host.attachShadow({ mode: "closed" });

    const card = document.createElement("div");
    card.style.cssText =
      "max-width:360px;background:#0f172a;color:#f8fafc;padding:12px 14px;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.3);font-family:system-ui,sans-serif;font-size:13px;line-height:1.5;";

    const header = document.createElement("div");
    header.style.cssText =
      "display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:600;color:#93c5fd;";
    header.textContent = "LanguageMaster";

    const closeBtn = document.createElement("button");
    closeBtn.textContent = "✕";
    closeBtn.style.cssText =
      "background:none;border:none;color:#94a3b8;cursor:pointer;font-size:14px;";
    closeBtn.onclick = () => host.remove();
    header.appendChild(closeBtn);

    const orig = document.createElement("div");
    orig.style.cssText =
      "font-size:11px;color:#94a3b8;margin-bottom:6px;max-height:60px;overflow:hidden;";
    orig.textContent = originalText;

    const trans = document.createElement("div");
    trans.textContent = translatedText;

    card.appendChild(header);
    card.appendChild(orig);
    card.appendChild(trans);
    shadow.appendChild(card);
    document.body.appendChild(host);
  }

  async function translateBatch(items, targetLang, onItem) {
    return new Promise((resolve) => {
      const port = chrome.runtime.connect({
        name: "lm_immersiveTranslate_stream"
      });
      port.onMessage.addListener((msg) => {
        if (msg.type === "item") {
          onItem(msg);
        } else if (msg.type === "done" || msg.type === "error") {
          port.disconnect();
          resolve();
        }
      });
      port.postMessage({ items, targetLang });
    });
  }

  function collectTargets(root, out) {
    const els = root.querySelectorAll(
      "p, h1, h2, h3, h4, li, blockquote, figcaption"
    );
    for (const el of els) {
      if (
        el.hasAttribute(MARK_ATTR) ||
        el.closest("pre, code, nav, script, style, svg") ||
        el.classList.contains(BLOCK_CLASS)
      ) {
        continue;
      }
      const txt = (el.innerText || "").trim();
      if (txt.length >= 8) {
        out.push(el);
      }
    }
    for (const node of root.querySelectorAll("*")) {
      if (node.shadowRoot) {
        collectTargets(node.shadowRoot, out);
      }
    }
  }

  async function togglePageTranslation() {
    const existingBlocks = document.querySelectorAll(`.${BLOCK_CLASS}`);
    if (existingBlocks.length > 0) {
      existingBlocks.forEach((b) => b.remove());
      document
        .querySelectorAll(`[${MARK_ATTR}]`)
        .forEach((el) => el.removeAttribute(MARK_ATTR));
      if (window.__lmTranslateObserver) {
        window.__lmTranslateObserver.disconnect();
        window.__lmTranslateObserver = null;
      }
      return;
    }

    const targetLang = await getTargetLang();
    const cache = await loadCache();
    const targets = [];
    collectTargets(document, targets);

    let seq = 0;
    const pendingMap = new Map();
    let flushTimer = null;

    const flushBatch = async () => {
      flushTimer = null;
      if (pendingMap.size === 0) return;
      const batchEntries = Array.from(pendingMap.entries()).slice(0, 15);
      for (const [id] of batchEntries) pendingMap.delete(id);

      const apiItems = [];
      for (const [id, { el, text }] of batchEntries) {
        const cacheKey = `${targetLang}:${text}`;
        if (cache[cacheKey]) {
          renderTranslation(el, cache[cacheKey]);
        } else {
          apiItems.push({ id, text, el });
        }
      }

      if (apiItems.length > 0) {
        const elById = new Map(apiItems.map((i) => [i.id, i]));
        await translateBatch(
          apiItems.map(({ id, text }) => ({ id, text })),
          targetLang,
          (msg) => {
            const entry = elById.get(msg.id);
            if (entry && msg.translated) {
              cache[`${targetLang}:${entry.text}`] = msg.translated;
              renderTranslation(entry.el, msg.translated);
            }
          }
        );
        await saveCache(cache);
      }

      if (pendingMap.size > 0) {
        flushTimer = setTimeout(flushBatch, 80);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target;
          observer.unobserve(el);
          if (el.hasAttribute(MARK_ATTR)) continue;
          el.setAttribute(MARK_ATTR, "1");
          const id = `lm_${++seq}`;
          el.setAttribute(TID_ATTR, id);
          const text = (el.innerText || "").trim();
          pendingMap.set(id, { el, text });
        }
        if (pendingMap.size > 0 && !flushTimer) {
          flushTimer = setTimeout(flushBatch, 60);
        }
      },
      { rootMargin: "300px 0px" }
    );

    window.__lmTranslateObserver = observer;
    for (const el of targets) observer.observe(el);
  }

  async function runSelectionTranslation(text) {
    const targetLang = await getTargetLang();
    showSelectionBubble(text, "Translating...");
    await translateBatch([{ id: "sel_1", text }], targetLang, (msg) => {
      if (msg.translated) {
        showSelectionBubble(text, msg.translated);
      }
    });
  }

  if (window.__LM_TRANSLATE_SELECTION_TEXT) {
    const sel = window.__LM_TRANSLATE_SELECTION_TEXT;
    delete window.__LM_TRANSLATE_SELECTION_TEXT;
    runSelectionTranslation(sel);
  } else {
    togglePageTranslation();
  }
})();
