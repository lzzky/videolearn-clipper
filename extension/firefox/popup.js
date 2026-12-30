const api = globalThis.browser || globalThis.chrome;
const DEFAULT_BASE = "http://127.0.0.1:8765";

let serverBase = DEFAULT_BASE;
let activeTab = null;
let pageProbe = { mediaUrls: [], author: "", title: "" };
let currentItemId = null;

function detectBrowserName() {
  const ua = navigator.userAgent || "";
  if (ua.includes("Firefox/")) return "firefox";
  if (ua.includes("Edg/")) return "edge";
  if (ua.includes("OPR/")) return "opera";
  if (ua.includes("Vivaldi/")) return "vivaldi";
  if (ua.includes("Brave")) return "brave";
  return "chrome";
}

function detectPlatform(url) {
  if (/youtube\.com|youtu\.be/i.test(url)) return "YOUTUBE";
  if (/bilibili\.com|b23\.tv/i.test(url)) return "BILIBILI";
  if (/douyin\.com|iesdouyin\.com/i.test(url)) return "DOUYIN";
  if (/tiktok\.com/i.test(url)) return "TIKTOK";
  return "WEB";
}

function setMsg(text, isErr = false) {
  const el = document.getElementById("msgBox");
  el.textContent = text;
  el.className = "msg" + (isErr ? " err" : "");
}

function normalizeServerBase(raw) {
  const value = String(raw || "").trim().replace(/\/+$/, "");
  if (!value) return DEFAULT_BASE;
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(u.hostname)) return DEFAULT_BASE;
    return u.origin;
  } catch {
    return DEFAULT_BASE;
  }
}

function loadServerBase() {
  return new Promise((resolve) => {
    try {
      api.storage.local.get(["vlServerBase"], (res) => {
        serverBase = normalizeServerBase(res && res.vlServerBase);
        document.getElementById("serverInput").value = serverBase;
        resolve(serverBase);
      });
    } catch {
      resolve(DEFAULT_BASE);
    }
  });
}

function setBadge(ok, label) {
  const badge = document.getElementById("statusBadge");
  badge.replaceChildren();
  const dot = document.createElement("span");
  dot.className = ok ? "dot ok" : "dot err";
  badge.appendChild(dot);
  badge.appendChild(document.createTextNode(label));
}

async function checkHealth() {
  try {
    const resp = await fetch(`${serverBase}/api/health`);
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    const data = await resp.json();
    setBadge(true, `Local Ready (${data.asr_backend || "local"})`);
    return true;
  } catch {
    setBadge(false, "Server Offline");
    setMsg("Start VideoLearn Pro locally (./start.sh) to clip videos.", true);
    return false;
  }
}

