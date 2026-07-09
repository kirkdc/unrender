// Service worker: context menu, message hub, image pipeline, provider calls, history.
// THE ONLY FILE THAT TOUCHES THE API KEY.

import { generate, DEFAULT_INSTRUCTION } from "./providers.js";

const MENU_ID = "imp-generate";
const MAX_EDGE = 1024;
const DEFAULT_PLATFORM_URL = "https://chatgpt.com/?prompt={{prompt}}";

function buildPlatformUrl(template, prompt) {
  const enc = encodeURIComponent(prompt);
  if (template.includes("{{prompt}}")) return template.replace("{{prompt}}", enc);
  return template + (template.includes("?") ? "&" : "?") + "prompt=" + enc;
}

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.create({ id: MENU_ID, title: "Generate prompt", contexts: ["image"] });
  if (details.reason === "install") chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  handleGenerate(info.srcUrl, tab.id);
});

// Hover-button trigger from the content script.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "generate" && sender.tab?.id) handleGenerate(msg.imageUrl, sender.tab.id);
});

async function handleGenerate(srcUrl, tabId) {
  const { settings } = await chrome.storage.local.get("settings");
  if (!settings?.apiKey) {
    chrome.runtime.openOptionsPage();
    return;
  }
  // Logs are breadcrumbs only — never the key, Authorization header, or image data.
  console.log(`[imp] start: provider=${settings.providerId} model=${settings.model} src=${srcUrl.startsWith("data:") ? "(data: URL)" : srcUrl.slice(0, 120)}`);
  const stopKeepalive = startKeepalive();
  try {
    const blob = await acquireImage(srcUrl, tabId);
    const { base64, mimeType } = await downscale(blob);
    console.log(`[imp] image ready: ${mimeType}, ~${Math.round(base64.length * 3 / 4 / 1024)} KB — calling provider…`);
    const prompt = await generate({
      providerId: settings.providerId,
      apiKey: settings.apiKey,
      model: settings.model,
      instruction: DEFAULT_INSTRUCTION,
      imageBase64: base64,
      mimeType
    });
    console.log(`[imp] prompt received (${prompt.length} chars)`);
    const { prefs = {} } = await chrome.storage.local.get("prefs");
    const platformUrl = buildPlatformUrl(prefs.platformUrl || DEFAULT_PLATFORM_URL, prompt);
    if (prefs.autoOpen !== false) chrome.tabs.create({ url: platformUrl });
    sendToTab(tabId, { type: "result", ok: true, prompt, platformUrl });
  } catch (e) {
    console.warn(`[imp] failed: ${e?.message}`);
    sendToTab(tabId, { type: "result", ok: false, error: friendlyError(e) });
  } finally {
    stopKeepalive();
  }
}

// MV3 kills an idle service worker ~30s after the last event; slow providers
// (OpenRouter free tier) can exceed that mid-request. Any chrome.* API call
// resets the idle timer, so ping one while a generation is in flight.
function startKeepalive() {
  const id = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  return () => clearInterval(id);
}

// Acquisition chain: background fetch → page-context fetch → screenshot-crop.
async function acquireImage(srcUrl, tabId) {
  // blob: URLs only resolve inside the page; skip straight to the content script.
  if (!srcUrl.startsWith("blob:")) {
    try {
      return await fetchImage(srcUrl);
    } catch {
      console.log("[imp] background fetch failed, trying page-context fetch…");
    }
  }
  try {
    const resp = await chrome.tabs.sendMessage(tabId, { type: "fetchImage", url: srcUrl });
    if (resp?.dataUrl) return await (await fetch(resp.dataUrl)).blob();
  } catch {}
  console.log("[imp] page-context fetch failed, trying screenshot-crop…");
  return screenshotCrop(srcUrl, tabId);
}

async function screenshotCrop(srcUrl, tabId) {
  const rect = await chrome.tabs.sendMessage(tabId, { type: "measureRect", srcUrl }).catch(() => null);
  if (!rect) throw new Error("image-fetch-failed");
  const dataUrl = await chrome.tabs.captureVisibleTab({ format: "png" });
  const shot = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const x = Math.max(0, Math.min(rect.x, shot.width - 1));
  const y = Math.max(0, Math.min(rect.y, shot.height - 1));
  const w = Math.max(1, Math.min(rect.w, shot.width - x));
  const h = Math.max(1, Math.min(rect.h, shot.height - y));
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext("2d").drawImage(shot, x, y, w, h, 0, 0, w, h);
  shot.close();
  return canvas.convertToBlob({ type: "image/png" });
}

async function fetchImage(url) {
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw new Error("image-fetch-failed");
  }
  if (!res.ok) throw new Error("image-fetch-failed");
  const blob = await res.blob();
  if (!blob.size || (blob.type && !blob.type.startsWith("image/"))) {
    throw new Error("image-fetch-failed");
  }
  return blob;
}

// Stage 3: downscale to max 1024px long edge, JPEG q0.85.
// Keep PNG only if the source is already small enough AND has transparency.
async function downscale(blob) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();

  let mimeType = "image/jpeg";
  if (scale === 1 && blob.type === "image/png" && hasTransparency(ctx, w, h)) {
    mimeType = "image/png";
  }
  const out = await canvas.convertToBlob(
    mimeType === "image/jpeg" ? { type: mimeType, quality: 0.85 } : { type: mimeType }
  );
  return { base64: bufToBase64(await out.arrayBuffer()), mimeType };
}

function hasTransparency(ctx, w, h) {
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true;
  }
  return false;
}

function bufToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function friendlyError(e) {
  const msg = e?.message || "";
  if (msg === "image-fetch-failed") return "Couldn't download that image from the page.";
  if (msg === "Failed to fetch") return "Couldn't reach the AI provider. Check your internet connection.";
  if (/^HTTP 4(01|03)$/.test(msg)) return "Your API key was rejected. Open the extension settings and check it.";
  if (msg === "HTTP 429") return "The AI provider says you've hit your usage limit. Try again in a minute or check your plan.";
  if (/^HTTP 5\d\d$/.test(msg)) return "The AI provider is having trouble right now. Try again in a moment.";
  return msg || "Something went wrong. Please try again.";
}

function sendToTab(tabId, message) {
  // Fails on pages without the content script (chrome://, pre-install tabs) — nothing to do there.
  chrome.tabs.sendMessage(tabId, message).catch(() => {});
}
