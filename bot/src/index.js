const express = require("express");
const cors = require("cors");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const config = require("./config");
const { PersistentStore } = require("./store");
const {
  ALL_100_COMMANDS,
  buildMenuText,
  execute100Command,
} = require("./commands100");
const { fetchYouTubeSongTrack } = require("./ytMusic");
const { handleLiveControlCommand } = require("./liveControl");

const execFileAsync = promisify(execFile);
const startTime = Date.now();
const store = new PersistentStore();

const OWNER_DEV_NUMBER = "923256326517";
const OWNER_ONLY_COMMANDS = new Set([
  "getfile",
  "delfile",
  "status",
  "health",
  "setprefix",
  "fix",
  "restart",
  "toggle",
  "kickall",
]);

function getBotMode() {
  const rawMode = String(store.getState()?.mode || "PUBLIC").toUpperCase();
  return rawMode === "PRIVATE" ? "PRIVATE" : "PUBLIC";
}

function setBotMode(nextMode) {
  const normalized = String(nextMode || "").toUpperCase() === "PRIVATE" ? "PRIVATE" : "PUBLIC";
  if (typeof store.setMode === "function") {
    store.setMode(normalized);
  } else if (store.state) {
    store.state.mode = normalized;
  }
  return normalized;
}

const activeSockets = new Map();
const connectedNumbers = new Set();
const pairRateLimit = new Map();
const userCommandCooldown = new Map();
const messageArchive = new Map();
const linkWarningMap = new Map();

let lastConnectionError = null;
let antiDeleteEnabled = false;
let antiLinkEnabled = false;
let meOpusIndex = 0;

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
const TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-media");
const MEDIA_FOLDER = path.join(process.cwd(), "bot/media");
const CATEGORY_FOLDERS = {
  general: path.join(process.cwd(), "bot/categories/general"),
  moderation: path.join(process.cwd(), "bot/categories/moderation"),
  media: path.join(process.cwd(), "bot/categories/media"),
  music: path.join(process.cwd(), "bot/categories/music"),
  system: path.join(process.cwd(), "bot/categories/system"),
};

fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });
Object.values(CATEGORY_FOLDERS).forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

const MENU_AUDIO = "AUD-20261212-WA0109.mp3";
const HACK_AUDIO = "AUD-20261213-WA0069.mp3";
const OWNER_AUDIO = "AUD-20261212-WA0110.mp3";

const ME_OPUS_FILES = [
  "AUD-20261213-WA0063.opus",
  "AUD-20261213-WA0065.opus",
  "AUD-20261213-WA0067.opus",
  "AUD-20261213-WA0068.opus",
  "AUD-20261212-WA0093.opus",
  "AUD-20261212-WA0094.opus",
  "AUD-20261212-WA0095.opus",
  "AUD-20261212-WA0096.opus",
  "AUD-20261212-WA0097.opus",
  "AUD-20261212-WA0098.opus",
  "AUD-20261212-WA0099.opus",
  "AUD-20261212-WA0100.opus",
  "AUD-20261212-WA0101.opus",
  "AUD-20261212-WA0102.opus",
  "AUD-20261212-WA0103.opus",
  "AUD-20261212-WA0104.opus",
  "AUD-20261212-WA0105.opus",
  "AUD-20261212-WA0106.opus",
  "AUD-20261212-WA0107.opus",
  "AUD-20261212-WA0108.opus",
];

const HACK_SEQUENCE_STEPS = [
  "🔒 Initializing Hack Sequence...",
  "💻 Connecting to Target Server...",
  "🛡️ Bypassing Firewall...",
  "🔑 Cracking Encryption...",
  "📂 Accessing Database...",
  "🔍 Searching for Data...",
  "📥 Downloading Files...",
  "🧹 Clearing Logs...",
  "🚪 Closing Connection...",
  "✅ Hack Complete! You've Been Hacked! 😈",
];

const SHORT_COMMAND_ALIASES = {
  m: "menu",
  k: "kick",
  s: "sticker",
  vv: "vv",
  me: "me",
  p: "play",
  tg: "tagall",
  ad: "antidelete",
  al: "antilink",
  md: "mode",
  dh: "hack",
};

const COMMAND_REACTIONS = {
  menu: "📜",
  owner: "👑",
  me: "✨",
  song: "🎶",
  play: "🎵",
  sticker: "🎨",
  vv: "👁️",
  antidelete: "🛡️",
  antilink: "🔗",
  mode: "⚙️",
  tagall: "🫦",
  hack: "👾",
  kick: "🚫",
  kickall: "🚫",
  getpp: "🖼️",
  tts: "🔊",
  pair: "🔐",
  react: "⚡",
  getfile: "📄",
  delfile: "🗑️",
  status: "📊",
  fix: "🔧",
};

const MENU_COMMAND_ENTRIES = [
  { emoji: "📜", cmd: "menu" },
  { emoji: "📜", cmd: "m" },
  { emoji: "👑", cmd: "owner" },
  { emoji: "✨", cmd: "me" },
  { emoji: "🖼️", cmd: "getpp" },
  { emoji: "🔊", cmd: "tts" },
  { emoji: "⚡", cmd: "react" },
  { emoji: "🚫", cmd: "kick" },
  { emoji: "🚫", cmd: "k" },
  { emoji: "🚫", cmd: "kickall" },
  { emoji: "🫦", cmd: "tagall" },
  { emoji: "🫦", cmd: "tg" },
  { emoji: "🛡️", cmd: "antidelete" },
  { emoji: "🛡️", cmd: "ad" },
  { emoji: "🔗", cmd: "antilink" },
  { emoji: "🔗", cmd: "al" },
  { emoji: "🎨", cmd: "sticker" },
  { emoji: "🎨", cmd: "s" },
  { emoji: "👁️", cmd: "vv" },
  { emoji: "🎵", cmd: "play" },
  { emoji: "🎵", cmd: "p" },
  { emoji: "🎶", cmd: "song" },
  { emoji: "⚙️", cmd: "mode" },
  { emoji: "⚙️", cmd: "md" },
  { emoji: "👾", cmd: "hack" },
  { emoji: "👾", cmd: "dh" },
  { emoji: "📊", cmd: "status" },
  { emoji: "🔧", cmd: "fix" },
  { emoji: "🔐", cmd: "pair" },
  { emoji: "📄", cmd: "getfile" },
  { emoji: "🗑️", cmd: "delfile" },
];

function getMenuCommandCount() {
  return MENU_COMMAND_ENTRIES.length;
}

process.on("uncaughtException", (err) => {
  lastConnectionError = `UncaughtException: ${err?.message || String(err)}`;
  console.error("[ShahzadXMD AutoRepair] uncaughtException:", lastConnectionError);
});

process.on("unhandledRejection", (reason) => {
  lastConnectionError = `UnhandledRejection: ${reason?.message || String(reason)}`;
  console.error("[ShahzadXMD AutoRepair] unhandledRejection:", lastConnectionError);
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, ms, label = "Operation timed out") {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timerId));
}

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function isAuthorizedOwnerDev(msg, senderNum, cleanNumber) {
  const allowedSet = new Set(
    [OWNER_DEV_NUMBER, normalizePhone(config.ownerNumber), normalizePhone(cleanNumber)].filter(Boolean)
  );
  return Boolean(msg?.key?.fromMe || (senderNum && allowedSet.has(senderNum)));
}

function resolveSafeProjectFile(relOrName) {
  const cleaned = String(relOrName || "").replace(/^[/\\]+/, "").trim();
  if (!cleaned) return null;
  const root = path.resolve(process.cwd());
  const target = path.resolve(root, cleaned);
  if (!target.startsWith(root + path.sep) && target !== root) {
    return null;
  }
  return target;
}

async function handleOwnerFileCommand(sock, chatId, msg, command, rawArgs) {
  const target = resolveSafeProjectFile(rawArgs);
  if (!target) {
    await sock.sendMessage(
      chatId,
      {
        text: [
          "📁 *FILE COMMAND USAGE:*",
          "• `.getfile ytMusic.js`",
          "• `.delfile temp_test.txt`",
        ].join("\n"),
      },
      { quoted: msg }
    );
    return;
  }

  if (command === "getfile") {
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      await sock.sendMessage(chatId, { text: "❌ File not found or target is a directory." }, { quoted: msg });
      return;
    }
    const stat = fs.statSync(target);
    if (stat.size > 15 * 1024 * 1024) {
      await sock.sendMessage(chatId, { text: "⚠️ File exceeds the 15MB size limit." }, { quoted: msg });
      return;
    }
    const buf = fs.readFileSync(target);
    await sock.sendMessage(
      chatId,
      {
        document: buf,
        fileName: path.basename(target),
        mimetype: "application/octet-stream",
      },
      { quoted: msg }
    );
    return;
  }

  if (command === "delfile") {
    const protectedFiles = new Set([
      "index.js",
      "package.json",
      "package-lock.json",
      "Dockerfile",
      ".dockerignore",
      "config.js",
      "store.js",
      "commands100.js",
      "ytMusic.js",
      "liveControl.js",
      "sessions",
      "bot",
      "node_modules",
      ".git",
    ]);
    const relName = path.relative(process.cwd(), target).replace(/\\/g, "/");
    const topSegment = relName.split("/")[0];

    if (protectedFiles.has(relName) || protectedFiles.has(topSegment)) {
      await sock.sendMessage(
        chatId,
        { text: `🛡️ Protected file *${relName}* cannot be deleted via WhatsApp command.` },
        { quoted: msg }
      );
      return;
    }

    if (!fs.existsSync(target)) {
      await sock.sendMessage(chatId, { text: "❌ File does not exist." }, { quoted: msg });
      return;
    }

    fs.rmSync(target, { recursive: true, force: true });
    await sock.sendMessage(chatId, { text: `🗑️ Deleted: *${relName}*` }, { quoted: msg });
  }
}

