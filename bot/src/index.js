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

const execFileAsync = promisify(execFile);
const startTime = Date.now();
const store = new PersistentStore();

const activeSockets = new Map();
const connectedNumbers = new Set();
const pairRateLimit = new Map();
const userCommandCooldown = new Map();
const messageArchive = new Map();
const linkWarningMap = new Map();

let lastConnectionError = null;
let antiDeleteEnabled = true;
let antiLinkEnabled = false;

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
const TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-media");
const MEDIA_FOLDER = path.join(process.cwd(), "bot/media");
fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });

const MENU_AUDIO = "AUD-20261212-WA0109.mp3";
const OWNER_AUDIO = "AUD-20261212-WA0110.mp3";
const ME_AUDIO = "AUD-20261212-WA0093.opus";
const SINGLE_MAIL_AUDIO = "AUD-20261212-WA0093.opus";

const COMMAND_REACTIONS = {
  menu: "📜",
  owner: "👑",
  me: "✨",
  mail: "💌",
  song: "🎶",
  s: "🎭",
  as: "👻",
  tagall: "💀",
  donthack: "👾",
  vv: "👁️",
  antidelete: "🛡️",
  antilink: "🔗",
  mode: "⚙️",
  pair: "🔐",
  react: "⚡",
};

process.on("uncaughtException", (err) => {
  lastConnectionError = `UncaughtException: ${err?.message || String(err)}`;
  console.error("[ShahzadXMD AutoRepair] uncaughtException:", lastConnectionError);
});

process.on("unhandledRejection", (reason) => {
  lastConnectionError = `UnhandledRejection: ${reason?.message || String(reason)}`;
  console.error("[ShahzadXMD AutoRepair] unhandledRejection:", lastConnectionError);
});

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getConnectedSessionCount() {
  return connectedNumbers.size;
}

function getActiveSessionNumbers() {
  return Array.from(connectedNumbers);
}

function parseCommand(rawText, prefix = store.getState().prefix || ".") {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(prefix)) return null;
  const body = trimmed.slice(prefix.length).trim();
  if (!body) return null;
  const parts = body.split(/\s+/);
  const command = parts[0].toLowerCase();
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();
  return { command, args, rawArgs, raw: trimmed };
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
  if (!rawM) return { text: "", hasMedia: false, mediaType: null, quotedMsg: null };
  const m = unwrapViewOnceMessage(rawM);

  const contextInfo =
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.audioMessage?.contextInfo ||
    m.stickerMessage?.contextInfo ||
    rawM.extendedTextMessage?.contextInfo ||
    null;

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

  return { text: String(text || ""), hasMedia, mediaType, quotedMsg };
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

async function createStickerFromMessage(sock, chatId, msg, quotedMsg) {
  const targetMessage = unwrapViewOnceMessage(quotedMsg?.message || msg?.message);
  const downloaded = await downloadBaileysMediaBuffer(targetMessage);
  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "❌ تصویر یا ویڈیو کا ریپلائی کر کے `.s` لکھیں تاکہ اسٹیکر بن سکے۔" },
      { quoted: msg }
    );
    return;
  }

  const inExt = downloaded.kind === "video" ? "mp4" : "jpg";
  try {
    const webpBuf = await convertBufferWithFfmpeg(downloaded.buffer, inExt, "webp", [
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
      "picture",
      "-an",
      "-vsync",
      "0",
    ]);
    await sock.sendMessage(chatId, { sticker: webpBuf }, { quoted: msg });
  } catch {
    await sock.sendMessage(
      chatId,
      { text: "⚠️ سرور پر `ffmpeg` موجود یا فعال نہیں ہے، اس لیے اسٹیکر کنورٹ نہیں ہو سکا۔" },
      { quoted: msg }
    );
  }
}

async function openViewOnceMedia(sock, chatId, msg, quotedMsg) {
  const targetMessage = unwrapViewOnceMessage(quotedMsg?.message || msg?.message);
  const downloaded = await downloadBaileysMediaBuffer(targetMessage);
  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "👁️ کسی View-Once تصویر، ویڈیو یا وائس نوٹ کا ریپلائی کر کے `.vv` لکھیں۔" },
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
    await sock.sendMessage(chatId, { text: "⚠️ اس View-Once میڈیا کو اوپن نہیں کیا جا سکا۔" }, { quoted: msg });
  }
}

