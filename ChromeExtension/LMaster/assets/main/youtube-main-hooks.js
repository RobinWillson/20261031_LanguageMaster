// MAIN-world hooks for YouTube (registered via chrome.scripting.registerContentScripts)
(() => {
  const CHANNEL_ATTR = "data-lm-channel-nonce";
  const MSG_SOURCE = "lm-main-world";

  function getOrCreateNonce() {
    const existing = document.documentElement?.getAttribute(CHANNEL_ATTR);
    if (existing) return existing;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const nonce = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    document.documentElement?.setAttribute(CHANNEL_ATTR, nonce);
    return nonce;
  }

  function emitToIsolated(type, data) {
    const nonce = getOrCreateNonce();
    window.postMessage(
      { source: MSG_SOURCE, nonce, type, data },
      window.location.origin
    );
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const response = await origFetch(...args);
    try {
      const reqUrl =
        typeof args[0] === "string"
          ? args[0]
          : args[0] instanceof Request
            ? args[0].url
            : "";

      if (reqUrl.includes("/api/timedtext")) {
        const cloned = response.clone();
        const text = await cloned.text();
        emitToIsolated("LM_TIMEDTEXT_CAPTIONS", { url: reqUrl, body: text });
      } else if (reqUrl.includes("/youtubei/v1/live_chat/get_live_chat")) {
        const cloned = response.clone();
        const json = await cloned.json();
        emitToIsolated("LM_LIVE_CHAT_BATCH", json);
      }
    } catch {
      // Non-blocking
    }
    return response;
  };

  const origAppendBuffer = SourceBuffer.prototype.appendBuffer;
  SourceBuffer.prototype.appendBuffer = function (data) {
    try {
      if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
        const view =
          data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        if (document.documentElement?.getAttribute("data-lm-asr-active") === "1") {
          emitToIsolated("LM_ASR_AUDIO_CHUNK", {
            byteLength: view.byteLength,
            timestamp: Date.now()
          });
        }
      }
    } catch {
      // Non-blocking
    }
    return origAppendBuffer.call(this, data);
  };
})();