function getConnectedSessionCount() {
  return connectedNumbers.size;
}

function getActiveSessionNumbers() {
  return Array.from(connectedNumbers);
}

function formatUptimeReadable(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${m}m ${s}s`;
}

function formatMenuSection(title, cmds, prefixVal) {
  return [
    `─────── ⸨ ✦ ${title} ✦ ⸩ ───────`,
    ...cmds.map((item) => `│ ${item.emoji} ${prefixVal}${item.cmd}`),
    "",
  ];
}

function buildStyledBotMenu(state) {
  const botTitle = (state?.botName || config.botName || "Shahzad Zakhmi 007").toUpperCase();
  const ownerTitle = (state?.ownerName || config.ownerName || "Shahzad MD").toUpperCase();
  const modeVal = getBotMode().toLowerCase();
  const prefixVal = state?.prefix || ".";
  const cmdCount = getMenuCommandCount();
  const uptimeStr = formatUptimeReadable(Date.now() - startTime);

  const byName = new Map(MENU_COMMAND_ENTRIES.map((x) => [x.cmd, x]));
  const pick = (names) => names.map((n) => byName.get(n)).filter(Boolean);

  return [
    `⚡👑 *${botTitle}* 👑⚡`,
    "",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "إِيَّاكَ نَعْبُدُ وَ إِيَّاكَ نَسْتَعِيْنُ ☝️",
    "",
    "─────── ⸨ ✦ SYSTEM INFO ✦ ⸩ ───────",
    "",
    `│ 🤖 *BOT NAME* : ${botTitle} 🚩`,
    `│ 👤 *OWNER*    : ${ownerTitle} 👑`,
    `│ ⏱️ *UPTIME*   : ${uptimeStr} ⚡`,
    `│ 📜 *CMDS*     : ${cmdCount} 🔥`,
    `│ 🌐 *MODE*     : ${modeVal} 🛡️`,
    `│ ⚙️ *PREFIX*   : ${prefixVal} ✨`,
    "",
    ...formatMenuSection("1. GENERAL & MENU", pick(["menu", "m", "owner", "me", "getpp", "tts", "react"]), prefixVal),
    ...formatMenuSection("2. GROUP MODERATION", pick(["kick", "k", "kickall", "tagall", "tg", "antidelete", "ad", "antilink", "al"]), prefixVal),
    ...formatMenuSection("3. MEDIA & STICKERS", pick(["sticker", "s", "vv"]), prefixVal),
    ...formatMenuSection("4. MUSIC & SEARCH", pick(["play", "p", "song"]), prefixVal),
    ...formatMenuSection("5. SYSTEM & PAIR", pick(["mode", "md", "hack", "dh", "status", "fix", "pair", "getfile", "delfile"]), prefixVal),
    "──────────────────────────────",
  ].join("\n");
}

function resolveMediaFilePath(fileName) {
  const candidates = [
    path.join(MEDIA_FOLDER, fileName),
    path.join(__dirname, "bot/media", fileName),
    path.join(__dirname, "media", fileName),
    path.join(process.cwd(), "media", fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function getNextMeOpusFileName() {
  const existing = ME_OPUS_FILES.filter((name) => fs.existsSync(resolveMediaFilePath(name)));
  const pool = existing.length > 0 ? existing : ME_OPUS_FILES;
  const picked = pool[meOpusIndex % pool.length];
  meOpusIndex += 1;
  return picked;
}

function buildForwardedChannelContext() {
  return {
    forwardingScore: 999,
    isForwarded: true,
    forwardedNewsletterMessageInfo: {
      newsletterJid: config.channelJid || "120363431725172035@newsletter",
      newsletterName: config.botName || "Shahzad Zakhmi 007",
      serverMessageId: 101,
    },
  };
}

function parseCommand(rawText, prefix = store.getState().prefix || ".") {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(prefix)) return null;
  const body = trimmed.slice(prefix.length).trim();
  if (!body) return null;
  const parts = body.split(/\s+/);
  const rawCmd = parts[0].toLowerCase();
  const command = SHORT_COMMAND_ALIASES[rawCmd] || rawCmd;
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();
  return { command, rawCmd, args, rawArgs, raw: trimmed };
}

function unwrapViewOnceMessage(messageObj) {
  if (!messageObj || typeof messageObj !== "object") return messageObj;
  if (messageObj.viewOnceMessageV2?.message) {
    return unwrapViewOnceMessage(messageObj.viewOnceMessageV2.message);
  }
  if (messageObj.viewOnceMessageV2Extension?.message) {
    return unwrapViewOnceMessage(messageObj.viewOnceMessageV2Extension.message);
  }
  if (messageObj.viewOnceMessage?.message) {
    return unwrapViewOnceMessage(messageObj.viewOnceMessage.message);
  }
  return messageObj;
}

function extractTextAndMedia(msg) {
  const rawM = msg?.message;
  if (!rawM) return { text: "", hasMedia: false, mediaType: null, quotedMsg: null, mentionedJids: [] };
  const m = unwrapViewOnceMessage(rawM);

  const contextInfo =
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.audioMessage?.contextInfo ||
    m.stickerMessage?.contextInfo ||
    rawM.extendedTextMessage?.contextInfo ||
    null;

  const mentionedJids = Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : [];

  const quotedRaw = contextInfo?.quotedMessage ? unwrapViewOnceMessage(contextInfo.quotedMessage) : null;
  const quotedMsg = quotedRaw
    ? {
        key: {
          remoteJid: msg.key.remoteJid,
          fromMe: Boolean(
            contextInfo.participant &&
              normalizeJidUser(contextInfo.participant) === normalizeJidUser(msg.key.participant || "")
          ),
          id: contextInfo.stanzaId,
          participant: contextInfo.participant,
        },
        message: quotedRaw,
      }
    : null;

  const text =
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    "";

  let hasMedia = false;
  let mediaType = null;
  if (m.imageMessage) {
    hasMedia = true;
    mediaType = "image";
  } else if (m.videoMessage) {
    hasMedia = true;
    mediaType = "video";
  } else if (m.audioMessage) {
    hasMedia = true;
    mediaType = "audio";
  } else if (m.stickerMessage) {
    hasMedia = true;
    mediaType = "sticker";
  }

  return { text: String(text || ""), hasMedia, mediaType, quotedMsg, mentionedJids };
}

async function downloadBaileysMediaBuffer(messageObj) {
  const unwrapped = unwrapViewOnceMessage(messageObj);
  if (!unwrapped) return null;
  const baileys = require("@whiskeysockets/baileys");
  const { downloadContentFromMessage } = baileys;
  if (typeof downloadContentFromMessage !== "function") return null;

  const candidates = [
    [unwrapped.imageMessage, "image"],
    [unwrapped.videoMessage, "video"],
    [unwrapped.audioMessage, "audio"],
    [unwrapped.stickerMessage, "sticker"],
    [unwrapped.documentMessage, "document"],
  ];

  for (const [content, mediaKind] of candidates) {
    if (!content) continue;
    const stream = await downloadContentFromMessage(content, mediaKind);
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return { buffer: Buffer.concat(chunks), kind: mediaKind };
  }
  return null;
}

async function convertBufferWithFfmpeg(inputBuffer, inExt, outExt, extraArgs = []) {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inPath = path.join(TEMP_ROOT, `in_${id}.${inExt}`);
  const outPath = path.join(TEMP_ROOT, `out_${id}.${outExt}`);
  fs.writeFileSync(inPath, inputBuffer);
  try {
    await execFileAsync("ffmpeg", ["-y", "-i", inPath, ...extraArgs, outPath], { timeout: 25000 });
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size === 0) {
      throw new Error("Converted output file is empty.");
    }
    return fs.readFileSync(outPath);
  } finally {
    fs.rmSync(inPath, { force: true });
    fs.rmSync(outPath, { force: true });
  }
}

function isValidWebpBuffer(buf) {
  return Boolean(
    buf &&
      Buffer.isBuffer(buf) &&
      buf.length >= 16 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

async function createRealStickerWebp(inputBuffer, mediaKind) {
  if (!inputBuffer || !Buffer.isBuffer(inputBuffer) || inputBuffer.length < 20) {
    throw new Error("Invalid or empty media buffer for sticker conversion.");
  }

  if (isValidWebpBuffer(inputBuffer)) {
    return inputBuffer;
  }

  const errors = [];

  try {
    const webp = await convertBufferWithFfmpeg(
      inputBuffer,
      mediaKind === "video" ? "mp4" : "jpg",
      "webp",
      mediaKind === "video"
        ? [
            "-t",
            "5",
            "-vf",
            "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
            "-vcodec",
            "libwebp",
            "-lossless",
            "0",
            "-compression_level",
            "4",
            "-q:v",
            "75",
            "-loop",
            "0",
            "-preset",
            "default",
            "-an",
            "-vsync",
            "0",
          ]
        : [
            "-vf",
            "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
            "-vcodec",
            "libwebp",
            "-lossless",
            "0",
            "-compression_level",
            "4",
            "-q:v",
            "80",
            "-loop",
            "0",
            "-preset",
            "default",
            "-an",
            "-vsync",
            "0",
          ]
    );
    if (isValidWebpBuffer(webp)) {
      return webp;
    }
    errors.push("FFmpeg produced invalid WebP output.");
  } catch (err) {
    errors.push(`FFmpeg error: ${err?.message || String(err)}`);
  }

  try {
    const sharp = require("sharp");
    const webp = await sharp(inputBuffer, { animated: mediaKind === "video" })
      .resize(512, 512, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 80 })
      .toBuffer();
    if (isValidWebpBuffer(webp)) {
      return webp;
    }
    errors.push("Sharp produced invalid WebP output.");
  } catch (err) {
    errors.push(`Sharp error: ${err?.message || String(err)}`);
  }

  throw new Error(errors.join(" | ") || "Failed to encode valid WebP sticker.");
}

async function processMediaCommand(sock, chatId, msg, result) {
  const targetMessage = unwrapViewOnceMessage(result.quotedMsg?.message || msg?.message);
  let downloaded = null;
  if (result.mediaBuffer && Buffer.isBuffer(result.mediaBuffer)) {
    downloaded = { buffer: result.mediaBuffer, kind: result.mediaType || "image" };
  } else {
    downloaded = await downloadBaileysMediaBuffer(targetMessage);
  }

  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "❌ Please reply to an image or video with `.s` or `.sticker`." },
      { quoted: msg }
    );
    return;
  }

  const tool = result.tool;
  const buf = downloaded.buffer;

  if (tool === "s" || tool === "sticker" || tool === "as") {
    try {
      const stickerBuf = await createRealStickerWebp(buf, downloaded.kind);
      await sock.sendMessage(
        chatId,
        { sticker: stickerBuf, mimetype: "image/webp" },
        { quoted: msg }
      );
    } catch (err) {
      console.error("[ShahzadXMD] Sticker conversion failed:", err?.message || err);
      await sock.sendMessage(
        chatId,
        { text: `❌ Unable to build valid WebP sticker: ${err?.message || "Conversion error"}` },
        { quoted: msg }
      );
    }
    return;
  }

  if (tool === "toimg") {
    try {
      const pngBuf = await convertBufferWithFfmpeg(buf, "webp", "png");
      await sock.sendMessage(chatId, { image: pngBuf, caption: "🖼️ Sticker converted to image" }, { quoted: msg });
    } catch (err) {
      await sock.sendMessage(
        chatId,
        { text: `❌ Could not convert sticker to image: ${err?.message || "Conversion error"}` },
        { quoted: msg }
      );
    }
    return;
  }

  if (tool === "tomp3") {
    try {
      const mp3Buf = await convertBufferWithFfmpeg(buf, downloaded.kind === "video" ? "mp4" : "ogg", "mp3", [
        "-vn",
        "-ab",
        "128k",
      ]);
      await sock.sendMessage(
        chatId,
        { audio: mp3Buf, mimetype: "audio/mpeg", ptt: false },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(
        chatId,
        { text: `❌ Could not convert media to MP3: ${err?.message || "Conversion error"}` },
        { quoted: msg }
      );
    }
    return;
  }

  if (tool === "tomp4") {
    try {
      const mp4Buf = await convertBufferWithFfmpeg(buf, "webp", "mp4", [
        "-movflags",
        "faststart",
        "-pix_fmt",
        "yuv420p",
        "-vf",
        "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      ]);
      await sock.sendMessage(chatId, { video: mp4Buf, caption: "🎬 Converted to MP4" }, { quoted: msg });
    } catch (err) {
      await sock.sendMessage(
        chatId,
        { text: `❌ Could not convert sticker/media to MP4: ${err?.message || "Conversion error"}` },
        { quoted: msg }
      );
    }
    return;
  }

  if (tool === "crop" || tool === "resize" || tool === "blur" || tool === "take") {
    try {
      const vf =
        tool === "blur"
          ? "gblur=sigma=12"
          : tool === "crop"
          ? "crop=iw*0.8:ih*0.8"
          : "scale=640:640:force_original_aspect_ratio=decrease";
      const outImg = await convertBufferWithFfmpeg(buf, downloaded.kind === "sticker" ? "webp" : "jpg", "jpg", [
        "-vf",
        vf,
      ]);
      await sock.sendMessage(chatId, { image: outImg, caption: `🎨 Applied *${tool}*` }, { quoted: msg });
    } catch (err) {
      await sock.sendMessage(
        chatId,
        { text: `❌ Failed to apply *${tool}*: ${err?.message || "Conversion error"}` },
        { quoted: msg }
      );
    }
  }
}

async function openViewOnceMedia(sock, chatId, msg, quotedMsg) {
  const targetMessage = unwrapViewOnceMessage(quotedMsg?.message || msg?.message);
  const downloaded = await downloadBaileysMediaBuffer(targetMessage);
  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "👁️ Please reply to a View-Once image, video, or audio with `.vv`." },
      { quoted: msg }
    );
    return;
  }

  if (downloaded.kind === "image") {
    await sock.sendMessage(chatId, { image: downloaded.buffer, caption: "👁️ View-Once Image Opened" }, { quoted: msg });
  } else if (downloaded.kind === "video") {
    await sock.sendMessage(chatId, { video: downloaded.buffer, caption: "👁️ View-Once Video Opened" }, { quoted: msg });
  } else if (downloaded.kind === "audio") {
    await sock.sendMessage(
      chatId,
      { audio: downloaded.buffer, mimetype: "audio/ogg; codecs=opus", ptt: true },
      { quoted: msg }
    );
  } else {
    await sock.sendMessage(chatId, { text: "⚠️ Unable to open this View-Once media." }, { quoted: msg });
  }
}

async function downloadAudioUrlBuffer(url, timeoutMs = 14000) {
  if (!url || typeof url !== "string") return null;
  try {
    const resp = await withTimeout(
      fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      }),
      timeoutMs,
      "Audio fetch timeout"
    );
    if (!resp.ok) return null;
    const contentType = String(resp.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html") || contentType.includes("application/json")) {
      return null;
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length < 4096) return null;
    return {
      buffer: buf,
      mimetype: contentType.includes("audio/") ? contentType.split(";")[0] : "audio/mpeg",
    };
  } catch {
    return null;
  }
}

async function resolveFallbackSongTrack(query) {
  const q = String(query || "").trim();
  if (!q) return null;

  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=1`;
    const r = await withTimeout(fetch(itunesUrl), 9000, "iTunes timeout");
    if (r.ok) {
      const j = await r.json();
      const item = j?.results?.[0];
      if (item) {
        let dl = null;
        if (item.previewUrl) {
          dl = await downloadAudioUrlBuffer(item.previewUrl, 12000);
        }
        const sec = item.trackTimeMillis ? Math.floor(item.trackTimeMillis / 1000) : 0;
        const durStr = sec
          ? `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`
          : "N/A";
        return {
          title: item.trackName || q,
          duration: durStr,
          views: "N/A",
          channel: item.artistName || "Music",
          imageUrl: (item.artworkUrl100 || "").replace("100x100bb", "600x600bb") || null,
          audioBuffer: dl?.buffer || null,
          audioMimetype: dl?.mimetype || "audio/mp4",
        };
      }
    }
  } catch {
    // ignore iTunes error
  }

  return null;
}

