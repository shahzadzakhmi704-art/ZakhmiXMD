// bot/src/creativeStudio.js
// Creative Studio using Jimp for local template/card compositing and optional external image API
// Strictly cleans temporary files and never claims Jimp output is AI-generated.

const fs = require("fs");
const os = require("os");
const path = require("path");
const Jimp = require("jimp");

const STYLE_PALETTES = {
  "black-gold": { bg: 0x111111ff, accent: 0xd4af37ff, text: 0xfef3c7ff, label: "BLACK / GOLD" },
  royal: { bg: 0x1b1446ff, accent: 0xc084fcff, text: 0xfaf5ffff, label: "ROYAL" },
  neon: { bg: 0x090d16ff, accent: 0x00f5d4ff, text: 0xe0fbfcff, label: "NEON" },
  cyber: { bg: 0x12091dff, accent: 0xff2a85ff, text: 0xfde2e4ff, label: "CYBER" },
  elegant: { bg: 0x1e293bff, accent: 0x94a3b8ff, text: 0xf8fafcff, label: "ELEGANT" },
  minimal: { bg: 0xf4f4f5ff, accent: 0x18181bff, text: 0x18181bff, label: "MINIMAL" },
};

function normalizeStyle(styleName = "") {
  const key = String(styleName || "").toLowerCase().trim();
  return STYLE_PALETTES[key] ? key : "black-gold";
}

async function generateCardBuffer({
  title = "ZakhmiXMD",
  subtitle = "Shahzad Zakhmi 007",
  styleName = "black-gold",
  width = 800,
  height = 800,
  inputImageBuffer = null,
}) {
  const palette = STYLE_PALETTES[normalizeStyle(styleName)];
  let img;

  if (inputImageBuffer && Buffer.isBuffer(inputImageBuffer) && inputImageBuffer.length > 0) {
    img = await Jimp.read(inputImageBuffer);
    img.cover(width, height);
  } else {
    img = new Jimp(width, height, palette.bg);
  }

  const border = Math.max(8, Math.floor(Math.min(width, height) * 0.025));
  const frameImg = new Jimp(width, height, palette.accent);
  const innerW = Math.max(10, width - border * 2);
  const innerH = Math.max(10, height - border * 2);
  const innerClone = img.clone().resize(innerW, innerH);
  frameImg.composite(innerClone, border, border);

  const barH = Math.max(36, Math.floor(height * 0.08));
  const topBar = new Jimp(innerW, barH, palette.accent);
  topBar.opacity(0.22);
  frameImg.composite(topBar, border, border);

  const fontLarge = await Jimp.loadFont(Jimp.FONT_SANS_64_WHITE);
  const fontSmall = await Jimp.loadFont(Jimp.FONT_SANS_32_WHITE);

  const safeTitle = String(title || "ZakhmiXMD").slice(0, 32);
  const safeSub = String(subtitle || "").slice(0, 48);

  frameImg.print(
    fontLarge,
    border + 24,
    Math.floor(height * 0.36),
    { text: safeTitle, alignmentX: Jimp.HORIZONTAL_ALIGN_CENTER },
    innerW - 48
  );

  if (safeSub) {
    frameImg.print(
      fontSmall,
      border + 24,
      Math.floor(height * 0.52),
      { text: safeSub, alignmentX: Jimp.HORIZONTAL_ALIGN_CENTER },
      innerW - 48
    );
  }

  return await frameImg.getBufferAsync(Jimp.MIME_PNG);
}

async function runCreativeCommand({
  command,
  rawArgs = "",
  styleName = "black-gold",
  quotedBuffer = null,
}) {
  const cmd = String(command || "").toLowerCase();
  const text = String(rawArgs || "").trim();

  if (cmd === "dpgen") {
    const apiKey = process.env.IMAGE_GEN_API_KEY || process.env.OPENAI_API_KEY || "";
    const apiUrl = process.env.IMAGE_GEN_API_URL || "";
    if (apiKey && apiUrl && typeof fetch === "function" && text) {
      try {
        const resp = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ prompt: `${text} (${styleName} style)`, size: "1024x1024" }),
        });
        if (resp.ok) {
          const data = await resp.json().catch(() => ({}));
          if (data.b64_json) {
            return {
              ok: true,
              buffer: Buffer.from(data.b64_json, "base64"),
              caption: `Generated via configured image API (${styleName}).`,
            };
          }
        }
      } catch {
        // Fall through to Jimp card template below
      }
    }

    const buf = await generateCardBuffer({
      title: text || "ZakhmiXMD",
      subtitle: apiKey ? "API response unavailable — Jimp card fallback" : "No external image API key set — Jimp template card",
      styleName,
      width: 800,
      height: 800,
    });
    return {
      ok: true,
      buffer: buf,
      caption: apiKey
        ? `Image API returned no direct image; rendered Jimp template card (${styleName}).`
        : `No external AI image provider configured (IMAGE_GEN_API_KEY missing). Rendered Jimp template card (${styleName}) — not AI-generated.`,
    };
  }

  if (cmd === "dpframe") {
    if (!quotedBuffer || !Buffer.isBuffer(quotedBuffer)) {
      return { ok: false, text: "Reply to an image with `.dpframe` to add a frame." };
    }
    const buf = await generateCardBuffer({
      title: text || "",
      subtitle: "",
      styleName,
      width: 800,
      height: 800,
      inputImageBuffer: quotedBuffer,
    });
    return { ok: true, buffer: buf, caption: `Frame applied with Jimp (${styleName}).` };
  }

  if (cmd === "dpedit") {
    if (!quotedBuffer || !Buffer.isBuffer(quotedBuffer)) {
      return { ok: false, text: "Reply to an image with `.dpedit <note>` to edit." };
    }
    const apiKey = process.env.IMAGE_GEN_API_KEY || "";
    const buf = await generateCardBuffer({
      title: text || "EDITED",
      subtitle: apiKey ? "Jimp edit layer" : "No external edit API key — Jimp edit layer only",
      styleName,
      width: 800,
      height: 800,
      inputImageBuffer: quotedBuffer,
    });
    return {
      ok: true,
      buffer: buf,
      caption: apiKey
        ? "Image processed with Jimp edit layer."
        : "No external image-edit API key configured; applied local Jimp composition only.",
    };
  }

  const [part1, part2] = text.split("|").map((s) => (s || "").trim());
  const isBanner = cmd === "banner";
  const buf = await generateCardBuffer({
    title: part1 || (cmd === "shayricard" ? "SHAYARI" : "ZAKHMI XMD"),
    subtitle: part2 || (cmd === "shayricard" ? text : `Style: ${styleName}`),
    styleName,
    width: isBanner ? 1200 : 800,
    height: isBanner ? 628 : 800,
  });

  return {
    ok: true,
    buffer: buf,
    caption: `Created ${cmd} card using Jimp (${styleName}) — template composition, not AI-generated.`,
  };
}

async function withTempWorkDir(prefix, fn) {
  const base = process.env.TEMP_WORK_DIR || os.tmpdir();
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, prefix));
  try {
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = {
  STYLE_PALETTES,
  normalizeStyle,
  generateCardBuffer,
  runCreativeCommand,
  withTempWorkDir,
};
