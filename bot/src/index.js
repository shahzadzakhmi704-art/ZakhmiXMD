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

fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });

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
  console.error("[ShahzadXMD] uncaughtException:", lastConnectionError);
});

process.on("unhandledRejection", (reason) => {
  lastConnectionError = `UnhandledRejection: ${reason?.message || String(reason)}`;
  console.error("[ShahzadXMD] unhandledRejection:", lastConnectionError);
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
    "─────── ⸨ ✦ SYSTEM INFO ✦ ⸩ ───────",
    `│ 🤖 *BOT NAME* : ${botTitle}`,
    `│ 👤 *OWNER*    : ${ownerTitle}`,
    `│ ⏱️ *UPTIME*   : ${uptimeStr}`,
    `│ 📜 *CMDS*     : ${cmdCount}`,
    `│ 🌐 *MODE*     : ${modeVal}`,
    `│ ⚙️ *PREFIX*   : ${prefixVal}`,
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

  if (!isValidWebpBuffer(webp)) {
    throw new Error("FFmpeg did not return a valid WebP sticker.");
  }

  return webp;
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
      { text: "❌ किसी फ़ोटो या छोटे वीडियो का रिप्लाई करके `.s` या `.sticker` भेजें।" },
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
        { text: `❌ स्टीकर नहीं बन सका: ${err?.message || "FFmpeg error"}` },
        { quoted: msg }
      );
    }
    return;
  }

  if (tool === "toimg") {
    const pngBuf = await convertBufferWithFfmpeg(buf, "webp", "png");
    await sock.sendMessage(chatId, { image: pngBuf, caption: "🖼️ Sticker converted to image" }, { quoted: msg });
    return;
  }

  if (tool === "tomp3") {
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
    return;
  }

  if (tool === "tomp4") {
    const mp4Buf = await convertBufferWithFfmpeg(buf, "webp", "mp4", [
      "-movflags",
      "faststart",
      "-pix_fmt",
      "yuv420p",
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    ]);
    await sock.sendMessage(chatId, { video: mp4Buf, caption: "🎬 Converted to MP4" }, { quoted: msg });
    return;
  }

  if (tool === "crop" || tool === "resize" || tool === "blur" || tool === "take") {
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
  }
}

function formatSongTrackCard(out) {
  const title = out?.title || out?.trackName || out?.query || "Unknown Track";
  const duration = out?.duration || "N/A";
  const views = out?.views || "N/A";
  const channel = out?.channel || out?.author || "Music";
  const hasAudio = Boolean(out?.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 4096);
  const statusText = hasAudio ? "Audio Sent ✓" : "Audio unavailable";

  return [
    "🎧 *AUDIO SONG*",
    "",
    `📌 *Title*    : ${title}`,
    `⏱️ *Duration* : ${duration}`,
    `👁️ *Views*    : ${views}`,
    `📺 *Artist*   : ${channel}`,
    `📥 *Status*   : ${statusText}`,
  ].join("\n");
}

async function executeSearchOrMusic(result) {
  const provider = result.provider;
  const query = result.query;

  if (provider === "play" || provider === "song" || provider === "music" || provider === "ytsearch") {
    const track = await withTimeout(fetchYouTubeSongTrack(query), 25000, "Song download timed out");
    return {
      ...track,
      text: formatSongTrackCard({ ...track, query }),
    };
  }

  return { text: `🔎 Search completed for *${query}*.` };
}