function formatSongTrackCard(out) {
  const title = out?.title || out?.trackName || out?.query || "Unknown Track";
  const duration = out?.duration || "N/A";
  const views = out?.views || "N/A";
  const channel = out?.channel || out?.author || "YouTube";
  const hasAudio = Boolean(out?.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 4096);
  const statusText = hasAudio ? "Sent ✓" : "Audio unavailable on server";

  return [
    "🎧 *YOUTUBE SONG*",
    "",
    `📌 *Title*    : ${title}`,
    `⏱️ *Duration* : ${duration}`,
    `👁️ *Views*    : ${views}`,
    `📺 *Channel*  : ${channel}`,
    `📥 *Status*   : ${statusText}`,
  ].join("\n");
}

async function executeSearchOrMusic(result) {
  const provider = result.provider;
  const query = result.query;

  if (provider === "wiki") {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;
    const resp = await fetch(url, { headers: { "User-Agent": "ShahzadZakhmi007Bot/1.0" } });
    if (!resp.ok) return { text: `❌ No Wikipedia summary found for *${query}*.` };
    const data = await resp.json();
    return {
      text: [
        `📚 *${data.title || query}*`,
        "",
        data.extract || "No summary available.",
        data.content_urls?.desktop?.page ? `\n🔗 ${data.content_urls.desktop.page}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }

  if (provider === "define") {
    const word = encodeURIComponent(String(query).trim().split(/\s+/)[0]);
    const resp = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
    if (!resp.ok) return { text: `❌ Definition not found for *${query}*.` };
    const arr = await resp.json();
    const def = arr?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
    const partOfSpeech = arr?.[0]?.meanings?.[0]?.partOfSpeech || "";
    return {
      text: [
        `📖 *${arr?.[0]?.word || query}* ${partOfSpeech ? `(${partOfSpeech})` : ""}`,
        `• *Definition* : ${def || "No definition."}`,
      ].join("\n"),
    };
  }

  if (provider === "weather") {
    const geoResp = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1`
    );
    const geo = await geoResp.json();
    const place = geo?.results?.[0];
    if (!place) return { text: `❌ Location not found for *${query}*.` };
    const wResp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current_weather=true`
    );
    const w = await wResp.json();
    const cw = w?.current_weather;
    return {
      text: [
        `🌤️ *Weather in ${place.name}, ${place.country || ""}*`,
        `• *Temperature* : ${cw?.temperature ?? "N/A"}°C`,
        `• *Wind Speed*  : ${cw?.windspeed ?? "N/A"} km/h`,
      ].join("\n"),
    };
  }

  if (provider === "translate") {
    const parts = String(query).trim().split(/\s+/);
    const targetLang = parts.length > 1 && /^[a-z]{2,5}$/i.test(parts[0]) ? parts[0].toLowerCase() : "ur";
    const textToTranslate = targetLang === parts[0]?.toLowerCase() ? parts.slice(1).join(" ") : query;
    const trUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      textToTranslate
    )}&langpair=en|${encodeURIComponent(targetLang)}`;
    const trResp = await fetch(trUrl);
    const trData = await trResp.json();
    const translated = trData?.responseData?.translatedText;
    return {
      text: translated
        ? [
            `🌐 *Translation (${targetLang})*`,
            `• *Result* : ${translated}`,
          ].join("\n")
        : `❌ Could not translate "${textToTranslate}".`,
    };
  }

  if (provider === "play" || provider === "song" || provider === "music" || provider === "ytsearch") {
    let track = null;
    try {
      track = await withTimeout(fetchYouTubeSongTrack(query), 18000, "YouTube track timeout");
    } catch {
      track = null;
    }

    const hasTrackAudio = Boolean(
      track?.audioBuffer && Buffer.isBuffer(track.audioBuffer) && track.audioBuffer.byteLength > 4096
    );

    if (!track || !hasTrackAudio) {
      const fallback = await resolveFallbackSongTrack(query);
      if (fallback) {
        track = {
          ...(track || {}),
          ...fallback,
          title: track?.title || fallback.title,
          duration: track?.duration && track.duration !== "N/A" ? track.duration : fallback.duration,
          channel: track?.channel || fallback.channel,
          imageUrl: track?.imageUrl || fallback.imageUrl,
          audioBuffer: fallback.audioBuffer || track?.audioBuffer || null,
          audioMimetype: fallback.audioMimetype || track?.audioMimetype || "audio/mpeg",
        };
      }
    }

    const merged = track || { title: query };
    return {
      ...merged,
      text: formatSongTrackCard({ ...merged, query }),
    };
  }

  if (provider === "lyrics") {
    const resp = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
    if (resp.ok) {
      const list = await resp.json();
      const top = Array.isArray(list) ? list[0] : null;
      const plain = top?.plainLyrics ? String(top.plainLyrics).slice(0, 1400) : "";
      if (plain) {
        return { text: `🎤 *Lyrics — ${top.trackName || query}*\n\n${plain}` };
      }
    }
    return { text: `🎤 Lyrics not found for *${query}*.` };
  }

  if (provider === "news") {
    const resp = await fetch(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=5`
    );
    if (resp.ok) {
      const data = await resp.json();
      const hits = (data?.hits || []).slice(0, 5);
      if (hits.length) {
        return {
          text: `📰 *Top News / Stories for "${query}"*\n\n${hits
            .map(
              (h, i) =>
                `${i + 1}. *${h.title || "Story"}*\n   🔗 ${
                  h.url || `https://news.ycombinator.com/item?id=${h.objectID}`
                }`
            )
            .join("\n\n")}`,
        };
      }
    }
    return { text: `📰 No recent news found for *${query}*.` };
  }

  return { text: `🔎 Search completed for *${query}*.` };
}

