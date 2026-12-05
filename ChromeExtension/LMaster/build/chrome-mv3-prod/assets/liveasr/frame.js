// LanguageMaster Live ASR isolated iframe controller
(() => {
  const EXPECTED_ORIGIN = "https://www.youtube.com";
  const SOURCE_TAG = "lm-liveasr";

  function postStatus(state, extra = {}) {
    window.parent.postMessage(
      { source: SOURCE_TAG, type: "status", state, ...extra },
      EXPECTED_ORIGIN
    );
  }

  async function checkWebGpu() {
    if (!navigator.gpu) return false;
    const adapter = await navigator.gpu.requestAdapter();
    return Boolean(adapter);
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window.parent || event.origin !== EXPECTED_ORIGIN) {
      return;
    }
    const msg = event.data;
    if (!msg || msg.source !== SOURCE_TAG) return;

    if (msg.type === "start") {
      const hasGpu = await checkWebGpu();
      if (!hasGpu) {
        postStatus("error", { kind: "no-webgpu" });
        return;
      }
      postStatus("listening");
    } else if (msg.type === "stop") {
      postStatus("stopped");
    }
  });

  postStatus("loaded");
})();