async function fetchSongWithMedia(query) {
  const searchResp = await fetch(
    `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=1`
  );
  if (!searchResp.ok) {
    return { text: `❌ *${query}* کے لیے گانا نہیں مل سکا۔` };
  }
  const searchData = await searchResp.json();
  const track = searchData?.results?.[0];
  if (!track) {
    return { text: `🎵 *${query}* کے لیے کوئی نتیجہ نہیں ملا۔` };
  }

  const artworkUrl = track.artworkUrl100
    ? String(track.artworkUrl100).replace("100x100bb", "600x600bb")
    : null;

  const detailsText = [
    "🎶 *SONG DETAILS*",
    `• *Title:* ${track.trackName || query}`,
    `• *Artist:* ${track.artistName || "Unknown"}`,
    `• *Album:* ${track.collectionName || "Single"}`,
    track.releaseDate ? `• *Released:* ${String(track.releaseDate).slice(0, 10)}` : "",
    track.trackViewUrl ? `• *Link:* ${track.trackViewUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let audioBuffer = null;
  if (track.previewUrl) {
    try {
      const audioResp = await fetch(track.previewUrl);
      if (audioResp.ok) {
        const arrBuf = await audioResp.arrayBuffer();
        if (arrBuf.byteLength > 0 && arrBuf.byteLength < 25 * 1024 * 1024) {
          audioBuffer = Buffer.from(arrBuf);
        }
      }
    } catch {
      // ignore download error
    }
  }

  return {
    text: detailsText,
    imageUrl: artworkUrl,
    audioBuffer,
  };
}

function buildScaryHackerTagAll(groupMeta, customNote = "") {
  const participants = Array.isArray(groupMeta?.participants) ? groupMeta.participants : [];
  if (!participants.length) return null;

  const nowTime = new Date().toLocaleTimeString("en-GB", { hour12: false });
  const skulls = ["💀", "☠️", "👾", "🕸️", "⚡", "🔥"];
  const mentions = [];

  const lines = [
    "💀🔥 *SYSTEM OVERRIDE — DANGER TAGALL* 🔥💀",
    `🕒 *TIME:*  ${nowTime}   |   👥 *TARGETS:*  ${participants.length}`,
    customNote ? `🧨 *ALERT:*  ${customNote}` : "🧨 *STATUS:*  HACKER RADAR LOCKED ALL MEMBERS",
    "══════════════════════════════════",
  ];

  participants.forEach((p, i) => {
    const jid = p?.id;
    const num = normalizeJidUser(jid);
    if (!jid || !num) return;
    mentions.push(jid);
    const icon = skulls[i % skulls.length];
    lines.push(`${icon} *${String(i + 1).padStart(2, "0")}.*   @${num}   🕒 _${nowTime}_`);
  });

  lines.push("══════════════════════════════════");
  lines.push("😈 *بھاگو نہیں، ریڈار آن ہے!*");

  return { text: lines.join("\n"), mentions };
}

async function sendFunnyDontHackSequence(sock, chatId, msg) {
  await sock.sendMessage(
    chatId,
    {
      text: [
        "👾 *DON'T HACK PROTOCOL ACTIVATED!* 👾",
        "```",
        " scanning_whatsapp_chappal.exe ...",
        " firewall = 'Ammi_Ki_Chappal_v9.9' [BLOCKED]",
        " injecting_chai_paratha_payload() -> 100%",
        " hacker_status = 'Darr_Ke_Maare_Bhag_Gaya' 😂💀",
        "```",
        "😂 *ہی ہی! ہیکنگ نہیں، صرف ڈراما اور چائے کا کوڈ چل رہا ہے!*",
      ].join("\n"),
    },
    { quoted: msg }
  );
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