function buildHeartTagAll(groupMeta, customNote = "") {
  const participants = Array.isArray(groupMeta?.participants) ? groupMeta.participants : [];
  if (!participants.length) return null;

  const groupSubject = groupMeta?.subject || "WhatsApp Group";
  const noteText = customNote ? customNote : "II";
  const mentions = [];

  const lines = [
    `🫅👑 *Group* : 🫅👑${groupSubject}🫅👑`,
    `🫅 *Members* : ${participants.length}`,
    `🫅 *Message* : ${noteText}`,
    "",
    "┌─── •• MENTIONS",
  ];

  participants.forEach((p) => {
    const jid = p?.id;
    const num = normalizeJidUser(jid);
    if (!jid || !num) return;
    mentions.push(jid);
    lines.push(`🫦 @${num}`);
  });

  return { text: lines.join("\n"), mentions };
}

async function sendHackSequenceAnimation(sock, chatId, msg) {
  if (typeof sock.sendMessage !== "function") return;
  const sent = await sock.sendMessage(chatId, { text: HACK_SEQUENCE_STEPS[0] }, { quoted: msg });

  for (let i = 1; i < HACK_SEQUENCE_STEPS.length; i += 1) {
    await sleep(950);
    const stepText = HACK_SEQUENCE_STEPS[i];
    if (sent?.key) {
      await sock.sendMessage(chatId, { text: stepText, edit: sent.key }).catch(async () => {
        await sock.sendMessage(chatId, { text: stepText });
      });
    } else {
      await sock.sendMessage(chatId, { text: stepText });
    }
  }

  await sleep(600);
  await sendLocalAudioFile(sock, chatId, HACK_AUDIO, msg, false);

  await sleep(600);
  await sock.sendMessage(chatId, {
    text: "😂 You've been HACKED!\n| Don't worry, it's just for fun!",
  });
}

function resolveKickTarget(msg, quotedMsg, mentionedJids, rawArgs) {
  if (quotedMsg?.key?.participant) {
    const num = normalizeJidUser(quotedMsg.key.participant);
    if (num) return { jid: quotedMsg.key.participant, num };
  }
  if (Array.isArray(mentionedJids) && mentionedJids.length > 0) {
    const targetJid = mentionedJids[0];
    const num = normalizeJidUser(targetJid);
    if (num) return { jid: targetJid, num };
  }
  const phoneDigits = normalizePhone(rawArgs);
  if (phoneDigits.length >= 7) {
    return { jid: `${phoneDigits}@s.whatsapp.net`, num: phoneDigits };
  }
  return null;
}

async function sendLocalAudioFile(sock, chatId, fileName, msg, ptt = false) {
  if (!fileName || typeof sock.sendMessage !== "function") return false;
  const fullPath = resolveMediaFilePath(fileName);
  if (!fs.existsSync(fullPath)) {
    return false;
  }

  const fileBuffer = fs.readFileSync(fullPath);
  if (!fileBuffer || fileBuffer.byteLength < 100) {
    return false;
  }

  const lower = fileName.toLowerCase();
  const isMp3 = lower.endsWith(".mp3");
  const isOpusOrOgg = lower.endsWith(".opus") || lower.endsWith(".ogg");
  const mimetype = isMp3 ? "audio/mpeg" : isOpusOrOgg ? "audio/ogg; codecs=opus" : "audio/mp4";

  await sock.sendMessage(
    chatId,
    {
      audio: fileBuffer,
      mimetype,
      ptt: isOpusOrOgg ? true : Boolean(ptt),
    },
    { quoted: msg }
  );
  return true;
}

async function sendReactionEmoji(sock, chatId, key, emoji) {
  if (!emoji || !key || typeof sock.sendMessage !== "function") return;
  await sock.sendMessage(chatId, { react: { text: emoji, key } }).catch(() => {});
}

function cacheMessageForAntiDelete(msg) {
  try {
    const id = msg?.key?.id;
    const chatId = msg?.key?.remoteJid;
    if (!id || !chatId || chatId === "status@broadcast") return;
    if (messageArchive.size > 2000) {
      const firstKey = messageArchive.keys().next().value;
      messageArchive.delete(firstKey);
    }
    messageArchive.set(`${chatId}:${id}`, {
      msg,
      cachedAt: Date.now(),
    });
  } catch {
    // ignore cache error
  }
}

async function handleIncomingMessage({
  text,
  senderId,
  chatId,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  quotedMsg = null,
  hasMedia = false,
  mediaType = null,
  sessionNumber = "",
  receivedAt = Date.now(),
}) {
  const senderNum = normalizeJidUser(senderId);
  const state = store.getState();
  const mode = getBotMode();

  if (mode === "PRIVATE" && !isOwner) {
    return { handled: true, type: "silent" };
  }

  const parsed = parseCommand(text, state.prefix || ".");
  if (!parsed) {
    return { handled: false };
  }

  if (OWNER_ONLY_COMMANDS.has(parsed.command) && !isOwner) {
    return { handled: true, type: "silent" };
  }

  return execute100Command({
    command: parsed.command,
    args: parsed.args,
    rawArgs: parsed.rawArgs,
    chatId,
    senderId,
    senderNum,
    isGroup,
    isOwner: Boolean(isOwner),
    isAdmin: Boolean(isAdmin),
    groupMeta,
    quotedMsg,
    hasMedia,
    mediaType,
    store,
    runtime: {
      startTime,
      receivedAt,
      sessionNumber,
      ownerNumber: config.ownerNumber || OWNER_DEV_NUMBER,
      socketConnected: connectedNumbers.size > 0,
      getConnectedSessionCount,
      getActiveSessionNumbers,
      lastError: lastConnectionError,
    },
  });
}

