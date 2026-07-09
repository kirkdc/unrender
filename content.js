// Content script: hover button, rect measurement, toast UI, clipboard. Never sees the key.

// ---- prefs (content reads ONLY the "prefs" key — never "settings", which holds the API key)

let prefs = {};
chrome.storage.local.get("prefs").then((s) => { prefs = s.prefs || {}; });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.prefs) prefs = changes.prefs.newValue || {};
});

function siteDisabled() {
  const host = location.hostname;
  return (prefs.disabledSites || []).some((d) => host === d || host.endsWith("." + d));
}

// ---- remember the last right-clicked element (background only knows srcUrl)

let lastTarget = null;
let lastTargetTime = 0;
window.addEventListener("contextmenu", (e) => {
  lastTarget = e.target;
  lastTargetTime = Date.now();
}, true);

// ---- message hub

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "result") {
    onResult(msg);
  } else if (msg.type === "fetchImage") {
    fetchAsDataUrl(msg.url).then(sendResponse, () => sendResponse(null));
    return true; // async response
  } else if (msg.type === "measureRect") {
    measureRect(msg.srcUrl).then(sendResponse, () => sendResponse(null));
    return true;
  }
});

function onResult(msg) {
  setGenerating(false);
  if (msg.ok) {
    copyText(msg.prompt).then((copied) => {
      showToast(copied ? "Copied ✓" : "Couldn't auto-copy — select the text below", msg.prompt, {
        isError: !copied,
        prompt: msg.prompt,
        platformUrl: msg.platformUrl
      });
    });
  } else {
    showToast("Couldn't generate a prompt", msg.error, { isError: true });
  }
}

// Page-context fetch: sees blob: URLs and sends the page's cookies (auth CDNs).
async function fetchAsDataUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("fetch failed");
  const blob = await res.blob();
  if (!blob.size || (blob.type && !blob.type.startsWith("image/"))) throw new Error("not an image");
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
  return { dataUrl };
}

// Find the image (last right-click target, or an <img> matching srcUrl), scroll it
// into view, and return its viewport rect in device pixels for screenshot cropping.
async function measureRect(srcUrl) {
  let el = Date.now() - lastTargetTime < 15000 ? lastTarget : null;
  if (srcUrl) {
    const match = [...document.images].find((i) => i.currentSrc === srcUrl || i.src === srcUrl);
    if (match) el = match;
  }
  if (!el || !el.isConnected) return null;
  el.scrollIntoView({ block: "nearest" });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const r = el.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const left = Math.max(0, r.left);
  const top = Math.max(0, r.top);
  const right = Math.min(window.innerWidth, r.right);
  const bottom = Math.min(window.innerHeight, r.bottom);
  if (right - left < 8 || bottom - top < 8) return null;
  return { x: left * dpr, y: top * dpr, w: (right - left) * dpr, h: (bottom - top) * dpr };
}

// ---- hover ✦ button: one reusable fixed-position element, never inserted per-image

// Minimum rendered size (CSS px) to show the button. Kept modest so image-search
// result grids qualify — Bing/Vecteezy render thumbnails in ~180px-tall rows.
const MIN_IMG_SIZE = 150;

let hoverBtn = null;
let hoverImg = null;
let generating = false;

function getHoverBtn() {
  if (!hoverBtn) {
    hoverBtn = document.createElement("button");
    hoverBtn.className = "imp-hover-btn";
    hoverBtn.textContent = "✦";
    hoverBtn.title = "Generate an image prompt";
    hoverBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (generating || !hoverImg) return;
      setGenerating(true);
      lastTarget = hoverImg; // so measureRect finds it for the screenshot fallback
      lastTargetTime = Date.now();
      chrome.runtime.sendMessage({
        type: "generate",
        imageUrl: hoverImg.currentSrc || hoverImg.src,
        altText: hoverImg.alt || "",
        pageUrl: location.href
      });
    });
  }
  return hoverBtn;
}

function setGenerating(on) {
  generating = on;
  hoverBtn?.classList.toggle("imp-loading", on);
  if (on) setTimeout(() => setGenerating(false), 90000); // safety: never stuck spinning
}

