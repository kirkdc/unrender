<div align="center">

# ✦ Unrender

### Turn any image into a prompt.

See a picture you love anywhere on the web. Unrender reads it and writes the prompt that would recreate it, copied straight to your clipboard, ready to paste into ChatGPT, Midjourney, or Gemini.

<!-- Replace the line below with your demo GIF. Record 8 to 12 seconds:
     hover a striking image on a real site, click the blue ✦, show the "copied" toast,
     then paste into ChatGPT. This single asset does more work than the whole README. -->
![Unrender in action](docs/demo.gif)

![License: MIT](https://img.shields.io/badge/license-MIT-blue) &nbsp;
![No backend](https://img.shields.io/badge/backend-none-brightgreen) &nbsp;
![No tracking](https://img.shields.io/badge/tracking-none-brightgreen) &nbsp;
![Bring your own key](https://img.shields.io/badge/keys-yours%2C%20on%20your%20device-brightgreen)

A free, open-source Chrome extension by **[Electric Mind AI](https://www.electricmindai.com)**.

</div>

---

## Why Unrender

There are plenty of image-to-prompt tools. Here is what makes this one different, worth trusting with your images and your API key:

- **Open source, top to bottom.** The whole thing is small and readable. No mystery, no lock-in. Audit it yourself.
- **No servers. No account. No sign-up.** Nothing to create, nothing to cancel, nothing phoning home.
- **You bring your own key**, so you are never metered, upsold, or throttled behind a paywall. Use the free tiers below and it costs nothing.
- **Your images go to one place only:** the AI provider *you* chose. Never to us. We do not have a server for them to go to.

---

## Get up and running (3 steps)

You need one thing to start: a **free AI key**. Think of it as a password that lets Unrender use an AI service on your behalf. It takes about two minutes to get, it stays on your computer and with the free options below it costs nothing. You only do this once.

### 1. Install the extension

*Until it is on the Chrome Web Store, install it by hand. It is easier than it sounds:*

1. Click the green **Code** button at the top of this page, choose **Download ZIP**, then unzip it.
2. In Chrome, open `chrome://extensions` (type that into the address bar).
3. Turn on **Developer mode** (top-right switch), click **Load unpacked**, and pick the unzipped folder.

![Installing Unrender](docs/screenshot-install.png)

### 2. Connect an AI provider

The setup page opens by itself after installing. Pick one:

| Provider | Cost | Where to get your key |
|---|---|---|
| **Google AI Studio** *(easiest)* | Free, generous limits | [aistudio.google.com/app/api-keys](https://aistudio.google.com/app/api-keys) — sign in with Google, click **Create API key** |
| **OpenRouter** | Free models available | [openrouter.ai/keys](https://openrouter.ai/keys) — sign in, click **Create Key** |
| **ChatGPT (OpenAI)** | Paid | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) — sign in, click **Create new secret key** |
| **Claude (Anthropic)** | Paid | [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) — sign in, open **API Keys**, create a key |
| **Grok (xAI)** | Paid | [console.x.ai](https://console.x.ai) — requires credits first |

Copy the key, paste it into the setup page and click **Save & Verify**. When you see **✓ Connected**, you are done.

![Connecting a provider](docs/screenshot-setup.png)

### 3. Use it

Two ways, on any website:

- **Hover** over a large image and click the blue **✦** button that appears, or
- **Right-click** an image and choose **Generate prompt**.

A few seconds later the prompt pops up on screen, already copied to your clipboard. If you like, Unrender opens ChatGPT, Gemini, or your own tool in a new tab so you can paste and go.

![Generating a prompt](docs/screenshot-result.png)

---

## Settings you might want

Open the options page (right-click the extension icon, choose **Options**) to:

- Choose which AI tool opens after generating: ChatGPT, Midjourney, Gemini, or your own URL. Or turn auto-open off.
- Turn the hover ✦ button off everywhere, or leave it on only for specific sites.
- Switch providers or models any time.

---

## Your privacy, plainly

This matters, so here it is with no hedging:

- **No servers.** Unrender has no backend, no account, no sign-up.
- **Your key stays on your device.** It is stored locally in Chrome and sent only to the AI provider *you* chose, over a secure connection.
- **Your images go only to your chosen provider.** Nowhere else.
- **No tracking, no analytics, no telemetry.** Nothing phones home.

For the technically inclined: keys live in `chrome.storage.local` (never `storage.sync`), are sent only in a request header (`Authorization`, or `x-api-key` for Anthropic) to the provider's official API endpoint and never touch content scripts. The source is small and readable. Audit away.

---

## Troubleshooting

- **"That key doesn't look right."** Make sure you copied the whole key, with no spaces.
- **Nothing happens on right-click.** Some sites (Instagram, Pinterest) replace the right-click menu. Use the hover ✦ button instead. It works everywhere.
- **"You've hit your usage limit."** Free tiers have daily limits. Wait a bit, or switch providers in the options page.

---

## Built by Electric Mind AI

Unrender is a small free tool from **[Electric Mind AI](https://www.electricmindai.com)**, a studio producing AI image, video, and automation work for brands and creators.

If a browser extension this small is this clean and this careful with your data, that is not an accident. It is how we build everything. Product photography without the studio day, character-driven video series, launch films and custom generation pipelines that run at scale.

- **Site:** [electricmindai.com](https://www.electricmindai.com)
- **Reels and character work:** [Instagram @electricmindai](https://www.instagram.com/electricmindai)
- **Longer builds and breakdowns:** [YouTube @electricmindai](https://www.youtube.com/@electricmindai)
- **More code:** [github.com/kirkdc](https://github.com/kirkdc)
- **Models:** [Hugging Face](https://huggingface.co/kirkdc)

**Need AI-generated images, video, or automation for your brand?** [Get in touch.](https://www.electricmindai.com)

---

## License

MIT. Free to use, fork, and build on, including commercially. See [LICENSE](LICENSE).