async function attachSocketEvents(sock, cleanNumber) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast") continue;

        if (!msg.message.protocolMessage) {
          cacheMessageForAntiDelete(msg);
        }

        if (msg.message.protocolMessage?.type === 0 && antiDeleteEnabled) {
          const deletedId = msg.message.protocolMessage.key?.id;
          const archived = messageArchive.get(`${chatId}:${deletedId}`);
          if (archived?.msg) {
            const { text: delText } = extractTextAndMedia(archived.msg);
            const mediaData = await downloadBaileysMediaBuffer(archived.msg.message);
            if (mediaData?.buffer?.length) {
              if (mediaData.kind === "image") {
                await sock.sendMessage(chatId, {
                  image: mediaData.buffer,
                  caption: `🛡️ *ANTI-DELETE*\n${delText || ""}`,
                });
              } else if (mediaData.kind === "video") {
                await sock.sendMessage(chatId, {
                  video: mediaData.buffer,
                  caption: `🛡️ *ANTI-DELETE*\n${delText || ""}`,
                });
              } else if (mediaData.kind === "audio") {
                await sock.sendMessage(chatId, {
                  audio: mediaData.buffer,
                  mimetype: "audio/ogg; codecs=opus",
                  ptt: true,
                });
              }
            } else if (delText) {
              await sock.sendMessage(chatId, {
                text: `🛡️ *ANTI-DELETE MESSAGE:*\n${delText}`,
              });
            }
          }
          continue;
        }

        if (msg.message.reactionMessage || msg.message.protocolMessage) continue;

        const state = store.getState();
        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup
          ? msg.key.participant || sock?.user?.id || chatId
          : msg.key.fromMe
          ? sock?.user?.id || chatId
          : chatId;

        const senderNum = normalizeJidUser(senderId);
        const isOwner = isAuthorizedOwnerDev(msg, senderNum, cleanNumber);
        const mode = getBotMode();

        if (mode === "PRIVATE" && !isOwner) {
          continue;
        }

        const cdKey = `${senderNum || chatId}`;
        const nowTs = Date.now();
        if (nowTs - (userCommandCooldown.get(cdKey) || 0) < 250) continue;
        userCommandCooldown.set(cdKey, nowTs);

        if (state.toggles?.autoread && typeof sock.readMessages === "function") {
          await sock.readMessages([msg.key]).catch(() => {});
        }
        if (state.toggles?.autotyping && typeof sock.sendPresenceUpdate === "function") {
          await sock.sendPresenceUpdate("composing", chatId).catch(() => {});
        }

        const { text, hasMedia, mediaType, quotedMsg, mentionedJids } = extractTextAndMedia(msg);
        if (!text.trim() && !hasMedia) continue;

        const trimmedText = text.trim();

        let groupMeta = {};
        let isAdmin = isOwner;
        if (isGroup && typeof sock.groupMetadata === "function") {
          try {
            groupMeta = await sock.groupMetadata(chatId);
            const match = (groupMeta?.participants || []).find((p) => normalizeJidUser(p.id) === senderNum);
            if (match && (match.admin === "admin" || match.admin === "superadmin")) {
              isAdmin = true;
            }
          } catch {
            // ignore metadata failure
          }
        }

        if (isGroup && antiLinkEnabled && !isAdmin && !isOwner && trimmedText) {
          const hasLink =
            /(https?:\/\/|www\.|chat\.whatsapp\.com\/|t\.me\/|tiktok\.com\/|youtube\.com\/|youtu\.be\/)/i.test(
              trimmedText
            );
          if (hasLink) {
            await sock.sendMessage(chatId, { delete: msg.key }).catch(() => {});
            const warnKey = `${chatId}:${senderNum}`;
            const nextWarns = (linkWarningMap.get(warnKey) || 0) + 1;
            linkWarningMap.set(warnKey, nextWarns);

            if (nextWarns >= 2) {
              linkWarningMap.delete(warnKey);
              await sock.sendMessage(chatId, {
                text: [
                  "🚫 *ANTI-LINK KICK*",
                  `• *User*   : @${senderNum}`,
                  "• *Reason* : Repeated link in group",
                ].join("\n"),
                mentions: [senderId],
              });
              if (typeof sock.groupParticipantsUpdate === "function") {
                await sock.groupParticipantsUpdate(chatId, [senderId], "remove").catch(() => {});
              }
            } else {
              await sock.sendMessage(chatId, {
                text: [
                  "⚠️ *ANTI-LINK WARNING (1/2)*",
                  `• *User*   : @${senderNum}`,
                  "• *Status* : Links are not allowed. Next link will kick.",
                ].join("\n"),
                mentions: [senderId],
              });
            }
            continue;
          }
        }

        const prefix = state.prefix || ".";
        const parsedDirect = parseCommand(trimmedText, prefix);

        if (parsedDirect) {
          const cmdEmoji = COMMAND_REACTIONS[parsedDirect.command] || "⚡";
          await sendReactionEmoji(sock, chatId, msg.key, cmdEmoji);

          if (["getfile", "delfile"].includes(parsedDirect.command)) {
            if (!isOwner) {
              await sock.sendMessage(chatId, { text: "❌ This command is for the bot owner only." }, { quoted: msg });
              continue;
            }
            await handleOwnerFileCommand(sock, chatId, msg, parsedDirect.command, parsedDirect.rawArgs);
            continue;
          }

          if (
            ["status", "health", "setprefix", "fix", "restart", "toggle"].includes(
              parsedDirect.command
            )
          ) {
            const ctrlReply = await handleLiveControlCommand({
              command: parsedDirect.command,
              args: parsedDirect.args,
              rawArgs: parsedDirect.rawArgs,
              isOwner,
              store,
              startTime,
              tempDirs: [TEMP_ROOT, path.join(os.tmpdir(), "shahzad-007-yt")],
              getConnectedSessionCount,
              getLastError: () => lastConnectionError,
              getAntiDelete: () => antiDeleteEnabled,
              setAntiDelete: (val) => {
                antiDeleteEnabled = Boolean(val);
              },
              getAntiLink: () => antiLinkEnabled,
              setAntiLink: (val) => {
                antiLinkEnabled = Boolean(val);
              },
            });
            if (ctrlReply) {
              await sock.sendMessage(chatId, { text: ctrlReply }, { quoted: msg });
            }
            continue;
          }

          if (parsedDirect.command === "kickall") {
            if (!isGroup) {
              await sock.sendMessage(chatId, { text: "⚠️ This command only works in groups." }, { quoted: msg });
              continue;
            }
            if (!isOwner) {
              await sock.sendMessage(chatId, { text: "❌ Only the bot owner can use `.kickall`." }, { quoted: msg });
              continue;
            }
            const botNum = normalizeJidUser(sock?.user?.id || cleanNumber);
            const victims = (groupMeta?.participants || [])
              .map((p) => p?.id)
              .filter((jid) => {
                const n = normalizeJidUser(jid);
                return jid && n && n !== senderNum && n !== botNum;
              });
            if (victims.length && typeof sock.groupParticipantsUpdate === "function") {
              await sock.groupParticipantsUpdate(chatId, victims, "remove").catch(() => {});
            }
            await sock.sendMessage(
              chatId,
              { text: `🚫 *KICKALL EXECUTED*\n• *Removed* : ${victims.length} members` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "kick") {
            if (!isGroup) {
              await sock.sendMessage(chatId, { text: "⚠️ This command only works in groups." }, { quoted: msg });
              continue;
            }
            if (!isAdmin && !isOwner) {
              await sock.sendMessage(chatId, { text: "❌ Only group admins or the bot owner can kick members." }, { quoted: msg });
              continue;
            }
            const target = resolveKickTarget(msg, quotedMsg, mentionedJids, parsedDirect.rawArgs);
            if (!target) {
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "🚫 *KICK USAGE:*",
                    "• Reply to a user's message with `.kick` or `.k`",
                    "• Mention `@user` or pass phone number",
                  ].join("\n"),
                },
                { quoted: msg }
              );
              continue;
            }
            if (typeof sock.groupParticipantsUpdate === "function") {
              await sock.groupParticipantsUpdate(chatId, [target.jid], "remove").catch(() => {});
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "🚫 *MEMBER KICKED*",
                    `• *User*   : @${target.num}`,
                    "• *Status* : Removed from group",
                  ].join("\n"),
                  mentions: [target.jid],
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "sticker") {
            await processMediaCommand(sock, chatId, msg, {
              tool: "s",
              quotedMsg,
              mediaType,
            });
            continue;
          }

          if (parsedDirect.command === "react") {
            const targetKey = quotedMsg?.key || msg.key;
            await sendReactionEmoji(sock, chatId, targetKey, parsedDirect.args[0] || "⚡");
            continue;
          }

          if (parsedDirect.command === "me") {
            const nextOpus = getNextMeOpusFileName();
            await sendLocalAudioFile(sock, chatId, nextOpus, msg, true);
            continue;
          }

          if (parsedDirect.command === "vv") {
            await openViewOnceMedia(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "getpp") {
            let targetJid = null;
            if (quotedMsg?.key?.participant || quotedMsg?.key?.remoteJid) {
              targetJid = quotedMsg.key.participant || quotedMsg.key.remoteJid;
            } else if (mentionedJids.length > 0) {
              targetJid = mentionedJids[0];
            } else if (parsedDirect.rawArgs) {
              const digits = normalizePhone(parsedDirect.rawArgs);
              if (digits.length >= 7) targetJid = `${digits}@s.whatsapp.net`;
            }

            if (!targetJid) {
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "🖼️ *GETPP USAGE:*",
                    "• `.getpp <phone number>`",
                    "• Reply to someone's message",
                    "• Mention someone (`@user`) in a group",
                  ].join("\n"),
                },
                { quoted: msg }
              );
              continue;
            }

            if (typeof sock.profilePictureUrl === "function") {
              try {
                const picUrl = await sock.profilePictureUrl(targetJid, "image");
                await sock.sendMessage(
                  chatId,
                  { image: { url: picUrl }, caption: `🖼️ *Profile Picture* (@${normalizeJidUser(targetJid)})` },
                  { quoted: msg }
                );
              } catch {
                await sock.sendMessage(chatId, { text: "⚠️ Profile picture is private or unavailable." }, { quoted: msg });
              }
            }
            continue;
          }

          if (parsedDirect.command === "tts") {
            const ttsText = parsedDirect.rawArgs || (quotedMsg ? extractTextAndMedia(quotedMsg).text.trim() : "");
            if (!ttsText) {
              await sock.sendMessage(chatId, { text: "🔊 Need some text.\n• Usage: `.tts <text>`" }, { quoted: msg });
              continue;
            }
            await sock.sendMessage(chatId, { text: `🔊 *TTS Text:*\n${ttsText}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "antidelete") {
            if (!isOwner) {
              await sock.sendMessage(chatId, { text: "❌ Only the bot owner can change Anti-Delete." }, { quoted: msg });
              continue;
            }
            const sub = (parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on") {
              antiDeleteEnabled = true;
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT SETTING UPDATED*",
                    "• *Anti-Delete* : enabled",
                    "• *Description* : Deleted messages are recovered",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else if (sub === "off") {
              antiDeleteEnabled = false;
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT SETTING UPDATED*",
                    "• *Anti-Delete* : disabled",
                    "• *Description* : Deleted message recovery is off",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "📌 *USAGE:* `.antidelete on/off`",
                    `• *Current* : ${antiDeleteEnabled}`,
                  ].join("\n"),
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "antilink") {
            if (!isAdmin && !isOwner) {
              await sock.sendMessage(chatId, { text: "❌ Only group admins or the owner can change Anti-Link." }, { quoted: msg });
              continue;
            }
            const sub = (parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "warn" || sub === "delete") {
              antiLinkEnabled = true;
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT SETTING UPDATED*",
                    `• *Anti-Link*   : ${sub}`,
                    "• *Description* : 1 warning, 2nd link kicks user",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else if (sub === "off") {
              antiLinkEnabled = false;
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT SETTING UPDATED*",
                    "• *Anti-Link*   : off",
                    "• *Description* : Anti-link protection disabled",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "📌 *USAGE:* `.antilink on/off/warn/delete`",
                    `• *Current* : ${antiLinkEnabled}`,
                  ].join("\n"),
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "mode") {
            if (!isOwner) {
              await sock.sendMessage(chatId, { text: "❌ Only the bot owner can change bot mode." }, { quoted: msg });
              continue;
            }
            const sub = (parsedDirect.args[0] || "").toLowerCase();
            if (sub === "private") {
              setBotMode("PRIVATE");
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT MODE SET TO*: private",
                    "📝 *DESCRIPTION*: ONLY OWNER COMMANDS WORK",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else if (sub === "public") {
              setBotMode("PUBLIC");
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT MODE SET TO*: public",
                    "📝 *DESCRIPTION*: COMMANDS WORK EVERYWHERE",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else {
              const cur = getBotMode().toLowerCase();
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    `✅ *BOT MODE*: ${cur}`,
                    `📝 *DESCRIPTION*: ${cur === "private" ? "ONLY OWNER COMMANDS WORK" : "COMMANDS WORK EVERYWHERE"}`,
                    "📌 *USAGE*: `.mode public` / `.mode private`",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "tagall") {
            if (!isGroup) {
              await sock.sendMessage(chatId, { text: "⚠️ This command only works in groups." }, { quoted: msg });
              continue;
            }
            const tagData = buildHeartTagAll(groupMeta, parsedDirect.rawArgs);
            if (tagData) {
              await sock.sendMessage(chatId, { text: tagData.text, mentions: tagData.mentions }, { quoted: msg });
            }
            continue;
          }

          if (parsedDirect.command === "hack") {
            await sendHackSequenceAnimation(sock, chatId, msg);
            continue;
          }

          if (parsedDirect.command === "pair") {
            const targetPhone = normalizePhone(parsedDirect.rawArgs || senderNum);
            if (!targetPhone || targetPhone.length < 8 || targetPhone.length > 15) {
              await sock.sendMessage(chatId, { text: "🔐 Usage: `.pair 923001234567`" }, { quoted: msg });
              continue;
            }
            try {
              const code = await requestRealWhatsAppPairingCode(targetPhone);
              await sock.sendMessage(
                chatId,
                {
                  text:
                    code === "ALREADY_CONNECTED"
                      ? `✅ *+${targetPhone}* is already connected.`
                      : [
                          "🔐 *PAIRING CODE*",
                          `• *Number* : +${targetPhone}`,
                          `• *Code*   : *${code}*`,
                        ].join("\n"),
                },
                { quoted: msg }
              );
            } catch (err) {
              await sock.sendMessage(chatId, { text: `❌ Pairing error: ${err.message}` }, { quoted: msg });
            }
            continue;
          }
        }

        const result = await handleIncomingMessage({
          text: trimmedText,
          senderId,
          chatId,
          isGroup,
          isOwner,
          isAdmin,
          groupMeta,
          quotedMsg,
          hasMedia,
          mediaType,
          sessionNumber: cleanNumber,
          receivedAt: Date.now(),
        });

        if (!result || !result.handled || result.type === "silent") continue;

        if (state.toggles?.autoreact && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, { react: { text: "⚡", key: msg.key } }).catch(() => {});
        }

        if (result.type === "menu") {
          const contextInfo = buildForwardedChannelContext();
          const styledMenuText = buildStyledBotMenu(state);
          const captionWithChannel = config.officialChannelUrl
            ? `${styledMenuText}\n📢 *CHANNEL* : ${config.officialChannelUrl}`
            : styledMenuText;

          if (config.officialDpUrl && typeof sock.sendMessage === "function") {
            await sock
              .sendMessage(
                chatId,
                {
                  image: { url: config.officialDpUrl },
                  caption: captionWithChannel,
                  contextInfo,
                },
                { quoted: msg }
              )
              .catch(async () => {
                await sock.sendMessage(chatId, { text: captionWithChannel, contextInfo }, { quoted: msg });
              });
          } else if (typeof sock.sendMessage === "function") {
            await sock.sendMessage(chatId, { text: captionWithChannel, contextInfo }, { quoted: msg });
          }

          await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
          continue;
        }

        if (result.type === "owner_with_audio") {
          if (result.text && typeof sock.sendMessage === "function") {
            await sock.sendMessage(
              chatId,
              { text: result.text, contextInfo: buildForwardedChannelContext() },
              { quoted: msg }
            );
          }
          await sendLocalAudioFile(sock, chatId, OWNER_AUDIO, msg, false);
          continue;
        }

        if (result.type === "audio") {
          if (
            result.audio &&
            Buffer.isBuffer(result.audio) &&
            result.audio.byteLength > 100 &&
            typeof sock.sendMessage === "function"
          ) {
            await sock.sendMessage(
              chatId,
              {
                audio: result.audio,
                mimetype: result.mimetype || "audio/mpeg",
                ptt: result.ptt !== undefined ? Boolean(result.ptt) : true,
                mentions: Array.isArray(result.mentions) ? result.mentions : undefined,
              },
              { quoted: msg }
            );
          } else if (result.text && typeof sock.sendMessage === "function") {
            await sock.sendMessage(chatId, { text: result.text }, { quoted: msg });
          }
          continue;
        }

        if (result.type === "media_process") {
          await processMediaCommand(sock, chatId, msg, result);
          continue;
        }

        if (result.type === "search_query") {
          const out = await executeSearchOrMusic(result);
          const isSongCmd = ["play", "song", "music", "ytsearch"].includes(result.provider);
          const hasAudio = Boolean(
            out.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 4096
          );
          const cardText = isSongCmd ? formatSongTrackCard({ ...out, query: result.query }) : out.text;

          if (out.imageUrl && typeof sock.sendMessage === "function") {
            await sock
              .sendMessage(
                chatId,
                {
                  image: { url: out.imageUrl },
                  caption: cardText || "",
                  contextInfo: buildForwardedChannelContext(),
                },
                { quoted: msg }
              )
              .catch(async () => {
                if (cardText) {
                  await sock.sendMessage(
                    chatId,
                    { text: cardText, contextInfo: buildForwardedChannelContext() },
                    { quoted: msg }
                  );
                }
              });
          } else if (cardText && typeof sock.sendMessage === "function") {
            await sock.sendMessage(
              chatId,
              { text: cardText, contextInfo: buildForwardedChannelContext() },
              { quoted: msg }
            );
          }

          if (hasAudio && typeof sock.sendMessage === "function") {
            await sock
              .sendMessage(
                chatId,
                {
                  audio: out.audioBuffer,
                  mimetype: out.audioMimetype || "audio/mpeg",
                  ptt: false,
                  contextInfo: buildForwardedChannelContext(),
                },
                { quoted: msg }
              )
              .catch(() => {});
          }
          continue;
        }

        if (result.type === "shortlink_request" && result.url) {
          try {
            const resp = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(result.url)}`);
            const shortUrl = await resp.text();
            await sock.sendMessage(chatId, { text: `🔗 *Shortened URL*\n• *Link* : ${shortUrl}` }, { quoted: msg });
          } catch {
            await sock.sendMessage(chatId, { text: "❌ Could not shorten URL right now." }, { quoted: msg });
          }
          continue;
        }

        if (result.type === "profile_pic" && result.targetJid && typeof sock.profilePictureUrl === "function") {
          try {
            const picUrl = await sock.profilePictureUrl(result.targetJid, "image");
            await sock.sendMessage(chatId, { image: { url: picUrl }, caption: result.text }, { quoted: msg });
          } catch {
            await sock.sendMessage(chatId, { text: "⚠️ Profile picture is private or unavailable." }, { quoted: msg });
          }
          continue;
        }

        if (result.type === "logout_session" && result.phoneNumber) {
          const targetClean = normalizePhone(result.phoneNumber);
          const targetSock = activeSockets.get(targetClean);
          if (targetSock) {
            try {
              if (typeof targetSock.logout === "function") await targetSock.logout();
              targetSock.ev.removeAllListeners();
              targetSock.end(undefined);
            } catch {
              // ignore logout error
            }
            activeSockets.delete(targetClean);
            connectedNumbers.delete(targetClean);
          }
          fs.rmSync(path.join(SESSIONS_ROOT, targetClean), { recursive: true, force: true });
          await sock.sendMessage(chatId, { text: `🚪 Session *+${targetClean}* logged out and removed.` }, { quoted: msg });
          continue;
        }

        if (result.type === "request_pairing" && result.phoneNumber) {
          try {
            const code = await requestRealWhatsAppPairingCode(result.phoneNumber);
            await sock.sendMessage(chatId, { text: `🔐 Pairing code for +${result.phoneNumber}: *${code}*` }, { quoted: msg });
          } catch (err) {
            await sock.sendMessage(chatId, { text: `❌ Pairing failed: ${err.message}` }, { quoted: msg });
          }
          continue;
        }

        if (result.type === "delete_message" && result.targetKey && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, { delete: result.targetKey }).catch(() => {});
          continue;
        }

        if (result.type === "group_participant_action" && isGroup && typeof sock.groupParticipantsUpdate === "function") {
          const opMap = { kick: "remove", add: "add", promote: "promote", demote: "demote" };
          await sock.groupParticipantsUpdate(chatId, [result.participantJid], opMap[result.action]).catch(() => {});
        }

        if (result.type === "group_announcement" && isGroup && typeof sock.groupSettingUpdate === "function") {
          await sock.groupSettingUpdate(chatId, result.announce ? "announcement" : "not_announcement").catch(() => {});
        }

        if (result.type === "group_set_name" && isGroup && typeof sock.groupUpdateSubject === "function") {
          await sock.groupUpdateSubject(chatId, result.subject).catch(() => {});
        }

        if (result.type === "group_set_desc" && isGroup && typeof sock.groupUpdateDescription === "function") {
          await sock.groupUpdateDescription(chatId, result.description).catch(() => {});
        }

        if (result.type === "group_invite" && isGroup && typeof sock.groupInviteCode === "function") {
          const inv = await sock.groupInviteCode(chatId);
          await sock.sendMessage(chatId, { text: `🔗 Group Link: https://chat.whatsapp.com/${inv}` }, { quoted: msg });
          continue;
        }

        if (result.type === "group_revoke" && isGroup && typeof sock.groupRevokeInvite === "function") {
          const inv = await sock.groupRevokeInvite(chatId);
          await sock.sendMessage(chatId, { text: `♻️ New Group Link: https://chat.whatsapp.com/${inv}` }, { quoted: msg });
          continue;
        }

        if (result.type === "poll_create" && isGroup && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, {
            poll: {
              name: result.question,
              values: result.options,
              selectableCount: 1,
            },
          });
          continue;
        }

        if (result.type === "image_url" && result.url && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, { image: { url: result.url }, caption: result.caption || "" }, { quoted: msg });
          continue;
        }

        if (result.text && typeof sock.sendMessage === "function") {
          await sock.sendMessage(
            chatId,
            {
              text: result.text,
              mentions: Array.isArray(result.mentions) ? result.mentions : undefined,
            },
            { quoted: msg }
          );
        }
      } catch (err) {
        lastConnectionError = err?.message || String(err);
        console.error(`[ShahzadXMD] Error (${cleanNumber}):`, lastConnectionError);
      }
    }
  });
}

