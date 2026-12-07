// LanguageMaster Live ASR isolated iframe controller
(() => {
  const EXPECTED_ORIGIN = "https://www.youtube.com";
  const SOURCE_TAG = "lm-liveasr";
  const PIECE_BYTES = 4 * 1024 * 1024;
  let running = false;
  let devMockMode = false;
  let mockCounter = 0;

  function postStatus(state, extra = {}) {
    window.parent.postMessage(
      { source: SOURCE_TAG, type: "status", state, ...extra },
      EXPECTED_ORIGIN
    );
  }

  function postTranscript(fromSec, words, heardUntil) {
    window.parent.postMessage(
      {
        source: SOURCE_TAG,
        type: "transcript",
        from: fromSec,
        words,
        heardUntil
      },
      EXPECTED_ORIGIN
    );
  }

  async function checkWebGpu() {
    if (!navigator.gpu) return false;
    try {
      const adapter = await navigator.gpu.requestAdapter();
      return Boolean(adapter);
    } catch {
      return false;
    }
  }

  async function fetchModelManifest() {
    const base = window.LM_ASR_CONFIG?.assetBase || "http://test.com/live-transcribe/";
    const cacheName = window.LM_ASR_CONFIG?.cacheName || "lm-granite-ctc-models-v1";
    const url = `${base}onnx-ctc/frontend_config.json`;

    const cache = await caches.open(cacheName);
    const cached = await cache.match(url);
    if (cached) return await cached.json();

    const lockName = `lm-liveasr:${url}`;
    return navigator.locks.request(lockName, async () => {
      const recheck = await cache.match(url);
      if (recheck) return await recheck.json();
      const resp = await fetch(url, {
        headers: { Range: `bytes=0-${PIECE_BYTES - 1}` },
        cache: "no-store"
      });
      if (!resp.ok) {
        throw new Error(`Model manifest HTTP ${resp.status}`);
      }
      const cloned = resp.clone();
      await cache.put(url, cloned);
      return await resp.json();
    });
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window.parent || event.origin !== EXPECTED_ORIGIN) {
      return;
    }
    const msg = event.data;
    if (!msg || msg.source !== SOURCE_TAG) return;

    if (msg.type === "start") {
      running = true;
      devMockMode = Boolean(msg.devMock);
      const hasGpu = await checkWebGpu();

      if (!hasGpu && !devMockMode) {
        postStatus("error", {
          kind: "no-webgpu",
          message: "WebGPU adapter not available"
        });
        running = false;
        return;
      }

      if (devMockMode) {
        postStatus("listening", { device: "dev-mock" });
        return;
      }

      try {
        postStatus("downloading", { pct: 5 });
        await fetchModelManifest();
        postStatus("preparing", { pct: 100 });
        postStatus("listening", { device: "webgpu" });
      } catch (err) {
        postStatus("error", {
          kind: "download",
          message: err instanceof Error ? err.message : "Model download failed"
        });
        running = false;
      }
    } else if (msg.type === "audio" && running) {
      const t = Number(msg.t || 0);
      if (devMockMode) {
        mockCounter += 1;
        const sampleLines = [
          "Welcome to LanguageMaster live speech recognition.",
          "Audio stream captured from YouTube video player.",
          "Real-time subtitles are synced with playback time."
        ];
        const line = sampleLines[(mockCounter - 1) % sampleLines.length];
        const words = line.split(" ").map((w, idx) => ({
          w,
          t: t + idx * 0.22
        }));
        postTranscript(t, words, t + words.length * 0.22);
      }
    } else if (msg.type === "stop") {
      running = false;
      postStatus("stopped");
    }
  });

  postStatus("loaded");
})();
