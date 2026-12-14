Const express = require("express");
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
  "mode",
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

let lastConnectionError = null;
let meOpusIndex = 0;

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
const TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-media");
const YT_TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-yt");
const MEDIA_FOLDER = path.join(process.cwd(), "bot/media");

fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });
fs.mkdirSync(YT_TEMP_ROOT, { recursive: true });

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

function isAuthorizedOwnerDev(msg, senderNum) {
  if (msg?.key?.fromMe) return true;
  const allowedSet = new Set(
    [
      OWNER_DEV_NUMBER,
      normalizePhone(config.ownerNumber),
      normalizePhone(process.env.OWNER_NUMBER),
      normalizePhone(store.getState()?.ownerNumber),
    ].filter(Boolean)
  );
  return Boolean(senderNum && allowedSet.has(senderNum));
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
  const channelUrl = config.officialChannelUrl || "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z";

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
    ...formatMenuSection("1. GENERAL & MENU", pick(["menu", "m", "owner", "me", "getpp", "tts", "react"]), prefixVal),
    ...formatMenuSection("2. GROUP MODERATION", pick(["kick", "k", "kickall", "tagall", "tg", "antidelete", "ad", "antilink", "al"]), prefixVal),
    ...formatMenuSection("3. MEDIA & STICKERS", pick(["sticker", "s", "vv"]), prefixVal),
    ...formatMenuSection("4. MUSIC & SEARCH", pick(["play", "p", "song"]), prefixVal),
    ...formatMenuSection("5. SYSTEM & PAIR", pick(["mode", "md", "hack", "dh", "status", "fix", "pair", "getfile", "delfile"]), prefixVal),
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
  if (messageObj.viewOnceMessageV2?.message) return unwrapViewOnceMessage(messageObj.viewOnceMessageV2.message);
  if (messageObj.viewOnceMessageV2Extension?.message) return unwrapViewOnceMessage(messageObj.viewOnceMessageV2Extension.message);
  if (messageObj.viewOnceMessage?.message) return unwrapViewOnceMessage(messageObj.viewOnceMessage.message);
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
    if (chunks.length > 0) {
      return { buffer: Buffer.concat(chunks), kind: mediaKind };
    }
  }
  return null;
}

