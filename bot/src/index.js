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
const { handleLiveControlCommand } = require("./liveControl");
const { getSongTrack } = require("./ytMusic");
const { buildStickerBuffer } = require("./stickerMaker");

const execFileAsync = promisify(execFile);
const startTime = Date.now();
const store = new PersistentStore();

const MAX_CONCURRENT_SESSIONS = Number(process.env.MAX_CONCURRENT_SESSIONS || 20);
const DEFAULT_CHANNEL_JID = "120363431725172035@newsletter";
const DEFAULT_CHANNEL_URL = "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z";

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
  "mode",
  "public",
  "private",
  "allow",
  "disallow",
  "blockuser",
  "unblockuser",
  "users",
  "antilink",
  "autoreact",
  "welcome",
]);

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
const MEDIA_FOLDER = path.join(process.cwd(), "bot/media");
const TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-work");
fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });

const activeSockets = new Map();
const connectedNumbers = new Set();
const sessionStatusByPhone = new Map();
const sessionLocksByPhone = new Map();
const pairRateLimit = new Map();
const userCommandCooldown = new Map();
const antilinkWarnings = new Map();
const welcomeSentOnLogin = new Set();

let lastConnectionError = null;
let meOpusIndex = 0;

const MENU_AUDIO = "AUD-20261212-WA0109.mp3";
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
  ar: "autoreact",
  wl: "welcome",
  tomp3: "mp3",
  toaudio: "mp3",
  toimg: "image",
  photo: "image",
};

