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
const { runNewFeaturesIfMatched } = require("./newFeatures");
const { runExtraToolsIfMatched } = require("./extraTools");
const {
  unwrapMsg,
  downloadMediaFromMsg,
  stickerToImage,
  revealViewOnce,
  numberedTagAll,
  searchMovieInfo,
  voiceStickerPack,
  simulatedHackScan,
} = require("./mediaAndCommandsHelper");

const execFileAsync = promisify(execFile);
const startTime = Date.now();
const store = new PersistentStore();

const MAX_CONCURRENT_SESSIONS = Number(process.env.MAX_CONCURRENT_SESSIONS || 1000);
const DEFAULT_CHANNEL_JID = "120363435062010597@newsletter";
const DEFAULT_CHANNEL_URL = "https://whatsapp.com/channel/0029VbEwikpFsn0bMgleYj0c";
const DEFAULT_DP_URL =
  "https://raw.githubusercontent.com/shahzadzakhmi704-art/ZakhmiXMD/refs/heads/main/design_03_panel_2.png";

const groupWarnings = new Map();
const afkUsers = new Map();
let antiLinkAutoEnabled = true;
const antiLinkDisabledGroups = new Set();
const antiLinkStrikes = new Map();

function isGroupAntiLinkActive(chatId) {
  if (!chatId || !chatId.endsWith("@g.us")) return false;
  if (antiLinkDisabledGroups.has(chatId)) return false;
  return antiLinkAutoEnabled;
}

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
  "purgewarns",
  "lock",
  "unlock",
  "mode",
  "public",
  "private",
  "allow",
  "disallow",
  "blockuser",
  "unblockuser",
  "users",
]);

function getBotMode() {
  const rawMode = String(store.getState()?.mode || "PUBLIC").toUpperCase();
  return rawMode === "PRIVATE" ? "PRIVATE" : "PUBLIC";
}

function setBotMode(nextMode) {
  const normalized = String(nextMode || "").toUpperCase() === "PRIVATE" ? "PRIVATE" : "PUBLIC";
  if (typeof store.setMode === "function") {
    return store.setMode(normalized);
  }
  if (store.state) {
    store.state.mode = normalized;
  }
  return normalized;
}

const activeSockets = new Map();
const connectedNumbers = new Set();
const sessionStatusByPhone = new Map();
const sessionLocksByPhone = new Map();
const pairRateLimit = new Map();
const processedMsgIds = new Map();

let lastConnectionError = null;
let meOpusIndex = 0;

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
const MEDIA_FOLDER = path.join(process.cwd(), "bot/media");
const TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-work");

fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });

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
  v: "vsticker",
  vv: "vv",
  me: "me",
  p: "play",
  tg: "tagall",
  ht: "hidetag",
  ad: "antidelete",
  al: "antilink",
  on: "antilink_on",
  off: "antilink_off",
  md: "mode",
  dh: "hack",
  tomp3: "mp3",
  toaudio: "mp3",
  toimage: "toimg",
  pass: "password",
  q: "quote",
  ginfo: "info",
  echo: "say",
  setname: "gname",
  setdesc: "gdesc",
  link: "invite",
  rev: "reverse",
  len: "length",
  wel: "welcome",
  bye: "goodbye",
  rep: "report",
  poetry: "shayari",
  cd: "countdown",
  rt: "runtime",
  del: "delete",
  vs: "vsticker",
  tt: "tiktok",
  mv: "movie",
  tr: "translate",
};

const PRIORITY_HANDLED_COMMANDS = new Set([
  "vv",
  "tagall",
  "hidetag",
  "movie",
  "play",
  "song",
  "sticker",
  "vsticker",
  "toimg",
  "mp3",
  "hack",
  "dp",
  "menu",
  "me",
  "pair",
  "alive",
  "runtime",
  "jid",
  "tagadmin",
  "delete",
  "mode",
  "ping",
  "time",
  "countdown",
  "welcome",
  "goodbye",
  "rules",
  "report",
  "afk",
  "compliment",
  "roast",
  "love",
  "iq",
  "vibe",
  "shayari",
  "admins",
  "warn",
  "warns",
  "resetwarn",
  "purgewarns",
  "promote",
  "demote",
  "gname",
  "gdesc",
  "invite",
  "lock",
  "unlock",
  "roll",
  "rps",
  "8ball",
  "joke",
  "motivate",
  "reverse",
  "flip",
  "upper",
  "lower",
  "length",
  "poll",
  "pick",
  "ship",
  "rate",
  "fact",
  "quote",
  "info",
  "say",
  "calc",
  "dice",
  "coin",
  "password",
  "define",
  "short",
]);

const COMMAND_REACTIONS = {
  menu: "📜",
  owner: "👑",
  me: "✨",
  alive: "💚",
  runtime: "⏱️",
  jid: "🆔",
  tagadmin: "👮",
  delete: "🗑️",
  dp: "🖼️",
  toimg: "🖼️",
  song: "🎶",
  play: "🎵",
  mp3: "🎧",
  sticker: "🎨",
  vsticker: "🔊",
  vv: "👁️",
  movie: "🎬",
  tiktok: "🎵",
  yt: "▶️",
  ig: "📸",
  weather: "🌤️",
  wiki: "📚",
  translate: "🌐",
  short: "🔗",
  qr: "📱",
  password: "🔑",
  flip: "🙃",
  define: "📖",
  antidelete: "🛡️",
  antilink: "🔗",
  antilink_on: "🔒",
  antilink_off: "🔓",
  mode: "⚙️",
  tagall: "🫦",
  hidetag: "📣",
  admins: "👮",
  warn: "⚠️",
  warns: "📋",
  resetwarn: "✅",
  purgewarns: "🧹",
  promote: "⬆️",
  demote: "⬇️",
  gname: "✏️",
  gdesc: "📝",
  invite: "🔗",
  lock: "🔒",
  unlock: "🔓",
  welcome: "👋",
  goodbye: "👋",
  rules: "📌",
  report: "🚨",
  afk: "💤",
  compliment: "🌸",
  roast: "🔥",
  love: "❤️",
  iq: "🧠",
  vibe: "✨",
  shayari: "🖋️",
  countdown: "⏳",
  poll: "📊",
  pick: "🎯",
  ship: "💘",
  rate: "⭐",
  fact: "💡",
  joke: "😄",
  motivate: "🔥",
  ping: "🏓",
  time: "🕰️",
  roll: "🎯",
  rps: "✊",
  "8ball": "🎱",
  reverse: "🔁",
  upper: "🔠",
  lower: "🔡",
  length: "📏",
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
  quote: "💬",
  info: "ℹ️",
  say: "🗣️",
  calc: "🧮",
  dice: "🎲",
  coin: "🪙",
};