async function sendLocalAudioFile(sock, chatId, fileName, msg, ptt = false) {
  if (!fileName || typeof sock.sendMessage !== "function") return false;
  const fullPath = resolveMediaFilePath(fileName);
  if (!fs.existsSync(fullPath)) return false;
  const fileBuffer = fs.readFileSync(fullPath);
  if (!fileBuffer || fileBuffer.byteLength < 100) return false;
  const lower = fileName.toLowerCase();
  const isMp3 = lower.endsWith(".mp3");
  const isOpusOrOgg = lower.endsWith(".opus") || lower.endsWith(".ogg");
  const mimetype = isMp3 ? "audio/mpeg" : isOpusOrOgg ? "audio/ogg; codecs=opus" : "audio/mp4";
  await sock.sendMessage(
    chatId,
    { audio: fileBuffer, mimetype, ptt: isOpusOrOgg ? true : Boolean(ptt) },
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
    messageArchive.set(`${chatId}:${id}`, { msg, cachedAt: Date.now() });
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
            if (delText) {
              await sock.sendMessage(chatId, { text: `🛡️ *ANTI-DELETE:*\n${delText}` });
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

        if (mode === "PRIVATE" && !isOwner) continue;

        const cdKey = `${senderNum || chatId}`;
        const nowTs = Date.now();
        if (nowTs - (userCommandCooldown.get(cdKey) || 0) < 250) continue;
        userCommandCooldown.set(cdKey, nowTs);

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
          const hasLink = /(https?:\/\/|www\.|chat\.whatsapp\.com\/|t\.me\/|tiktok\.com\/|youtube\.com\/|youtu\.be\/)/i.test(
            trimmedText
          );
          if (hasLink) {
            await sock.sendMessage(chatId, { delete: msg.key }).catch(() => {});
            const warnKey = `${chatId}:${senderNum}`;
            const nextWarns = (linkWarningMap.get(warnKey) || 0) + 1;
            linkWarningMap.set(warnKey, nextWarns);
            if (nextWarns >= 2 && typeof sock.groupParticipantsUpdate === "function") {
              linkWarningMap.delete(warnKey);
              await sock.groupParticipantsUpdate(chatId, [senderId], "remove").catch(() => {});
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
              await sock.sendMessage(chatId, { text: "❌ Owner only." }, { quoted: msg });
              continue;
            }
            await handleOwnerFileCommand(sock, chatId, msg, parsedDirect.command, parsedDirect.rawArgs);
            continue;
          }

          if (["status", "health", "setprefix", "fix", "restart", "toggle"].includes(parsedDirect.command)) {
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

          if (parsedDirect.command === "sticker") {
            await processMediaCommand(sock, chatId, msg, { tool: "s", quotedMsg, mediaType });
            continue;
          }

          if (parsedDirect.command === "play" || parsedDirect.command === "song") {
            try {
              const out = await executeSearchOrMusic({ provider: parsedDirect.command, query: parsedDirect.rawArgs });
              await sock.sendMessage(chatId, { text: out.text }, { quoted: msg });
              if (out.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 4096) {
                await sock.sendMessage(
                  chatId,
                  {
                    audio: out.audioBuffer,
                    mimetype: out.audioMimetype || "audio/mpeg",
                    ptt: false,
                  },
                  { quoted: msg }
                );
              }
            } catch (err) {
              await sock.sendMessage(chatId, { text: `❌ ऑडियो नहीं मिल सका: ${err?.message || "Error"}` }, { quoted: msg });
            }
            continue;
          }

          if (parsedDirect.command === "me") {
            await sendLocalAudioFile(sock, chatId, getNextMeOpusFileName(), msg, true);
            continue;
          }

          if (parsedDirect.command === "vv") {
            await openViewOnceMedia(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "pair") {
            const targetPhone = normalizePhone(parsedDirect.rawArgs || senderNum);
            const code = await requestRealWhatsAppPairingCode(targetPhone);
            await sock.sendMessage(
              chatId,
              { text: code === "ALREADY_CONNECTED" ? `✅ +${targetPhone} connected.` : `🔐 Code: *${code}*` },
              { quoted: msg }
            );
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

        if (result.type === "menu") {
          await sock.sendMessage(chatId, { text: buildStyledBotMenu(state) }, { quoted: msg });
          await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
          continue;
        }

        if (result.type === "owner_with_audio") {
          if (result.text) await sock.sendMessage(chatId, { text: result.text }, { quoted: msg });
          await sendLocalAudioFile(sock, chatId, OWNER_AUDIO, msg, false);
          continue;
        }

        if (result.type === "audio" && result.audio && Buffer.isBuffer(result.audio)) {
          await sock.sendMessage(
            chatId,
            {
              audio: result.audio,
              mimetype: result.mimetype || "audio/mpeg",
              ptt: result.ptt !== undefined ? Boolean(result.ptt) : false,
            },
            { quoted: msg }
          );
          continue;
        }

        if (result.type === "media_process") {
          await processMediaCommand(sock, chatId, msg, result);
          continue;
        }

        if (result.type === "search_query") {
          try {
            const out = await executeSearchOrMusic(result);
            if (out.text) await sock.sendMessage(chatId, { text: out.text }, { quoted: msg });
            if (out.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 4096) {
              await sock.sendMessage(
                chatId,
                {
                  audio: out.audioBuffer,
                  mimetype: out.audioMimetype || "audio/mpeg",
                  ptt: false,
                },
                { quoted: msg }
              );
            }
          } catch (err) {
            await sock.sendMessage(chatId, { text: `❌ ऑडियो नहीं मिल सका: ${err?.message || "Error"}` }, { quoted: msg });
          }
          continue;
        }

        if (result.text) {
          await sock.sendMessage(
            chatId,
            { text: result.text, mentions: Array.isArray(result.mentions) ? result.mentions : undefined },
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
      throw new Error("Please wait 10 seconds before requesting another pairing code.");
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
    "WhatsApp version fetch timeout."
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
    } else if (connection === "close") {
      connectedNumbers.delete(cleanNumber);
      if (activeSockets.get(cleanNumber) === sock) {
        activeSockets.delete(cleanNumber);
      }
      const code = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
      lastConnectionError = lastDisconnect?.error?.message || `Disconnected (${code || "unknown"})`;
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
  const rawCode = await withTimeout(sock.requestPairingCode(cleanNumber), 15000, "Pairing code timeout.");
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

  app.get("/health", (req, res) => {
    const st = store.getState();
    res.status(200).json({
      status: "ok",
      botName: st.botName,
      ownerName: st.ownerName,
      connectedSessions: getConnectedSessionCount(),
      uptimeMs: Date.now() - startTime,
      lastError: lastConnectionError,
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      const rawPhone = req.body?.phoneNumber || req.body?.phone || "";
      const phone = normalizePhone(rawPhone);
      const code = await requestRealWhatsAppPairingCode(phone);
      if (code === "ALREADY_CONNECTED") {
        return res.json({ success: true, alreadyLinked: true, code: "CONNECTED" });
      }
      return res.json({ success: true, alreadyLinked: false, code, pairingCode: code });
    } catch (err) {
      lastConnectionError = err?.message || String(err);
      return res.status(400).json({ success: false, message: err?.message || "Pairing failed" });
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