async function sendLocalAudioFile(sock, chatId, fileName, msg, ptt = false) {
  if (!fileName || typeof sock.sendMessage !== "function") return false;
  const fullPath = resolveMediaFilePath(fileName);
  if (!fs.existsSync(fullPath)) {
    await sock.sendMessage(chatId, { text: `❌ Audio file not found: ${fileName}` }, { quoted: msg });
    return false;
  }

  const fileBuffer = fs.readFileSync(fullPath);
  const isMp3 = fileName.toLowerCase().endsWith(".mp3");

  await sock.sendMessage(
    chatId,
    {
      audio: fileBuffer,
      mimetype: isMp3 ? "audio/mpeg" : "audio/ogg; codecs=opus",
      ptt: isMp3 ? false : Boolean(ptt),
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

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getConnectedSessionCount() {
  return connectedNumbers.size;
}

function getActiveSessionNumbers() {
  return Array.from(connectedNumbers);
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  const cleanNumber = normalizePhone(phoneNumber);
  if (cleanNumber.length < 8 || cleanNumber.length > 15) {
    throw new Error("Enter a valid WhatsApp phone number with country code (8 to 15 digits).");
  }

  const now = Date.now();
  const lastReq = pairRateLimit.get(cleanNumber) || 0;
  if (now - lastReq < 15000) {
    throw new Error("Please wait 15 seconds before requesting another pairing code.");
  }
  pairRateLimit.set(cleanNumber, now);

  const baileys = require("@whiskeysockets/baileys");
  const makeWASocket = baileys.default || baileys.makeWASocket;
  const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = baileys;

  const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
  fs.mkdirSync(sessionDir, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await fetchLatestBaileysVersion();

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
      const code = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
      if (code !== DisconnectReason?.loggedOut && sock.authState?.creds?.registered) {
        setTimeout(() => {
          requestRealWhatsAppPairingCode(cleanNumber).catch(() => {});
        }, 2500);
      }
    }
  });

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }

  await new Promise((resolve) => setTimeout(resolve, 1500));
  const rawCode = await sock.requestPairingCode(cleanNumber);
  const cleanCode = String(rawCode || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!cleanCode) {
    throw new Error("WhatsApp did not return a pairing code.");
  }
  return cleanCode.length === 8 ? `${cleanCode.slice(0, 4)}-${cleanCode.slice(4)}` : cleanCode;
}