const COMMAND_REACTIONS = {
  menu: "📜",
  owner: "👑",
  me: "✨",
  song: "🎶",
  play: "🎵",
  mp3: "🎧",
  sticker: "🎨",
  image: "🖼️",
  vv: "👁️",
  antidelete: "🛡️",
  antilink: "🔗",
  autoreact: "⚡",
  welcome: "👋",
  mode: "⚙️",
  ping: "🏓",
  alive: "🟢",
  setprefix: "✏️",
  tagall: "📣",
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

const AUTO_REACT_EMOJIS = ["⚡", "🔥", "👑", "✨", "🎵", "💎", "🚀", "💫"];

const MENU_COMMAND_ENTRIES = [
  { emoji: "📜", cmd: "menu" },
  { emoji: "📜", cmd: "m" },
  { emoji: "👑", cmd: "owner" },
  { emoji: "✨", cmd: "me" },
  { emoji: "🏓", cmd: "ping" },
  { emoji: "🟢", cmd: "alive" },
  { emoji: "🖼️", cmd: "getpp" },
  { emoji: "🔊", cmd: "tts" },
  { emoji: "⚡", cmd: "react" },
  { emoji: "⚡", cmd: "autoreact" },
  { emoji: "👋", cmd: "welcome" },
  { emoji: "🚫", cmd: "kick" },
  { emoji: "🚫", cmd: "k" },
  { emoji: "🚫", cmd: "kickall" },
  { emoji: "📣", cmd: "tagall" },
  { emoji: "📣", cmd: "tg" },
  { emoji: "🛡️", cmd: "antidelete" },
  { emoji: "🛡️", cmd: "ad" },
  { emoji: "🔗", cmd: "antilink" },
  { emoji: "🔗", cmd: "al" },
  { emoji: "🎨", cmd: "sticker" },
  { emoji: "🎨", cmd: "s" },
  { emoji: "🖼️", cmd: "image" },
  { emoji: "🎧", cmd: "mp3" },
  { emoji: "👁️", cmd: "vv" },
  { emoji: "🎵", cmd: "play" },
  { emoji: "🎵", cmd: "p" },
  { emoji: "🎶", cmd: "song" },
  { emoji: "⚙️", cmd: "mode" },
  { emoji: "⚙️", cmd: "md" },
  { emoji: "✏️", cmd: "setprefix" },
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

function getConfiguredOwnerNumber() {
  return normalizePhone(
    process.env.OWNER_NUMBER || store.getState()?.ownerNumber || config.ownerNumber || ""
  );
}

function isAuthorizedOwner(senderNum, sessionPhone = "", isFromMe = false) {
  const ownerNum = getConfiguredOwnerNumber();
  if (ownerNum && senderNum && senderNum === ownerNum) return true;
  if (sessionPhone && senderNum && senderNum === normalizePhone(sessionPhone)) return true;
  if (isFromMe) return true;
  return false;
}

function getFeatureFlags() {
  const st = store.getState() || {};
  const t = st.toggles && typeof st.toggles === "object" ? st.toggles : {};
  return {
    antilink: Boolean(t.antilink ?? st.antilink ?? false),
    autoreact: Boolean(t.autoreact ?? st.autoreact ?? false),
    welcome: Boolean(t.welcome ?? st.welcome ?? false),
  };
}

function setFeatureFlag(name, enabled) {
  const key = String(name || "").toLowerCase();
  const nextVal = Boolean(enabled);
  if (typeof store.setToggle === "function") {
    store.setToggle(key, nextVal);
  }
  if (typeof store.updateState === "function") {
    store.updateState({ [key]: nextVal });
  } else if (store.state) {
    store.state[key] = nextVal;
  }
  return nextVal;
}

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

function setSessionStatus(phone, status, extra = {}) {
  const prev = sessionStatusByPhone.get(phone) || {
    phone,
    status: "disconnected",
    connected: false,
    lastError: null,
    updatedAt: Date.now(),
  };
  const next = {
    ...prev,
    phone,
    status,
    connected: status === "open",
    lastError: extra.lastError !== undefined ? extra.lastError : prev.lastError,
    updatedAt: Date.now(),
  };
  sessionStatusByPhone.set(phone, next);
  if (next.connected) {
    connectedNumbers.add(phone);
  } else {
    connectedNumbers.delete(phone);
  }
  return next;
}

function withSessionLock(phone, fn) {
  const prev = sessionLocksByPhone.get(phone) || Promise.resolve();
  const next = prev.then(fn, fn);
  sessionLocksByPhone.set(
    phone,
    next.catch(() => {})
  );
  return next;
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

function formatDurationSec(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return "N/A";
  const total = Math.floor(n);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function formatViewsCount(views) {
  const n = Number(views);
  if (!Number.isFinite(n) || n < 0) return "N/A";
  if (n >= 1000000000) return `${(n / 1000000000).toFixed(1)}B`;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function formatMenuSection(title, cmds, prefixVal) {
  return [
    `─────── ⸨ ✦ ${title} ✦ ⸩ ───────`,
    ...cmds.map((item) => `│ ${item.emoji} ${prefixVal}${item.cmd}`),
    "",
  ];
}

function getChannelJid() {
  return config.channelJid || process.env.CHANNEL_JID || DEFAULT_CHANNEL_JID;
}

function getChannelUrl() {
  return config.officialChannelUrl || process.env.CHANNEL_URL || DEFAULT_CHANNEL_URL;
}

function buildStyledBotMenu(state) {
  const botTitle = (state?.botName || config.botName || "Shahzad Zakhmi 007").toUpperCase();
  const ownerTitle = (state?.ownerName || config.ownerName || "Shahzad MD").toUpperCase();
  const modeVal = getBotMode().toLowerCase();
  const prefixVal = state?.prefix || ".";
  const cmdCount = getMenuCommandCount();
  const uptimeStr = formatUptimeReadable(Date.now() - startTime);
  const channelUrl = getChannelUrl();

  const byName = new Map(MENU_COMMAND_ENTRIES.map((x) => [x.cmd, x]));
  const pick = (names) => names.map((n) => byName.get(n)).filter(Boolean);

  return [
    `⚡👑 *${botTitle}* 👑⚡`,
    "",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "إِيَّاكَ نَعْبُدُ وَ إِيَّاكَ نَسْتَعِيْنُ ☝️",
    "",
    "─────── ⸨ ✦ SYSTEM INFO ✦ ⸩ ───────",
    `│ 🤖 *BOT NAME* : ${botTitle}`,
    `│ 👤 *OWNER*    : ${ownerTitle}`,
    `│ ⏱️ *UPTIME*   : ${uptimeStr}`,
    `│ 📜 *CMDS*     : ${cmdCount}`,
    `│ 🌐 *MODE*     : ${modeVal}`,
    `│ ⚙️ *PREFIX*   : ${prefixVal}`,
    "",
    ...formatMenuSection(
      "1. GENERAL & MENU",
      pick(["menu", "m", "owner", "me", "ping", "alive", "getpp", "tts", "react", "autoreact", "welcome"]),
      prefixVal
    ),
    ...formatMenuSection(
      "2. GROUP MODERATION",
      pick(["kick", "k", "kickall", "tagall", "tg", "antidelete", "ad", "antilink", "al"]),
      prefixVal
    ),
    ...formatMenuSection("3. MEDIA & STICKERS", pick(["sticker", "s", "image", "mp3", "vv"]), prefixVal),
    ...formatMenuSection("4. MUSIC & SEARCH", pick(["play", "p", "song"]), prefixVal),
    ...formatMenuSection(
      "5. SYSTEM & PAIR",
      pick(["mode", "md", "setprefix", "hack", "dh", "status", "fix", "pair", "getfile", "delfile"]),
      prefixVal
    ),
    `📢 *CHANNEL* : ${channelUrl}`,
    "──────────────────────────────",
  ].join("\n");
}

function resolveMediaFilePath(fileName) {
  const candidates = [
    path.join(MEDIA_FOLDER, fileName),
    path.join(__dirname, "bot/media", fileName),
    path.join(__dirname, "media", fileName),
    path.join(process.cwd(), "media", fileName),
    path.join(process.cwd(), fileName),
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
      newsletterJid: getChannelJid(),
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
  if (messageObj.viewOnceMessageV2?.message) return unwrapViewOnceMessage(messageObj.viewOnceMessageV2.message);
  if (messageObj.viewOnceMessageV2Extension?.message)
    return unwrapViewOnceMessage(messageObj.viewOnceMessageV2Extension.message);
  if (messageObj.viewOnceMessage?.message) return unwrapViewOnceMessage(messageObj.viewOnceMessage.message);
  if (messageObj.ephemeralMessage?.message) return unwrapViewOnceMessage(messageObj.ephemeralMessage.message);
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
    rawM.imageMessage?.contextInfo ||
    rawM.videoMessage?.contextInfo ||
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
    if (chunks.length > 0) {
      return { buffer: Buffer.concat(chunks), kind: mediaKind, content };
    }
  }
  return null;
}

async function revealViewOnceMedia(sock, chatId, msg, quotedMsg) {
  const candidates = [quotedMsg?.message, msg?.message].filter(Boolean);
  let found = null;

  for (const rawObj of candidates) {
    const unwrapped = unwrapViewOnceMessage(rawObj);
    if (!unwrapped) continue;
    const dl = await downloadBaileysMediaBuffer(unwrapped);
    if (dl && dl.buffer && dl.buffer.length > 64) {
      found = dl;
      break;
    }
  }

  if (!found) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی View Once تصویر، ویڈیو یا وائس کا ریپلائی کر کے `.vv` لکھیں۔" },
      { quoted: msg }
    );
    return;
  }

  if (found.kind === "image") {
    await sock.sendMessage(
      chatId,
      { image: found.buffer, caption: "👁️ *VIEW ONCE REVEALED*" },
      { quoted: msg }
    );
  } else if (found.kind === "video") {
    await sock.sendMessage(
      chatId,
      { video: found.buffer, caption: "👁️ *VIEW ONCE REVEALED*" },
      { quoted: msg }
    );
  } else if (found.kind === "audio") {
    const isPtt = Boolean(found.content?.ptt);
    const mime = found.content?.mimetype || (isPtt ? "audio/ogg; codecs=opus" : "audio/mpeg");
    await sock.sendMessage(
      chatId,
      { audio: found.buffer, mimetype: mime, ptt: isPtt },
      { quoted: msg }
    );
  } else {
    await sock.sendMessage(
      chatId,
      {
        document: found.buffer,
        mimetype: found.content?.mimetype || "application/octet-stream",
        fileName: found.content?.fileName || "viewonce-media",
      },
      { quoted: msg }
    );
  }
}

async function convertStickerToImage(sock, chatId, msg, quotedMsg) {
  const candidates = [quotedMsg?.message, msg?.message].filter(Boolean);
  let stickerDl = null;

  for (const rawObj of candidates) {
    const unwrapped = unwrapViewOnceMessage(rawObj);
    if (unwrapped?.stickerMessage) {
      const got = await downloadBaileysMediaBuffer(unwrapped);
      if (got && got.buffer && got.buffer.length > 64) {
        stickerDl = got;
        break;
      }
    }
  }

  if (!stickerDl) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی اسٹیکر کا ریپلائی کر کے `.image` لکھیں۔" },
      { quoted: msg }
    );
    return;
  }

  const workDir = fs.mkdtempSync(path.join(TEMP_ROOT, "st2img-"));
  const inWebp = path.join(workDir, "sticker.webp");
  const outPng = path.join(workDir, "image.png");

  try {
    fs.writeFileSync(inWebp, stickerDl.buffer);
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inWebp, "-frames:v", "1", outPng],
      { timeout: 30000 }
    );

    if (!fs.existsSync(outPng)) {
      throw new Error("Could not convert sticker to image.");
    }
    const imgBuf = fs.readFileSync(outPng);
    if (!imgBuf || imgBuf.length < 256) {
      throw new Error("Converted image is empty.");
    }

    await sock.sendMessage(
      chatId,
      { image: imgBuf, caption: "🖼️ *STICKER TO IMAGE*" },
      { quoted: msg }
    );
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ اسٹیکر سے تصویر نہیں بن سکی (${err?.message || "toimage failed"})۔` },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function processMediaCommand(sock, chatId, msg, result) {
  const candidates = [result.quotedMsg?.message, msg?.message].filter(Boolean);
  let downloaded = null;
  if (result.mediaBuffer && Buffer.isBuffer(result.mediaBuffer) && result.mediaBuffer.length > 20) {
    downloaded = { buffer: result.mediaBuffer, kind: result.mediaType || "image" };
  } else {
    for (const mObj of candidates) {
      const got = await downloadBaileysMediaBuffer(unwrapViewOnceMessage(mObj));
      if (got && got.buffer && got.buffer.length > 20) {
        downloaded = got;
        break;
      }
    }
  }

  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی تصویر یا ویڈیو کے ساتھ یا اس کا ریپلائی کر کے `.s` یا `.sticker` بھیجیں۔" },
      { quoted: msg }
    );
    return;
  }

  try {
    const stickerBuf = await buildStickerBuffer(downloaded.buffer, downloaded.kind);
    await sock.sendMessage(chatId, { sticker: stickerBuf, mimetype: "image/webp" }, { quoted: msg });
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ اسٹیکر بنانے میں مسئلہ آیا (${err?.message || "sticker failed"})۔` },
      { quoted: msg }
    );
  }
}

