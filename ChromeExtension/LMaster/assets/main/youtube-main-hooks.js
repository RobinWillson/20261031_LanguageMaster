// MAIN-world hooks for YouTube (registered via chrome.scripting.registerContentScripts)
// - Intercepts both fetch and XMLHttpRequest for /api/timedtext and live_chat
// - Proactively extracts captionTracks from #movie_player.getPlayerResponse() or ytInitialPlayerResponse
// - Emits LM_YT_NAVIGATE on YouTube SPA navigation
(() => {
  if (window.__LM_MAIN_HOOKS_INSTALLED) return;
  window.__LM_MAIN_HOOKS_INSTALLED = true;

  const CHANNEL_ATTR = "data-lm-channel-nonce";
  const MSG_SOURCE = "lm-main-world";
  let lastFetchedKey = "";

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

  function getVideoId() {
    return new URLSearchParams(window.location.search).get("v") || "";
  }

  // 1. Intercept window.fetch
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
        emitToIsolated("LM_TIMEDTEXT_CAPTIONS", {
          videoId: getVideoId(),
          url: reqUrl,
          body: text
        });
      } else if (reqUrl.includes("/youtubei/v1/live_chat/get_live_chat")) {
        const cloned = response.clone();
        const json = await cloned.json();
        emitToIsolated("LM_LIVE_CHAT_BATCH", json);
      }
    } catch {
      // Never break YouTube's fetch pipeline
    }
    return response;
  };

  // 2. Intercept XMLHttpRequest (YouTube often uses XHR for timedtext)
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__lmUrl = typeof url === "string" ? url : String(url || "");
    return origXhrOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", function () {
      try {
        const reqUrl = this.__lmUrl || "";
        if (reqUrl.includes("/api/timedtext") && typeof this.responseText === "string") {
          emitToIsolated("LM_TIMEDTEXT_CAPTIONS", {
            videoId: getVideoId(),
            url: reqUrl,
            body: this.responseText
          });
        } else if (
          reqUrl.includes("/youtubei/v1/live_chat/get_live_chat") &&
          typeof this.responseText === "string"
        ) {
          emitToIsolated("LM_LIVE_CHAT_BATCH", JSON.parse(this.responseText));
        }
      } catch {
        // Non-blocking
      }
    });
    return origXhrSend.apply(this, args);
  };

  // 3. Proactive caption track fetch (works even when CC button is off)
  async function fetchProactiveCaptions(force = false) {
    const vid = getVideoId();
    if (!vid) return;
    if (!force && lastFetchedKey === vid) return;

    const player = document.getElementById("movie_player");
    const playerResp =
      typeof player?.getPlayerResponse === "function"
        ? player.getPlayerResponse()
        : window.ytInitialPlayerResponse;

    const tracks =
      playerResp?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
    if (!Array.isArray(tracks) || tracks.length === 0) return;

    // Prefer manual captions over auto-generated ASR
    const chosen =
      tracks.find((t) => t.kind !== "asr") || tracks[0];
    if (!chosen?.baseUrl) return;

    lastFetchedKey = vid;
    try {
      const url = new URL(chosen.baseUrl);
      url.searchParams.set("fmt", "json3");
      const resp = await origFetch(url.toString(), { credentials: "include" });
      if (!resp.ok) return;
      const body = await resp.text();
      if (body) {
        emitToIsolated("LM_TIMEDTEXT_CAPTIONS", {
          videoId: vid,
          url: url.toString(),
          lang: chosen.languageCode || "auto",
          body
        });
      }
    } catch {
      lastFetchedKey = "";
    }
  }

  // 4. Listen for YouTube SPA navigation & manual requests from isolated world
  window.addEventListener("yt-navigate-finish", () => {
    lastFetchedKey = "";
    emitToIsolated("LM_YT_NAVIGATE", { videoId: getVideoId() });
    setTimeout(() => fetchProactiveCaptions(false), 600);
  });

  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    const nonce = document.documentElement?.getAttribute(CHANNEL_ATTR);
    if (
      event.data?.source === "lm-isolated-world" &&
      event.data?.nonce === nonce &&
      event.data?.type === "LM_REQUEST_CAPTIONS"
    ) {
      fetchProactiveCaptions(true);
    }
  });

  // Initial trigger when script loads on a watch page
  if (getVideoId()) {
    setTimeout(() => fetchProactiveCaptions(false), 800);
  }

  // 5. Tap SourceBuffer.appendBuffer for Live ASR audio chunks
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
