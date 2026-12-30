const api = globalThis.browser || globalThis.chrome;
const DEFAULT_BASE = "http://127.0.0.1:8765";

function detectBrowserName() {
  const ua = navigator.userAgent || "";
  if (ua.includes("Firefox/")) return "firefox";
  if (ua.includes("Edg/")) return "edge";
  if (ua.includes("OPR/")) return "opera";
  if (ua.includes("Vivaldi/")) return "vivaldi";
  if (ua.includes("Brave")) return "brave";
  return "chrome";
}

async function getServerBase() {
  return new Promise((resolve) => {
    try {
      api.storage.local.get(["vlServerBase"], (res) => {
        resolve((res && res.vlServerBase) ? String(res.vlServerBase).replace(/\/+$/, "") : DEFAULT_BASE);
      });
    } catch {
      resolve(DEFAULT_BASE);
    }
  });
}

api.runtime.onInstalled.addListener(() => {
  try {
    api.contextMenus.removeAll(() => {
      api.contextMenus.create({
        id: "videolearn-clip-page",
        title: "Clip video to VideoLearn Pro",
        contexts: ["page", "video", "audio", "link"],
      });
    });
  } catch {}
});

api.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "videolearn-clip-page") return;
  const targetUrl = info.linkUrl || info.srcUrl || info.pageUrl || tab?.url || "";
  if (!targetUrl.startsWith("http")) return;

  const base = await getServerBase();
  try {
    const resp = await fetch(`${base}/api/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: targetUrl,
        title: tab?.title || "",
        browser: detectBrowserName(),
        media_urls: info.srcUrl && info.srcUrl.startsWith("http") ? [info.srcUrl] : [],
      }),
    });
    if (resp.ok && tab?.id != null) {
      api.action.setBadgeBackgroundColor({ color: "#15803d", tabId: tab.id });
      api.action.setBadgeText({ text: "OK", tabId: tab.id });
      setTimeout(() => api.action.setBadgeText({ text: "", tabId: tab.id }), 3500);
    }
  } catch {
    if (tab?.id != null) {
      api.action.setBadgeBackgroundColor({ color: "#dc2626", tabId: tab.id });
      api.action.setBadgeText({ text: "OFF", tabId: tab.id });
      setTimeout(() => api.action.setBadgeText({ text: "", tabId: tab.id }), 3500);
    }
  }
});
