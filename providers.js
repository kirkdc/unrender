// Provider table + generate() + verifyKey(). Pure, no chrome.* calls.

export const PROVIDERS = {
  openrouter: {
    name: "OpenRouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    keyPage: "https://openrouter.ai/keys",
    keyHint: "Sign in, click 'Create Key', copy it here. Free models available.",
    models: [
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (recommended)" },
      { id: "google/gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite (cheapest)" },
      { id: "qwen/qwen2.5-vl-72b-instruct:free", label: "Qwen 2.5 VL (free tier)" }
    ]
  },
  grok: {
    name: "Grok (xAI)",
    url: "https://api.x.ai/v1/chat/completions",
    keyPage: "https://console.x.ai",
    keyHint: "Create an account, open API Keys, create a key. Note: xAI has no free tier — you must buy credits before the API works.",
    models: [{ id: "grok-2-vision", label: "Grok 2 Vision" }]
  },
  google: {
    name: "Google AI Studio",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    keyPage: "https://aistudio.google.com/app/api-keys",
    keyHint: "Sign in with Google, click 'Create API key'. Generous free tier.",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (recommended)" },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" }
    ]
  },
  openai: {
    name: "ChatGPT (OpenAI)",
    url: "https://api.openai.com/v1/chat/completions",
    keyPage: "https://platform.openai.com/api-keys",
    keyHint: "Sign in, click 'Create new secret key', copy it here. Requires a paid OpenAI account with credits — there's no free tier.",
    // gpt-4o family accepts the OpenAI-standard `max_tokens` + string/vision
    // messages this shared client sends; newer reasoning models (o-series/gpt-5)
    // require `max_completion_tokens` and would need their own branch.
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o mini (cheapest, recommended)" },
      { id: "gpt-4o", label: "GPT-4o (higher quality)" }
    ]
  },
  anthropic: {
    name: "Claude (Anthropic)",
    // Anthropic's native Messages API — not OpenAI-compatible. generate() and
    // verifyKey() branch on this `api` marker.
    api: "anthropic",
    url: "https://api.anthropic.com/v1/messages",
    keyPage: "https://console.anthropic.com/settings/keys",
    keyHint: "Sign in, open API Keys, create a key here. Requires paid Anthropic credits — there's no free tier.",
    models: [
      { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (cheapest, recommended)" },
      { id: "claude-sonnet-5", label: "Claude Sonnet 5 (balanced)" },
      { id: "claude-opus-4-8", label: "Claude Opus 4.8 (highest quality)" }
    ]
  }
};
// Model lists are a starting point — verify each id with a live request during Step 2
// and adjust to whatever the provider actually serves at implementation time.

export const DEFAULT_INSTRUCTION =
  "You are an expert at reverse-engineering text-to-image prompts. Study the image and write ONE prompt that recreates it faithfully. " +
  "Describe, in this order, only what is visibly present: main subject (specific physical details, clothing, expression); pose or action; setting and background; composition and camera angle; lighting (quality, direction, source); color palette and mood; and artistic or photographic medium and style. " +
  "If it is a photograph, name the lens, depth of field, and camera or film look; if it is art or illustration, name the medium and technique. Put any visible text in \"quotation marks\" exactly as written. " +
  "Rules: one flowing paragraph of natural language, 70-110 words. Be definitive - never write 'appears to be', 'seems', 'possibly', or any hedging. Describe what IS present, not what is absent. Do not interpret narrative or meaning beyond what is visually evident. Output only the prompt text - no preamble, labels, lists, or commentary.";

// Output-token cap. Must comfortably exceed the ~150 tokens a prompt needs,
// because "thinking" models (e.g. Gemini 2.5 Flash) spend hidden reasoning
// tokens from this same budget first — too low a cap truncates the answer.
// (OpenRouter's FREE tier reserves against this number; if it 402s there,
// lower it or disable that model's reasoning.)
const MAX_OUTPUT_TOKENS = 15100;

const ANTHROPIC_VERSION = "2023-06-01";
// Anthropic blocks direct browser/extension calls unless this opt-in header is
// present. We run in the background service worker with host permission, so the
// key never reaches a page — this only lifts Anthropic's CORS guard.
const ANTHROPIC_BROWSER_HEADER = { "anthropic-dangerous-direct-browser-access": "true" };

// Read `error.message` from a failed JSON response, falling back to HTTP <status>.
async function httpError(res) {
  let msg = `HTTP ${res.status}`;
  try { msg = (await res.json())?.error?.message || msg; } catch {}
  return new Error(msg);
}

export async function generate({ providerId, apiKey, model, instruction, imageBase64, mimeType }) {
  const p = PROVIDERS[providerId];
  if (p.api === "anthropic") {
    return generateAnthropic(p, { apiKey, model, instruction, imageBase64, mimeType });
  }
  const res = await fetch(p.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages: [{ role: "user", content: [
        { type: "text", text: instruction },
        { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } }
      ]}]
    })
  });
  if (!res.ok) throw await httpError(res);
  const choice = (await res.json())?.choices?.[0];
  const text = choice?.message?.content?.trim();
  if (!text) throw new Error("The AI returned an empty response.");
  if (choice?.finish_reason === "length") {
    console.warn("[imp] response truncated (finish_reason=length) — the model likely spent the token budget on internal 'thinking'. Raise MAX_OUTPUT_TOKENS or use a non-reasoning model.");
  }
  return text;
}

// Native Anthropic Messages API: x-api-key + anthropic-version headers, and an
// image content block shaped as { type:"image", source:{ type:"base64", ... } }.
async function generateAnthropic(p, { apiKey, model, instruction, imageBase64, mimeType }) {
  const res = await fetch(p.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      ...ANTHROPIC_BROWSER_HEADER
    },
    body: JSON.stringify({
      model,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages: [{ role: "user", content: [
        { type: "text", text: instruction },
        { type: "image", source: { type: "base64", media_type: mimeType, data: imageBase64 } }
      ]}]
    })
  });
  if (!res.ok) throw await httpError(res);
  const json = await res.json();
  const text = json?.content?.find((b) => b.type === "text")?.text?.trim();
  if (!text) throw new Error("The AI returned an empty response.");
  if (json?.stop_reason === "max_tokens") {
    console.warn("[imp] Claude response truncated (stop_reason=max_tokens) — raise MAX_OUTPUT_TOKENS.");
  }
  return text;
}

export async function verifyKey({ providerId, apiKey, model }) {
  const p = PROVIDERS[providerId];
  const req = p.api === "anthropic"
    ? {
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": ANTHROPIC_VERSION,
          ...ANTHROPIC_BROWSER_HEADER
        },
        body: { model, max_tokens: 1, messages: [{ role: "user", content: "hi" }] }
      }
    : {
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: { model, max_tokens: 1, messages: [{ role: "user", content: "hi" }] }
      };
  let res;
  try {
    res = await fetch(p.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body) });
  } catch {
    return { ok: false, message: "Couldn't reach the provider. Check your internet connection and try again." };
  }
  if (res.ok) return { ok: true };
  if (res.status === 401 || res.status === 403) {
    return { ok: false, message: "That key doesn't look right — check you copied the whole thing." };
  }
  if (res.status === 429) {
    return { ok: false, message: "The provider says you've hit a usage limit. Wait a minute and try again." };
  }
  let detail = "";
  try { detail = (await res.json())?.error?.message || ""; } catch {}
  return { ok: false, message: detail || `Something went wrong on the provider's side (error ${res.status}). Try again in a moment.` };
}