const MENU_COMMAND_ENTRIES = [
  { emoji: "📜", cmd: "menu" },
  { emoji: "📜", cmd: "m" },
  { emoji: "👑", cmd: "owner" },
  { emoji: "✨", cmd: "me" },
  { emoji: "💚", cmd: "alive" },
  { emoji: "⏱️", cmd: "runtime" },
  { emoji: "🆔", cmd: "jid" },
  { emoji: "🏓", cmd: "ping" },
  { emoji: "🕰️", cmd: "time" },
  { emoji: "ℹ️", cmd: "info" },
  { emoji: "💬", cmd: "quote" },
  { emoji: "🗣️", cmd: "say" },
  { emoji: "🧮", cmd: "calc" },
  { emoji: "🔁", cmd: "reverse" },
  { emoji: "🙃", cmd: "flip" },
  { emoji: "🔠", cmd: "upper" },
  { emoji: "🔡", cmd: "lower" },
  { emoji: "📏", cmd: "length" },
  { emoji: "⏳", cmd: "countdown" },
  { emoji: "🗑️", cmd: "delete" },
  { emoji: "🖼️", cmd: "dp" },
  { emoji: "🖼️", cmd: "toimg" },
  { emoji: "🖼️", cmd: "getpp" },
  { emoji: "🔊", cmd: "tts" },
  { emoji: "⚡", cmd: "react" },
  { emoji: "📱", cmd: "qr" },
  { emoji: "🔑", cmd: "password" },
  { emoji: "📖", cmd: "define" },
  { emoji: "👮", cmd: "admins" },
  { emoji: "👮", cmd: "tagadmin" },
  { emoji: "📣", cmd: "hidetag" },
  { emoji: "📣", cmd: "ht" },
  { emoji: "⚠️", cmd: "warn" },
  { emoji: "📋", cmd: "warns" },
  { emoji: "✅", cmd: "resetwarn" },
  { emoji: "🧹", cmd: "purgewarns" },
  { emoji: "⬆️", cmd: "promote" },
  { emoji: "⬇️", cmd: "demote" },
  { emoji: "✏️", cmd: "gname" },
  { emoji: "📝", cmd: "gdesc" },
  { emoji: "🔗", cmd: "invite" },
  { emoji: "🔒", cmd: "lock" },
  { emoji: "🔓", cmd: "unlock" },
  { emoji: "👋", cmd: "welcome" },
  { emoji: "👋", cmd: "goodbye" },
  { emoji: "📌", cmd: "rules" },
  { emoji: "🚨", cmd: "report" },
  { emoji: "💤", cmd: "afk" },
  { emoji: "🚫", cmd: "kick" },
  { emoji: "🚫", cmd: "k" },
  { emoji: "🚫", cmd: "kickall" },
  { emoji: "🫦", cmd: "tagall" },
  { emoji: "🫦", cmd: "tg" },
  { emoji: "🛡️", cmd: "antidelete" },
  { emoji: "🛡️", cmd: "ad" },
  { emoji: "🔗", cmd: "antilink" },
  { emoji: "🔗", cmd: "al" },
  { emoji: "🔒", cmd: "on" },
  { emoji: "🔓", cmd: "off" },
  { emoji: "🎲", cmd: "dice" },
  { emoji: "🪙", cmd: "coin" },
  { emoji: "🎯", cmd: "roll" },
  { emoji: "✊", cmd: "rps" },
  { emoji: "🎱", cmd: "8ball" },
  { emoji: "📊", cmd: "poll" },
  { emoji: "🎯", cmd: "pick" },
  { emoji: "💘", cmd: "ship" },
  { emoji: "⭐", cmd: "rate" },
  { emoji: "💡", cmd: "fact" },
  { emoji: "😄", cmd: "joke" },
  { emoji: "🔥", cmd: "motivate" },
  { emoji: "🌸", cmd: "compliment" },
  { emoji: "🔥", cmd: "roast" },
  { emoji: "❤️", cmd: "love" },
  { emoji: "🧠", cmd: "iq" },
  { emoji: "✨", cmd: "vibe" },
  { emoji: "🖋️", cmd: "shayari" },
  { emoji: "🎨", cmd: "sticker" },
  { emoji: "🎨", cmd: "s" },
  { emoji: "🔊", cmd: "vsticker" },
  { emoji: "🔊", cmd: "vs" },
  { emoji: "🔊", cmd: "v" },
  { emoji: "🎧", cmd: "mp3" },
  { emoji: "👁️", cmd: "vv" },
  { emoji: "🎵", cmd: "play" },
  { emoji: "🎵", cmd: "p" },
  { emoji: "🎶", cmd: "song" },
  { emoji: "🎬", cmd: "movie" },
  { emoji: "🎵", cmd: "tiktok" },
  { emoji: "▶️", cmd: "yt" },
  { emoji: "📸", cmd: "ig" },
  { emoji: "🌤️", cmd: "weather" },
  { emoji: "📚", cmd: "wiki" },
  { emoji: "🌐", cmd: "translate" },
  { emoji: "🔗", cmd: "short" },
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

const FUN_FACTS = [
  "शहद वह एकमात्र प्राकृतिक भोजन है जो कभी खराब नहीं होता।",
  "ऑक्टोपस के तीन दिल और नौ दिमाग होते हैं।",
  "डॉल्फिन सोते समय अपना आधा दिमाग जगा रखती है।",
  "चाँद हर साल पृथ्वी से लगभग 3.8 सेंटीमीटर दूर जा रहा है।",
  "केले एक तरह से बेरीज़ (Berries) की श्रेणी में आते हैं, जबकि स्ट्रॉबेरी नहीं।",
];

const JOKES_LIST = [
  "टीचर: अगर तुम्हारे पास 10 रुपये हैं और दोस्त 5 रुपये माँगे तो कितने बचेंगे? छात्र: सर, 10 ही बचेंगे, दोस्त को कौन दे रहा है! 😄",
  "दोस्त: यार आजकल क्या चल रहा है? दूसरा दोस्त: बस पंखा और एसी, बाकी सब तो बंद है। 😂",
  "मरीज़: डॉक्टर साहब, भूलने की बीमारी हो गई है। डॉक्टर: कब से? मरीज़: क्या कब से? 😅",
];

const MOTIVATION_LIST = [
  "मेहनत कभी बेकार नहीं जाती, आज की छोटी कोशिश कल की बड़ी कामयाबी बनती है। 🔥",
  "हर मुश्किल वक्त सिखाने के लिए आता है, हिम्मत न हारें और आगे बढ़ते रहें। 💪",
  "कामयाब लोग अलग काम नहीं करते, वे हर काम को ज़्यादा लगन और निरंतरता से करते हैं। ⭐",
];

const EIGHT_BALL_ANSWERS = [
  "हाँ, बिल्कुल पक्का है।",
  "संभव है, वक्त के साथ साफ़ हो जाएगा।",
  "अभी नहीं कहा जा सकता, बाद में पूछें।",
  "इसके पूरे आसार हैं।",
  "फ़िलहाल हालात इसके पक्ष में नहीं हैं।",
];

const COMPLIMENTS_LIST = [
  "आपके बात करने का अंदाज़ और सकारात्मक सोच वाकई बहुत बढ़िया है! 🌸",
  "ग्रुप में आपकी मौजूदगी से माहौल हमेशा अच्छा रहता है। ✨",
  "आपका हौसला और मेहनत काबिले-तारीफ़ है। 🌟",
];

const ROASTS_LIST = [
  "इतना समझदार बनने की कोशिश मत करो, वाई-फ़ाई सिग्नल भी कन्फ्यूज़ हो जाता है! 🔥",
  "आपके पास आइडिया तो बहुत हैं, बस अमल करने का मूड हर बार अगले हफ़्ते खिसक जाता है! 😄",
  "ग्रुप में सबसे शांत और सबसे दिलचस्प कॉम्बिनेशन आप ही हो! 😎",
];

const SHAYARI_LIST = [
  "ख़्वाबों की दुनिया में हमने इक जहाँ बसाया है,\nहर ख़ुशी में तुमको, हर दुआ में पाया है। 🖋️",
  "मंज़िलों की तलाश में चलते रहना है,\nअँधेरों में भी चिराग़ जलाते रहना है। ✨",
  "सच्ची दोस्ती और सच्चा साथ ज़िंदगी की कीमती पूँजी है,\nजो दिल से निभाया जाए तो कभी पुराना नहीं होता। 💫",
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
  if (isFromMe) return true;
  const ownerNum = getConfiguredOwnerNumber();
  const sessNum = normalizePhone(sessionPhone);
  if (ownerNum && senderNum && senderNum === ownerNum) return true;
  if (sessNum && senderNum && senderNum === sessNum) return true;
  return false;
}

function canUserUseBot(senderNum, sessionPhone = "", isFromMe = false, state = store.getState()) {
  if (isAuthorizedOwner(senderNum, sessionPhone, isFromMe)) return true;
  const blocked = new Set(state?.blockedUsers || []);
  if (senderNum && blocked.has(senderNum)) return false;
  if (getBotMode() === "PRIVATE") {
    const allowed = new Set(state?.allowedUsers || []);
    return Boolean(senderNum && allowed.has(senderNum));
  }
  return true;
}

function containsAnyLink(text = "") {
  if (!text || typeof text !== "string") return false;
  return /(https?:\/\/|www\.|chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\/|discord\.gg\/|youtube\.com\/|youtu\.be\/|instagram\.com\/|tiktok\.com\/|facebook\.com\/)/i.test(
    text
  );
}

function markMessageOnce(msgId) {
  if (!msgId) return true;
  const now = Date.now();
  for (const [k, ts] of processedMsgIds.entries()) {
    if (now - ts > 60000) processedMsgIds.delete(k);
  }
  if (processedMsgIds.has(msgId)) return false;
  processedMsgIds.set(msgId, now);
  return true;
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

function getDpUrl() {
  return config.officialDpUrl || process.env.OFFICIAL_DP_URL || DEFAULT_DP_URL;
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
    "⚡",
    "",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "إِيَّاكَ نَعْبُدُ وَ إِيَّاكَ نَسْتَعِيْنُ ☝️",
    "",
    "─────────────── (( ✦ SYSTEM INFO ✦ )) ───────────────",
    `│ 🤖 *BOT NAME* : ${botTitle}`,
    `│ 👤 *OWNER*    : ${ownerTitle}`,
    `│ ⏱️ *UPTIME*   : ${uptimeStr}`,
    `│ 📜 *CMDS*     : ${cmdCount}`,
    `│ 🌐 *MODE*     : ${modeVal}`,
    `│ ⚙️ *PREFIX*   : ${prefixVal}`,
    "",
    ...formatMenuSection(
      "1. GENERAL & TEXT TOOLS",
      pick([
        "menu",
        "m",
        "owner",
        "me",
        "alive",
        "runtime",
        "jid",
        "ping",
        "time",
        "info",
        "quote",
        "say",
        "calc",
        "reverse",
        "flip",
        "upper",
        "lower",
        "length",
        "countdown",
        "delete",
        "dp",
        "toimg",
        "getpp",
        "tts",
        "react",
        "qr",
        "password",
        "define",
        "short",
      ]),
      prefixVal
    ),
    ...formatMenuSection(
      "2. GROUP MANAGEMENT",
      pick([
        "admins",
        "tagadmin",
        "hidetag",
        "ht",
        "warn",
        "warns",
        "resetwarn",
        "purgewarns",
        "promote",
        "demote",
        "gname",
        "gdesc",
        "invite",
        "lock",
        "unlock",
        "welcome",
        "goodbye",
        "rules",
        "report",
        "afk",
        "kick",
        "k",
        "kickall",
        "tagall",
        "tg",
        "antidelete",
        "ad",
        "antilink",
        "al",
        "on",
        "off",
      ]),
      prefixVal
    ),
    ...formatMenuSection(
      "3. FUN & ENGAGEMENT",
      pick([
        "dice",
        "coin",
        "roll",
        "rps",
        "8ball",
        "poll",
        "pick",
        "ship",
        "rate",
        "fact",
        "joke",
        "motivate",
        "compliment",
        "roast",
        "love",
        "iq",
        "vibe",
        "shayari",
      ]),
      prefixVal
    ),
    ...formatMenuSection("4. MEDIA & STICKERS", pick(["sticker", "s", "vsticker", "vs", "v", "mp3", "vv"]), prefixVal),
    ...formatMenuSection(
      "5. DOWNLOADERS & ONLINE",
      pick(["play", "p", "song", "movie", "tiktok", "yt", "ig", "weather", "wiki", "translate", "short"]),
      prefixVal
    ),
    ...formatMenuSection("6. SYSTEM & PAIR", pick(["mode", "md", "hack", "dh", "status", "fix", "pair", "getfile", "delfile"]), prefixVal),
    `📢 *CHANNEL* : ${channelUrl}`,
    "──────────────────────────────────────────────────",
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

function extractQuotedText(quotedMsgObj) {
  if (!quotedMsgObj || typeof quotedMsgObj !== "object") return "";
  const m = unwrapMsg(quotedMsgObj);
  return String(
    m.conversation ||
      m.extendedTextMessage?.text ||
      m.imageMessage?.caption ||
      m.videoMessage?.caption ||
      ""
  ).trim();
}

function extractTextAndMedia(msg) {
  const rawM = msg?.message;
  if (!rawM) return { text: "", hasMedia: false, mediaType: null, quotedMsg: null, mentionedJids: [] };
  const m = unwrapMsg(rawM);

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
  const quotedRaw = contextInfo?.quotedMessage ? unwrapMsg(contextInfo.quotedMessage) : null;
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
        rawQuotedMessage: contextInfo.quotedMessage,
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

function resolveTargetJid(quotedMsg, mentionedJids = [], rawArgs = "") {
  if (Array.isArray(mentionedJids) && mentionedJids.length > 0) {
    return mentionedJids[0];
  }
  if (quotedMsg?.key?.participant) {
    return quotedMsg.key.participant;
  }
  const num = normalizePhone(rawArgs);
  if (num.length >= 8 && num.length <= 15) {
    return `${num}@s.whatsapp.net`;
  }
  return "";
}

async function fetchGroupMetaSafe(sock, chatId) {
  if (!chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") return null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const meta = await sock.groupMetadata(chatId);
      if (meta && Array.isArray(meta.participants)) return meta;
    } catch {}
    await sleep(300);
  }
  return null;
}

async function isUserGroupAdmin(sock, chatId, userJid, userNum = "") {
  if (!chatId || !chatId.endsWith("@g.us")) return false;
  const meta = await fetchGroupMetaSafe(sock, chatId);
  const participants = Array.isArray(meta?.participants) ? meta.participants : [];
  const targetNum = normalizeJidUser(userJid) || normalizePhone(userNum);
  if (!targetNum) return false;

  return participants.some((p) => {
    const isAdm = Boolean(p?.admin || p?.isAdmin || p?.isSuperAdmin);
    if (!isAdm) return false;
    const pNum = normalizeJidUser(p?.id || p?.jid || p?.lid);
    return pNum && pNum === targetNum;
  });
}

async function handleAntiLinkEnforcement(sock, chatId, msg, senderId, senderNum, text, isSessionSelf) {
  if (!chatId.endsWith("@g.us")) return false;
  if (!isGroupAntiLinkActive(chatId)) return false;
  if (!containsAnyLink(text)) return false;

  const ownerBypass = isAuthorizedOwner(senderNum, "", isSessionSelf);
  const adminBypass = await isUserGroupAdmin(sock, chatId, senderId, senderNum);
  if (ownerBypass || adminBypass) {
    return false;
  }

  if (typeof sock.sendMessage === "function" && msg?.key) {
    await sock.sendMessage(chatId, { delete: msg.key }).catch(() => {});
  }

  const strikeKey = `${chatId}:${senderNum || senderId}`;
  const prevStrikes = antiLinkStrikes.get(strikeKey) || 0;
  const nextStrikes = prevStrikes + 1;
  antiLinkStrikes.set(strikeKey, nextStrikes);

  const mentionTarget = senderId || (senderNum ? `${senderNum}@s.whatsapp.net` : "");
  const displayUser = senderNum ? `@${senderNum}` : "Member";

  if (nextStrikes === 1) {
    await sock.sendMessage(chatId, {
      text: [
        "⚠️ *WARNING (1/2) — LINKS NOT ALLOWED*",
        `• *User:* ${displayUser}`,
        "• *Action:* Link deleted. Sending another link will result in a kick.",
      ].join("\n"),
      mentions: mentionTarget ? [mentionTarget] : [],
    });
    return true;
  }

  antiLinkStrikes.set(strikeKey, 0);
  let kicked = false;
  if (mentionTarget && typeof sock.groupParticipantsUpdate === "function") {
    try {
      await sock.groupParticipantsUpdate(chatId, [mentionTarget], "remove");
      kicked = true;
    } catch {
      kicked = false;
    }
  }

  await sock.sendMessage(chatId, {
    text: kicked
      ? [
          "🚫 *FINAL WARNING (2/2) — USER KICKED*",
          `• *User:* ${displayUser}`,
          "• *Action:* Link deleted and user removed from the group.",
        ].join("\n")
      : [
          "🚫 *FINAL WARNING (2/2) — LINK VIOLATION*",
          `• *User:* ${displayUser}`,
          "• *Action:* Link deleted. Bot needs Group Admin permission to remove members.",
        ].join("\n"),
    mentions: mentionTarget ? [mentionTarget] : [],
  });
  return true;
}

async function handlePlayOrSongCommand(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      { text: "❌ गाने या सॉन्ग का नाम लिखें, जैसे:\n`.play lala legi` या `.song Yaad Piya Ji`" },
      { quoted: msg }
    );
    return;
  }

  try {
    const out = await getSongTrack(query);
    if (out?.text) {
      await sock.sendMessage(chatId, { text: out.text }, { quoted: msg });
    }
    if (out?.audioBuffer && Buffer.isBuffer(out.audioBuffer) && out.audioBuffer.byteLength > 8192) {
      await sock
        .sendMessage(
          chatId,
          { audio: out.audioBuffer, mimetype: out.audioMimetype || "audio/mpeg", ptt: false },
          { quoted: msg }
        )
        .catch(() => {});
    }
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `🎵 *SONG SEARCH: ${query}*\n• *Note:* ${err?.message || "ऑडियो फ़िलहाल उपलब्ध नहीं है।"}` },
      { quoted: msg }
    );
  }
}

