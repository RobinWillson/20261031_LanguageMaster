import srcContentsYoutubeMainHooks from "url:../../../src/contents/youtube-main-hooks"
chrome.scripting.registerContentScripts([
  {"id":"srcContentsYoutubeMainHooks","js":[srcContentsYoutubeMainHooks.split("/").pop().split("?")[0]],"matches":["https://www.youtube.com/*"],"world":"MAIN","runAt":"document_start"}
]).catch(_ => {})