async function startOrPairWhatsAppSession(phoneNumber, { wantCode = false } = {}) {
  const cleanNumber = normalizePhone(phoneNumber);
  if (cleanNumber.length < 8 || cleanNumber.length > 15) {
    throw new Error("Enter a valid WhatsApp phone number with country code (8 to 15 digits).");
  }

  if (wantCode) {
    const now = Date.now();
    const lastReq = pairRateLimit.get(cleanNumber) || 0;
    if (now - lastReq < 10000) {
      throw new Error("Please wait 10 seconds before requesting another pairing code for this number.");
    }
    pairRateLimit.set(cleanNumber, now);
  }

  const baileys = require("@whiskeysockets/baileys");
  const makeWASocket = baileys.default || baileys.makeWASocket;
  const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = baileys;

  const existing = activeSockets.get(cleanNumber);
  if (existing) {
    try {
      existing.ev.removeAllListeners();
      existing.end(undefined);
    } catch {
      // ignore close error
    }
    activeSockets.delete(cleanNumber);
    connectedNumbers.delete(cleanNumber);
  }

  const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
  if (wantCode) {
    fs.rmSync(sessionDir, { recursive: true, force: true });
  }
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await withTimeout(
    fetchLatestBaileysVersion(),
    10000,
    "Could not fetch WhatsApp protocol version in time."
  );

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: ["Ubuntu", "Chrome", "20.0.04"],
  });

  activeSockets.set(cleanNumber, sock);
  await attachSocketEvents(sock, cleanNumber);
  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update || {};
    if (connection === "open") {
      connectedNumbers.add(cleanNumber);
      lastConnectionError = null;
      console.log(`[ShahzadXMD] Session connected for +${cleanNumber}`);
    } else if (connection === "close") {
      connectedNumbers.delete(cleanNumber);
      if (activeSockets.get(cleanNumber) === sock) {
        activeSockets.delete(cleanNumber);
      }
      const code = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
      lastConnectionError = lastDisconnect?.error?.message || `Disconnected (code ${code || "unknown"})`;
      if (code !== DisconnectReason?.loggedOut && sock.authState?.creds?.registered) {
        setTimeout(() => {
          startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
            lastConnectionError = err.message;
          });
        }, 2000);
      }
    }
  });

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }

  if (!wantCode) {
    return "STARTED";
  }

  await sleep(1500);
  const rawCode = await withTimeout(
    sock.requestPairingCode(cleanNumber),
    15000,
    "WhatsApp did not respond with a pairing code in time."
  );
  const cleanCode = String(rawCode || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!cleanCode) {
    throw new Error("WhatsApp did not return a pairing code.");
  }
  return cleanCode.length === 8 ? `${cleanCode.slice(0, 4)}-${cleanCode.slice(4)}` : cleanCode;
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  return startOrPairWhatsAppSession(phoneNumber, { wantCode: true });
}