async function convertQuotedVideoToMp3(sock, chatId, msg, quotedMsg) {
  const candidates = [quotedMsg?.message, msg?.message].filter(Boolean);
  let vidDownloaded = null;

  for (const mObj of candidates) {
    const unwrapped = unwrapViewOnceMessage(mObj);
    if (unwrapped?.videoMessage) {
      const got = await downloadBaileysMediaBuffer(unwrapped);
      if (got && got.buffer && got.buffer.length > 100) {
        vidDownloaded = got;
        break;
      }
    }
  }

  if (!vidDownloaded) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی ویڈیو کا ریپلائی کر کے `.mp3` لکھیں۔" },
      { quoted: msg }
    );
    return;
  }

  const workDir = fs.mkdtempSync(path.join(TEMP_ROOT, "tomp3-"));
  const inVid = path.join(workDir, "input.mp4");
  const outMp3 = path.join(workDir, "output.mp3");

  try {
    fs.writeFileSync(inVid, vidDownloaded.buffer);
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inVid, "-vn", "-acodec", "libmp3lame", "-ab", "128k", outMp3],
      { timeout: 45000 }
    );

    if (!fs.existsSync(outMp3)) {
      throw new Error("MP3 conversion produced no file.");
    }
    const audioBuf = fs.readFileSync(outMp3);
    if (!audioBuf || audioBuf.length < 512) {
      throw new Error("Converted MP3 is empty.");
    }

    await sock.sendMessage(
      chatId,
      { audio: audioBuf, mimetype: "audio/mpeg", ptt: false },
      { quoted: msg }
    );
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ ویڈیو کو آڈیو میں تبدیل نہیں کیا جا سکا (${err?.message || "mp3 failed"})۔` },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function sendLocalAudioFile(sock, chatId, fileName, msg, ptt = false) {
  if (!fileName || typeof sock.sendMessage !== "function") return false;
  const fullPath = resolveMediaFilePath(fileName);
  if (!fs.existsSync(fullPath)) return false;
  const fileBuffer = fs.readFileSync(fullPath);
  if (!fileBuffer || fileBuffer.byteLength < 100) return false;
  const lower = fileName.toLowerCase();
  const mimetype = lower.endsWith(".mp3")
    ? "audio/mpeg"
    : lower.endsWith(".opus") || lower.endsWith(".ogg")
    ? "audio/ogg; codecs=opus"
    : "audio/mp4";
  await sock.sendMessage(chatId, { audio: fileBuffer, mimetype, ptt }, { quoted: msg });
  return true;
}

async function sendReactionEmoji(sock, chatId, key, emoji) {
  if (!emoji || !key || typeof sock.sendMessage !== "function") return;
  await sock.sendMessage(chatId, { react: { text: emoji, key } }).catch(() => {});
}

function containsAnyLink(text = "") {
  return /(https?:\/\/|www\.|chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\/|bit\.ly\/)/i.test(
    String(text || "")
  );
}

async function checkGroupAdminStatus(sock, chatId, participantJid) {
  if (!sock || !chatId || !chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") {
    return { isBotAdmin: false, isSenderAdmin: false, participants: [], subject: "Group" };
  }
  try {
    const meta = await sock.groupMetadata(chatId);
    const participants = Array.isArray(meta?.participants) ? meta.participants : [];
    const botNum = normalizeJidUser(sock?.user?.id || sock?.user?.lid || "");
    const senderNum = normalizeJidUser(participantJid || "");

    let isBotAdmin = false;
    let isSenderAdmin = false;

    for (const p of participants) {
      const pNum = normalizeJidUser(p?.id || p?.jid || "");
      const adminRole = p?.admin === "admin" || p?.admin === "superadmin";
      if (botNum && pNum === botNum && adminRole) isBotAdmin = true;
      if (senderNum && pNum === senderNum && adminRole) isSenderAdmin = true;
    }

    return {
      isBotAdmin,
      isSenderAdmin,
      participants,
      subject: meta?.subject || "Group",
    };
  } catch {
    return { isBotAdmin: false, isSenderAdmin: false, participants: [], subject: "Group" };
  }
}

function prepareCookiesFileIfConfigured(workDir) {
  const b64 = String(process.env.YTDLP_COOKIES_B64 || "").trim();
  if (!b64) return null;
  try {
    const cookiePath = path.join(workDir, "cookies.txt");
    fs.writeFileSync(cookiePath, Buffer.from(b64, "base64").toString("utf8"), "utf8");
    return cookiePath;
  } catch {
    return null;
  }
}

async function fetchSongWithMultiClient(query) {
  const cleanQuery = String(query || "").trim();
  const workDir = fs.mkdtempSync(path.join(TEMP_ROOT, "songfull-"));
  const cookiePath = prepareCookiesFileIfConfigured(workDir);
  const outPrefix = path.join(workDir, "track");
  const thumbPrefix = path.join(workDir, "thumb");

  const clients = ["android", "ios", "tv_embedded", "web_safari"];

  for (const clientName of clients) {
    try {
      const commonArgs = [
        "--no-playlist",
        "--no-warnings",
        "--extractor-args",
        `youtube:player_client=${clientName}`,
      ];
      if (cookiePath) commonArgs.push("--cookies", cookiePath);

      const { stdout } = await execFileAsync(
        "yt-dlp",
        [
          ...commonArgs,
          "--skip-download",
          "--write-thumbnail",
          "--convert-thumbnails",
          "jpg",
          "--print",
          "%(title)s\t%(duration)s\t%(view_count)s",
          "-o",
          thumbPrefix,
          `ytsearch1:${cleanQuery}`,
        ],
        { timeout: 15000 }
      );

      const firstLine =
        String(stdout || "")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)[0] || "";
      const [rawTitle, rawDur, rawViews] = firstLine.split("\t");

      let coverBuffer = null;
      const files = fs.readdirSync(workDir);
      const imgFile = files.find((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));
      if (imgFile) {
        const buf = fs.readFileSync(path.join(workDir, imgFile));
        if (buf && buf.length > 512) coverBuffer = buf;
      }

      await execFileAsync(
        "yt-dlp",
        [
          ...commonArgs,
          "-x",
          "--audio-format",
          "mp3",
          "--audio-quality",
          "128K",
          "-o",
          `${outPrefix}.%(ext)s`,
          `ytsearch1:${cleanQuery}`,
        ],
        { timeout: 45000 }
      );

      const updatedFiles = fs.readdirSync(workDir);
      const audioFile = updatedFiles.find(
        (f) => f.startsWith("track.") && /\.(mp3|m4a|opus|webm|ogg)$/i.test(f)
      );

      if (audioFile) {
        const rawAudioPath = path.join(workDir, audioFile);
        const mp3Path = path.join(workDir, "final_song.mp3");
        let audioBuffer = null;

        if (audioFile.toLowerCase().endsWith(".mp3")) {
          audioBuffer = fs.readFileSync(rawAudioPath);
        } else {
          await execFileAsync(
            "ffmpeg",
            ["-y", "-i", rawAudioPath, "-vn", "-acodec", "libmp3lame", "-ab", "128k", mp3Path],
            { timeout: 30000 }
          );
          if (fs.existsSync(mp3Path)) {
            audioBuffer = fs.readFileSync(mp3Path);
          }
        }

        if (audioBuffer && audioBuffer.length > 8192) {
          return {
            ok: true,
            title: (rawTitle && rawTitle !== "NA" ? rawTitle : cleanQuery).trim(),
            durationText: formatDurationSec(rawDur),
            viewsText: formatViewsCount(rawViews),
            coverBuffer,
            audioBuffer,
            audioMimetype: "audio/mpeg",
          };
        }
      }
    } catch {
      // try next player client
    }
  }

  fs.rmSync(workDir, { recursive: true, force: true });
  return null;
}

async function sendSongWithDetails(sock, chatId, msg, query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    await sock.sendMessage(
      chatId,
      { text: "❌ گانے کا نام لکھیں، مثلاً: `.play saraiki song`" },
      { quoted: msg }
    );
    return;
  }

  const multiRes = await fetchSongWithMultiClient(cleanQuery);
  const fallbackTrack = multiRes?.ok
    ? multiRes
    : await getSongTrack(cleanQuery).catch(() => ({ ok: false, title: cleanQuery }));

  const songName = multiRes?.title || fallbackTrack?.title || cleanQuery;
  const durationText = multiRes?.durationText || "N/A";
  const viewsText = multiRes?.viewsText || "N/A";
  const coverBuffer = multiRes?.coverBuffer || null;
  const audioBuffer = multiRes?.audioBuffer || fallbackTrack?.audioBuffer || null;
  const audioMimetype = multiRes?.audioMimetype || fallbackTrack?.audioMimetype || "audio/mpeg";

  const infoCaption = [
    "🎶 *SONG INFO*",
    "",
    `🎵 *Name*     : ${songName}`,
    `⏱️ *Duration* : ${durationText}`,
    `👁️ *Views*    : ${viewsText}`,
  ].join("\n");

  if (coverBuffer) {
    await sock
      .sendMessage(chatId, { image: coverBuffer, caption: infoCaption }, { quoted: msg })
      .catch(async () => {
        await sock.sendMessage(chatId, { text: infoCaption }, { quoted: msg });
      });
  } else {
    await sock.sendMessage(chatId, { text: infoCaption }, { quoted: msg });
  }

  if (audioBuffer && Buffer.isBuffer(audioBuffer) && audioBuffer.byteLength > 8192) {
    await sock.sendMessage(
      chatId,
      {
        audio: audioBuffer,
        mimetype: audioMimetype,
        ptt: false,
      },
      { quoted: msg }
    );
  } else {
    await sock.sendMessage(
      chatId,
      { text: "⚠️ سرور پر YouTube آڈیو اس وقت بلاک ہے (کوکیز یا متبادل سورس درکار ہے)۔" },
      { quoted: msg }
    );
  }
}

async function handleBeautifulTagAll(sock, chatId, msg, rawArgs = "") {
  if (!chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") {
    await sock.sendMessage(chatId, { text: "❌ یہ کمانڈ صرف گروپ میں کام کرتی ہے۔" }, { quoted: msg });
    return;
  }

  const meta = await sock.groupMetadata(chatId);
  const participants = Array.isArray(meta?.participants) ? meta.participants : [];
  const jids = [];
  const lines = [];

  for (let i = 0; i < participants.length; i += 1) {
    const p = participants[i];
    const jid = p?.id || p?.jid;
    const num = normalizeJidUser(jid);
    if (!jid || !num) continue;
    jids.push(jid);
    lines.push(`│ ${i + 1}. +${num} @${num}`);
  }

  if (jids.length === 0) {
    await sock.sendMessage(chatId, { text: "❌ گروپ میں کوئی ممبر نہیں ملا۔" }, { quoted: msg });
    return;
  }

  const extraNote = String(rawArgs || "").trim();
  const tagText = [
    `📣✨ *TAG ALL — ${String(meta?.subject || "GROUP").toUpperCase()}* ✨📣`,
    extraNote ? `📝 *Message* : ${extraNote}` : "",
    `👥 *Members* : ${jids.length}`,
    "──────────────────────────────",
    ...lines,
    "──────────────────────────────",
  ]
    .filter(Boolean)
    .join("\n");

  await sock.sendMessage(chatId, { text: tagText, mentions: jids }, { quoted: msg });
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
  const owner = Boolean(isOwner || isAuthorizedOwner(senderNum, sessionNumber, false));
  const state = store.getState();
  const blocked = new Set(state.blockedUsers || []);
  const allowed = new Set(state.allowedUsers || []);

  if (blocked.has(senderNum) && !owner) return { handled: true, type: "silent" };
  if (getBotMode() === "PRIVATE" && !owner && !allowed.has(senderNum)) {
    return { handled: true, type: "silent" };
  }

  const parsed = parseCommand(text, state.prefix || ".");
  if (!parsed) return { handled: false };
  if (OWNER_ONLY_COMMANDS.has(parsed.command) && !owner) return { handled: true, type: "silent" };

  if (typeof handleLiveControlCommand === "function") {
    const liveRes = await handleLiveControlCommand({
      command: parsed.command,
      args: parsed.args,
      rawArgs: parsed.rawArgs,
      chatId,
      senderId,
      senderNum,
      isGroup,
      isOwner: owner,
      isAdmin: Boolean(isAdmin || owner),
      groupMeta,
      quotedMsg,
      hasMedia,
      mediaType,
      store,
      setBotMode,
      getBotMode,
    });
    if (liveRes && liveRes.handled) return liveRes;
  }

  return execute100Command({
    command: parsed.command,
    args: parsed.args,
    rawArgs: parsed.rawArgs,
    chatId,
    senderId,
    senderNum,
    isGroup,
    isOwner: owner,
    isAdmin: Boolean(isAdmin || owner),
    groupMeta,
    quotedMsg,
    hasMedia,
    mediaType,
    store,
    runtime: {
      startTime,
      receivedAt,
      sessionNumber,
      ownerNumber: getConfiguredOwnerNumber(),
      socketConnected: connectedNumbers.size > 0,
      getConnectedSessionCount,
      getActiveSessionNumbers,
      lastError: lastConnectionError,
    },
  });
}

async function sendLoginWelcomeToSelf(sock, cleanNumber) {
  const selfNum = normalizeJidUser(sock?.user?.id || cleanNumber);
  if (!selfNum) return;
  const loginKey = `${cleanNumber}:${selfNum}`;
  if (welcomeSentOnLogin.has(loginKey)) return;
  welcomeSentOnLogin.add(loginKey);

  const st = store.getState();
  const selfJid = `${selfNum}@s.whatsapp.net`;
  const text = [
    `✅ *${(st.botName || "SHAHZAD ZAKHMI 007").toUpperCase()} CONNECTED*`,
    "",
    `📱 *Account* : +${selfNum}`,
    `🌐 *Mode*    : ${getBotMode().toLowerCase()}`,
    `⚙️ *Prefix*  : ${st.prefix || "."}`,
    "",
    "بوٹ کامیابی سے لاگ ان ہو گیا ہے۔ مینو کے لیے `.m` یا `.menu` لکھیں۔",
  ].join("\n");

  await sock.sendMessage(selfJid, { text }).catch(() => {});
}

async function attachSocketEvents(sock, cleanNumber) {
  sock.ev.on("group-participants.update", async (update) => {
    try {
      if (getBotMode() === "PRIVATE") return;
      const flags = getFeatureFlags();
      if (!flags.welcome) return;
      if (update?.action !== "add") return;
      const chatId = update?.id;
      if (!chatId || !chatId.endsWith("@g.us")) return;

      const meta = typeof sock.groupMetadata === "function" ? await sock.groupMetadata(chatId) : {};
      const groupName = meta?.subject || "Group";

      for (const participant of update.participants || []) {
        const num = normalizeJidUser(participant);
        if (!num) continue;
        const welcomeText = [
          "👋✨ *WELCOME TO GROUP* ✨👋",
          "",
          `🏠 *Group*  : ${groupName}`,
          `📱 *Member* : +${num} (@${num})`,
          "",
          "خوش آمدید! گروپ کے قوانین کا خیال رکھیں۔",
        ].join("\n");

        await sock.sendMessage(chatId, {
          text: welcomeText,
          mentions: [participant],
        });
      }
    } catch (err) {
      console.error(`[ShahzadXMD] Welcome error (${cleanNumber}):`, err?.message || String(err));
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast" || msg.message.reactionMessage || msg.message.protocolMessage)
          continue;

        const state = store.getState();
        const flags = getFeatureFlags();
        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup
          ? msg.key.participant || (msg.key.fromMe ? sock?.user?.id : "")
          : msg.key.fromMe
          ? sock?.user?.id || chatId
          : chatId;
        const senderNum = normalizeJidUser(senderId);
        const sessionNum = normalizeJidUser(sock?.user?.id || cleanNumber);
        const isSessionSelf = Boolean(msg?.key?.fromMe || (senderNum && sessionNum && senderNum === sessionNum));
        const owner = Boolean(isAuthorizedOwner(senderNum, cleanNumber, isSessionSelf));
        const isPrivateMode = getBotMode() === "PRIVATE";

        if (isPrivateMode && !owner) continue;

        const blocked = new Set(state.blockedUsers || []);
        const allowed = new Set(state.allowedUsers || []);

        if (blocked.has(senderNum) && !owner) continue;
        if (isPrivateMode && !owner && !allowed.has(senderNum)) continue;

        const { text, hasMedia, mediaType, quotedMsg } = extractTextAndMedia(msg);
        const trimmedText = String(text || "").trim();

        if (!isPrivateMode && isGroup && flags.antilink && !owner && containsAnyLink(trimmedText)) {
          const roles = await checkGroupAdminStatus(sock, chatId, senderId);
          if (!roles.isSenderAdmin) {
            await sock.sendMessage(chatId, { delete: msg.key }).catch(() => {});
            const warnKey = `${chatId}:${senderNum || senderId}`;
            const nextWarn = (antilinkWarnings.get(warnKey) || 0) + 1;
            antilinkWarnings.set(warnKey, nextWarn);

            if (nextWarn === 1) {
              await sock.sendMessage(
                chatId,
                {
                  text: `⚠️ *ANTILINK WARNING (1/2)*\n@${senderNum || "Member"} گروپ میں لنک بھیجنا منع ہے۔ دوسری بار لنک بھیجنے پر ریمو کر دیا جائے گا۔`,
                  mentions: senderId ? [senderId] : [],
                },
                { quoted: msg }
              );
            } else {
              antilinkWarnings.delete(warnKey);
              if (roles.isBotAdmin && typeof sock.groupParticipantsUpdate === "function" && senderId) {
                await sock.groupParticipantsUpdate(chatId, [senderId], "remove").catch(() => {});
                await sock.sendMessage(chatId, {
                  text: `🚫 *ANTILINK ACTION*\n@${senderNum || "Member"} دوسری بار لنک بھیجنے پر گروپ سے ریمو کر دیا گیا۔`,
                  mentions: [senderId],
                });
              } else {
                await sock.sendMessage(chatId, {
                  text: `⚠️ @${senderNum || "Member"} نے دوسری بار لنک بھیجا، لیکن بوٹ کو ریمو کرنے کے لیے ایڈمن رائٹس درکار ہیں۔`,
                  mentions: senderId ? [senderId] : [],
                });
              }
            }
            continue;
          }
        }

        if (!trimmedText && !hasMedia) continue;

        const cdKey = `${senderNum || chatId}:${msg.key.id || ""}`;
        if (userCommandCooldown.has(cdKey)) continue;
        userCommandCooldown.set(cdKey, Date.now());

        const parsedDirect = parseCommand(trimmedText, state.prefix || ".");

        if (parsedDirect) {
          if (OWNER_ONLY_COMMANDS.has(parsedDirect.command) && !owner) continue;

          await sendReactionEmoji(sock, chatId, msg.key, COMMAND_REACTIONS[parsedDirect.command] || "⚡");

          if (parsedDirect.command === "vv") {
            await revealViewOnceMedia(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "image") {
            await convertStickerToImage(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "mp3") {
            await convertQuotedVideoToMp3(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "ping") {
            const latencyMs = Math.max(
              1,
              Date.now() - Number(msg.messageTimestamp ? Number(msg.messageTimestamp) * 1000 : Date.now())
            );
            await sock.sendMessage(
              chatId,
              {
                text: `🏓 *PONG!*\n⚡ *Speed* : ${latencyMs}ms\n🌐 *Mode*  : ${getBotMode()}\n🟢 *Active* : ${getConnectedSessionCount()}`,
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "alive") {
            const stNow = store.getState();
            await sock.sendMessage(
              chatId,
              {
                text: [
                  `🟢 *${(stNow.botName || "SHAHZAD ZAKHMI 007").toUpperCase()} IS ALIVE*`,
                  `⏱️ *Uptime* : ${formatUptimeReadable(Date.now() - startTime)}`,
                  `🌐 *Mode*   : ${getBotMode()}`,
                  `⚙️ *Prefix* : ${stNow.prefix || "."}`,
                ].join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "setprefix") {
            const nextPrefix = String(parsedDirect.args[0] || "").trim();
            if (!nextPrefix || nextPrefix.length > 4) {
              await sock.sendMessage(
                chatId,
                { text: "❌ نیا پریفکس لکھیں (1 سے 4 کریکٹر)، مثلاً: `.setprefix !`" },
                { quoted: msg }
              );
              continue;
            }
            if (typeof store.setPrefix === "function") {
              store.setPrefix(nextPrefix);
            } else if (store.state) {
              store.state.prefix = nextPrefix;
            }
            await sock.sendMessage(chatId, { text: `✏️ Prefix updated to *${nextPrefix}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "antilink") {
            const sub = String(parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "enable" || sub === "1") {
              setFeatureFlag("antilink", true);
              await sock.sendMessage(chatId, { text: "🔗 *Antilink ON* کر دیا گیا ہے۔" }, { quoted: msg });
            } else if (sub === "off" || sub === "disable" || sub === "0") {
              setFeatureFlag("antilink", false);
              await sock.sendMessage(chatId, { text: "🔓 *Antilink OFF* کر دیا گیا ہے۔" }, { quoted: msg });
            } else {
              const cur = getFeatureFlags().antilink;
              setFeatureFlag("antilink", !cur);
              await sock.sendMessage(
                chatId,
                { text: `🔗 *Antilink* اب *${!cur ? "ON" : "OFF"}* ہے۔ (Use: \`.antilink on\` / \`.antilink off\`)` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "autoreact") {
            const sub = String(parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "enable" || sub === "1") {
              setFeatureFlag("autoreact", true);
              await sock.sendMessage(chatId, { text: "⚡ *Auto React ON* کر دیا گیا ہے۔" }, { quoted: msg });
            } else if (sub === "off" || sub === "disable" || sub === "0") {
              setFeatureFlag("autoreact", false);
              await sock.sendMessage(chatId, { text: "💤 *Auto React OFF* کر دیا گیا ہے۔" }, { quoted: msg });
            } else {
              const cur = getFeatureFlags().autoreact;
              setFeatureFlag("autoreact", !cur);
              await sock.sendMessage(
                chatId,
                { text: `⚡ *Auto React* اب *${!cur ? "ON" : "OFF"}* ہے۔ (Use: \`.autoreact on\` / \`.autoreact off\`)` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "welcome") {
            const sub = String(parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "enable" || sub === "1") {
              setFeatureFlag("welcome", true);
              await sock.sendMessage(chatId, { text: "👋 *Welcome Message ON* کر دیا گیا ہے۔" }, { quoted: msg });
            } else if (sub === "off" || sub === "disable" || sub === "0") {
              setFeatureFlag("welcome", false);
              await sock.sendMessage(chatId, { text: "🔕 *Welcome Message OFF* کر دیا گیا ہے۔" }, { quoted: msg });
            } else {
              const cur = getFeatureFlags().welcome;
              setFeatureFlag("welcome", !cur);
              await sock.sendMessage(
                chatId,
                { text: `👋 *Welcome Message* اب *${!cur ? "ON" : "OFF"}* ہے۔ (Use: \`.welcome on\` / \`.welcome off\`)` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "tagall") {
            await handleBeautifulTagAll(sock, chatId, msg, parsedDirect.rawArgs);
            continue;
          }

          if (parsedDirect.command === "mode") {
            const arg = String(parsedDirect.args[0] || "").toLowerCase();
            if (arg === "private" || arg === "priv") {
              setBotMode("PRIVATE");
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT MODE SET TO:* private",
                    "📝 *DESCRIPTION:* ONLY OWNER COMMANDS WORK",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else if (arg === "public" || arg === "pub") {
              setBotMode("PUBLIC");
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "✅ *BOT MODE SET TO:* public",
                    "📝 *DESCRIPTION:* COMMANDS WORK EVERYWHERE",
                  ].join("\n"),
                },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                { text: `⚙️ Current mode: *${getBotMode().toLowerCase()}*\nUse: \`.mode private\` or \`.mode public\`` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "pair") {
            const targetPhone = normalizePhone(parsedDirect.rawArgs || parsedDirect.args[0] || "");
            if (targetPhone.length < 8 || targetPhone.length > 15) {
              await sock.sendMessage(
                chatId,
                { text: "❌ نمبر لکھیں، مثلاً: `.Pair 923256326517`" },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(
              chatId,
              { text: `⏳ Pairing code تیار کیا جا رہا ہے برائے *+${targetPhone}*...` },
              { quoted: msg }
            );
            try {
              const code = await requestRealWhatsAppPairingCode(targetPhone);
              if (code === "ALREADY_CONNECTED") {
                await sock.sendMessage(
                  chatId,
                  { text: `✅ *+${targetPhone}* پہلے سے منسلک (Connected) ہے۔` },
                  { quoted: msg }
                );
              } else {
                await sock.sendMessage(
                  chatId,
                  {
                    text: [
                      "🔐 *WHATSAPP PAIRING CODE*",
                      "",
                      `📱 *Number* : +${targetPhone}`,
                      `🔑 *Code*   : *${code}*`,
                      "",
                      "WhatsApp > Linked Devices > Link with phone number میں یہ کوڈ درج کریں۔",
                    ].join("\n"),
                  },
                  { quoted: msg }
                );
              }
            } catch (pairErr) {
              await sock.sendMessage(
                chatId,
                { text: `❌ Pairing code حاصل نہیں ہو سکا: ${pairErr?.message || "Error"}` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "menu") {
            const menuText = buildStyledBotMenu(state);
            const ctx = buildForwardedChannelContext();
            const dpUrl = config.officialDpUrl || process.env.OFFICIAL_DP_URL || "";
            if (dpUrl) {
              await sock
                .sendMessage(chatId, { image: { url: dpUrl }, caption: menuText, contextInfo: ctx }, { quoted: msg })
                .catch(async () => {
                  await sock.sendMessage(chatId, { text: menuText, contextInfo: ctx }, { quoted: msg });
                });
            } else {
              await sock.sendMessage(chatId, { text: menuText, contextInfo: ctx }, { quoted: msg });
            }
            await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
            continue;
          }

          if (parsedDirect.command === "sticker") {
            await processMediaCommand(sock, chatId, msg, { tool: "s", quotedMsg, mediaType });
            continue;
          }

          if (parsedDirect.command === "play" || parsedDirect.command === "song") {
            await sendSongWithDetails(sock, chatId, msg, parsedDirect.rawArgs);
            continue;
          }

          if (parsedDirect.command === "me") {
            await sendLocalAudioFile(sock, chatId, getNextMeOpusFileName(), msg, true);
            continue;
          }
        } else if (!isPrivateMode && flags.autoreact && !msg?.key?.fromMe) {
          const randomEmoji = AUTO_REACT_EMOJIS[Math.floor(Math.random() * AUTO_REACT_EMOJIS.length)];
          await sendReactionEmoji(sock, chatId, msg.key, randomEmoji);
        }

        const result = await handleIncomingMessage({
          text: trimmedText,
          senderId,
          chatId,
          isGroup,
          isOwner: owner,
          isAdmin: owner,
          quotedMsg,
          hasMedia,
          mediaType,
          sessionNumber: cleanNumber,
          receivedAt: Date.now(),
        });

        if (!result || !result.handled || result.type === "silent") continue;

        if (result.type === "menu") {
          const menuText = buildStyledBotMenu(state);
          const ctx = buildForwardedChannelContext();
          const dpUrl = config.officialDpUrl || process.env.OFFICIAL_DP_URL || "";
          if (dpUrl) {
            await sock
              .sendMessage(chatId, { image: { url: dpUrl }, caption: menuText, contextInfo: ctx }, { quoted: msg })
              .catch(async () => {
                await sock.sendMessage(chatId, { text: menuText, contextInfo: ctx }, { quoted: msg });
              });
          } else {
            await sock.sendMessage(chatId, { text: menuText, contextInfo: ctx }, { quoted: msg });
          }
          await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
          continue;
        }

        if (result.type === "owner_with_audio") {
          if (result.text) await sock.sendMessage(chatId, { text: result.text }, { quoted: msg });
          await sendLocalAudioFile(sock, chatId, OWNER_AUDIO, msg, false);
          continue;
        }

        if (result.type === "media_process") {
          await processMediaCommand(sock, chatId, msg, result);
          continue;
        }

        if (result.type === "search_query" && ["play", "song", "music", "ytsearch"].includes(result.provider)) {
          await sendSongWithDetails(sock, chatId, msg, result.query);
          continue;
        }

        if (result.text) {
          await sock.sendMessage(chatId, { text: result.text }, { quoted: msg });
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

  return withSessionLock(cleanNumber, async () => {
    const isNewSession = !activeSockets.has(cleanNumber) && !connectedNumbers.has(cleanNumber);
    if (isNewSession && activeSockets.size >= MAX_CONCURRENT_SESSIONS) {
      throw new Error(`Maximum concurrent session limit (${MAX_CONCURRENT_SESSIONS}) reached.`);
    }

    if (wantCode) {
      const now = Date.now();
      const lastReq = pairRateLimit.get(cleanNumber) || 0;
      if (now - lastReq < 4000) {
        throw new Error("Please wait a few seconds before requesting another pairing code.");
      }
      pairRateLimit.set(cleanNumber, now);
    }

    const baileys = require("@whiskeysockets/baileys");
    const makeWASocket = baileys.default || baileys.makeWASocket;
    const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers } = baileys;

    const existing = activeSockets.get(cleanNumber);
    if (existing && !wantCode) {
      const currentInfo = sessionStatusByPhone.get(cleanNumber);
      if (currentInfo?.connected) {
        return { code: "ALREADY_CONNECTED", status: currentInfo };
      }
    }

    if (existing) {
      try {
        existing.ev.removeAllListeners();
        existing.end(undefined);
      } catch {}
      activeSockets.delete(cleanNumber);
      setSessionStatus(cleanNumber, "disconnected");
    }

    const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
    fs.mkdirSync(sessionDir, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    setSessionStatus(cleanNumber, wantCode ? "pairing_pending" : "connecting", { lastError: null });

    const { version } = await withTimeout(
      fetchLatestBaileysVersion(),
      12000,
      "WhatsApp version fetch timeout."
    );

    const browserTuple =
      typeof Browsers?.ubuntu === "function"
        ? Browsers.ubuntu("Chrome")
        : ["Ubuntu", "Chrome", "20.0.04"];

    const sock = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false,
      browser: browserTuple,
      qrTimeout: 60000,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 15000,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });

    activeSockets.set(cleanNumber, sock);
    await attachSocketEvents(sock, cleanNumber);
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect } = update || {};
      if (connection === "open") {
        lastConnectionError = null;
        setSessionStatus(cleanNumber, "open", { lastError: null });
        console.log(`[ShahzadXMD] WhatsApp linked & open: +${cleanNumber}`);
        await sendLoginWelcomeToSelf(sock, cleanNumber);
      } else if (connection === "close") {
        if (activeSockets.get(cleanNumber) === sock) {
          activeSockets.delete(cleanNumber);
        }
        const statusCode =
          lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
        const reasonText =
          lastDisconnect?.error?.message || `Disconnected (${statusCode || "unknown"})`;
        lastConnectionError = reasonText;
        console.log(`[ShahzadXMD] Socket closed (+${cleanNumber}):`, reasonText);

        if (statusCode === DisconnectReason?.loggedOut) {
          setSessionStatus(cleanNumber, "logged_out", { lastError: reasonText });
          return;
        }

        setSessionStatus(cleanNumber, "disconnected", { lastError: reasonText });
        if (state?.creds?.registered) {
          setTimeout(() => {
            startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
              lastConnectionError = err?.message || String(err);
              setSessionStatus(cleanNumber, "disconnected", { lastError: lastConnectionError });
            });
          }, 2500);
        }
      }
    });

    if (state?.creds?.registered) {
      return { code: "ALREADY_CONNECTED", status: sessionStatusByPhone.get(cleanNumber) };
    }
    if (!wantCode) {
      return { code: "STARTED", status: sessionStatusByPhone.get(cleanNumber) };
    }

    await sleep(1500);
    const rawCode = await withTimeout(
      sock.requestPairingCode(cleanNumber),
      20000,
      "Pairing code request timed out."
    );
    const cleanCode = String(rawCode || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
    if (!cleanCode) {
      throw new Error("WhatsApp did not return a pairing code.");
    }
    const formattedCode =
      cleanCode.length === 8 ? `${cleanCode.slice(0, 4)}-${cleanCode.slice(4)}` : cleanCode;

    return {
      code: formattedCode,
      status: setSessionStatus(cleanNumber, "pairing_pending", { lastError: null }),
    };
  });
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  const res = await startOrPairWhatsAppSession(phoneNumber, { wantCode: true });
  return res.code;
}

function restoreSavedSessions() {
  try {
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    let restored = 0;
    for (const entry of entries) {
      if (restored >= MAX_CONCURRENT_SESSIONS) break;
      if (!entry.isDirectory()) continue;
      const phone = normalizePhone(entry.name);
      if (phone.length >= 8) {
        restored += 1;
        startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
          lastConnectionError = err?.message || String(err);
          setSessionStatus(phone, "disconnected", { lastError: lastConnectionError });
        });
      }
    }
  } catch (err) {
    lastConnectionError = err?.message || String(err);
  }
}

function createWebServer() {
  const app = express();
  const apiKey = process.env.PAIRING_API_KEY || "";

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
    .tag {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid rgba(0, 255, 102, 0.45);
      background: rgba(0, 255, 102, 0.09);
      color: #00ff66;
      font-size: 11px;
      font-weight: bold;
      margin-bottom: 6px;
    }
    h1 { margin: 0; font-size: 20px; color: #00ff66; }
    .sub { margin: 4px 0 0; color: #86efac; font-size: 12px; }
    .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 16px 0; }
    .stat-box {
      background: rgba(2, 10, 5, 0.88);
      border: 1px solid rgba(0, 255, 102, 0.25);
      border-radius: 10px;
      padding: 10px 8px;
      text-align: center;
    }
    .stat-label { font-size: 10px; color: #86efac; }
    .stat-val { font-size: 14px; font-weight: bold; color: #00ff66; margin-top: 4px; }
    .form-row { display: grid; grid-template-columns: 112px 1fr; gap: 8px; margin-bottom: 12px; }
    select, input {
      width: 100%;
      padding: 12px;
      border-radius: 10px;
      border: 1px solid rgba(0, 255, 102, 0.35);
      background: #020905;
      color: #00ff66;
      font-family: inherit;
      font-size: 14px;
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
    }
    .result {
      margin-top: 14px;
      padding: 14px;
      border-radius: 10px;
      background: #020905;
      border: 1px solid rgba(0, 255, 102, 0.35);
      font-size: 13px;
    }
    .code-line { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 8px; }
    .code-val { font-size: 22px; font-weight: bold; letter-spacing: 3px; color: #00ff66; }
    .btn-copy {
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid #00ff66;
      background: rgba(0, 255, 102, 0.14);
      color: #00ff66;
      font-family: inherit;
      font-weight: bold;
      cursor: pointer;
    }
    .err { color: #f87171; }
    .footer-links { margin-top: 16px; display: flex; gap: 10px; flex-wrap: wrap; }
    .channel-btn {
      flex: 1;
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
  </style>
</head>
<body>
  <div class="panel">
    <div class="tag">NEON MATRIX • BAILEYS ENGINE</div>
    <h1>SHAHZAD ZAKHMI 007</h1>
    <p class="sub">SHAHZAD MD — WhatsApp Pairing Portal (Max ${MAX_CONCURRENT_SESSIONS} Sessions)</p>

    <div class="stats-grid">
      <div class="stat-box"><div class="stat-label">API Status</div><div id="stApi" class="stat-val">CHECKING</div></div>
      <div class="stat-box"><div class="stat-label">Sessions</div><div id="stSessions" class="stat-val">0</div></div>
      <div class="stat-box"><div class="stat-label">Commands</div><div id="stCmds" class="stat-val">${getMenuCommandCount()}</div></div>
    </div>

    <div class="form-row">
      <select id="cc">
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
      <a class="channel-btn" href="${getChannelUrl()}" target="_blank" rel="noopener noreferrer">
        👑 Join WhatsApp Channel
      </a>
    </div>
  </div>

  <script>
    let latestPairCode = "";
    function showOutput(htmlContent) {
      const out = document.getElementById("out");
      if (!out) return;
      out.style.display = "block";
      out.innerHTML = htmlContent;
    }
    async function refreshHealth() {
      try {
        const r = await fetch("/health");
        const j = await r.json();
        document.getElementById("stApi").textContent = r.ok && j.status === "ok" ? "ONLINE" : "DEGRADED";
        document.getElementById("stSessions").textContent = String(j.connectedSessions ?? 0);
        if (j.totalCommands) document.getElementById("stCmds").textContent = String(j.totalCommands);
      } catch {
        document.getElementById("stApi").textContent = "OFFLINE";
      }
    }
    function buildFullPhone() {
      const cc = String(document.getElementById("cc").value || "").replace(/[^0-9]/g, "");
      const raw = String(document.getElementById("phone").value || "").replace(/[^0-9]/g, "");
      if (!raw) return "";
      if (raw.startsWith(cc) && raw.length >= 10) return raw;
      if (raw.startsWith("0") && raw.length >= 10) return cc + raw.slice(1);
      return cc + raw;
    }
    async function pairNow() {
      const btn = document.getElementById("btn");
      const phone = buildFullPhone();
      if (phone.length < 8 || phone.length > 15) {
        showOutput("<span class='err'>Error: Enter a valid phone number (8-15 digits).</span>");
        return;
      }
      btn.disabled = true;
      showOutput("Generating pairing code for +" + phone + "...");
      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, phoneNumber: phone })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          showOutput("<span class='err'>Error: " + (data.message || "Failed") + "</span>");
        } else if (data.alreadyLinked) {
          showOutput("Status: Already connected ✓ (+" + phone + ")");
        } else {
          latestPairCode = String(data.code || data.pairingCode || "").trim();
          showOutput(
            "<div>Pairing Code for +" + phone + ":</div>" +
            "<div class='code-line'><span class='code-val'>" + latestPairCode + "</span>" +
            "<button id='copyBtn' type='button' class='btn-copy'>Copy</button></div>"
          );
          document.getElementById("copyBtn").addEventListener("click", () => {
            if (navigator.clipboard) navigator.clipboard.writeText(latestPairCode).catch(() => {});
          });
        }
        refreshHealth();
      } catch (e) {
        showOutput("<span class='err'>Error: " + e.message + "</span>");
      } finally {
        btn.disabled = false;
      }
    }
    document.getElementById("btn").addEventListener("click", pairNow);
    refreshHealth();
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
      connectedSessions: getConnectedSessionCount(),
      maxSessions: MAX_CONCURRENT_SESSIONS,
      totalCommands: getMenuCommandCount(),
      uptimeMs: Date.now() - startTime,
      lastError: lastConnectionError,
    });
  });

  app.get("/api/session/status", (req, res) => {
    const phone = normalizePhone(req.query?.phone || req.query?.phoneNumber || "");
    if (!phone) {
      return res.status(400).json({ success: false, message: "Phone number is required." });
    }
    const info = sessionStatusByPhone.get(phone) || {
      phone,
      status: "disconnected",
      connected: false,
      lastError: null,
      updatedAt: Date.now(),
    };
    return res.json({ success: true, session: info });
  });

  app.post("/api/pair", async (req, res) => {
    if (apiKey) {
      const provided = req.headers["x-api-key"] || req.body?.apiKey || "";
      if (provided !== apiKey) {
        return res.status(401).json({ success: false, message: "Unauthorized pairing request." });
      }
    }

    try {
      const rawPhone = req.body?.phoneNumber || req.body?.phone || "";
      const phone = normalizePhone(rawPhone);
      const result = await startOrPairWhatsAppSession(phone, { wantCode: true });
      return res.json({
        success: true,
        phone,
        code: result.code,
        pairingCode: result.code,
        alreadyLinked: result.code === "ALREADY_CONNECTED",
        session: result.status,
      });
    } catch (err) {
      lastConnectionError = err?.message || String(err);
      return res.status(400).json({ success: false, message: err?.message || "Pairing failed." });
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