function hideHoverBtn() {
  if (!generating) {
    hoverBtn?.remove();
    hoverImg = null;
  }
}

// Instagram/Pinterest cover their images with overlay divs, so the hover target
// is rarely the <img> itself — also check what's stacked under the cursor.
function findLargeImage(e) {
  const candidates = e.target instanceof HTMLImageElement
    ? [e.target]
    : document.elementsFromPoint(e.clientX, e.clientY);
  for (const el of candidates) {
    if (el instanceof HTMLImageElement) {
      const r = el.getBoundingClientRect();
      if (r.width >= MIN_IMG_SIZE && r.height >= MIN_IMG_SIZE) return { img: el, rect: r };
      // Under-size: keep scanning — a larger image may sit beneath this one.
    }
  }
  return null;
}

document.addEventListener("mouseover", (e) => {
  const t = e.target;
  if (hoverBtn && (t === hoverBtn || hoverBtn.contains(t))) return;
  if (prefs.hoverButton !== false && !siteDisabled()) {
    const found = findLargeImage(e);
    if (found) {
      hoverImg = found.img;
      const btn = getHoverBtn();
      // Right edge, 60px above center: corners and center are where site UI
      // (save buttons, Instagram prev/next arrows) lives.
      btn.style.left = Math.round(found.rect.right - 40) + "px";
      btn.style.top = Math.round(found.rect.top + found.rect.height / 2 - 76) + "px";
      (document.body || document.documentElement).appendChild(btn);
      return;
    }
  }
  if (hoverImg) hideHoverBtn();
}, true);

window.addEventListener("scroll", hideHoverBtn, { passive: true, capture: true });

// ---- clipboard + toast

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for documents without focus.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    (document.body || document.documentElement).appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    ta.remove();
    return ok;
  }
}

function showToast(title, body, { isError, prompt, platformUrl } = {}) {
  document.querySelector(".imp-toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "imp-toast" + (isError ? " imp-error" : "");

  const titleEl = document.createElement("div");
  titleEl.className = "imp-title";
  titleEl.textContent = title;

  const closeBtn = document.createElement("button");
  closeBtn.className = "imp-close";
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => toast.remove());
  titleEl.appendChild(closeBtn);

  const bodyEl = document.createElement("div");
  bodyEl.className = "imp-text";
  bodyEl.textContent = body;

  toast.append(titleEl, bodyEl);

  if (prompt) {
    const actions = document.createElement("div");
    actions.className = "imp-actions";

    const copyBtn = document.createElement("button");
    copyBtn.className = "imp-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      copyBtn.textContent = (await copyText(prompt)) ? "Copied ✓" : "Copy failed";
    });
    actions.appendChild(copyBtn);

    if (platformUrl) {
      const openBtn = document.createElement("button");
      openBtn.className = "imp-btn";
      openBtn.textContent = "Open platform";
      openBtn.addEventListener("click", () => window.open(platformUrl, "_blank"));
      actions.appendChild(openBtn);
    }

    if (prefs.hoverButton !== false && !siteDisabled()) {
      const disBtn = document.createElement("button");
      disBtn.className = "imp-btn imp-subtle";
      disBtn.textContent = "Hide ✦ on this site";
      disBtn.addEventListener("click", async () => {
        const { prefs: p = {} } = await chrome.storage.local.get("prefs");
        const list = p.disabledSites || [];
        if (!list.includes(location.hostname)) list.push(location.hostname);
        await chrome.storage.local.set({ prefs: { ...p, disabledSites: list } });
        disBtn.textContent = "Hidden on " + location.hostname;
        disBtn.disabled = true;
        hideHoverBtn();
      });
      actions.appendChild(disBtn);
    }

    toast.appendChild(actions);
  }

  (document.body || document.documentElement).appendChild(toast);
  const timer = setTimeout(() => toast.remove(), prompt ? 30000 : 12000);
  toast.addEventListener("mouseenter", () => clearTimeout(timer), { once: true });
}
