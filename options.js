import { PROVIDERS, verifyKey } from "./providers.js";

const DESCRIPTIONS = {
  openrouter: "One key, access to many AI models. Free options available.",
  google: "Google's Gemini models. Generous free tier.",
  grok: "xAI's vision model. Requires an xAI account.",
  openai: "GPT-4o vision models. Use your existing OpenAI key and credits.",
  anthropic: "Claude vision models. Use your existing Anthropic key and credits."
};

const cardsEl = document.getElementById("cards");
const setupEl = document.getElementById("setup");
const keyHintEl = document.getElementById("key-hint");
const keyInput = document.getElementById("key-input");
const toggleBtn = document.getElementById("toggle-key");
const modelSelect = document.getElementById("model-select");
const saveBtn = document.getElementById("save");
const statusEl = document.getElementById("status");
const activeBanner = document.getElementById("active-banner");
const activeDetail = document.getElementById("active-detail");

let selectedId = null;
let saved = null; // last saved settings, so model can change without re-pasting the key

// Persistent indicator of which provider/model/key is currently in use.
function renderActive() {
  for (const card of cardsEl.children) {
    const badge = card.querySelector(".card-badge");
    if (badge) badge.hidden = !saved || card.dataset.id !== saved.providerId;
  }
  if (!saved) {
    activeBanner.hidden = true;
    return;
  }
  const p = PROVIDERS[saved.providerId];
  const modelLabel = p.models.find((m) => m.id === saved.model)?.label || saved.model;
  const maskedKey = "••••" + saved.apiKey.slice(-4);
  activeDetail.textContent = `${p.name} · ${modelLabel} · key ending ${maskedKey}`;
  activeBanner.hidden = false;
}

function setStatus(text, cls) {
  statusEl.textContent = text;
  statusEl.className = cls || "";
}

function selectProvider(id) {
  selectedId = id;
  for (const card of cardsEl.children) {
    card.classList.toggle("selected", card.dataset.id === id);
  }
  const p = PROVIDERS[id];
  keyHintEl.textContent = p.keyHint;
  modelSelect.textContent = "";
  for (const m of p.models) {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = m.label;
    modelSelect.appendChild(opt);
  }
  keyInput.value = "";
  if (saved && saved.providerId === id) {
    modelSelect.value = saved.model;
    keyInput.placeholder = "..." + saved.apiKey.slice(-4) + " (saved — paste to replace)";
  } else {
    keyInput.placeholder = "Paste your API key here";
  }
  setStatus("");
  setupEl.hidden = false;
}

for (const [id, p] of Object.entries(PROVIDERS)) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "card";
  card.dataset.id = id;

  const name = document.createElement("div");
  name.className = "card-name";
  name.textContent = p.name;

  const badge = document.createElement("span");
  badge.className = "card-badge";
  badge.textContent = "ACTIVE";
  badge.hidden = true;
  name.appendChild(badge);

  const desc = document.createElement("div");
  desc.className = "card-desc";
  desc.textContent = DESCRIPTIONS[id];

  const link = document.createElement("a");
  link.href = p.keyPage;
  link.target = "_blank";
  link.rel = "noopener";
  const hasFreeTier = id === "openrouter" || id === "google";
  link.textContent = hasFreeTier ? "Get your free key →" : "Get your key →";
  link.addEventListener("click", (e) => e.stopPropagation());

  card.append(name, desc, link);
  card.addEventListener("click", () => selectProvider(id));
  cardsEl.appendChild(card);
}

toggleBtn.addEventListener("click", () => {
  const show = keyInput.type === "password";
  keyInput.type = show ? "text" : "password";
  toggleBtn.textContent = show ? "Hide" : "Show";
});

saveBtn.addEventListener("click", async () => {
  const apiKey = keyInput.value.trim() ||
    (saved && saved.providerId === selectedId ? saved.apiKey : "");
  if (!apiKey) {
    setStatus("Please paste your API key first.", "error");
    return;
  }
  const settings = { providerId: selectedId, model: modelSelect.value, apiKey };
  saveBtn.disabled = true;
  setStatus("Checking your key…");
  const result = await verifyKey(settings);
  saveBtn.disabled = false;
  if (!result.ok) {
    setStatus(result.message, "error");
    return;
  }
  await chrome.storage.local.set({ settings });
  saved = settings;
  keyInput.value = "";
  keyInput.type = "password";
  toggleBtn.textContent = "Show";
  keyInput.placeholder = "..." + apiKey.slice(-4) + " (saved — paste to replace)";
  setStatus("✓ Connected", "ok");
  renderActive();
});

// --- "After generating" prefs (stored separately from settings: no key inside) ---

const PLATFORM_PRESETS = {
  chatgpt: { label: "ChatGPT", url: "https://chatgpt.com/?prompt={{prompt}}" },
  midjourney: { label: "Midjourney", url: "https://www.midjourney.com/imagine?prompt={{prompt}}" },
  gemini: { label: "Google Gemini", url: "https://gemini.google.com/app" },
  aistudio: { label: "Google AI Studio", url: "https://aistudio.google.com/prompts/new_chat" },
  custom: { label: "Custom URL…", url: "" }
};
const DEFAULT_PLATFORM_URL = PLATFORM_PRESETS.chatgpt.url;

const autoOpenEl = document.getElementById("auto-open");
const platformSelect = document.getElementById("platform-select");
const platformUrlEl = document.getElementById("platform-url");

for (const [id, p] of Object.entries(PLATFORM_PRESETS)) {
  const opt = document.createElement("option");
  opt.value = id;
  opt.textContent = p.label;
  platformSelect.appendChild(opt);
}

async function savePrefs(patch) {
  const { prefs = {} } = await chrome.storage.local.get("prefs");
  await chrome.storage.local.set({ prefs: { ...prefs, ...patch } });
}

autoOpenEl.addEventListener("change", () => savePrefs({ autoOpen: autoOpenEl.checked }));

platformSelect.addEventListener("change", () => {
  const preset = PLATFORM_PRESETS[platformSelect.value];
  platformUrlEl.hidden = platformSelect.value !== "custom";
  if (platformSelect.value !== "custom") {
    platformUrlEl.value = preset.url;
    savePrefs({ platformUrl: preset.url });
  }
});

platformUrlEl.addEventListener("change", () => {
  savePrefs({ platformUrl: platformUrlEl.value.trim() || DEFAULT_PLATFORM_URL });
});

// --- hover button prefs ---

const hoverToggle = document.getElementById("hover-toggle");
const disabledSitesEl = document.getElementById("disabled-sites");

hoverToggle.addEventListener("change", () => savePrefs({ hoverButton: hoverToggle.checked }));

disabledSitesEl.addEventListener("change", () => {
  const disabledSites = disabledSitesEl.value.split("\n").map((s) => s.trim()).filter(Boolean);
  savePrefs({ disabledSites });
});

(async () => {
  const stored = await chrome.storage.local.get(["settings", "prefs"]);
  saved = stored.settings || null;
  if (saved) selectProvider(saved.providerId);
  renderActive();

  const prefs = stored.prefs || {};
  autoOpenEl.checked = prefs.autoOpen !== false;
  const url = prefs.platformUrl || DEFAULT_PLATFORM_URL;
  const presetId = Object.keys(PLATFORM_PRESETS).find((id) => PLATFORM_PRESETS[id].url === url) || "custom";
  platformSelect.value = presetId;
  platformUrlEl.value = url;
  platformUrlEl.hidden = presetId !== "custom";

  hoverToggle.checked = prefs.hoverButton !== false;
  disabledSitesEl.value = (prefs.disabledSites || []).join("\n");
})();