async function convertBufferWithFfmpeg(inputBuffer, inExt, outExt, extraArgs = []) {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inPath = path.join(TEMP_ROOT, `in_${id}.${inExt}`);
  const outPath = path.join(TEMP_ROOT, `out_${id}.${outExt}`);
  fs.writeFileSync(inPath, inputBuffer);
  try {
    await execFileAsync("ffmpeg", ["-y", "-i", inPath, ...extraArgs, outPath], { timeout: 30000 });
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
      buf.length >= 24 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

async function createRealStickerWebp(inputBuffer, mediaKind) {
  if (!inputBuffer || !Buffer.isBuffer(inputBuffer) || inputBuffer.length < 20) {
    throw new Error("Invalid or empty media buffer for sticker conversion.");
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
          "82",
          "-loop",
          "0",
          "-preset",
          "picture",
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
    const stickerBuf = await createRealStickerWebp(downloaded.buffer, downloaded.kind);
    await sock.sendMessage(chatId, { sticker: stickerBuf, mimetype: "image/webp" }, { quoted: msg });
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ اسٹیکر بنانے میں مسئلہ آیا (${err?.message || "sticker failed"})۔` },
      { quoted: msg }
    );
  }
}

function formatFullDuration(sec) {
  const total = Math.max(0, Math.floor(Number(sec || 0)));
  if (!total) return "Track";
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function fetchFullSongFromYtDlp(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return null;

  const clientVariants = [
    ["--extractor-args", "youtube:player_client=android"],
    ["--extractor-args", "youtube:player_client=web"],
    [],
  ];

  for (const extraArgs of clientVariants) {
    let videoInfo = null;
    try {
      const { stdout } = await execFileAsync(
        "yt-dlp",
        [
          ...extraArgs,
          "--no-check-certificates",
          "--dump-json",
          "--no-playlist",
          "--no-warnings",
          `ytsearch1:${cleanQuery}`,
        ],
        { timeout: 25000, maxBuffer: 10 * 1024 * 1024 }
      );
      const firstLine = String(stdout || "").split(/\r?\n/).find((l) => l.trim());
      if (firstLine) {
        videoInfo = JSON.parse(firstLine);
      }
    } catch {
      continue;
    }

    const targetUrl =
      videoInfo?.webpage_url ||
      (videoInfo?.id ? `https://www.youtube.com/watch?v=${videoInfo.id}` : null);
    if (!targetUrl) continue;

    const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const outTemplate = path.join(YT_TEMP_ROOT, `full_${tag}.%(ext)s`);

    try {
      await execFileAsync(
        "yt-dlp",
        [
          ...extraArgs,
          "--no-check-certificates",
          "-f",
          "bestaudio/best",
          "--extract-audio",
          "--audio-format",
          "mp3",
          "--audio-quality",
          "128K",
          "--no-playlist",
          "--no-warnings",
          "-o",
          outTemplate,
          targetUrl,
        ],
        { timeout: 90000 }
      );

      const files = fs.readdirSync(YT_TEMP_ROOT).filter((f) => f.startsWith(`full_${tag}.`));
      for (const f of files) {
        const fullPath = path.join(YT_TEMP_ROOT, f);
        try {
          const buf = fs.readFileSync(fullPath);
          if (Buffer.isBuffer(buf) && buf.byteLength > 32768) {
            const lower = f.toLowerCase();
            return {
              title: videoInfo?.title || cleanQuery,
              channel: videoInfo?.uploader || videoInfo?.channel || "YouTube",
              duration: videoInfo?.duration ? formatFullDuration(videoInfo.duration) : "Full Track",
              imageUrl: videoInfo?.thumbnail || null,
              audioBuffer: buf,
              audioMimetype: lower.endsWith(".mp3") ? "audio/mpeg" : "audio/mp4",
              fullTrack: true,
            };
          }
        } finally {
          fs.rmSync(fullPath, { force: true });
        }
      }
    } catch {
      const leftovers = fs.readdirSync(YT_TEMP_ROOT).filter((f) => f.startsWith(`full_${tag}.`));
      for (const f of leftovers) {
        fs.rmSync(path.join(YT_TEMP_ROOT, f), { force: true });
      }
    }
  }

  return null;
}

async function fetchFallbackAudioFromMusicApi(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return null;
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&media=music&entity=song&limit=1`;
    const resp = await withTimeout(fetch(url), 10000, "Music search timeout");
    if (!resp.ok) return null;
    const data = await resp.json();
    const item = Array.isArray(data?.results) ? data.results[0] : null;
    if (!item?.previewUrl) return null;

    const audResp = await withTimeout(fetch(item.previewUrl), 15000, "Audio download timeout");
    if (!audResp.ok) return null;
    const buf = Buffer.from(await audResp.arrayBuffer());
    if (!Buffer.isBuffer(buf) || buf.byteLength < 8192) return null;

    return {
      title: item.trackName || cleanQuery,
      channel: item.artistName || "Music Track",
      duration: item.trackTimeMillis ? formatFullDuration(Math.floor(item.trackTimeMillis / 1000)) : "Track",
      imageUrl: item.artworkUrl100 ? String(item.artworkUrl100).replace("100x100bb", "600x600bb") : null,
      audioBuffer: buf,
      audioMimetype: "audio/mp4",
      fullTrack: false,
    };
  } catch {
    return null;
  }
}

async function fetchFullSongTrack(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    return {
      title: "",
      channel: "",
      duration: "N/A",
      imageUrl: null,
      audioBuffer: null,
      audioMimetype: "audio/mpeg",
      text: "❌ گانے کا نام لکھیں، مثلاً: `.play saraiki song`",
    };
  }

  const fullTrack = await fetchFullSongFromYtDlp(cleanQuery);

  if (fullTrack?.audioBuffer) {
    return {
      ...fullTrack,
      text: [
        "🎧 *FULL AUDIO SONG*",
        "",
        `📌 *Title*    : ${fullTrack.title}`,
        `⏱️ *Duration* : ${fullTrack.duration}`,
        `📺 *Channel*  : ${fullTrack.channel}`,
        `📥 *Status*   : Full Audio Sent ✓`,
      ].join("\n"),
    };
  }

  const fallback = await fetchFallbackAudioFromMusicApi(cleanQuery);
  if (fallback?.audioBuffer) {
    return {
      ...fallback,
      text: [
        "🎧 *AUDIO SONG*",
        "",
        `📌 *Title*    : ${fallback.title}`,
        `⏱️ *Duration* : ${fallback.duration}`,
        `📺 *Artist*   : ${fallback.channel}`,
        `📥 *Status*   : Audio Sent ✓ (YouTube blocked server IP, fallback sent)`,
      ].join("\n"),
    };
  }

  return {
    title: cleanQuery,
    channel: "YouTube",
    duration: "N/A",
    imageUrl: null,
    audioBuffer: null,
    audioMimetype: "audio/mpeg",
    text: [
      "🎧 *AUDIO SONG*",
      "",
      `📌 *Title*  : ${cleanQuery}`,
      `📥 *Status* : پورا سونگ ڈاؤنلوڈ نہیں ہو سکا (سرور IP پر YouTube رسائی محدود ہے)`,
    ].join("\n"),
  };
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
  if (mode === "PRIVATE" && !isOwner) return { handled: true, type: "silent" };
  const parsed = parseCommand(text, state.prefix || ".");
  if (!parsed) return { handled: false };
  if (OWNER_ONLY_COMMANDS.has(parsed.command) && !isOwner) return { handled: true, type: "silent" };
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
        if (!chatId || chatId === "status@broadcast" || msg.message.reactionMessage || msg.message.protocolMessage) continue;

        const state = store.getState();
        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup ? msg.key.participant || sock?.user?.id || chatId : msg.key.fromMe ? sock?.user?.id || chatId : chatId;
        const senderNum = normalizeJidUser(senderId);
        const isOwner = isAuthorizedOwnerDev(msg, senderNum);

        // STRICT PRIVATE MODE GATE: When PRIVATE, ONLY owner can use or get ANY reply
        if (getBotMode() === "PRIVATE" && !isOwner) continue;

        const cdKey = `${senderNum || chatId}`;
        const nowTs = Date.now();
        if (nowTs - (userCommandCooldown.get(cdKey) || 0) < 250) continue;
        userCommandCooldown.set(cdKey, nowTs);

        const { text, hasMedia, mediaType, quotedMsg } = extractTextAndMedia(msg);
        if (!text.trim() && !hasMedia) continue;
        const trimmedText = text.trim();
        const parsedDirect = parseCommand(trimmedText, state.prefix || ".");

        if (parsedDirect) {
          if (OWNER_ONLY_COMMANDS.has(parsedDirect.command) && !isOwner) continue;

          await sendReactionEmoji(sock, chatId, msg.key, COMMAND_REACTIONS[parsedDirect.command] || "⚡");

          if (parsedDirect.command === "mode") {
            const arg = String(parsedDirect.args[0] || "").toLowerCase();
            if (arg === "private" || arg === "priv") {
              const next = setBotMode("PRIVATE");
              await sock.sendMessage(chatId, { text: `🔒 Bot mode set to *${next}*.` }, { quoted: msg });
            } else if (arg === "public" || arg === "pub") {
              const next = setBotMode("PUBLIC");
              await sock.sendMessage(chatId, { text: `🌐 Bot mode set to *${next}*.` }, { quoted: msg });
            } else {
              await sock.sendMessage(
                chatId,
                { text: `⚙️ Current mode: *${getBotMode()}*\nUse: \`.mode private\` or \`.mode public\`` },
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
                { text: "❌ نمبر لکھیں، مثلاً: `.Pair 923067293211`" },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(
              chatId,
              { text: `⏳ Pairing code درخواست کی جا رہی ہے برائے *+${targetPhone}*...` },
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
            if (config.officialDpUrl) {
              await sock
                .sendMessage(chatId, { image: { url: config.officialDpUrl }, caption: menuText, contextInfo: ctx }, { quoted: msg })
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
            const out = await fetchFullSongTrack(parsedDirect.rawArgs);
            await sock.sendMessage(chatId, { text: out.text }, { quoted: msg });
            if (out.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 8192) {
              await sock.sendMessage(
                chatId,
                { audio: out.audioBuffer, mimetype: out.audioMimetype || "audio/mpeg", ptt: false },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "me") {
            await sendLocalAudioFile(sock, chatId, getNextMeOpusFileName(), msg, true);
            continue;
          }
        }

        const result = await handleIncomingMessage({
          text: trimmedText,
          senderId,
          chatId,
          isGroup,
          isOwner,
          isAdmin: isOwner,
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
          if (config.officialDpUrl) {
            await sock
              .sendMessage(chatId, { image: { url: config.officialDpUrl }, caption: menuText, contextInfo: ctx }, { quoted: msg })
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
          const out = await fetchFullSongTrack(result.query);
          await sock.sendMessage(chatId, { text: out.text }, { quoted: msg });
          if (out.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 8192) {
            await sock.sendMessage(
              chatId,
              { audio: out.audioBuffer, mimetype: out.audioMimetype || "audio/mpeg", ptt: false },
              { quoted: msg }
            );
          }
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
    } catch {}
    activeSockets.delete(cleanNumber);
    connectedNumbers.delete(cleanNumber);
  }

  const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
  if (wantCode) fs.rmSync(sessionDir, { recursive: true, force: true });
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await withTimeout(fetchLatestBaileysVersion(), 10000, "WhatsApp version fetch timeout.");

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
      if (activeSockets.get(cleanNumber) === sock) activeSockets.delete(cleanNumber);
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

  if (sock.authState?.creds?.registered) return "ALREADY_CONNECTED";
  if (!wantCode) return "STARTED";

  await sleep(1500);
  const rawCode = await withTimeout(sock.requestPairingCode(cleanNumber), 15000, "Pairing code timeout.");
  const cleanCode = String(rawCode || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!cleanCode) throw new Error("WhatsApp did not return a pairing code.");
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
    <p class="sub">SHAHZAD MD — WhatsApp Pairing Portal</p>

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
      <a class="channel-btn" href="https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z" target="_blank" rel="noopener noreferrer">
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
      showOutput("Requesting pairing code for +" + phone + "...");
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
      totalCommands: getMenuCommandCount(),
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