async function convertQuotedVideoToMp3(sock, chatId, msg, quotedMsg) {
  const candidates = [quotedMsg?.message, msg?.message].filter(Boolean);
  let vidDownloaded = null;

  for (const mObj of candidates) {
    const unwrapped = unwrapMsg(mObj);
    if (unwrapped?.videoMessage) {
      const got = await downloadMediaFromMsg(unwrapped);
      if (got && got.buffer && got.buffer.length > 100) {
        vidDownloaded = got;
        break;
      }
    }
  }

  if (!vidDownloaded) {
    await sock.sendMessage(
      chatId,
      { text: "❌ किसी वीडियो का रिप्लाई करके `.mp3` लिखें।" },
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
      { text: `❌ वीडियो को ऑडियो में नहीं बदला जा सका (${err?.message || "mp3 failed"})।` },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

/**
 * साफ़ Opus वॉइस/ऑडियो (.vs) फ़ॉलबैक ताकि ऑडियो फ़ाइल खराब न हो
 */
async function sendCleanOpusAudioFromMedia(sock, chatId, msg, downloaded, maxSeconds = 12) {
  const workDir = fs.mkdtempSync(path.join(TEMP_ROOT, "vsticker-"));
  const ext = downloaded.kind === "video" ? "mp4" : "bin";
  const inFile = path.join(workDir, `input.${ext}`);
  const outOgg = path.join(workDir, "voice_sticker.ogg");

  try {
    fs.writeFileSync(inFile, downloaded.buffer);
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inFile,
        "-vn",
        "-t",
        String(maxSeconds),
        "-ac",
        "1",
        "-ar",
        "48000",
        "-c:a",
        "libopus",
        "-b:a",
        "64k",
        outOgg,
      ],
      { timeout: 25000 }
    );

    const oggBuf = fs.readFileSync(outOgg);
    if (!oggBuf || oggBuf.length < 100) {
      throw new Error("Empty opus audio");
    }

    await sock.sendMessage(
      chatId,
      { audio: oggBuf, mimetype: "audio/ogg; codecs=opus", ptt: true },
      { quoted: msg }
    );
    return true;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

/**
 * मूवी सर्च (.movie) — क्वेरी से मेल खाने वाले रिज़ल्ट ही दिखाता है; गलत क्लिप नहीं भेजता
 */
async function handleReliableMovieSearch(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      { text: "❌ मूवी का नाम लिखें, जैसे: `.movie Jawan` या `.movie Fast X`" },
      { quoted: msg }
    );
    return;
  }

  const lowerQuery = query.toLowerCase();
  const tokens = lowerQuery.split(/\s+/).filter((t) => t.length >= 2);

  try {
    const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&limit=10`;
    const resp = await fetch(searchUrl);
    if (resp.ok) {
      const data = await resp.json();
      const results = Array.isArray(data?.results) ? data.results : [];
      const matched = results.find((item) => {
        const title = String(item?.trackName || "").toLowerCase();
        if (!title) return false;
        if (title.includes(lowerQuery)) return true;
        return tokens.length > 0 && tokens.every((tok) => title.includes(tok));
      });

      if (matched) {
        const lines = [
          "🎬 *MOVIE DETAILS*",
          `• *Title:* ${matched.trackName}`,
          matched.primaryGenreName ? `• *Genre:* ${matched.primaryGenreName}` : null,
          matched.releaseDate ? `• *Release:* ${String(matched.releaseDate).slice(0, 10)}` : null,
          matched.longDescription
            ? `• *Plot:* ${String(matched.longDescription).slice(0, 220)}...`
            : null,
        ].filter(Boolean);

        if (matched.previewUrl) {
          await sock.sendMessage(
            chatId,
            { video: { url: matched.previewUrl }, caption: lines.join("\n") },
            { quoted: msg }
          );
        } else {
          await sock.sendMessage(chatId, { text: lines.join("\n") }, { quoted: msg });
        }
        return;
      }
    }
  } catch {}

  await sock.sendMessage(
    chatId,
    { text: `❌ *"${query}"* नाम की सही मूवी जानकारी या क्लिप उपलब्ध नहीं मिली।` },
    { quoted: msg }
  );
}

async function handleHideTag(sock, chatId, msg, rawArgs = "", quotedMsg = null) {
  if (!chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") {
    await sock.sendMessage(chatId, { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" }, { quoted: msg });
    return;
  }
  const meta = await fetchGroupMetaSafe(sock, chatId);
  const participants = Array.isArray(meta?.participants) ? meta.participants : [];
  const jids = participants.map((p) => p?.id || p?.jid || p?.lid).filter(Boolean);

  if (jids.length === 0) {
    await sock.sendMessage(chatId, { text: "⚠️ ग्रुप मेंबर नहीं मिल सके।" }, { quoted: msg });
    return;
  }

  const noticeText =
    String(rawArgs || "").trim() ||
    extractQuotedText(quotedMsg?.message) ||
    `📣 *GROUP ANNOUNCEMENT (${String(meta?.subject || "GROUP")})*`;

  await sock.sendMessage(chatId, { text: noticeText, mentions: jids }, { quoted: msg });
}

function safeEvaluateMath(expr = "") {
  const cleaned = String(expr || "").replace(/[^0-9+\-*/().%\s]/g, "").trim();
  if (!cleaned) return null;
  const fn = new Function(`"use strict"; return (${cleaned});`);
  const val = fn();
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  return val;
}

function generateStrongPassword(len = 12) {
  const safeLen = Math.max(6, Math.min(32, Number(len) || 12));
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*";
  let out = "";
  for (let i = 0; i < safeLen; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

async function processMediaCommand(sock, chatId, msg, result) {
  const candidates = [result.quotedMsg?.message, msg?.message].filter(Boolean);
  let downloaded = null;
  if (result.mediaBuffer && Buffer.isBuffer(result.mediaBuffer) && result.mediaBuffer.length > 20) {
    downloaded = { buffer: result.mediaBuffer, kind: result.mediaType || "image" };
  } else {
    for (const mObj of candidates) {
      const got = await downloadMediaFromMsg(unwrapMsg(mObj));
      if (got && got.buffer && got.buffer.length > 20) {
        downloaded = got;
        break;
      }
    }
  }

  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "❌ किसी फ़ोटो, वीडियो या ऑडियो का रिप्लाई करके `.s` या `.vs` भेजें।" },
      { quoted: msg }
    );
    return;
  }

  const effectiveKind = result.mediaType || downloaded.kind || "image";
  const wantSound =
    result.tool === "vs" ||
    result.tool === "v" ||
    result.tool === "vsticker" ||
    effectiveKind === "video" ||
    effectiveKind === "audio" ||
    downloaded.kind === "video" ||
    downloaded.kind === "audio";

  try {
    if (wantSound) {
      try {
        if (typeof voiceStickerPack === "function") {
          await voiceStickerPack(sock, chatId, msg, result.quotedMsg);
          return;
        }
      } catch {
        // फ़ॉलबैक: साफ़ Opus ऑडियो भेजें ताकि करप्ट ऑडियो एरर न आए
      }
      await sendCleanOpusAudioFromMedia(sock, chatId, msg, downloaded);
      return;
    }

    const stickerBuf = await buildStickerBuffer(downloaded.buffer, effectiveKind);
    await sock.sendMessage(chatId, { sticker: stickerBuf, mimetype: "image/webp" }, { quoted: msg });
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ स्टिकर/ऑडियो बनाने में दिक्कत आई (${err?.message || "sticker failed"})।` },
      { quoted: msg }
    );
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

  if (!canUserUseBot(senderNum, sessionNumber, owner, state)) {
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
    if (liveRes && liveRes.handled) {
      return {
        ...liveRes,
        reactionEmoji: liveRes.reactionEmoji || COMMAND_REACTIONS[parsed.command] || "⚡",
      };
    }
  }

  const cmdRes = await execute100Command({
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

  if (cmdRes && cmdRes.handled) {
    return {
      ...cmdRes,
      reactionEmoji: cmdRes.reactionEmoji || COMMAND_REACTIONS[parsed.command] || "⚡",
    };
  }
  return cmdRes;
}

async function attachSocketEvents(sock, cleanNumber) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        if (!markMessageOnce(msg.key.id)) continue;

        const chatId = msg.key.remoteJid;
        if (
          !chatId ||
          chatId === "status@broadcast" ||
          msg.message.reactionMessage ||
          msg.message.protocolMessage
        )
          continue;

        const state = store.getState();
        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup
          ? msg.key.participant || (msg.key.fromMe ? sock?.user?.id : "")
          : msg.key.fromMe
          ? sock?.user?.id || chatId
          : chatId;
        const senderNum = normalizeJidUser(senderId);
        const sessionNum = normalizeJidUser(sock?.user?.id || cleanNumber);
        const isSessionSelf = Boolean(
          msg?.key?.fromMe || (senderNum && sessionNum && senderNum === sessionNum)
        );
        const owner = Boolean(isAuthorizedOwner(senderNum, cleanNumber, isSessionSelf));

        if (!canUserUseBot(senderNum, cleanNumber, owner, state)) {
          continue;
        }

        const { text, hasMedia, mediaType, quotedMsg, mentionedJids } = extractTextAndMedia(msg);
        if (!text.trim() && !hasMedia) continue;
        const trimmedText = text.trim();
        const parsedDirect = parseCommand(trimmedText, state.prefix || ".");

        if (!parsedDirect || !PRIORITY_HANDLED_COMMANDS.has(parsedDirect.command)) {
          const handledByNewFeatures = await runNewFeaturesIfMatched(
            sock,
            chatId,
            msg,
            trimmedText,
            state.prefix || "."
          );
          if (handledByNewFeatures) continue;

          const handledByExtraTools = await runExtraToolsIfMatched(
            sock,
            chatId,
            msg,
            trimmedText,
            state.prefix || "."
          );
          if (handledByExtraTools) continue;
        }

        if (
          parsedDirect &&
          (parsedDirect.command === "antilink" ||
            parsedDirect.command === "antilink_on" ||
            parsedDirect.command === "antilink_off")
        ) {
          await sendReactionEmoji(
            sock,
            chatId,
            msg.key,
            COMMAND_REACTIONS[parsedDirect.command] || "🔗"
          );
          if (!isGroup) {
            await sock.sendMessage(
              chatId,
              { text: "❌ Anti-link command only works in groups." },
              { quoted: msg }
            );
            continue;
          }

          const sub =
            parsedDirect.command === "antilink_on"
              ? "on"
              : parsedDirect.command === "antilink_off"
              ? "off"
              : String(parsedDirect.args[0] || "").toLowerCase();

          if (sub === "on" || sub === "enable") {
            antiLinkAutoEnabled = true;
            antiLinkDisabledGroups.delete(chatId);
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "🔗 *ANTI-LINK ENABLED*",
                  "• *1st Link:* Deleted + Warning (1/2)",
                  "• *2nd Link:* Deleted + Removed from group",
                  "• *Bypass:* Owner & Group Admins allowed",
                ].join("\n"),
              },
              { quoted: msg }
            );
          } else if (sub === "off" || sub === "disable") {
            antiLinkDisabledGroups.add(chatId);
            await sock.sendMessage(
              chatId,
              {
                text: "🔓 *ANTI-LINK DISABLED* for this group.\nUse `.on` or `.antilink on` to enable.",
              },
              { quoted: msg }
            );
          } else {
            const active = isGroupAntiLinkActive(chatId);
            await sock.sendMessage(
              chatId,
              {
                text: `🔗 *ANTI-LINK STATUS:* *${active ? "ON" : "OFF"}*\nUse \`.on\` or \`.off\` to toggle.`,
              },
              { quoted: msg }
            );
          }
          continue;
        }

        if (isGroup && !parsedDirect) {
          const handledLink = await handleAntiLinkEnforcement(
            sock,
            chatId,
            msg,
            senderId,
            senderNum,
            trimmedText,
            isSessionSelf
          );
          if (handledLink) continue;
        }

        if (parsedDirect) {
          if (OWNER_ONLY_COMMANDS.has(parsedDirect.command) && !owner) continue;

          await sendReactionEmoji(
            sock,
            chatId,
            msg.key,
            COMMAND_REACTIONS[parsedDirect.command] || "⚡"
          );

          if (parsedDirect.command === "dp") {
            const targetJid =
              resolveTargetJid(quotedMsg, mentionedJids, parsedDirect.rawArgs) ||
              (isGroup ? senderId : chatId);

            if (!targetJid || typeof sock.profilePictureUrl !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "❌ किसी के मैसेज का रिप्लाई करके या नंबर/मेंशन के साथ `.dp` लिखें।" },
                { quoted: msg }
              );
              continue;
            }

            try {
              const ppUrl = await sock.profilePictureUrl(targetJid, "image");
              const targetNum = normalizeJidUser(targetJid);
              await sock.sendMessage(
                chatId,
                {
                  image: { url: ppUrl },
                  caption: `🖼️ *PROFILE PICTURE*\n• *User:* ${targetNum ? `@${targetNum}` : targetJid}`,
                  mentions: targetJid.endsWith("@s.whatsapp.net") ? [targetJid] : [],
                },
                { quoted: msg }
              );
            } catch {
              await sock.sendMessage(
                chatId,
                {
                  text: "❌ इस यूज़र या चैट की DP नहीं मिल सकी (शायद DP लगी नहीं है या प्राइवेट है)।",
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "toimg") {
            await stickerToImage(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "movie") {
            try {
              if (typeof searchMovieInfo === "function") {
                await searchMovieInfo(sock, chatId, msg, parsedDirect.rawArgs);
                continue;
              }
            } catch {}
            await handleReliableMovieSearch(sock, chatId, msg, parsedDirect.rawArgs);
            continue;
          }

          if (parsedDirect.command === "hack") {
            await simulatedHackScan(sock, chatId, msg, parsedDirect.rawArgs, quotedMsg, mentionedJids);
            continue;
          }

          if (parsedDirect.command === "password") {
            const pw = generateStrongPassword(parsedDirect.args[0]);
            await sock.sendMessage(chatId, { text: `🔑 *PASSWORD:* \`${pw}\`` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "flip") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "❌ टेक्स्ट लिखें, जैसे: `.flip Shahzad`" },
                { quoted: msg }
              );
              continue;
            }
            const flipped = Array.from(src).reverse().join("");
            await sock.sendMessage(chatId, { text: `🙃 *FLIPPED*\n\n${flipped}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "define") {
            const word = String(parsedDirect.rawArgs || "").trim();
            if (!word) {
              await sock.sendMessage(
                chatId,
                { text: "❌ शब्द लिखें, जैसे: `.define courage`" },
                { quoted: msg }
              );
              continue;
            }
            try {
              const resp = await fetch(
                `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`
              );
              if (resp.ok) {
                const arr = await resp.json();
                const defText = arr?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
                if (defText) {
                  await sock.sendMessage(
                    chatId,
                    { text: `📖 *DEFINE — ${word}*\n\n${defText}` },
                    { quoted: msg }
                  );
                  continue;
                }
              }
            } catch {}
            await sock.sendMessage(
              chatId,
              { text: `📖 *DEFINE — ${word}*\n• *Note:* फ़िलहाल परिभाषा नहीं मिल सकी।` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "short") {
            const longUrl = String(parsedDirect.rawArgs || "").trim();
            if (!/^https?:\/\//i.test(longUrl)) {
              await sock.sendMessage(
                chatId,
                { text: "❌ पूरा लिंक लिखें, जैसे: `.short https://example.com`" },
                { quoted: msg }
              );
              continue;
            }
            try {
              const resp = await fetch(
                `https://tinyurl.com/api-create.php?url=${encodeURIComponent(longUrl)}`
              );
              if (resp.ok) {
                const shortLink = (await resp.text()).trim();
                if (shortLink) {
                  await sock.sendMessage(
                    chatId,
                    { text: `🔗 *SHORT URL*\n${shortLink}` },
                    { quoted: msg }
                  );
                  continue;
                }
              }
            } catch {}
            await sock.sendMessage(chatId, { text: "❌ लिंक शॉर्ट नहीं हो सका।" }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "alive") {
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "💚 *BOT IS ONLINE*",
                  `• *Bot:* ${state?.botName || "Shahzad Zakhmi 007"}`,
                  `• *Uptime:* ${formatUptimeReadable(Date.now() - startTime)}`,
                  `• *Mode:* ${getBotMode()}`,
                ].join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "runtime") {
            await sock.sendMessage(
              chatId,
              { text: `⏱️ *UPTIME:* *${formatUptimeReadable(Date.now() - startTime)}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "jid") {
            const targetJid = quotedMsg?.key?.participant || chatId;
            await sock.sendMessage(
              chatId,
              { text: `🆔 *JID INFO*\n• *Chat JID:* \`${chatId}\`\n• *Target JID:* \`${targetJid}\`` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "tagadmin") {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const meta = await fetchGroupMetaSafe(sock, chatId);
            const admins = (meta?.participants || []).filter(
              (p) => p?.admin || p?.isAdmin || p?.isSuperAdmin
            );
            const jids = admins.map((p) => p?.id || p?.jid || p?.lid).filter(Boolean);
            const note = String(parsedDirect.rawArgs || "").trim() || "Attention Admins";
            await sock.sendMessage(
              chatId,
              {
                text:
                  jids.length > 0
                    ? `👮 *GROUP ADMINS*\n• *Note:* ${note}\n\n${jids
                        .map((j) => `• @${normalizeJidUser(j)}`)
                        .join("\n")}`
                    : "⚠️ कोई एडमिन नहीं मिला।",
                mentions: jids,
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "delete") {
            if (!quotedMsg?.key) {
              await sock.sendMessage(
                chatId,
                { text: "❌ किसी मैसेज का रिप्लाई करके `.del` या `.delete` लिखें।" },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(chatId, { delete: quotedMsg.key }).catch(() => {});
            await sock.sendMessage(chatId, { delete: msg.key }).catch(() => {});
            continue;
          }

          if (parsedDirect.command === "mode") {
            const arg = String(parsedDirect.args[0] || "").toLowerCase();
            if (arg === "private" || arg === "priv") {
              const next = setBotMode("PRIVATE");
              await sock.sendMessage(
                chatId,
                { text: `🔒 *MODE:* *${next}*\nOnly owner or allowed users can run commands.` },
                { quoted: msg }
              );
            } else if (arg === "public" || arg === "pub") {
              const next = setBotMode("PUBLIC");
              await sock.sendMessage(
                chatId,
                { text: `🌐 *MODE:* *${next}*\nCommands are available.` },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                {
                  text: `⚙️ *CURRENT MODE:* *${getBotMode()}*\nUse \`.mode private\` or \`.mode public\`.`,
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "ping") {
            const latencyMs = Math.max(
              1,
              Date.now() -
                Number(msg.messageTimestamp ? Number(msg.messageTimestamp) * 1000 : Date.now())
            );
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "🏓 *PONG*",
                  `• *Latency:* ${latencyMs} ms`,
                  `• *Uptime:* ${formatUptimeReadable(Date.now() - startTime)}`,
                  `• *Mode:* ${getBotMode()}`,
                ].join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "time") {
            const nowStr = new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi" });
            await sock.sendMessage(chatId, { text: `🕰️ *TIME (PKT):* *${nowStr}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "countdown") {
            const secs = Math.max(1, Math.min(60, Number(parsedDirect.args[0]) || 5));
            await sock.sendMessage(chatId, { text: `⏳ *COUNTDOWN:* *${secs}s*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "welcome") {
            const customMsg =
              String(parsedDirect.rawArgs || "").trim() ||
              "स्वागत है! ग्रुप के नियमों का ध्यान रखें।";
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "👋 *WELCOME*",
                  targetJid ? `• *Member:* @${normalizeJidUser(targetJid)}` : "",
                  `• *Message:* ${customMsg}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
                mentions: targetJid ? [targetJid] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "goodbye") {
            const customMsg =
              String(parsedDirect.rawArgs || "").trim() || "अलविदा! फिर मुलाक़ात होगी।";
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "👋 *GOODBYE*",
                  targetJid ? `• *Member:* @${normalizeJidUser(targetJid)}` : "",
                  `• *Message:* ${customMsg}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
                mentions: targetJid ? [targetJid] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "rules") {
            const meta = isGroup ? await fetchGroupMetaSafe(sock, chatId) : null;
            const gTitle = meta?.subject || "GROUP";
            await sock.sendMessage(
              chatId,
              {
                text: [
                  `📌 *${String(gTitle).toUpperCase()} — RULES*`,
                  "",
                  "1. हर सदस्य का सम्मान करें।",
                  "2. बेवजह स्पैम या बार-बार मैसेज न भेजें।",
                  "3. अनुमति के बिना ग्रुप लिंक शेयर न करें।",
                  "4. एडमिन और मॉडरेटर के साथ सहयोग करें।",
                ].join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "report") {
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            const reason =
              String(parsedDirect.rawArgs || "").replace(/@\S+/g, "").trim() ||
              "Needs admin review";
            const meta = isGroup ? await fetchGroupMetaSafe(sock, chatId) : null;
            const adminJids = (meta?.participants || [])
              .filter((p) => p?.admin || p?.isAdmin || p?.isSuperAdmin)
              .map((p) => p?.id || p?.jid || p?.lid)
              .filter(Boolean);
            const mentions = Array.from(new Set([...(targetJid ? [targetJid] : []), ...adminJids]));
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "🚨 *ADMIN REPORT*",
                  `• *Reported By:* @${senderNum}`,
                  targetJid ? `• *Target:* @${normalizeJidUser(targetJid)}` : "",
                  `• *Reason:* ${reason}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
                mentions,
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "afk") {
            const reason = String(parsedDirect.rawArgs || "").trim() || "Busy / Away";
            afkUsers.set(senderNum, { reason, since: Date.now() });
            await sock.sendMessage(
              chatId,
              {
                text: `💤 *AFK SET*\n• *User:* @${senderNum}\n• *Reason:* ${reason}`,
                mentions: senderId ? [senderId] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "compliment") {
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            const line = COMPLIMENTS_LIST[Math.floor(Math.random() * COMPLIMENTS_LIST.length)];
            await sock.sendMessage(
              chatId,
              {
                text: `🌸 *COMPLIMENT* ${targetJid ? `(@${normalizeJidUser(targetJid)})` : ""}\n\n${line}`,
                mentions: targetJid ? [targetJid] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "roast") {
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            const line = ROASTS_LIST[Math.floor(Math.random() * ROASTS_LIST.length)];
            await sock.sendMessage(
              chatId,
              {
                text: `🔥 *ROAST* ${targetJid ? `(@${normalizeJidUser(targetJid)})` : ""}\n\n${line}`,
                mentions: targetJid ? [targetJid] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "love") {
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            const label = targetJid
              ? `@${normalizeJidUser(targetJid)}`
              : String(parsedDirect.rawArgs || "").trim() || "This Vibe";
            const score = Math.floor(Math.random() * 51) + 50;
            await sock.sendMessage(
              chatId,
              {
                text: `❤️ *LOVE METER*\n• *Target:* ${label}\n• *Score:* *${score}%*`,
                mentions: targetJid ? [targetJid] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "iq") {
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, "");
            const label = targetJid
              ? `@${normalizeJidUser(targetJid)}`
              : String(parsedDirect.rawArgs || "").trim() || `@${senderNum}`;
            const iqVal = Math.floor(Math.random() * 61) + 85;
            await sock.sendMessage(
              chatId,
              {
                text: `🧠 *IQ TEST*\n• *User:* ${label}\n• *Score:* *${iqVal}*`,
                mentions: targetJid ? [targetJid] : senderId ? [senderId] : [],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "vibe") {
            const vibes = [
              "Chill & Relaxed",
              "High Energy",
              "Fun & Masti",
              "Focused & Smart",
              "Friendly & Warm",
            ];
            const pickVibe = vibes[Math.floor(Math.random() * vibes.length)];
            await sock.sendMessage(chatId, { text: `✨ *VIBE:* *${pickVibe}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "shayari") {
            const verse = SHAYARI_LIST[Math.floor(Math.random() * SHAYARI_LIST.length)];
            await sock.sendMessage(chatId, { text: `🖋️ *SHAYARI*\n\n${verse}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "admins") {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const meta = await fetchGroupMetaSafe(sock, chatId);
            const admins = (meta?.participants || []).filter(
              (p) => p?.admin || p?.isAdmin || p?.isSuperAdmin
            );
            const jids = admins.map((p) => p?.id || p?.jid || p?.lid).filter(Boolean);
            const listLines = jids.map(
              (jid, idx) => `${idx + 1}. @${String(jid).split("@")[0].split(":")[0]}`
            );
            await sock.sendMessage(
              chatId,
              {
                text:
                  listLines.length > 0
                    ? `👮 *GROUP ADMINS (${listLines.length})*\n\n${listLines.join("\n")}`
                    : "⚠️ कोई एडमिन नहीं मिला।",
                mentions: jids,
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "hidetag") {
            await handleHideTag(sock, chatId, msg, parsedDirect.rawArgs, quotedMsg);
            continue;
          }

          if (
            parsedDirect.command === "warn" ||
            parsedDirect.command === "warns" ||
            parsedDirect.command === "resetwarn" ||
            parsedDirect.command === "purgewarns"
          ) {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            if (parsedDirect.command === "purgewarns") {
              for (const k of Array.from(groupWarnings.keys())) {
                if (k.startsWith(`${chatId}:`)) groupWarnings.delete(k);
              }
              await sock.sendMessage(chatId, { text: "🧹 *ALL GROUP WARNINGS CLEARED.*" }, { quoted: msg });
              continue;
            }
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, parsedDirect.rawArgs);
            const targetNum = normalizeJidUser(targetJid || senderId);
            const mapKey = `${chatId}:${targetNum}`;
            const currentCount = groupWarnings.get(mapKey) || 0;

            if (parsedDirect.command === "warns") {
              await sock.sendMessage(
                chatId,
                {
                  text: `📋 *WARNINGS*\n• *User:* @${targetNum}\n• *Count:* *${currentCount}*`,
                  mentions: targetJid ? [targetJid] : [],
                },
                { quoted: msg }
              );
            } else if (parsedDirect.command === "resetwarn") {
              groupWarnings.set(mapKey, 0);
              await sock.sendMessage(
                chatId,
                {
                  text: `✅ *WARNINGS RESET*\n• *User:* @${targetNum}\n• *Count:* *0*`,
                  mentions: targetJid ? [targetJid] : [],
                },
                { quoted: msg }
              );
            } else {
              const nextCount = currentCount + 1;
              groupWarnings.set(mapKey, nextCount);
              const reason =
                String(parsedDirect.rawArgs || "").replace(/@\S+/g, "").trim() ||
                "Group rule violation";
              await sock.sendMessage(
                chatId,
                {
                  text: [
                    "⚠️ *WARNING*",
                    `• *User:* @${targetNum}`,
                    `• *Count:* *${nextCount}*`,
                    `• *Reason:* ${reason}`,
                  ].join("\n"),
                  mentions: targetJid ? [targetJid] : [],
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "promote" || parsedDirect.command === "demote") {
            if (!isGroup || typeof sock.groupParticipantsUpdate !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, parsedDirect.rawArgs);
            if (!targetJid) {
              await sock.sendMessage(
                chatId,
                {
                  text: `❌ किसी मेंबर को मेंशन करें या उसके मैसेज का रिप्लाई करके \`.${parsedDirect.command}\` लिखें।`,
                },
                { quoted: msg }
              );
              continue;
            }
            const action = parsedDirect.command === "promote" ? "promote" : "demote";
            await sock.groupParticipantsUpdate(chatId, [targetJid], action);
            await sock.sendMessage(
              chatId,
              {
                text:
                  action === "promote"
                    ? `⬆️ *PROMOTED TO ADMIN:* @${normalizeJidUser(targetJid)}`
                    : `⬇️ *DEMOTED FROM ADMIN:* @${normalizeJidUser(targetJid)}`,
                mentions: [targetJid],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "gname") {
            if (!isGroup || typeof sock.groupUpdateSubject !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const newSubject = String(parsedDirect.rawArgs || "").trim();
            if (!newSubject) {
              await sock.sendMessage(
                chatId,
                { text: "❌ नया नाम लिखें, जैसे: `.gname Shahzad VIP Group`" },
                { quoted: msg }
              );
              continue;
            }
            await sock.groupUpdateSubject(chatId, newSubject);
            await sock.sendMessage(
              chatId,
              { text: `✏️ *GROUP NAME UPDATED:* *${newSubject}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "gdesc") {
            if (!isGroup || typeof sock.groupUpdateDescription !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const newDesc = String(parsedDirect.rawArgs || "").trim();
            if (!newDesc) {
              await sock.sendMessage(
                chatId,
                { text: "❌ नई डिस्क्रिप्शन लिखें, जैसे: `.gdesc Welcome to our group`" },
                { quoted: msg }
              );
              continue;
            }
            await sock.groupUpdateDescription(chatId, newDesc);
            await sock.sendMessage(
              chatId,
              { text: "📝 *GROUP DESCRIPTION UPDATED*" },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "invite") {
            if (!isGroup || typeof sock.groupInviteCode !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const code = await sock.groupInviteCode(chatId);
            await sock.sendMessage(
              chatId,
              { text: `🔗 *GROUP INVITE LINK*\nhttps://chat.whatsapp.com/${code}` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "lock" || parsedDirect.command === "unlock") {
            if (!isGroup || typeof sock.groupSettingUpdate !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const setting = parsedDirect.command === "lock" ? "announcement" : "not_announcement";
            await sock.groupSettingUpdate(chatId, setting);
            await sock.sendMessage(
              chatId,
              {
                text:
                  parsedDirect.command === "lock"
                    ? "🔒 *GROUP LOCKED:* Only admins can send messages."
                    : "🔓 *GROUP UNLOCKED:* All members can send messages.",
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "roll") {
            const maxVal = Math.max(2, Math.min(1000000, Number(parsedDirect.args[0]) || 100));
            const num = Math.floor(Math.random() * maxVal) + 1;
            await sock.sendMessage(chatId, { text: `🎯 *ROLL (1-${maxVal}):* *${num}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "rps") {
            const choice = String(parsedDirect.args[0] || "").toLowerCase();
            const valid = ["rock", "paper", "scissors"];
            if (!valid.includes(choice)) {
              await sock.sendMessage(
                chatId,
                { text: "❌ लिखें: `.rps rock` या `.rps paper` या `.rps scissors`" },
                { quoted: msg }
              );
              continue;
            }
            const botPick = valid[Math.floor(Math.random() * valid.length)];
            let outcome = "Draw";
            if (
              (choice === "rock" && botPick === "scissors") ||
              (choice === "paper" && botPick === "rock") ||
              (choice === "scissors" && botPick === "paper")
            ) {
              outcome = "You Win";
            } else if (choice !== botPick) {
              outcome = "Bot Wins";
            }
            await sock.sendMessage(
              chatId,
              {
                text: `✊ *ROCK PAPER SCISSORS*\n• *You:* ${choice}\n• *Bot:* ${botPick}\n• *Result:* *${outcome}*`,
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "8ball") {
            const q = String(parsedDirect.rawArgs || "").trim();
            if (!q) {
              await sock.sendMessage(
                chatId,
                { text: "❌ सवाल लिखें, जैसे: `.8ball क्या कल बारिश होगी?`" },
                { quoted: msg }
              );
              continue;
            }
            const ans = EIGHT_BALL_ANSWERS[Math.floor(Math.random() * EIGHT_BALL_ANSWERS.length)];
            await sock.sendMessage(
              chatId,
              { text: `🎱 *8-BALL*\n• *Question:* ${q}\n• *Answer:* *${ans}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "joke") {
            const j = JOKES_LIST[Math.floor(Math.random() * JOKES_LIST.length)];
            await sock.sendMessage(chatId, { text: `😄 *JOKE*\n\n${j}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "motivate") {
            const mQuote = MOTIVATION_LIST[Math.floor(Math.random() * MOTIVATION_LIST.length)];
            await sock.sendMessage(chatId, { text: `🔥 *MOTIVATION*\n\n${mQuote}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "reverse") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "❌ टेक्स्ट लिखें, जैसे: `.reverse Shahzad`" },
                { quoted: msg }
              );
              continue;
            }
            const rev = Array.from(src).reverse().join("");
            await sock.sendMessage(chatId, { text: `🔁 *REVERSED*\n\n${rev}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "upper") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "❌ टेक्स्ट लिखें, जैसे: `.upper hello world`" },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(
              chatId,
              { text: `🔠 *UPPERCASE*\n\n${src.toUpperCase()}` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "lower") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "❌ टेक्स्ट लिखें, जैसे: `.lower HELLO WORLD`" },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(
              chatId,
              { text: `🔡 *LOWERCASE*\n\n${src.toLowerCase()}` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "length") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "❌ टेक्स्ट लिखें, जैसे: `.len Shahzad MD`" },
                { quoted: msg }
              );
              continue;
            }
            const chars = Array.from(src).length;
            const words = src.trim().split(/\s+/).length;
            await sock.sendMessage(
              chatId,
              { text: `📏 *TEXT LENGTH*\n• *Characters:* *${chars}*\n• *Words:* *${words}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "poll") {
            const parts = String(parsedDirect.rawArgs || "")
              .split("|")
              .map((x) => x.trim())
              .filter(Boolean);
            if (parts.length < 3) {
              await sock.sendMessage(
                chatId,
                { text: "❌ सही फ़ॉर्मेट:\n`.poll सवाल यहाँ लिखें | विकल्प 1 | विकल्प 2`" },
                { quoted: msg }
              );
              continue;
            }
            const question = parts[0];
            const options = parts.slice(1, 10);
            if (typeof sock.sendMessage === "function") {
              await sock
                .sendMessage(
                  chatId,
                  { poll: { name: question, values: options, selectableCount: 1 } },
                  { quoted: msg }
                )
                .catch(async () => {
                  const optLines = options.map((o, i) => `${i + 1}. ${o}`).join("\n");
                  await sock.sendMessage(
                    chatId,
                    { text: `📊 *POLL:* *${question}*\n\n${optLines}` },
                    { quoted: msg }
                  );
                });
            }
            continue;
          }

          if (parsedDirect.command === "pick") {
            const choices = String(parsedDirect.rawArgs || "")
              .split(/[|,،]/)
              .map((x) => x.trim())
              .filter(Boolean);
            if (choices.length < 2) {
              await sock.sendMessage(
                chatId,
                { text: "❌ कम से कम दो विकल्प लिखें, जैसे: `.pick चाय | कॉफ़ी | जूस`" },
                { quoted: msg }
              );
              continue;
            }
            const picked = choices[Math.floor(Math.random() * choices.length)];
            await sock.sendMessage(chatId, { text: `🎯 *PICKED:* *${picked}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "ship") {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "❌ यह कमांड सिर्फ़ ग्रुप में काम करती है।" },
                { quoted: msg }
              );
              continue;
            }
            const meta = await fetchGroupMetaSafe(sock, chatId);
            const jids = (meta?.participants || [])
              .map((p) => p?.id || p?.jid || p?.lid)
              .filter(Boolean);
            if (jids.length < 2) {
              await sock.sendMessage(
                chatId,
                { text: "⚠️ ग्रुप में कम से कम 2 सदस्य होने चाहिए।" },
                { quoted: msg }
              );
              continue;
            }
            const first = jids[Math.floor(Math.random() * jids.length)];
            let second = jids[Math.floor(Math.random() * jids.length)];
            if (second === first && jids.length > 1) {
              second = jids[(jids.indexOf(first) + 1) % jids.length];
            }
            const pct = Math.floor(Math.random() * 61) + 40;
            await sock.sendMessage(
              chatId,
              {
                text: `💘 *MATCH*\n• *Pair:* @${normalizeJidUser(first)} & @${normalizeJidUser(
                  second
                )}\n• *Compatibility:* *${pct}%*`,
                mentions: [first, second],
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "rate") {
            const topic = String(parsedDirect.rawArgs || "").trim() || "This";
            const score = Math.floor(Math.random() * 10) + 1;
            await sock.sendMessage(
              chatId,
              { text: `⭐ *RATING*\n• *Topic:* ${topic}\n• *Score:* *${score}/10*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "fact") {
            const fact = FUN_FACTS[Math.floor(Math.random() * FUN_FACTS.length)];
            await sock.sendMessage(chatId, { text: `💡 *FACT*\n\n${fact}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "quote") {
            const qText = extractQuotedText(quotedMsg?.message);
            if (!qText) {
              await sock.sendMessage(
                chatId,
                { text: "❌ किसी टेक्स्ट मैसेज का रिप्लाई करके `.q` या `.quote` लिखें।" },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                { text: `💬 *QUOTED TEXT*\n\n${qText}` },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "info") {
            let memberCount = "N/A";
            let chatTitle = isGroup ? "Group Chat" : "Private Chat";
            if (isGroup) {
              const meta = await fetchGroupMetaSafe(sock, chatId);
              if (meta?.subject) chatTitle = meta.subject;
              if (Array.isArray(meta?.participants)) memberCount = String(meta.participants.length);
            }
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "ℹ️ *CHAT & BOT INFO*",
                  "",
                  `• *Title:* ${chatTitle}`,
                  `• *Chat ID:* \`${chatId}\``,
                  isGroup ? `• *Members:* ${memberCount}` : "",
                  `• *Mode:* ${getBotMode()}`,
                  `• *Uptime:* ${formatUptimeReadable(Date.now() - startTime)}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "say") {
            const sayText = String(parsedDirect.rawArgs || "").trim();
            if (!sayText) {
              await sock.sendMessage(
                chatId,
                { text: "❌ कुछ लिखें, जैसे: `.say नमस्ते`" },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(chatId, { text: sayText }, { quoted: msg });
            }
            continue;
          }

          if (parsedDirect.command === "calc") {
            const ans = safeEvaluateMath(parsedDirect.rawArgs);
            if (ans === null) {
              await sock.sendMessage(
                chatId,
                { text: "❌ सही हिसाब लिखें, जैसे: `.calc (25 + 15) * 2`" },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                {
                  text: `🧮 *CALCULATOR*\n• *Expression:* ${parsedDirect.rawArgs}\n• *Result:* *${ans}*`,
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "dice") {
            const roll = Math.floor(Math.random() * 6) + 1;
            await sock.sendMessage(chatId, { text: `🎲 *DICE:* *${roll}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "coin") {
            const side = Math.random() < 0.5 ? "HEADS" : "TAILS";
            await sock.sendMessage(chatId, { text: `🪙 *COIN:* *${side}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "vv") {
            await revealViewOnce(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "mp3") {
            await convertQuotedVideoToMp3(sock, chatId, msg, quotedMsg);
            continue;
          }

          if (parsedDirect.command === "tagall") {
            await numberedTagAll(sock, chatId, msg, parsedDirect.rawArgs);
            continue;
          }

          if (parsedDirect.command === "pair") {
            const targetPhone = normalizePhone(parsedDirect.rawArgs || parsedDirect.args[0] || "");
            if (targetPhone.length < 8 || targetPhone.length > 15) {
              await sock.sendMessage(
                chatId,
                { text: "❌ Please enter a valid phone number, e.g. `.pair 923256326517`" },
                { quoted: msg }
              );
              continue;
            }

            try {
              const code = await requestRealWhatsAppPairingCode(targetPhone);
              if (code === "ALREADY_CONNECTED") {
                await sock.sendMessage(
                  chatId,
                  {
                    text: [
                      "✅ *ALREADY CONNECTED*",
                      `• *Number:* +${targetPhone}`,
                      "This WhatsApp number is already linked to the bot.",
                    ].join("\n"),
                  },
                  { quoted: msg }
                );
              } else {
                await sock.sendMessage(
                  chatId,
                  {
                    text: [
                      "🔐 *WHATSAPP PAIRING CODE*",
                      "",
                      `• *Number:* +${targetPhone}`,
                      `• *Code:* *${code}*`,
                      "",
                      "1. Open WhatsApp on the target phone",
                      "2. Go to *Linked Devices* > *Link a Device*",
                      "3. Tap *Link with phone number instead*",
                      `4. Enter code: *${code}*`,
                    ].join("\n"),
                  },
                  { quoted: msg }
                );
              }
            } catch (pairErr) {
              await sock.sendMessage(
                chatId,
                {
                  text: `❌ *Pairing Failed:* ${pairErr?.message || "Unable to generate pairing code."}`,
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "menu") {
            const menuText = buildStyledBotMenu(state);
            const ctx = buildForwardedChannelContext();
            const dpUrl = getDpUrl();
            if (dpUrl) {
              await sock
                .sendMessage(
                  chatId,
                  { image: { url: dpUrl }, caption: menuText, contextInfo: ctx },
                  { quoted: msg }
                )
                .catch(async () => {
                  await sock.sendMessage(chatId, { text: menuText, contextInfo: ctx }, { quoted: msg });
                });
            } else {
              await sock.sendMessage(chatId, { text: menuText, contextInfo: ctx }, { quoted: msg });
            }
            await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
            continue;
          }

          if (parsedDirect.command === "sticker" || parsedDirect.command === "vsticker") {
            await processMediaCommand(sock, chatId, msg, {
              tool: parsedDirect.command === "vsticker" ? "vs" : "s",
              quotedMsg,
              mediaType,
            });
            continue;
          }

          if (parsedDirect.command === "play" || parsedDirect.command === "song") {
            await handlePlayOrSongCommand(sock, chatId, msg, parsedDirect.rawArgs);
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
          isOwner: owner,
          isAdmin: owner,
          quotedMsg,
          hasMedia,
          mediaType,
          sessionNumber: cleanNumber,
          receivedAt: Date.now(),
        });

        if (!result || !result.handled || result.type === "silent") continue;

        await sendReactionEmoji(sock, chatId, msg.key, result.reactionEmoji || "⚡");

        if (result.type === "menu") {
          const menuText = buildStyledBotMenu(state);
          const ctx = buildForwardedChannelContext();
          const dpUrl = getDpUrl();
          if (dpUrl) {
            await sock
              .sendMessage(
                chatId,
                { image: { url: dpUrl }, caption: menuText, contextInfo: ctx },
                { quoted: msg }
              )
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

        if (
          result.type === "search_query" &&
          ["play", "song", "music", "ytsearch"].includes(result.provider)
        ) {
          await handlePlayOrSongCommand(sock, chatId, msg, result.query);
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

    sock.ev.on("connection.update", (update) => {
      const { connection, lastDisconnect } = update || {};
      if (connection === "open") {
        lastConnectionError = null;
        antiLinkAutoEnabled = true;
        setSessionStatus(cleanNumber, "open", { lastError: null });
        console.log(`[ShahzadXMD] WhatsApp linked & open: +${cleanNumber} (Anti-link auto-enabled)`);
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
    let count = 0;
    for (const entry of entries) {
      if (count >= MAX_CONCURRENT_SESSIONS) break;
      if (!entry.isDirectory()) continue;
      const phone = normalizePhone(entry.name);
      if (phone.length >= 8) {
        count += 1;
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
      max-width: 500px;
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
    .sub { margin: 4px 0 0; color: #86efac; font-size: 12px; line-height: 1.5; }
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
      line-height: 1.55;
    }
    .code-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin: 10px 0;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px dashed rgba(0, 255, 102, 0.55);
      background: rgba(0, 255, 102, 0.06);
    }
    .code-val { font-size: 22px; font-weight: bold; letter-spacing: 3px; color: #00ff66; user-select: all; }
    .btn-copy {
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid #00ff66;
      background: rgba(0, 255, 102, 0.18);
      color: #00ff66;
      font-family: inherit;
      font-weight: bold;
      cursor: pointer;
      white-space: nowrap;
    }
    .details-list { margin: 6px 0 0; padding-left: 18px; color: #bbf7d0; font-size: 12px; }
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
    <p class="sub">SHAHZAD MD — WhatsApp Pairing Portal (Capacity up to ${MAX_CONCURRENT_SESSIONS} Sessions)</p>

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
      showOutput("Generating pairing code for <b>+" + phone + "</b>...");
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
          showOutput(
            "<div><b>Status:</b> Already connected ✓ (+" + phone + ")</div>" +
            "<ul class='details-list'><li>This account is already linked and active.</li><li>Use <b>.menu</b> in WhatsApp to view commands.</li></ul>"
          );
        } else {
          latestPairCode = String(data.code || data.pairingCode || "").trim();
          showOutput(
            "<div><b>Pairing Code Generated for +" + phone + ":</b></div>" +
            "<div class='code-box'><span class='code-val'>" + latestPairCode + "</span>" +
            "<button id='copyBtn' type='button' class='btn-copy'>Copy Code</button></div>" +
            "<ul class='details-list'>" +
            "<li>Open WhatsApp &gt; <b>Linked Devices</b> &gt; <b>Link a Device</b>.</li>" +
            "<li>Select <b>Link with phone number instead</b> and enter <b>" + latestPairCode + "</b>.</li>" +
            "<li>Code expires shortly—enter it promptly on the phone.</li>" +
            "</ul>"
          );
          document.getElementById("copyBtn").addEventListener("click", () => {
            if (navigator.clipboard) {
              navigator.clipboard.writeText(latestPairCode).then(() => {
                document.getElementById("copyBtn").textContent = "Copied ✓";
              }).catch(() => {});
            }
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
        instructions: [
          "Open WhatsApp on your phone and go to Linked Devices > Link a Device.",
          "Tap 'Link with phone number instead' and enter the pairing code.",
        ],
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