function restoreSavedSessions() {
  try {
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const phone = normalizePhone(entry.name);
      if (phone.length >= 8) {
        startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
          lastConnectionError = err.message;
        });
      }
    }
  } catch (err) {
    lastConnectionError = err.message;
  }
}

function createWebServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/", (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SHAHZAD ZAKHMI 007 — SHAHZAD MD</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Courier New", Courier, monospace;
      background-color: #030704;
      background-image:
        linear-gradient(rgba(0, 255, 102, 0.05) 1px, transparent 1px),
        linear-gradient(90deg, rgba(0, 255, 102, 0.05) 1px, transparent 1px),
        radial-gradient(circle at top, rgba(0, 255, 102, 0.14), #030704 70%);
      background-size: 28px 28px, 28px 28px, 100% 100%;
      color: #dcfce7;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
    }
    .panel {
      width: 100%;
      max-width: 480px;
      background: rgba(6, 15, 10, 0.92);
      border: 1px solid rgba(0, 255, 102, 0.45);
      box-shadow: 0 0 28px rgba(0, 255, 102, 0.16), inset 0 0 18px rgba(0, 255, 102, 0.05);
      border-radius: 18px;
      padding: 24px;
    }
    .header-row {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 14px;
    }
    .logo-svg {
      width: 58px;
      height: 58px;
      flex-shrink: 0;
      filter: drop-shadow(0 0 8px rgba(0, 255, 102, 0.45));
    }
    .tag {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid rgba(0, 255, 102, 0.45);
      background: rgba(0, 255, 102, 0.09);
      color: #00ff66;
      font-size: 11px;
      font-weight: bold;
      letter-spacing: 1px;
      margin-bottom: 6px;
    }
    h1 {
      margin: 0;
      font-size: 20px;
      color: #00ff66;
      text-shadow: 0 0 10px rgba(0, 255, 102, 0.35);
    }
    .sub {
      margin: 4px 0 0;
      color: #86efac;
      font-size: 12px;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin: 16px 0;
    }
    .stat-box {
      background: rgba(2, 10, 5, 0.88);
      border: 1px solid rgba(0, 255, 102, 0.25);
      border-radius: 10px;
      padding: 10px 8px;
      text-align: center;
    }
    .stat-label {
      font-size: 10px;
      color: #86efac;
      text-transform: uppercase;
    }
    .stat-val {
      font-size: 14px;
      font-weight: bold;
      color: #00ff66;
      margin-top: 4px;
    }
    .form-row {
      display: grid;
      grid-template-columns: 112px 1fr;
      gap: 8px;
      margin-bottom: 12px;
    }
    select, input {
      width: 100%;
      padding: 12px;
      border-radius: 10px;
      border: 1px solid rgba(0, 255, 102, 0.35);
      background: #020905;
      color: #00ff66;
      font-family: inherit;
      font-size: 14px;
      outline: none;
    }
    select:focus, input:focus {
      border-color: #00ff66;
      box-shadow: 0 0 10px rgba(0, 255, 102, 0.22);
    }
    .btn-pair {
      width: 100%;
      padding: 13px;
      border: 1px solid #00ff66;
      border-radius: 10px;
      background: rgba(0, 255, 102, 0.16);
      color: #00ff66;
      font-family: inherit;
      font-weight: bold;
      font-size: 14px;
      cursor: pointer;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .btn-pair:hover {
      background: rgba(0, 255, 102, 0.26);
    }
    .btn-pair:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .result {
      margin-top: 14px;
      padding: 14px;
      border-radius: 10px;
      background: #020905;
      border: 1px solid rgba(0, 255, 102, 0.35);
      font-size: 13px;
    }
    .code-line {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-top: 8px;
    }
    .code-val {
      font-size: 22px;
      font-weight: bold;
      letter-spacing: 3px;
      color: #00ff66;
    }
    .btn-copy {
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid #00ff66;
      background: rgba(0, 255, 102, 0.14);
      color: #00ff66;
      font-family: inherit;
      font-weight: bold;
      font-size: 12px;
      cursor: pointer;
    }
    .err {
      color: #f87171;
    }
    .footer-links {
      margin-top: 16px;
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .channel-btn {
      flex: 1;
      min-width: 180px;
      text-align: center;
      text-decoration: none;
      padding: 11px 14px;
      border-radius: 10px;
      border: 1px solid rgba(250, 204, 21, 0.65);
      background: rgba(250, 204, 21, 0.12);
      color: #fde047;
      font-weight: bold;
      font-size: 12px;
    }
    .refresh-btn {
      padding: 11px 14px;
      border-radius: 10px;
      border: 1px solid rgba(0, 255, 102, 0.35);
      background: rgba(0, 255, 102, 0.08);
      color: #86efac;
      font-family: inherit;
      font-size: 12px;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="panel">
    <div class="header-row">
      <svg class="logo-svg" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 18L22 28L32 14L42 28L52 18L48 34H16L12 18Z" fill="#facc15" stroke="#eab308" stroke-width="2"/>
        <path d="M32 34C21 34 15 41 15 51C15 56 22 59 32 59C42 59 49 56 49 51C49 41 43 34 32 34Z" fill="#06140b" stroke="#00ff66" stroke-width="2.4"/>
        <path d="M21 46H29L27 50H22L21 46ZM35 46H43L42 50H37L35 46Z" fill="#00ff66"/>
        <path d="M25 54H39" stroke="#00ff66" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <div>
        <div class="tag">NEON MATRIX • BAILEYS ENGINE</div>
        <h1>SHAHZAD ZAKHMI 007</h1>
        <p class="sub">SHAHZAD MD — WhatsApp Pairing Portal</p>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-label">API Status</div>
        <div id="stApi" class="stat-val">CHECKING</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Sessions</div>
        <div id="stSessions" class="stat-val">0</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Commands</div>
        <div id="stCmds" class="stat-val">${getMenuCommandCount()}</div>
      </div>
    </div>

    <div class="form-row">
      <select id="cc" aria-label="Country Code">
        <option value="92" selected>🇵🇰 +92</option>
        <option value="91">🇮🇳 +91</option>
        <option value="971">🇦🇪 +971</option>
        <option value="966">🇸🇦 +966</option>
        <option value="1">🇺🇸 +1</option>
        <option value="44">🇬🇧 +44</option>
      </select>
      <input id="phone" type="tel" autocomplete="off" placeholder="3256326517 or 923256326517" />
    </div>

    <button id="btn" type="button" class="btn-pair">⚡ Generate Pairing Code</button>
    <div id="out" class="result" style="display:none;"></div>

    <div class="footer-links">
      <a class="channel-btn" href="https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z" target="_blank" rel="noopener noreferrer">
        👑 Join WhatsApp Channel
      </a>
      <button id="refreshBtn" type="button" class="refresh-btn">↻ Refresh Status</button>
    </div>
  </div>

  <script>
    let latestPairCode = "";

    function copyLatestCode() {
      if (!latestPairCode) return;
      const done = () => {
        const copyBtn = document.getElementById("copyBtn");
        if (copyBtn) copyBtn.textContent = "Copied ✓";
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(latestPairCode).then(done).catch(() => {
          fallbackCopy(latestPairCode);
          done();
        });
      } else {
        fallbackCopy(latestPairCode);
        done();
      }
    }

    function fallbackCopy(text) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
    }

    function showOutput(htmlContent) {
      const out = document.getElementById("out");
      if (!out) return;
      out.style.display = "block";
      out.innerHTML = htmlContent;
    }

    async function refreshHealth() {
      const stApi = document.getElementById("stApi");
      const stSessions = document.getElementById("stSessions");
      const stCmds = document.getElementById("stCmds");
      try {
        const r = await fetch("/health");
        const j = await r.json();
        if (stApi) stApi.textContent = r.ok && j.status === "ok" ? "ONLINE" : "DEGRADED";
        if (stSessions) stSessions.textContent = String(j.connectedSessions ?? 0);
        if (stCmds && j.totalCommands) stCmds.textContent = String(j.totalCommands);
      } catch {
        if (stApi) stApi.textContent = "OFFLINE";
      }
    }

    function buildFullPhone() {
      const ccEl = document.getElementById("cc");
      const phoneEl = document.getElementById("phone");
      const cc = ccEl ? String(ccEl.value || "").replace(/[^0-9]/g, "") : "92";
      const raw = phoneEl && typeof phoneEl.value === "string" ? phoneEl.value.replace(/[^0-9]/g, "") : "";
      if (!raw) return "";
      if (raw.startsWith(cc) && raw.length >= 10) return raw;
      if (raw.startsWith("0") && raw.length >= 10) return cc + raw.slice(1);
      return cc + raw;
    }

    async function pairNow() {
      const btn = document.getElementById("btn");
      const phone = buildFullPhone();

      if (phone.length < 8 || phone.length > 15) {
        showOutput("<span class='err'>Error: Enter a valid phone number with country code (8-15 digits).</span>");
        return;
      }

      latestPairCode = "";
      showOutput("Requesting WhatsApp pairing code for +" + phone + "...");
      if (btn) btn.disabled = true;

      let timer = null;
      try {
        const controller = new AbortController();
        timer = setTimeout(() => controller.abort(), 25000);

        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phone, phoneNumber: phone }),
          signal: controller.signal
        });

        const rawText = await res.text();
        let data = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          data = { success: false, message: rawText || "Invalid response from server" };
        }

        if (!res.ok || !data.success) {
          const errMsg = data.message || data.error || ("HTTP " + res.status);
          showOutput("<span class='err'>Error: " + errMsg + "</span>");
        } else if (data.alreadyLinked) {
          showOutput("Status: Already connected ✓ (+" + phone + ")");
        } else {
          const codeVal = String(data.code || data.pairingCode || "").trim();
          if (!codeVal) {
            showOutput("<span class='err'>Error: Empty pairing code returned.</span>");
          } else {
            latestPairCode = codeVal;
            showOutput(
              "<div>Pairing Code for +" + phone + ":</div>" +
              "<div class='code-line'>" +
                "<span id='codeText' class='code-val'></span>" +
                "<button id='copyBtn' type='button' class='btn-copy'>Copy Code</button>" +
              "</div>"
            );
            const codeSpan = document.getElementById("codeText");
            const copyBtn = document.getElementById("copyBtn");
            if (codeSpan) codeSpan.textContent = codeVal;
            if (copyBtn) copyBtn.addEventListener("click", copyLatestCode);
          }
        }
        refreshHealth();
      } catch (e) {
        const msg = e && e.name === "AbortError"
          ? "Request timed out after 25s. Please try again."
          : (e && e.message ? e.message : "Network error");
        showOutput("<span class='err'>Error: " + msg + "</span>");
      } finally {
        if (timer) clearTimeout(timer);
        if (btn) btn.disabled = false;
      }
    }

    function initPage() {
      const btn = document.getElementById("btn");
      if (btn && !btn.dataset.bound) {
        btn.dataset.bound = "1";
        btn.addEventListener("click", pairNow);
      }
      const refreshBtn = document.getElementById("refreshBtn");
      if (refreshBtn && !refreshBtn.dataset.bound) {
        refreshBtn.dataset.bound = "1";
        refreshBtn.addEventListener("click", refreshHealth);
      }
      refreshHealth();
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initPage);
    } else {
      initPage();
    }
  </script>