async function attachSocketEvents(sock, cleanNumber) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast") continue;

        // اینٹی ڈیلیٹ کے لیے پیغام محفوظ کریں
        if (!msg.message.protocolMessage) {
          cacheMessageForAntiDelete(msg);
        }

        // ڈیلیٹ شدہ پیغام پکڑیں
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
        const configuredOwner = normalizeJidUser(config.ownerNumber || cleanNumber);
        const isOwner = Boolean(msg.key.fromMe || (senderNum && senderNum === configuredOwner));

        const currentMode = (state.mode || "PUBLIC").toUpperCase();
        if (currentMode === "PRIVATE" && !isOwner) {
          continue;
        }

        const cdKey = `${senderNum || chatId}`;
        const nowTs = Date.now();
        if (nowTs - (userCommandCooldown.get(cdKey) || 0) < 350) continue;
        userCommandCooldown.set(cdKey, nowTs);

        const { text, hasMedia, mediaType, quotedMsg } = extractTextAndMedia(msg);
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

        // اینٹی لنک چیک (1 وارننگ، دوسری بار کک)
        if (isGroup && antiLinkEnabled && !isAdmin && !isOwner && trimmedText) {
          const hasLink = /(https?:\/\/|www\.|chat\.whatsapp\.com\/|t\.me\/|tiktok\.com\/|youtube\.com\/|youtu\.be\/)/i.test(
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
                text: `🚫 @${senderNum} نے دوسری بار لنک بھیجا، وارننگ پوری ہونے پر گروپ سے کک کیا جا رہا ہے!`,
                mentions: [senderId],
              });
              if (typeof sock.groupParticipantsUpdate === "function") {
                await sock.groupParticipantsUpdate(chatId, [senderId], "remove").catch(() => {});
              }
            } else {
              await sock.sendMessage(chatId, {
                text: `⚠️ *ANTI-LINK WARNING (1/2)*\n@${senderNum} لنک بھیجنا منع ہے۔ دوسری بار لنک پر کک کر دیا جائے گا!`,
                mentions: [senderId],
              });
            }
            continue;
          }
        }

        const prefix = state.prefix || ".";
        const parsed = parseCommand(trimmedText, prefix);

        if (parsed) {
          const cmd = parsed.command;
          const emoji = COMMAND_REACTIONS[cmd] || "⚡";
          await sendReactionEmoji(sock, chatId, msg.key, emoji);

          if (cmd === "react") {
            const targetKey = quotedMsg?.key || msg.key;
            await sendReactionEmoji(sock, chatId, targetKey, parsed.args[0] || "⚡");
            continue;
          }

          if (cmd === "menu") {
            await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
            continue;
          }

          if (cmd === "owner") {
            await sendLocalAudioFile(sock, chatId, OWNER_AUDIO, msg, false);
            continue;
          }

          if (cmd === "me") {
            await sendLocalAudioFile(sock, chatId, ME_AUDIO, msg, false);
            continue;
          }

          if (cmd === "mail") {
            await sendLocalAudioFile(sock, chatId, SINGLE_MAIL_AUDIO, msg, false);
            continue;
          }

          if (cmd === "song") {
            if (!parsed.rawArgs) {
              await sock.sendMessage(chatId, { text: "🎶 گانے کا نام لکھیں، مثلاً: `.song laal pari`" }, { quoted: msg });
              continue;
            }
            const songRes = await fetchSongWithMedia(parsed.rawArgs);
            if (songRes.imageUrl) {
              await sock
                .sendMessage(chatId, { image: { url: songRes.imageUrl }, caption: songRes.text }, { quoted: msg })
                .catch(async () => {
                  await sock.sendMessage(chatId, { text: songRes.text }, { quoted: msg }).catch(() => {});
                });
            } else {
              await sock.sendMessage(chatId, { text: songRes.text }, { quoted: msg }).catch(() => {});
            }

            if (songRes.audioBuffer) {
              await sock
                .sendMessage(chatId, { audio: songRes.audioBuffer, mimetype: "audio/mp4", ptt: false }, { quoted: msg })
                .catch(async () => {
                  await sock.sendMessage(chatId, { text: "⚠️ آڈیو فائل واٹس ایپ پر بھیجنے میں مسئلہ آیا۔" }, { quoted: msg });
                });
            }
            continue;
          }

          if (cmd === "s" || cmd === "as") {
            await createStickerFromMessage(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (cmd === "vv") {
            await openViewOnceMedia(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (cmd === "antidelete") {
            const sub = (parsed.args[0] || "").toLowerCase();
            if (sub === "on") {
              antiDeleteEnabled = true;
              await sock.sendMessage(chatId, { text: "🛡️ *Anti-Delete ON* کر دیا گیا ہے۔" }, { quoted: msg });
            } else if (sub === "off") {
              antiDeleteEnabled = false;
              await sock.sendMessage(chatId, { text: "🛡️ *Anti-Delete OFF* کر دیا گیا ہے۔" }, { quoted: msg });
            } else {
              await sock.sendMessage(
                chatId,
                { text: `🛡️ Anti-Delete اس وقت *${antiDeleteEnabled ? "ON" : "OFF"}* ہے۔ استعمال: \`.antidelete on/off\`` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (cmd === "antilink") {
            const sub = (parsed.args[0] || "").toLowerCase();
            if (sub === "on") {
              antiLinkEnabled = true;
              await sock.sendMessage(chatId, { text: "🔗 *Anti-Link ON* کر دیا گیا ہے (1 وارننگ، دوسری بار کک)۔" }, { quoted: msg });
            } else if (sub === "off") {
              antiLinkEnabled = false;
              await sock.sendMessage(chatId, { text: "🔗 *Anti-Link OFF* کر دیا گیا ہے۔" }, { quoted: msg });
            } else {
              await sock.sendMessage(
                chatId,
                { text: `🔗 Anti-Link اس وقت *${antiLinkEnabled ? "ON" : "OFF"}* ہے۔ استعمال: \`.antilink on/off\`` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (cmd === "mode") {
            const sub = (parsed.args[0] || "").toLowerCase();
            if (sub === "private" || sub === "public") {
              store.setMode(sub.toUpperCase());
              await sock.sendMessage(chatId, { text: `⚙️ Bot mode اب *${sub.toUpperCase()}* ہو گیا ہے۔` }, { quoted: msg });
            } else {
              await sock.sendMessage(chatId, { text: `⚙️ موجودہ موڈ: *${currentMode}*۔ استعمال: \`.mode public/private\`` }, { quoted: msg });
            }
            continue;
          }

          if (cmd === "tagall") {
            if (!isGroup) {
              await sock.sendMessage(chatId, { text: "👥 یہ کمانڈ صرف گروپ میں کام کرتی ہے۔" }, { quoted: msg });
              continue;
            }
            const tagData = buildScaryHackerTagAll(groupMeta, parsed.rawArgs);
            if (tagData) {
              await sock.sendMessage(chatId, { text: tagData.text, mentions: tagData.mentions }, { quoted: msg });
            }
            continue;
          }

          if (cmd === "donthack") {
            await sendFunnyDontHackSequence(sock, chatId, msg);
            continue;
          }

          if (cmd === "pair") {
            const targetPhone = normalizePhone(parsed.rawArgs || senderNum);
            if (!targetPhone || targetPhone.length < 8 || targetPhone.length > 15) {
              await sock.sendMessage(chatId, { text: "🔐 نمبر لکھیں، مثلاً: `.pair 923001234567`" }, { quoted: msg });
              continue;
            }
            try {
              const code = await requestRealWhatsAppPairingCode(targetPhone);
              await sock.sendMessage(
                chatId,
                {
                  text:
                    code === "ALREADY_CONNECTED"
                      ? `✅ *+${targetPhone}* پہلے سے کنیکٹ ہے۔`
                      : `🔐 *Pairing Code* (+${targetPhone}):\n*${code}*`,
                },
                { quoted: msg }
              );
            } catch (err) {
              await sock.sendMessage(chatId, { text: `❌ Pairing error: ${err.message}` }, { quoted: msg });
            }
            continue;
          }

          // نامعلوم کمانڈ پر واضح پیغام
          const knownCmds = new Set([
            ...Object.keys(COMMAND_REACTIONS),
            ...(ALL_100_COMMANDS || []).map((c) => String(c || "").toLowerCase()),
          ]);
          const handled = await execute100Command({
            command: cmd,
            args: parsed.args,
            rawArgs: parsed.rawArgs,
            chatId,
            senderId,
            senderNum,
            isGroup,
            isOwner,
            isAdmin,
            groupMeta,
            quotedMsg,
            hasMedia,
            mediaType,
            store,
            runtime: {
              startTime,
              receivedAt: Date.now(),
              sessionNumber: cleanNumber,
              ownerNumber: config.ownerNumber,
              socketConnected: connectedNumbers.size > 0,
              getConnectedSessionCount,
              getActiveSessionNumbers,
              lastError: lastConnectionError,
            },
          });

          if (!handled || handled.handled === false || !knownCmds.has(cmd)) {
            await sock.sendMessage(
              chatId,
              { text: `❓ کمانڈ *${prefix}${cmd}* اس بوٹ میں موجود نہیں ہے۔ کمانڈز دیکھنے کے لیے \`.menu\` لکھیں۔` },
              { quoted: msg }
            );
            continue;
          }

          if (handled.text) {
            await sock.sendMessage(
              chatId,
              {
                text: handled.text,
                mentions: Array.isArray(handled.mentions) ? handled.mentions : undefined,
              },
              { quoted: msg }
            );
          }
        }
      } catch (err) {
        lastConnectionError = err?.message || String(err);
        console.error(`[ShahzadXMD] Error (${cleanNumber}):`, lastConnectionError);
      }
    }
  });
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
  <title>Shahzad Zakhmi 007 — Pairing</title>
  <style>
    body { margin:0; min-height:100vh; font-family:Arial,sans-serif; background:#0b1020; color:#f8fafc; display:flex; align-items:center; justify-content:center; padding:20px; }
    .card { width:100%; max-width:420px; background:#131b33; border:1px solid rgba(255,255,255,0.12); border-radius:18px; padding:24px; }
    input { width:100%; box-sizing:border-box; padding:12px; border-radius:10px; border:1px solid rgba(255,255,255,0.16); background:#0b1020; color:#fff; margin-bottom:12px; }
    button { width:100%; padding:12px; border:0; border-radius:10px; background:#2563eb; color:#fff; font-weight:bold; cursor:pointer; }
    .out { margin-top:14px; padding:12px; border-radius:10px; background:#0b1020; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Shahzad Zakhmi 007</h2>
    <p>Enter phone with country code (e.g. 923001234567)</p>
    <input id="phone" type="tel" placeholder="923001234567" />
    <button onclick="pairNow()">Generate Pairing Code</button>
    <div id="out" class="out" style="display:none;"></div>
  </div>
  <script>
    async function pairNow() {
      const phone = document.getElementById("phone").value.trim();
      const out = document.getElementById("out");
      out.style.display = "block";
      out.textContent = "Requesting...";
      try {
        const r = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phoneNumber: phone })
        });
        const d = await r.json();
        out.textContent = d.success ? (d.alreadyLinked ? "Already connected" : "Code: " + d.code) : (d.message || "Failed");
      } catch (e) {
        out.textContent = "Error: " + e.message;
      }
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
      mode: st.mode,
      antiDeleteEnabled,
      antiLinkEnabled,
      connectedSessions: getConnectedSessionCount(),
      uptimeMs: Date.now() - startTime,
      lastError: lastConnectionError,
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      const phone = normalizePhone(req.body?.phoneNumber || req.body?.phone || "");
      const code = await requestRealWhatsAppPairingCode(phone);
      res.json({
        success: true,
        alreadyLinked: code === "ALREADY_CONNECTED",
        code,
        connectedSessions: getConnectedSessionCount(),
      });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || config.port || 8080;
  const app = createWebServer();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`${store.getState().botName} listening on port ${PORT}`);
  });
}

module.exports = {
  config,
  store,
  ALL_100_COMMANDS,
  buildMenuText,
  parseCommand,
  createWebServer,
  requestRealWhatsAppPairingCode,
  getConnectedSessionCount,
};