async function probeCurrentTab(tabId) {
  try {
    const results = await api.scripting.executeScript({
      target: { tabId },
      func: () => {
        const urls = [];
        for (const el of document.querySelectorAll("video, audio, video source, audio source")) {
          const s = el.currentSrc || el.src || "";
          if (/^https?:\/\//.test(s)) urls.push(s);
        }
        try {
          for (const r of performance.getEntriesByType("resource")) {
            const n = String(r.name || "");
            if (
              (n.includes("douyinvod.com") && (n.includes("media-audio") || n.includes("media-video"))) ||
              n.includes("bilivideo.com") ||
              n.includes("bilivideo.cn") ||
              n.includes("zjcdn.com")
            ) {
              urls.push(n);
            }
          }
        } catch {}
        const metaAuthor =
          document.querySelector('meta[name="author"]')?.content ||
          document.querySelector('link[itemprop="name"]')?.getAttribute("content") ||
          "";
        return {
          title: document.title || "",
          author: metaAuthor,
          mediaUrls: [...new Set(urls)].slice(0, 8),
        };
      },
    });
    if (results && results[0] && results[0].result) {
      return results[0].result;
    }
  } catch {}
  return { title: "", author: "", mediaUrls: [] };
}

async function pollItem(itemId) {
  try {
    const resp = await fetch(`${serverBase}/api/items/${itemId}`);
    if (!resp.ok) return;
    const it = await resp.json();
    document.getElementById("stageText").textContent = it.stage_message || it.status;
    document.getElementById("progressFill").style.width = `${Math.max(12, it.progress || 0)}%`;
    if (it.status === "completed") {
      document.getElementById("progressFill").style.background = "#15803d";
      document.getElementById("doneActions").style.display = "grid";
      setMsg("Done! Saved to local Knowledge Vault.");
      return;
    }
    if (it.status === "failed") {
      document.getElementById("progressFill").style.background = "#dc2626";
      setMsg(it.error_message || "Transcription failed", true);
      return;
    }
  } catch {}
  setTimeout(() => pollItem(itemId), 1200);
}

async function init() {
  await loadServerBase();
  const tabs = await api.tabs.query({ active: true, currentWindow: true });
  activeTab = tabs[0] || null;

  const url = activeTab?.url || "";
  const title = activeTab?.title || "Current Tab";
  document.getElementById("tabTitle").textContent = title;
  document.getElementById("tabUrl").textContent = url;
  document.getElementById("platBadge").textContent = detectPlatform(url);

  const online = await checkHealth();
  if (activeTab?.id && url.startsWith("http")) {
    pageProbe = await probeCurrentTab(activeTab.id);
    if (pageProbe.mediaUrls.length > 0) {
      document.getElementById("streamHint").textContent = `${pageProbe.mediaUrls.length} live stream(s) captured`;
    } else {
      document.getElementById("streamHint").textContent = `Via ${detectBrowserName()}`;
    }
    if (online) {
      document.getElementById("clipBtn").disabled = false;
    }
  } else {
    setMsg("Open a YouTube, Bilibili, Douyin, TikTok, or web video tab first.", true);
  }
}

document.getElementById("clipBtn").addEventListener("click", async () => {
  if (!activeTab?.url) return;
  const btn = document.getElementById("clipBtn");
  btn.disabled = true;
  setMsg("");
  try {
    const lang = document.getElementById("langSelect").value;
    const tags = document.getElementById("tagsInput").value
      .split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);

    const resp = await fetch(`${serverBase}/api/clip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: activeTab.url,
        title: pageProbe.title || activeTab.title || "",
        author: pageProbe.author || "",
        browser: detectBrowserName(),
        media_urls: pageProbe.mediaUrls || [],
        language: lang === "auto" ? null : lang,
        tags,
      }),
    });
    const body = await resp.json();
    if (!resp.ok) throw new Error(body.detail || "Clip failed");
    currentItemId = body.item.id;
    document.getElementById("progressWrap").style.display = "block";
    document.getElementById("doneActions").style.display = "none";
    document.getElementById("progressFill").style.background = "#111317";
    pollItem(currentItemId);
  } catch (err) {
    setMsg(err.message || String(err), true);
    btn.disabled = false;
  }
});

document.getElementById("copyPromptBtn").addEventListener("click", async () => {
  if (!currentItemId) return;
  const txt = await (await fetch(`${serverBase}/api/items/${currentItemId}/export/prompt`)).text();
  await navigator.clipboard.writeText(txt);
  setMsg("Copied AI Learning Prompt!");
});

document.getElementById("copyTxtBtn").addEventListener("click", async () => {
  if (!currentItemId) return;
  const txt = await (await fetch(`${serverBase}/api/items/${currentItemId}/export/txt`)).text();
  await navigator.clipboard.writeText(txt);
  setMsg("Copied full transcript!");
});

document.getElementById("openStudioBtn").addEventListener("click", () => {
  const url = currentItemId ? `${serverBase}/?item=${currentItemId}` : serverBase;
  api.tabs.create({ url });
});

document.getElementById("studioLink").addEventListener("click", () => {
  api.tabs.create({ url: serverBase });
});

document.getElementById("toggleServerBtn").addEventListener("click", () => {
  document.getElementById("serverEdit").classList.toggle("open");
});

document.getElementById("saveServerBtn").addEventListener("click", async () => {
  const val = normalizeServerBase(document.getElementById("serverInput").value);
  document.getElementById("serverInput").value = val;
  api.storage.local.set({ vlServerBase: val }, async () => {
    serverBase = val;
    document.getElementById("serverEdit").classList.remove("open");
    const ok = await checkHealth();
    document.getElementById("clipBtn").disabled = !(ok && activeTab?.url?.startsWith("http"));
    setMsg(ok ? "Connected to " + val : "Server unreachable at " + val, !ok);
  });
});

init();