</body>
</html>`);
  });

  app.get("/health", (req, res) => {
    const st = store.getState();
    res.status(200).json({
      status: "ok",
      botName: st.botName,
      ownerName: st.ownerName,
      version: config.version,
      mode: getBotMode(),
      totalCommands: getMenuCommandCount(),
      connectedSessions: getConnectedSessionCount(),
      uptimeMs: Date.now() - startTime,
      lastError: lastConnectionError,
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      const rawPhone = req.body?.phoneNumber || req.body?.phone || "";
      const phone = normalizePhone(rawPhone);
      if (phone.length < 8 || phone.length > 15) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid WhatsApp number with country code (8 to 15 digits).",
        });
      }

      const code = await requestRealWhatsAppPairingCode(phone);
      if (code === "ALREADY_CONNECTED") {
        return res.json({
          success: true,
          alreadyLinked: true,
          pairingCode: null,
          code: "CONNECTED",
          connectedSessions: getConnectedSessionCount(),
          message: "This WhatsApp account is already linked and active.",
        });
      }

      return res.json({
        success: true,
        alreadyLinked: false,
        pairingCode: code,
        code,
        connectedSessions: getConnectedSessionCount(),
        message: "Pairing code generated. Enter it in WhatsApp > Linked Devices.",
      });
    } catch (err) {
      lastConnectionError = err?.message || String(err);
      return res.status(400).json({
        success: false,
        message: err?.message || "Failed to generate pairing code.",
      });
    }
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || config.port || 8080;
  const app = createWebServer();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`${store.getState().botName} backend listening on port ${PORT}`);
    restoreSavedSessions();
  });
}

module.exports = {
  config,
  store,
  ALL_100_COMMANDS,
  buildMenuText,
  parseCommand,
  handleIncomingMessage,
  createWebServer,
  requestRealWhatsAppPairingCode,
  startOrPairWhatsAppSession,
  getConnectedSessionCount,
};
