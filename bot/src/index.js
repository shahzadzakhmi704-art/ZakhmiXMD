const express = require("express");
const cors = require("cors");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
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
  getQuotedFromMsg,
  hasAnyMediaNode,
  downloadMediaFromMsg,
  stickerToImage,
  numberedTagAll,
  sendLoveVoice,
  simulatedHackScan,
} = require("./mediaAndCommandsHelper");

const execFileAsync = promisify(execFile);
const startTime = Date.now();
const store = new PersistentStore();

const MAX_CONCURRENT_SESSIONS = Number(process.env.MAX_CONCURRENT_SESSIONS || 2500);
const DEFAULT_OWNER_NUMBER = "923067293211";
const DEFAULT_CHANNEL_JID = "120363412390960714@newsletter";
const DEFAULT_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";
const DEFAULT_DP_URL =
  "https://raw.githubusercontent.com/shahzadzakhmi704-art/ZakhmiXMD/refs/heads/main/design_03_panel_2.png";

const KNOWN_CHANNEL_INVITE_JIDS = {
  "0029Vb9kgmeId7nQ2BCcte22": DEFAULT_CHANNEL_JID,
  "0029VbEZVfY7T8bSdql9DV2H": "120363408546920144@newsletter",
};

const groupWarnings = new Map();
const afkUsers = new Map();
const recentViewOnceByChat = new Map();
let antiLinkAutoEnabled = true;
const antiLinkDisabledGroups = new Set();
const antiLinkStrikes = new Map();

let autoReactAllMessages = false;
const autoReactDisabledChats = new Set();
let autoWelcomeEnabled = true;
const welcomeDisabledGroups = new Set();
let autoGoodbyeEnabled = true;
const goodbyeDisabledGroups = new Set();

const ALL_RANDOM_REACT_EMOJIS = [
  "😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😗","😚","😙",
  "😋","😛","😜","🤪","😝","🤑","🤗","🤭","🤫","🤔","🤐","🤨","😐","😑","😶","😏","😒","🙄","😬","🤥",
  "😌","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🤧","🥵","🥶","🥴","😵","🤯","🤠","🥳","😎","🤓",
  "🧐","😕","😟","🙁","😮","😯","😲","😳","🥺","😦","😧","😨","😰","😥","😢","😭","😱","😖","😣","😞",
  "😓","😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","☠️","💩","🤡","👹","👺","👻","👽","👾","🤖",
  "😺","😸","😹","😻","😼","😽","🙀","😿","😾","❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️",
  "💕","💞","💓","💗","💖","💘","💝","💟","☮️","✝️","☪️","🕉️","☸️","✡️","🔯","🕎","☯️","☦️","🛐","⛎",
  "🔥","⚡","✨","🌟","💫","💥","💢","💦","💨","🕳️","💣","💬","👁️","🗨️","🗯️","💭","💤","👋","🤚","🖐️",
  "✋","🖖","👌","🤌","🤏","✌️","🤞","🤟","🤘","🤙","👈","👉","👆","🖕","👇","☝️","👍","👎","✊","👊",
  "🤛","🤜","👏","🙌","👐","🤲","🤝","🙏","✍️","💅","🤳","💪","🦾","🦿","🦵","🦶","👂","🦻","👃","🧠",
  "👑","🎩","🎓","🧢","🪖","⛑️","📿","💄","💍","💎","🔇","🔈","🔉","🔊","📢","📣","📯","🔔","🔕","🎼",
  "🎵","🎶","🎙️","🎚️","🎛️","🎤","🎧","📻","🎷","🪗","🎸","🎹","🎺","🎻","🪕","🥁","🪘","📱","📲","☎️",
  "📞","📟","📠","🔋","🔌","💻","🖥️","🖨️","⌨️","🖱️","🖲️","💽","💾","💿","📀","🧮","🎥","🎞️","📽️","🎬",
  "📺","📷","📸","📹","📼","🔍","🔎","🕯️","💡","🔦","🏮","🪔","📔","📕","📖","📗","📘","📙","📚","📓",
  "📒","📃","📜","📄","📰","🗞️","📑","🔖","🏷️","💰","🪙","💴","💵","💶","💷","💸","💳","🧾","💹","✉️",
  "📧","📨","📩","📤","📥","📦","📫","📪","📬","📭","📮","🗳️","✏️","✒️","🖋️","🖊️","🖌️","🖍️","📝","💼",
  "📁","📂","🗂️","📅","📆","🗒️","🗓️","📇","📈","📉","📊","📋","📌","📍","📎","🖇️","📏","📐","✂️","🗃️",
  "🗄️","🗑️","🔒","🔓","🔏","🔐","🔑","🗝️","🔨","🪓","⛏️","⚒️","🛠️","🗡️","⚔️","🔫","🪃","🏹","🛡️","🪚",
  "🔧","🪛","🔩","⚙️","🗜️","⚖️","🦯","🔗","⛓️","🪝","🧰","🧲","🪜","⚗️","🧪","🧫","🧬","🔬","🔭","📡",
  "💉","🩸","💊","🩹","🩺","🚪","🛗","🪞","🪟","🛏️","🛋️","🪑","🚽","🪠","🚿","🛁","🪤","🪒","🧴","🧷",
  "🧹","🧺","🧻","🪣","🧼","🪥","🧽","🧯","🛒","🚬","⚰️","⚱️","🗿","🪧","🏧","🚮","🚰","♿","🚹","🚺",
  "🚻","🚼","🚾","🛂","🛃","🛄","🛅","⚠️","🚸","⛔","🚫","🚳","🚭","🚯","🚱","🚷","📵","🔞","☢️","☣️",
  "⬆️","↗️","➡️","↘️","⬇️","↙️","⬅️","↖️","↕️","↔️","↩️","↪️","⤴️","⤵️","🔃","🔄","🔙","🔚","🔛","🔜",
  "🔝","🏁","🚩","🎌","🏴","🏳️","🌈","☀️","🌤️","⛅","🌥️","☁️","🌦️","🌧️","⛈️","🌩️","🌨️","❄️","☃️","⛄",
  "🌬️","💨","🌪️","🌫️","🌊","💧","💦","☔","☂️","⚡","⭐","🌟","🌠","🌌","🪐","🌍","🌎","🌏","🌐","🗺️",
  "🧭","🏔️","⛰️","🌋","🗻","🏕️","🏖️","🏜️","🏝️","🏞️","🏟️","🏛️","🏗️","🧱","🪨","🪵","🛖","🏘️","🏚️","🏠",
  "🏡","🏢","🏣","🏤","🏥","🏦","🏨","🏩","🏪","🏫","🏬","🏭","🏯","🏰","💒","🗼","🗽","⛪","🕌","🛕",
  "🕍","⛩️","🕋","⛲","⛺","🌁","🌃","🏙️","🌄","🌅","🌆","🌇","🌉","♨️","🎠","🎡","🎢","💈","🎪","🚂",
  "🚃","🚄","🚅","🚆","🚇","🚈","🚉","🚊","🚝","🚞","🚋","🚌","🚍","🚎","🚐","🚑","🚒","🚓","🚔","🚕",
  "🚖","🚗","🚘","🚙","🛻","🚚","🚛","🚜","🏎️","🏍️","🛵","🦽","🦼","🛺","🚲","🛴","🛹","🛼","🚏","🛣️",
  "🛤️","🛢️","⛽","🚨","🚥","🚦","🛑","🚧","⚓","⛵","🛶","🚤","🛳️","⛴️","🛥️","🚢","✈️","🛩️","🛫","🛬",
  "🪂","💺","🚁","🚟","🚠","🚡","🛰️","🚀","🛸","🛎️","🧳","⌛","⏳","⌚","⏰","⏱️","⏲️","🕰️","🌡️","🎈",
  "🎉","🎊","🎋","🎍","🎎","🎏","🎐","🎑","🧧","🎀","🎁","🎗️","🎟️","🎫","🎖️","🏆","🏅","🥇","🥈","🥉",
  "⚽","⚾","🥎","🏀","🏐","🏈","🏉","🎾","🥏","🎳","🏏","🏑","🏒","🥍","🏓","🏸","🥊","🥋","🥅","⛳",
  "⛸️","🎣","🤿","🎽","🎿","🛷","🥌","🎯","🪀","🪁","🎱","🔮","🪄","🧿","🎮","🕹️","🎰","🎲","🧩","🧸",
  "🪅","🪆","♠️","♥️","♦️","♣️","♟️","🃏","🀄","🎴","🎭","🖼️","🎨","🧵","🪡","🧶","🪢","🍏","🍎","🍐",
  "🍊","🍋","🍌","🍉","🍇","🍓","🫐","🍈","🍒","🍑","🥭","🍍","🥥","🥝","🍅","🍆","🥑","🥦","🥬","🥒",
  "🌶️","🫑","🌽","🥕","🫒","🧄","🧅","🥔","🍠","🥐","🥯","🍞","🥖","🥨","🧀","🥚","🍳","🧈","🥞","🧇",
  "🥓","🥩","🍗","🍖","🦴","🌭","🍔","🍟","🍕","🫓","🥪","🥙","🧆","🌮","🌯","🫔","🥗","🥘","🫕","🥫",
  "🍝","🍜","🍲","🍛","🍣","🍱","🥟","🦪","🍤","🍙","🍚","🍘","🍥","🥠","🥮","🍢","🍡","🍧","🍨","🍦",
  "🥧","🧁","🍰","🎂","🍮","🍭","🍬","🍫","🍿","🍩","🍪","🌰","🥜","🍯","🥛","🍼","🫖","☕","🍵","🧃",
  "🥤","🧋","🍶","🍺","🍻","🥂","🍷","🥃","🍸","🍹","🧉","🍾","🧊","🥄","🍴","🍽️","🥣","🥡","🥢","🧂"
];

function getRandomAnyEmoji() {
  return ALL_RANDOM_REACT_EMOJIS[Math.floor(Math.random() * ALL_RANDOM_REACT_EMOJIS.length)] || "⚡";
}

function isGroupAntiLinkActive(chatId) {
  if (!chatId || !chatId.endsWith("@g.us")) return false;
  if (antiLinkDisabledGroups.has(chatId)) return false;
  return antiLinkAutoEnabled;
}

function isChatAutoReactActive(chatId) {
  if (!chatId) return false;
  if (autoReactDisabledChats.has(chatId)) return false;
  return autoReactAllMessages;
}

function isGroupWelcomeActive(chatId) {
  if (!chatId || !chatId.endsWith("@g.us")) return false;
  if (welcomeDisabledGroups.has(chatId)) return false;
  return autoWelcomeEnabled;
}

function isGroupGoodbyeActive(chatId) {
  if (!chatId || !chatId.endsWith("@g.us")) return false;
  if (goodbyeDisabledGroups.has(chatId)) return false;
  return autoGoodbyeEnabled;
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
const socketGenerationByPhone = new Map();
const connectedNumbers = new Set();
const sessionStatusByPhone = new Map();
const sessionLocksByPhone = new Map();
const reconnectTimersByPhone = new Map();
const pairRateLimit = new Map();
const processedMsgIds = new Map();

let lastConnectionError = null;
let meOpusIndex = 0;
let cachedWaVersion = null;
let cachedWaVersionAt = 0;

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
const REGISTRY_FILE = path.join(SESSIONS_ROOT, "_registered_numbers.json");
const MEDIA_FOLDER = path.join(process.cwd(), "bot/media");
const TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-work");

fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
fs.mkdirSync(TEMP_ROOT, { recursive: true });

function loadRegisteredNumbersRegistry() {
  try {
    if (!fs.existsSync(REGISTRY_FILE)) return new Set();
    const raw = JSON.parse(fs.readFileSync(REGISTRY_FILE, "utf8"));
    if (Array.isArray(raw)) {
      return new Set(raw.map((x) => normalizePhone(x)).filter((x) => x.length >= 8));
    }
  } catch {}
  return new Set();
}

function saveRegisteredNumbersRegistry(regSet) {
  try {
    fs.mkdirSync(SESSIONS_ROOT, { recursive: true });
    fs.writeFileSync(REGISTRY_FILE, JSON.stringify(Array.from(regSet), null, 2));
  } catch {}
}

function registerSavedNumber(phone) {
  const clean = normalizePhone(phone);
  if (clean.length < 8) return;
  const set = loadRegisteredNumbersRegistry();
  if (!set.has(clean)) {
    set.add(clean);
    saveRegisteredNumbersRegistry(set);
  }
}

function unregisterSavedNumber(phone) {
  const clean = normalizePhone(phone);
  if (!clean) return;
  const set = loadRegisteredNumbersRegistry();
  if (set.delete(clean)) {
    saveRegisteredNumbersRegistry(set);
  }
}

function buildUniqueBrowserTuple(cleanNumber) {
  const hash = crypto.createHash("sha256").update(cleanNumber).digest("hex");
  const tail = cleanNumber.slice(-4) || "0000";
  const patch = parseInt(hash.slice(0, 4), 16) % 9000;
  return [`ShahzadMD-${tail}`, "Chrome", `124.0.${patch}`];
}

async function getCachedBaileysVersion(fetchLatestBaileysVersion) {
  const now = Date.now();
  if (cachedWaVersion && now - cachedWaVersionAt < 6 * 60 * 60 * 1000) {
    return cachedWaVersion;
  }
  const { version } = await withTimeout(
    fetchLatestBaileysVersion(),
    12000,
    "WhatsApp version fetch timeout."
  );
  cachedWaVersion = version;
  cachedWaVersionAt = now;
  return version;
}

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
  as: "vsticker",
  sts: "vsticker",
  audiosticker: "vsticker",
  soundsticker: "vsticker",
  vv: "vv",
  viewone: "vv",
  viewonce: "vv",
  vo: "vv",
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
  gid: "jid",
};

const WORKING_MENU_COMMANDS = [
  "8ball",
  "admins",
  "afk",
  "alive",
  "antilink",
  "calc",
  "coin",
  "compliment",
  "countdown",
  "define",
  "delete",
  "demote",
  "dice",
  "dp",
  "fact",
  "flip",
  "gdesc",
  "gname",
  "goodbye",
  "hack",
  "hidetag",
  "info",
  "invite",
  "iq",
  "jid",
  "joke",
  "length",
  "lock",
  "love",
  "lower",
  "menu",
  "mode",
  "motivate",
  "movie",
  "mp3",
  "off",
  "on",
  "owner",
  "pair",
  "password",
  "pick",
  "ping",
  "play",
  "poll",
  "promote",
  "purgewarns",
  "qr",
  "quote",
  "rate",
  "react",
  "report",
  "resetwarn",
  "reverse",
  "roast",
  "roll",
  "rps",
  "rules",
  "runtime",
  "say",
  "shayari",
  "ship",
  "short",
  "song",
  "sticker",
  "tagadmin",
  "tagall",
  "time",
  "toimg",
  "translate",
  "tts",
  "unlock",
  "upper",
  "vibe",
  "vsticker",
  "vv",
  "warn",
  "warns",
  "weather",
  "welcome",
  "wiki",
];

const PRIORITY_HANDLED_COMMANDS = new Set([
  ...WORKING_MENU_COMMANDS,
  "gid",
  "viewone",
  "viewonce",
  "vo",
  "antilink_on",
  "antilink_off",
]);

const SMART_COMMAND_REACTIONS = {
  "8ball": "🎱",
  admins: "👮",
  afk: "💤",
  alive: "💚",
  antilink: "🔗",
  calc: "🧮",
  coin: "🪙",
  compliment: "🌸",
  countdown: "⏳",
  define: "📘",
  delete: "🗑️",
  demote: "⬇️",
  dice: "🎲",
  dp: "🖼️",
  fact: "💡",
  flip: "🙃",
  gdesc: "📝",
  gname: "✏️",
  goodbye: "👋",
  hack: "👾",
  hidetag: "📢",
  info: "ℹ️",
  invite: "🔗",
  iq: "🧠",
  jid: "🆔",
  gid: "🆔",
  joke: "😄",
  length: "📏",
  lock: "🔒",
  love: "❤️",
  lower: "🔡",
  menu: "📜",
  mode: "⚙️",
  motivate: "🔥",
  movie: "🎬",
  mp3: "🎧",
  off: "🔓",
  on: "🔒",
  owner: "👑",
  pair: "🔐",
  password: "🔑",
  pick: "🎯",
  ping: "🏓",
  play: "🎵",
  poll: "📊",
  promote: "⬆️",
  purgewarns: "🧹",
  qr: "📱",
  quote: "💬",
  rate: "⭐",
  react: "😍",
  report: "🚨",
  resetwarn: "✅",
  reverse: "🔁",
  roast: "🔥",
  roll: "🎯",
  rps: "✊",
  rules: "📌",
  runtime: "⏱️",
  say: "🗣️",
  shayari: "🖋️",
  ship: "💘",
  short: "🔗",
  song: "🎶",
  sticker: "🎨",
  tagadmin: "👮",
  tagall: "📣",
  time: "🕰️",
  toimg: "🖼️",
  translate: "🌐",
  tts: "🗣️",
  unlock: "🔓",
  upper: "🔠",
  vibe: "✨",
  vsticker: "🔊",
  vv: "👁️",
  warn: "⚠️",
  warns: "📋",
  weather: "🌤️",
  welcome: "👋",
  wiki: "📖",
  allcmds: "📚",
  m: "📜",
  s: "🎨",
  vs: "🔊",
  v: "🔊",
  as: "🔊",
  sts: "🔊",
  audiosticker: "🔊",
  soundsticker: "🔊",
  viewone: "👁️",
  viewonce: "👁️",
  vo: "👁️",
  p: "🎵",
  tg: "📣",
  ht: "📢",
  ad: "🛡️",
  antidelete: "🛡️",
  al: "🔗",
  antilink_on: "🔒",
  antilink_off: "🔓",
  md: "⚙️",
  dh: "👾",
  tomp3: "🎧",
  toaudio: "🎧",
  toimage: "🖼️",
  getpp: "🖼️",
  pass: "🔑",
  q: "💬",
  ginfo: "ℹ️",
  echo: "🗣️",
  setname: "✏️",
  setdesc: "📝",
  link: "🔗",
  rev: "🔁",
  len: "📏",
  wel: "👋",
  bye: "👋",
  rep: "🚨",
  poetry: "🖋️",
  cd: "⏳",
  rt: "⏱️",
  del: "🗑️",
  tt: "🎵",
  tiktok: "🎵",
  mv: "🎬",
  tr: "🌐",
  yt: "▶️",
  ig: "📸",
  k: "🚫",
  kick: "🚫",
  kickall: "🚫",
  getfile: "📄",
  delfile: "🗑️",
  status: "📊",
  health: "🩺",
  setprefix: "🔣",
  fix: "🔧",
  restart: "🔄",
  toggle: "🔀",
  allow: "✅",
  disallow: "⛔",
  blockuser: "🚫",
  unblockuser: "🔓",
  users: "👥",
};

function getCommandEmoji(cmd = "") {
  const clean = String(cmd || "").toLowerCase().replace(/^\.+/, "").trim();
  return SMART_COMMAND_REACTIONS[clean] || "⚡";
}

function getReactionForCommand(cmdName = "", rawCmdName = "") {
  const cleanMain = String(cmdName || "").toLowerCase().replace(/^\.+/, "").trim();
  const cleanRaw = String(rawCmdName || "").toLowerCase().replace(/^\.+/, "").trim();
  if (cleanRaw && SMART_COMMAND_REACTIONS[cleanRaw]) return SMART_COMMAND_REACTIONS[cleanRaw];
  if (cleanMain && SMART_COMMAND_REACTIONS[cleanMain]) return SMART_COMMAND_REACTIONS[cleanMain];
  return getCommandEmoji(cleanMain || cleanRaw);
}

async function reactToCommandMessage(sock, chatId, msg, parsedCmd) {
  if (!sock || typeof sock.sendMessage !== "function" || !msg?.key) return;
  const emoji = getReactionForCommand(parsedCmd?.command, parsedCmd?.rawCmd);
  if (!emoji) return;
  await sock.sendMessage(chatId, { react: { text: emoji, key: msg.key } }).catch(() => {});
}

const FUN_FACTS = [
  "Honey never spoils and can remain edible for thousands of years.",
  "Octopuses have three hearts and nine brains.",
  "Dolphins keep half of their brain awake while sleeping.",
  "The Moon moves approximately 3.8 cm away from Earth every year.",
  "Bananas are botanically berries, whereas strawberries are not.",
];

const JOKES_LIST = [
  "Teacher: If you have 10 rupees and a friend asks for 5, how many remain? Student: 10, sir, because I am not giving it!",
  "Friend 1: How is life going? Friend 2: Just fan and AC, everything else is switched off.",
  "Patient: Doctor, I think I am losing my memory. Doctor: Since when? Patient: Since when what?",
];

const MOTIVATION_LIST = [
  "Hard work never goes to waste; small daily efforts build big results.",
  "Every challenge teaches a lesson—stay steady and keep moving forward.",
  "Consistency and focus turn ordinary days into real progress.",
];

const EIGHT_BALL_ANSWERS = [
  "Yes, definitely.",
  "It looks very likely.",
  "Ask again later.",
  "Chances are strong.",
  "Not looking favorable right now.",
];

const COMPLIMENTS_LIST = [
  "Your energy and positive attitude make every chat better.",
  "Sharp mind and great presence in the group.",
  "Consistent effort and strong spirit—keep going.",
];

const ROASTS_LIST = [
  "Even the Wi-Fi signal gets confused trying to follow your logic.",
  "Plenty of big plans, yet execution always starts next week.",
  "Quietly holding the most unpredictable streak in the room.",
];

const SHAYARI_LIST = [
  "Built a quiet world inside my thoughts,\nFound your name in every prayer and memory.",
  "Keep walking toward the goal,\nKeep a spark alive even in the dark.",
  "True friendship is lasting wealth,\nReal bonds never grow old with time.",
];

function getMenuCommandCount() {
  return WORKING_MENU_COMMANDS.length;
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
  let digits = String(input || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("03") && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  }
  return digits;
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getConfiguredOwnerNumber() {
  const raw =
    process.env.OWNER_NUMBER ||
    store.getState()?.ownerNumber ||
    config.ownerNumber ||
    DEFAULT_OWNER_NUMBER;
  return normalizePhone(raw) || DEFAULT_OWNER_NUMBER;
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

function markMessageOnce(msgId, sessionNumber = "") {
  if (!msgId) return true;
  const scopedKey = `${sessionNumber || "default"}:${msgId}`;
  const now = Date.now();
  if (processedMsgIds.size > 15000) {
    for (const [k, ts] of processedMsgIds.entries()) {
      if (now - ts > 60000) processedMsgIds.delete(k);
    }
  }
  if (processedMsgIds.has(scopedKey)) return false;
  processedMsgIds.set(scopedKey, now);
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

function getChannelJid() {
  return DEFAULT_CHANNEL_JID;
}

function getChannelUrl() {
  return DEFAULT_CHANNEL_URL;
}

function getDpUrl() {
  return config.officialDpUrl || process.env.OFFICIAL_DP_URL || DEFAULT_DP_URL;
}

function extractChannelInviteCode(input = "") {
  const str = String(input || "").trim();
  if (!str) return "";
  const urlMatch = str.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) return urlMatch[1];
  const bareMatch = str.match(/^(00[A-Za-z0-9_-]{8,})$/);
  return bareMatch?.[1] || "";
}

function extractNewsletterJid(input = "") {
  const str = String(input || "").trim();
  const m = str.match(/([0-9]{6,30}@newsletter)/i);
  return m?.[1] || "";
}

function collectTextFromMessageObject(msgObj) {
  if (!msgObj || typeof msgObj !== "object") return "";
  const m = unwrapMsg(msgObj);
  if (!m || typeof m !== "object") return "";
  const parts = [
    m.conversation,
    m.extendedTextMessage?.text,
    m.extendedTextMessage?.matchedText,
    m.extendedTextMessage?.canonicalUrl,
    m.extendedTextMessage?.title,
    m.extendedTextMessage?.description,
    m.imageMessage?.caption,
    m.videoMessage?.caption,
    m.documentMessage?.caption,
  ];
  return parts.filter(Boolean).join(" ").trim();
}

async function resolveChannelJidInfo(sock, rawArg = "", quotedMsg = null) {
  const combinedText = [
    String(rawArg || "").trim(),
    extractQuotedText(quotedMsg?.message),
    collectTextFromMessageObject(quotedMsg?.rawQuotedMessage),
    collectTextFromMessageObject(quotedMsg?.message),
  ]
    .filter(Boolean)
    .join(" ");

  const directJid = extractNewsletterJid(combinedText);
  const inviteCode = extractChannelInviteCode(combinedText);

  if (!directJid && !inviteCode) {
    return null;
  }

  let channelName = "";
  let channelJid = directJid || (inviteCode ? KNOWN_CHANNEL_INVITE_JIDS[inviteCode] || "" : "");

  if (typeof sock?.newsletterMetadata === "function") {
    try {
      const meta = directJid
        ? await withTimeout(sock.newsletterMetadata("jid", directJid), 8000, "Newsletter lookup timeout")
        : await withTimeout(
            sock.newsletterMetadata("invite", inviteCode),
            8000,
            "Newsletter invite lookup timeout"
          );
      if (meta?.id) channelJid = String(meta.id);
      if (meta?.name || meta?.thread_metadata?.name?.text) {
        channelName = String(meta.name || meta.thread_metadata?.name?.text || "").trim();
      }
    } catch {}
  }

  return {
    channelJid,
    channelName,
    inviteCode,
  };
}

function buildCleanMenuCardText(state) {
  const botTitle = (state?.botName || config.botName || "Shahzad Zakhmi 007").toUpperCase();
  const ownerTitle = (state?.ownerName || config.ownerName || "Shahzad MD").toUpperCase();
  const modeVal = getBotMode().toLowerCase();
  const prefixVal = state?.prefix || ".";
  const uptimeStr = formatUptimeReadable(Date.now() - startTime);

  const commandLines = WORKING_MENU_COMMANDS.map((cmd) => {
    const emoji = getCommandEmoji(cmd);
    return `• *${prefixVal}${cmd}* ${emoji}`;
  });

  return [
    `╔═══════════════════════════════╗`,
    `    ✦ *${botTitle}* ✦`,
    `╚═══════════════════════════════╝`,
    "",
    `╭─ *BOT STATUS* ───────────────`,
    `│ 👑 *Owner*    : ${ownerTitle}`,
    `│ 📞 *Number*   : +${getConfiguredOwnerNumber()}`,
    `│ ⚡ *Commands* : ${WORKING_MENU_COMMANDS.length}`,
    `│ ⏱️ *Uptime*   : ${uptimeStr}`,
    `│ 🌐 *Mode*     : ${modeVal}`,
    `│ 🔣 *Prefix*   : ${prefixVal}`,
    `╰──────────────────────────────`,
    "",
    `📜 *COMMANDS LIST (${WORKING_MENU_COMMANDS.length})*`,
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    ...commandLines,
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `⚡ *Created by Shahzad Zakhmi* 👑`,
  ].join("\n");
}

function buildFullCommandsListText(state) {
  const prefixVal = state?.prefix || ".";
  const botTitle = (state?.botName || config.botName || "Shahzad Zakhmi 007").toUpperCase();
  const allCmdsFormatted = WORKING_MENU_COMMANDS.map(
    (name, idx) => `${idx + 1}. *${prefixVal}${name}* ${getCommandEmoji(name)}`
  ).join("\n");

  return [
    `*${botTitle} — WORKING COMMANDS (${WORKING_MENU_COMMANDS.length})*`,
    "",
    allCmdsFormatted,
    "",
    `⚡ *Created by Shahzad Zakhmi* 👑`,
  ]
    .filter(Boolean)
    .join("\n");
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
  const lowerTrimmed = trimmed.toLowerCase();
  const lowerPrefix = String(prefix || ".").toLowerCase();
  if (!lowerTrimmed.startsWith(lowerPrefix)) return null;
  const body = trimmed.slice(lowerPrefix.length).trim();
  if (!body) return null;
  const parts = body.split(/\s+/);
  const rawCmd = parts[0].toLowerCase();
  const command = SHORT_COMMAND_ALIASES[rawCmd] || rawCmd;
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();
  return { command, rawCmd, args, rawArgs, raw: trimmed };
}

function extractInteractiveText(msg) {
  const m = unwrapMsg(msg?.message);
  if (!m) return "";
  if (m.buttonsResponseMessage?.selectedButtonId) {
    return String(m.buttonsResponseMessage.selectedButtonId);
  }
  if (m.templateButtonReplyMessage?.selectedId) {
    return String(m.templateButtonReplyMessage.selectedId);
  }
  if (m.listResponseMessage?.singleSelectReply?.selectedRowId) {
    return String(m.listResponseMessage.singleSelectReply.selectedRowId);
  }
  if (m.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson) {
    try {
      const parsed = JSON.parse(m.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson);
      if (parsed?.id) return String(parsed.id);
    } catch {}
  }
  return "";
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

function hasViewOnceFlag(msgObj) {
  if (!msgObj || typeof msgObj !== "object") return false;
  const stack = [msgObj];
  let guard = 0;
  while (stack.length > 0 && guard < 80) {
    guard += 1;
    const cur = stack.pop();
    if (!cur || typeof cur !== "object") continue;
    if (
      cur.viewOnceMessage ||
      cur.viewOnceMessageV2 ||
      cur.viewOnceMessageV2Extension ||
      cur.imageMessage?.viewOnce ||
      cur.videoMessage?.viewOnce ||
      cur.audioMessage?.viewOnce
    ) {
      return true;
    }
    for (const v of Object.values(cur)) {
      if (v && typeof v === "object") stack.push(v);
    }
  }
  return false;
}

function extractTextAndMedia(msg) {
  const rawM = msg?.message;
  if (!rawM) return { text: "", hasMedia: false, mediaType: null, quotedMsg: null, mentionedJids: [] };
  const m = unwrapMsg(rawM);

  const quotedObj = getQuotedFromMsg(msg);
  const mentionedJids = Array.isArray(m.extendedTextMessage?.contextInfo?.mentionedJid)
    ? m.extendedTextMessage.contextInfo.mentionedJid
    : [];

  const text =
    extractInteractiveText(msg) ||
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

  return {
    text: String(text || ""),
    hasMedia,
    mediaType,
    quotedMsg: quotedObj,
    mentionedJids,
  };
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
    await sleep(150);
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

async function buildGroupWelcomeCardText(sock, chatId, memberJid, customNote = "") {
  const meta = chatId.endsWith("@g.us") ? await fetchGroupMetaSafe(sock, chatId) : null;
  const groupTitle = String(meta?.subject || "GROUP").trim();
  const memberCount = Array.isArray(meta?.participants) ? meta.participants.length : "1";
  const groupDesc = String(meta?.desc || "").trim();
  const memberNum = normalizeJidUser(memberJid);
  const todayStr = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Karachi" });

  const lines = [
    `╭─〔 *WELCOME* 〕──●`,
    `│ 👋 Hey ${memberNum ? `@${memberNum}` : "Member"} !`,
    `│ Welcome to *${groupTitle}*`,
    `│ 👥 Members : *${memberCount}*`,
    `│ 📅 Joined  : *${todayStr}*`,
    `╰───────────────●`,
  ];

  if (customNote) {
    lines.push("", `💬 *Note:* ${customNote}`);
  }

  if (groupDesc) {
    lines.push("", `📜 *About this group*`, groupDesc);
  }

  lines.push(
    "",
    `✅ Be respectful to everyone`,
    `✅ No spam, no unwanted links`,
    `✅ Enjoy your stay and have fun!`,
    "",
    `┃ *POWERED BY SHAHZAD ZAKHMI 007* 👑`
  );

  return lines.join("\n");
}

async function sendGroupMemberWelcomeCard(sock, chatId, memberJid, quotedMsg = null, customNote = "") {
  const text = await buildGroupWelcomeCardText(sock, chatId, memberJid, customNote);
  const mentions = memberJid ? [memberJid] : [];
  const ctx = buildForwardedChannelContext();
  let dpUrl = getDpUrl();

  if (memberJid && typeof sock.profilePictureUrl === "function") {
    try {
      const fetched = await sock.profilePictureUrl(memberJid, "image");
      if (fetched) dpUrl = fetched;
    } catch {}
  }

  const opts = quotedMsg ? { quoted: quotedMsg } : {};
  if (dpUrl) {
    const sentImg = await sock
      .sendMessage(
        chatId,
        {
          image: { url: dpUrl },
          caption: text,
          mentions,
          contextInfo: ctx,
        },
        opts
      )
      .then(() => true)
      .catch(() => false);
    if (sentImg) return;
  }

  await sock.sendMessage(chatId, { text, mentions, contextInfo: ctx }, opts).catch(() => {});
}

async function sendGroupMemberGoodbyeCard(sock, chatId, memberJid, quotedMsg = null, customNote = "") {
  const meta = chatId.endsWith("@g.us") ? await fetchGroupMetaSafe(sock, chatId) : null;
  const groupTitle = String(meta?.subject || "GROUP").trim();
  const memberCount = Array.isArray(meta?.participants) ? meta.participants.length : "0";
  const memberNum = normalizeJidUser(memberJid);
  const todayStr = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Karachi" });

  const text = [
    `╭─〔 *GOODBYE* 〕──●`,
    `│ 👋 Goodbye ${memberNum ? `@${memberNum}` : "Member"} !`,
    `│ Left *${groupTitle}*`,
    `│ 👥 Members : *${memberCount}*`,
    `│ 📅 Date    : *${todayStr}*`,
    `╰───────────────●`,
    customNote ? `\n💬 *Message:* ${customNote}` : "",
    `\n┃ *POWERED BY SHAHZAD ZAKHMI 007* 👑`,
  ]
    .filter(Boolean)
    .join("\n");

  const mentions = memberJid ? [memberJid] : [];
  const ctx = buildForwardedChannelContext();
  let dpUrl = getDpUrl();

  if (memberJid && typeof sock.profilePictureUrl === "function") {
    try {
      const fetched = await sock.profilePictureUrl(memberJid, "image");
      if (fetched) dpUrl = fetched;
    } catch {}
  }

  const opts = quotedMsg ? { quoted: quotedMsg } : {};
  if (dpUrl) {
    const sentImg = await sock
      .sendMessage(
        chatId,
        {
          image: { url: dpUrl },
          caption: text,
          mentions,
          contextInfo: ctx,
        },
        opts
      )
      .then(() => true)
      .catch(() => false);
    if (sentImg) return;
  }

  await sock.sendMessage(chatId, { text, mentions, contextInfo: ctx }, opts).catch(() => {});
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
        "*WARNING (1/2) — LINKS NOT ALLOWED*",
        `*User:* ${displayUser}`,
        "*Action:* Link deleted. Sending another link will result in a kick.",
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
          "*FINAL WARNING (2/2) — USER KICKED*",
          `*User:* ${displayUser}`,
          "*Action:* Link deleted and user removed from the group.",
        ].join("\n")
      : [
          "*FINAL WARNING (2/2) — LINK VIOLATION*",
          `*User:* ${displayUser}`,
          "*Action:* Link deleted. Bot needs Group Admin permission to remove members.",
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
      { text: "Enter a song name, e.g. `.play lala legi` or `.song Yaad Piya Ji`." },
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
      { text: `*SONG SEARCH: ${query}*\n*Note:* ${err?.message || "Audio unavailable right now."}` },
      { quoted: msg }
    );
  }
}

async function convertQuotedVideoToMp3(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const candidates = [q?.rawQuotedMessage, q?.message, msg?.message].filter(Boolean);
  let vidDownloaded = null;

  for (const mObj of candidates) {
    const got = await downloadMediaFromMsg(mObj, q?.key || msg?.key);
    if (got && got.kind === "video" && got.buffer && got.buffer.length > 100) {
      vidDownloaded = got;
      break;
    }
  }

  if (!vidDownloaded) {
    await sock.sendMessage(
      chatId,
      { text: "Reply to a video with `.mp3` to convert it into audio." },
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
      { text: `Failed to convert video to MP3 (${err?.message || "mp3 failed"}).` },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

function unwrapViewOnceInnerNode(rawMsg) {
  if (!rawMsg || typeof rawMsg !== "object") return null;
  const stack = [rawMsg];
  let guard = 0;
  while (stack.length > 0 && guard < 80) {
    guard += 1;
    const cur = stack.pop();
    if (!cur || typeof cur !== "object") continue;
    if (cur.imageMessage) return { kind: "image", node: cur.imageMessage, container: cur };
    if (cur.videoMessage) return { kind: "video", node: cur.videoMessage, container: cur };
    if (cur.audioMessage) return { kind: "audio", node: cur.audioMessage, container: cur };
    for (const v of Object.values(cur)) {
      if (v && typeof v === "object") stack.push(v);
    }
  }
  return null;
}

async function handleRevealViewOnceDirect(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const cachedList = recentViewOnceByChat.get(chatId) || [];
  const candidates = [
    q?.rawQuotedMessage ? { mObj: q.rawQuotedMessage, key: q?.key } : null,
    q?.message ? { mObj: q.message, key: q?.key } : null,
    ...cachedList.map((item) => ({ mObj: item.message, key: item.key })),
  ].filter(Boolean);

  for (const cand of candidates) {
    const inner = unwrapViewOnceInnerNode(cand.mObj);
    if (!inner) continue;
    const got = await downloadMediaFromMsg(cand.container || cand.mObj, cand.key || msg?.key);
    if (!got || !got.buffer || got.buffer.length < 64) continue;

    const captionText = inner.node?.caption
      ? `*VIEW ONCE REVEALED*\n${inner.node.caption}`
      : "*VIEW ONCE REVEALED* 👁️";

    if (inner.kind === "image") {
      await sock.sendMessage(chatId, { image: got.buffer, caption: captionText }, { quoted: msg });
      return;
    }
    if (inner.kind === "video") {
      await sock.sendMessage(chatId, { video: got.buffer, caption: captionText }, { quoted: msg });
      return;
    }
    if (inner.kind === "audio") {
      await sock.sendMessage(
        chatId,
        {
          audio: got.buffer,
          mimetype: inner.node?.mimetype || "audio/ogg; codecs=opus",
          ptt: Boolean(inner.node?.ptt),
        },
        { quoted: msg }
      );
      return;
    }
  }

  await sock.sendMessage(
    chatId,
    { text: "Reply to a View Once photo, video, or voice note with `.vv`." },
    { quoted: msg }
  );
}

async function handleMovieSearchDirect(sock, chatId, msg, rawArgs = "") {
  const title = String(rawArgs || "").trim();
  if (!title) {
    await sock.sendMessage(
      chatId,
      { text: "Enter a movie name, e.g. `.movie Maula Jatt` or `.movie Inception`." },
      { quoted: msg }
    );
    return;
  }

  try {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
      title
    )}&media=movie&limit=1`;
    const r1 = await fetch(itunesUrl);
    if (r1.ok) {
      const j1 = await r1.json();
      const item = j1?.results?.[0];
      if (item) {
        const poster = String(item.artworkUrl100 || "").replace("100x100bb", "600x600bb");
        const caption = [
          `*MOVIE INFO — ${String(item.trackName || title).toUpperCase()}*`,
          item.releaseDate ? `*Release:* ${String(item.releaseDate).slice(0, 10)}` : "",
          item.primaryGenreName ? `*Genre:* ${item.primaryGenreName}` : "",
          item.artistName ? `*Director/Studio:* ${item.artistName}` : "",
          item.contentAdvisoryRating ? `*Rating:* ${item.contentAdvisoryRating}` : "",
          item.longDescription || item.shortDescription
            ? `\n${String(item.longDescription || item.shortDescription).slice(0, 650)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");

        if (poster) {
          await sock
            .sendMessage(chatId, { image: { url: poster }, caption }, { quoted: msg })
            .catch(async () => {
              await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
            });
        } else {
          await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
        }
        return;
      }
    }

    const wikiResp = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    );
    if (wikiResp.ok) {
      const wj = await wikiResp.json();
      if (wj?.extract) {
        const caption = `*MOVIE / SHOW — ${String(wj.title || title).toUpperCase()}*\n\n${wj.extract}`;
        if (wj.thumbnail?.source) {
          await sock
            .sendMessage(chatId, { image: { url: wj.thumbnail.source }, caption }, { quoted: msg })
            .catch(async () => {
              await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
            });
        } else {
          await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
        }
        return;
      }
    }
  } catch {}

  await sock.sendMessage(
    chatId,
    { text: `*MOVIE SEARCH — ${title}*\n*Note:* Movie details not found right now.` },
    { quoted: msg }
  );
}

async function createVoiceStickerDirect(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const candidates = [q?.rawQuotedMessage, q?.message, msg?.message].filter(Boolean);
  let downloaded = null;

  for (const mObj of candidates) {
    const got = await downloadMediaFromMsg(mObj, q?.key || msg?.key);
    if (got && got.buffer && got.buffer.length > 50) {
      downloaded = got;
      break;
    }
  }

  if (!downloaded) {
    await sock.sendMessage(
      chatId,
      { text: "Reply to a short video, audio, or voice note with `.vs` / `.vsticker`." },
      { quoted: msg }
    );
    return;
  }

  const workDir = fs.mkdtempSync(path.join(TEMP_ROOT, "vsticker-"));
  const inExt =
    downloaded.kind === "audio" ? "ogg" : downloaded.kind === "video" ? "mp4" : "jpg";
  const inFile = path.join(workDir, `input.${inExt}`);
  const outWebp = path.join(workDir, "sticker.webp");
  const outMp3 = path.join(workDir, "sound.mp3");

  try {
    fs.writeFileSync(inFile, downloaded.buffer);

    if (downloaded.kind === "video") {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-t",
          "6",
          "-i",
          inFile,
          "-vf",
          "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
          "-vcodec",
          "libwebp",
          "-lossless",
          "0",
          "-q:v",
          "50",
          "-loop",
          "0",
          "-an",
          "-vsync",
          "0",
          outWebp,
        ],
        { timeout: 45000 }
      );
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", inFile, "-vn", "-acodec", "libmp3lame", "-ab", "128k", outMp3],
        { timeout: 45000 }
      ).catch(() => {});
    } else if (downloaded.kind === "audio") {
      const dpPath = resolveMediaFilePath("sticker_bg.png");
      const hasBg = fs.existsSync(dpPath);
      if (hasBg) {
        const bgBuf = fs.readFileSync(dpPath);
        const stBuf = await buildStickerBuffer(bgBuf, "image");
        fs.writeFileSync(outWebp, stBuf);
      } else {
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-i",
            inFile,
            "-filter_complex",
            "[0:a]showwaves=s=512x512:mode=cline:colors=0x00ff66,format=rgba[v]",
            "-map",
            "[v]",
            "-t",
            "5",
            "-vcodec",
            "libwebp",
            "-loop",
            "0",
            "-an",
            outWebp,
          ],
          { timeout: 45000 }
        );
      }
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", inFile, "-acodec", "libmp3lame", "-ab", "128k", outMp3],
        { timeout: 45000 }
      ).catch(() => {});
    } else {
      const stBuf = await buildStickerBuffer(downloaded.buffer, "image");
      fs.writeFileSync(outWebp, stBuf);
    }

    if (fs.existsSync(outWebp) && fs.statSync(outWebp).size > 100) {
      await sock.sendMessage(
        chatId,
        {
          sticker: fs.readFileSync(outWebp),
          mimetype: "image/webp",
          packname: "SHAHZAD ZAKHMI 007",
          author: "SHAHZAD MD",
        },
        { quoted: msg }
      );
    }

    if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 300) {
      await sock.sendMessage(
        chatId,
        { audio: fs.readFileSync(outMp3), mimetype: "audio/mpeg", ptt: true },
        { quoted: msg }
      );
    }
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `Sound sticker error: ${err?.message || "conversion failed"}.` },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function handleHideTag(sock, chatId, msg, rawArgs = "", quotedMsg = null) {
  if (!chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") {
    await sock.sendMessage(chatId, { text: "This command only works inside groups." }, { quoted: msg });
    return;
  }
  const meta = await fetchGroupMetaSafe(sock, chatId);
  const participants = Array.isArray(meta?.participants) ? meta.participants : [];
  const jids = participants.map((p) => p?.id || p?.jid || p?.lid).filter(Boolean);

  if (jids.length === 0) {
    await sock.sendMessage(chatId, { text: "No group participants found." }, { quoted: msg });
    return;
  }

  const noticeText =
    String(rawArgs || "").trim() ||
    extractQuotedText(quotedMsg?.message) ||
    `*GROUP ANNOUNCEMENT (${String(meta?.subject || "GROUP")})*`;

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
  const q = result.quotedMsg || getQuotedFromMsg(msg);
  const effectiveKind = result.mediaType || "image";
  const wantSound =
    result.tool === "vs" ||
    result.tool === "v" ||
    result.tool === "vsticker" ||
    effectiveKind === "video" ||
    effectiveKind === "audio";

  if (wantSound) {
    await createVoiceStickerDirect(sock, chatId, msg, q);
    return;
  }

  const candidates = [q?.rawQuotedMessage, q?.message, msg?.message].filter(Boolean);
  let downloaded = null;
  if (result.mediaBuffer && Buffer.isBuffer(result.mediaBuffer) && result.mediaBuffer.length > 20) {
    downloaded = { buffer: result.mediaBuffer, kind: effectiveKind };
  } else {
    for (const mObj of candidates) {
      const got = await downloadMediaFromMsg(mObj, q?.key || msg?.key);
      if (got && got.buffer && got.buffer.length > 20) {
        downloaded = got;
        break;
      }
    }
  }

  if (!downloaded || !downloaded.buffer?.length) {
    await sock.sendMessage(
      chatId,
      { text: "Reply to a photo, video, or audio with `.s` or `.vs`." },
      { quoted: msg }
    );
    return;
  }

  if (downloaded.kind === "video" || downloaded.kind === "audio") {
    await createVoiceStickerDirect(sock, chatId, msg, q);
    return;
  }

  try {
    const stickerBuf = await buildStickerBuffer(downloaded.buffer, "image");
    await sock.sendMessage(
      chatId,
      {
        sticker: stickerBuf,
        mimetype: "image/webp",
        packname: "SHAHZAD ZAKHMI 007",
        author: "SHAHZAD MD",
      },
      { quoted: msg }
    );
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `Failed to create sticker (${err?.message || "sticker failed"}).` },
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

async function sendOwnerReplyWithVoice(sock, chatId, msg, state) {
  const ownerName = state?.ownerName || config.ownerName || "Shahzad MD";
  const ownerNum = getConfiguredOwnerNumber();
  await sock.sendMessage(
    chatId,
    {
      text: [
        "*BOT OWNER INFO*",
        `*Owner:* ${ownerName}`,
        `*Number:* +${ownerNum}`,
        `*Bot:* ${state?.botName || config.botName || "Shahzad Zakhmi 007"}`,
      ].join("\n"),
    },
    { quoted: msg }
  );
  await sendLocalAudioFile(sock, chatId, OWNER_AUDIO, msg, false);
}

async function sendPairingCodeWithCopySupport(sock, chatId, msg, targetPhone, code) {
  const instructionsText = [
    "*WHATSAPP PAIRING CODE*",
    "",
    `*Number:* +${targetPhone}`,
    `*Code:* \`${code}\``,
    "",
    "1. Open WhatsApp on the target phone",
    "2. Go to *Linked Devices* > *Link a Device*",
    "3. Tap *Link with phone number instead*",
    `4. Enter code: *${code}*`,
  ].join("\n");

  const sentInteractive = await sock
    .sendMessage(
      chatId,
      {
        text: instructionsText,
        footer: "Tap below to copy pairing code",
        interactiveButtons: [
          {
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({
              display_text: `📋 Copy Code (${code})`,
              id: `copy_${code}`,
              copy_code: code,
            }),
          },
        ],
      },
      { quoted: msg }
    )
    .then(() => true)
    .catch(() => false);

  if (!sentInteractive) {
    await sock.sendMessage(chatId, { text: instructionsText }, { quoted: msg });
  }

  await sock.sendMessage(chatId, { text: code }).catch(() => {});
}

async function sendSingleMenuReply(sock, chatId, msg, state) {
  const menuText = buildCleanMenuCardText(state);
  const ctx = buildForwardedChannelContext();
  const dpUrl = getDpUrl();
  const prefixVal = state?.prefix || ".";

  const buttonPayload = {
    text: menuText,
    footer: `${state?.botName || "Shahzad Zakhmi 007"} • ${getMenuCommandCount()} Commands`,
    buttons: [
      {
        buttonId: `${prefixVal}allcmds`,
        buttonText: { displayText: "📜 All Commands" },
        type: 1,
      },
      {
        buttonId: `${prefixVal}owner`,
        buttonText: { displayText: "👑 Owner" },
        type: 1,
      },
    ],
    headerType: 1,
    contextInfo: ctx,
  };

  let sentMain = false;
  if (dpUrl) {
    sentMain = await sock
      .sendMessage(
        chatId,
        {
          image: { url: dpUrl },
          caption: menuText,
          footer: `${state?.botName || "Shahzad Zakhmi 007"} • Send ${prefixVal}allcmds for all commands`,
          buttons: buttonPayload.buttons,
          headerType: 4,
          contextInfo: ctx,
        },
        { quoted: msg }
      )
      .then(() => true)
      .catch(() => false);
  }

  if (!sentMain) {
    sentMain = await sock
      .sendMessage(chatId, buttonPayload, { quoted: msg })
      .then(() => true)
      .catch(() => false);
  }

  if (!sentMain) {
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
  }

  await sendLocalAudioFile(sock, chatId, MENU_AUDIO, msg, false);
}

async function executeFallbackCommandSafely(sock, chatId, msg, parsed, state) {
  const cmd = String(parsed?.command || "").toLowerCase();
  const rawArgs = String(parsed?.rawArgs || "").trim();

  if (cmd === "owner") {
    await sendOwnerReplyWithVoice(sock, chatId, msg, state);
    return true;
  }

  if (cmd === "weather") {
    const city = rawArgs || "Multan";
    try {
      const resp = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`);
      if (resp.ok) {
        const data = await resp.json();
        const cur = data?.current_condition?.[0];
        if (cur) {
          await sock.sendMessage(
            chatId,
            {
              text: [
                `*WEATHER — ${city.toUpperCase()}*`,
                `*Temp:* ${cur.temp_C}°C`,
                `*Condition:* ${cur.weatherDesc?.[0]?.value || "N/A"}`,
                `*Humidity:* ${cur.humidity}%`,
                `*Wind:* ${cur.windspeedKmph} km/h`,
              ].join("\n"),
            },
            { quoted: msg }
          );
          return true;
        }
      }
    } catch {}
    await sock.sendMessage(
      chatId,
      { text: `*WEATHER — ${city}*\n*Note:* Could not fetch weather right now.` },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "wiki") {
    if (!rawArgs) {
      await sock.sendMessage(chatId, { text: "Enter a topic, e.g. `.wiki Multan`." }, { quoted: msg });
      return true;
    }
    try {
      const resp = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(rawArgs)}`
      );
      if (resp.ok) {
        const j = await resp.json();
        if (j?.extract) {
          await sock.sendMessage(
            chatId,
            { text: `*WIKIPEDIA — ${String(j.title || rawArgs).toUpperCase()}*\n\n${j.extract}` },
            { quoted: msg }
          );
          return true;
        }
      }
    } catch {}
    await sock.sendMessage(
      chatId,
      { text: `*WIKIPEDIA — ${rawArgs}*\n*Note:* Summary not found.` },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "translate") {
    const parts = rawArgs.split(/\s+/);
    const targetLang = parts.length > 1 && /^[a-z]{2,5}$/i.test(parts[0]) ? parts[0] : "ur";
    const phrase = targetLang === parts[0] ? parts.slice(1).join(" ").trim() : rawArgs;
    if (!phrase) {
      await sock.sendMessage(
        chatId,
        { text: "Use `.tr ur Hello friend` or `.translate en Salam`." },
        { quoted: msg }
      );
      return true;
    }
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
        targetLang
      )}&dt=t&q=${encodeURIComponent(phrase)}`;
      const resp = await fetch(url);
      if (resp.ok) {
        const arr = await resp.json();
        const translated = Array.isArray(arr?.[0])
          ? arr[0].map((item) => item?.[0] || "").join("").trim()
          : "";
        if (translated) {
          await sock.sendMessage(
            chatId,
            { text: `*TRANSLATE (${targetLang.toUpperCase()})*\n\n${translated}` },
            { quoted: msg }
          );
          return true;
        }
      }
    } catch {}
    await sock.sendMessage(
      chatId,
      { text: "Translation service is busy right now." },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "tts") {
    const speakText = rawArgs || extractQuotedText(getQuotedFromMsg(msg)?.message);
    if (!speakText) {
      await sock.sendMessage(
        chatId,
        { text: "Enter text for voice, e.g. `.tts Shahzad MD is online`." },
        { quoted: msg }
      );
      return true;
    }
    try {
      const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
        speakText.slice(0, 200)
      )}&tl=en&client=tw-ob`;
      const resp = await fetch(ttsUrl);
      if (resp.ok) {
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.length > 300) {
          await sock.sendMessage(
            chatId,
            { audio: buf, mimetype: "audio/mpeg", ptt: true },
            { quoted: msg }
          );
          return true;
        }
      }
    } catch {}
    await sock.sendMessage(chatId, { text: "TTS audio could not be generated." }, { quoted: msg });
    return true;
  }

  if (cmd === "qr") {
    const content = rawArgs || "https://whatsapp.com";
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=512x512&data=${encodeURIComponent(
      content
    )}`;
    await sock
      .sendMessage(
        chatId,
        { image: { url: qrUrl }, caption: `*QR CODE*\n${content}` },
        { quoted: msg }
      )
      .catch(async () => {
        await sock.sendMessage(chatId, { text: `*QR LINK:* ${qrUrl}` }, { quoted: msg });
      });
    return true;
  }

  return false;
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
        reactionEmoji:
          liveRes.reactionEmoji || getReactionForCommand(parsed.command, parsed.rawCmd),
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
      reactionEmoji: cmdRes.reactionEmoji || getReactionForCommand(parsed.command, parsed.rawCmd),
    };
  }
  return cmdRes;
}

async function attachSocketEvents(sock, cleanNumber) {
  sock.ev.on("group-participants.update", async (ev) => {
    try {
      const chatId = ev?.id;
      const action = String(ev?.action || "").toLowerCase();
      const participants = Array.isArray(ev?.participants) ? ev.participants : [];
      if (!chatId || !chatId.endsWith("@g.us") || participants.length === 0) return;

      if (action === "add" && isGroupWelcomeActive(chatId)) {
        for (const p of participants) {
          const memberJid = typeof p === "string" ? p : p?.id || p?.jid || "";
          if (memberJid) {
            await sendGroupMemberWelcomeCard(sock, chatId, memberJid);
          }
        }
      } else if ((action === "remove" || action === "leave") && isGroupGoodbyeActive(chatId)) {
        for (const p of participants) {
          const memberJid = typeof p === "string" ? p : p?.id || p?.jid || "";
          if (memberJid) {
            await sendGroupMemberGoodbyeCard(sock, chatId, memberJid);
          }
        }
      }
    } catch {}
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        if (!markMessageOnce(msg.key.id, cleanNumber)) continue;

        const chatId = msg.key.remoteJid;
        if (
          !chatId ||
          chatId === "status@broadcast" ||
          msg.message.reactionMessage ||
          msg.message.protocolMessage
        )
          continue;

        if (hasViewOnceFlag(msg.message) || hasAnyMediaNode(msg.message)) {
          const prevList = recentViewOnceByChat.get(chatId) || [];
          const nextList = [
            { key: msg.key, message: msg.message, ts: Date.now() },
            ...prevList,
          ].slice(0, 25);
          recentViewOnceByChat.set(chatId, nextList);
        }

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
        const trimmedText = text.trim();
        const parsedDirect = parseCommand(trimmedText, state.prefix || ".");

        if (!parsedDirect && isChatAutoReactActive(chatId)) {
          await sock
            .sendMessage(chatId, { react: { text: getRandomAnyEmoji(), key: msg.key } })
            .catch(() => {});
        }

        if (!trimmedText && !hasMedia) continue;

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
          await reactToCommandMessage(sock, chatId, msg, parsedDirect);
          if (!isGroup) {
            await sock.sendMessage(
              chatId,
              { text: "Anti-link command only works in groups." },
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
                  "*ANTI-LINK ENABLED*",
                  "*1st Link:* Deleted + Warning (1/2)",
                  "*2nd Link:* Deleted + Removed from group",
                  "*Bypass:* Owner & Group Admins allowed",
                ].join("\n"),
              },
              { quoted: msg }
            );
          } else if (sub === "off" || sub === "disable") {
            antiLinkDisabledGroups.add(chatId);
            await sock.sendMessage(
              chatId,
              {
                text: "*ANTI-LINK DISABLED* for this group.\nUse `.on` or `.antilink on` to enable.",
              },
              { quoted: msg }
            );
          } else {
            const active = isGroupAntiLinkActive(chatId);
            await sock.sendMessage(
              chatId,
              {
                text: `*ANTI-LINK STATUS:* *${active ? "ON" : "OFF"}*\nUse \`.on\` or \`.off\` to toggle.`,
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

          await reactToCommandMessage(sock, chatId, msg, parsedDirect);

          if (parsedDirect.command === "react") {
            const sub = String(parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "enable") {
              autoReactAllMessages = true;
              autoReactDisabledChats.delete(chatId);
              await sock.sendMessage(
                chatId,
                {
                  text: `*AUTO REACT ENABLED* (${ALL_RANDOM_REACT_EMOJIS.length} Emojis)\nBot will now react with random emojis to messages.\nUse \`.react off\` to turn off.`,
                },
                { quoted: msg }
              );
            } else if (sub === "off" || sub === "disable") {
              autoReactAllMessages = false;
              autoReactDisabledChats.add(chatId);
              await sock.sendMessage(
                chatId,
                { text: "*AUTO REACT DISABLED*\nUse `.react on` to turn it back on." },
                { quoted: msg }
              );
            } else if (parsedDirect.rawArgs) {
              const targetKey = quotedMsg?.key || msg.key;
              await sock
                .sendMessage(chatId, { react: { text: parsedDirect.rawArgs, key: targetKey } })
                .catch(() => {});
            } else {
              const active = isChatAutoReactActive(chatId);
              await sock.sendMessage(
                chatId,
                {
                  text: `*AUTO REACT STATUS:* *${active ? "ON" : "OFF"}* (${ALL_RANDOM_REACT_EMOJIS.length} Emojis)\nUse \`.react on\` or \`.react off\` to toggle.`,
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "owner") {
            await sendOwnerReplyWithVoice(sock, chatId, msg, state);
            continue;
          }

          if (parsedDirect.command === "allcmds") {
            await sock.sendMessage(
              chatId,
              { text: buildFullCommandsListText(state) },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "dp") {
            const targetJid =
              resolveTargetJid(quotedMsg, mentionedJids, parsedDirect.rawArgs) ||
              (isGroup ? senderId : chatId);

            if (!targetJid || typeof sock.profilePictureUrl !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "Reply to a message or provide a number/mention with `.dp`." },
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
                  caption: `*PROFILE PICTURE*\n*User:* ${targetNum ? `@${targetNum}` : targetJid}`,
                  mentions: targetJid.endsWith("@s.whatsapp.net") ? [targetJid] : [],
                },
                { quoted: msg }
              );
            } catch {
              await sock.sendMessage(
                chatId,
                {
                  text: "Could not fetch profile picture (not set or restricted by privacy).",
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
            await handleMovieSearchDirect(sock, chatId, msg, parsedDirect.rawArgs);
            continue;
          }

          if (parsedDirect.command === "hack") {
            await simulatedHackScan(sock, chatId, msg, parsedDirect.rawArgs, quotedMsg, mentionedJids);
            continue;
          }

          if (parsedDirect.command === "password") {
            const pw = generateStrongPassword(parsedDirect.args[0]);
            await sock.sendMessage(chatId, { text: `*PASSWORD:* \`${pw}\`` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "flip") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "Enter text to flip, e.g. `.flip Shahzad`." },
                { quoted: msg }
              );
              continue;
            }
            const flipped = Array.from(src).reverse().join("");
            await sock.sendMessage(chatId, { text: `*FLIPPED*\n\n${flipped}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "define") {
            const word = String(parsedDirect.rawArgs || "").trim();
            if (!word) {
              await sock.sendMessage(
                chatId,
                { text: "Enter a word, e.g. `.define courage`." },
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
                    { text: `*DEFINE — ${word}*\n\n${defText}` },
                    { quoted: msg }
                  );
                  continue;
                }
              }
            } catch {}
            await sock.sendMessage(
              chatId,
              { text: `*DEFINE — ${word}*\n*Note:* Definition not found.` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "short") {
            const longUrl = String(parsedDirect.rawArgs || "").trim();
            if (!/^https?:\/\//i.test(longUrl)) {
              await sock.sendMessage(
                chatId,
                { text: "Provide a valid URL, e.g. `.short https://example.com`." },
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
                    { text: `*SHORT URL*\n${shortLink}` },
                    { quoted: msg }
                  );
                  continue;
                }
              }
            } catch {}
            await sock.sendMessage(chatId, { text: "Failed to shorten URL." }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "alive") {
            await sock.sendMessage(
              chatId,
              {
                text: [
                  "*BOT IS ONLINE*",
                  `*Bot:* ${state?.botName || "Shahzad Zakhmi 007"}`,
                  `*Owner:* +${getConfiguredOwnerNumber()}`,
                  `*Sessions:* ${getConnectedSessionCount()}`,
                  `*Uptime:* ${formatUptimeReadable(Date.now() - startTime)}`,
                  `*Mode:* ${getBotMode()}`,
                ].join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "runtime") {
            await sock.sendMessage(
              chatId,
              { text: `*UPTIME:* *${formatUptimeReadable(Date.now() - startTime)}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "jid") {
            const channelInfo = await resolveChannelJidInfo(sock, parsedDirect.rawArgs, quotedMsg);
            if (channelInfo) {
              await sock.sendMessage(
                chatId,
                {
                  text: channelInfo.channelJid
                    ? [
                        "*CHANNEL JID INFO*",
                        channelInfo.channelName ? `*Name:* ${channelInfo.channelName}` : "",
                        channelInfo.inviteCode ? `*Invite:* ${channelInfo.inviteCode}` : "",
                        `*Channel JID:* \`${channelInfo.channelJid}\``,
                      ]
                        .filter(Boolean)
                        .join("\n")
                    : [
                        "*CHANNEL JID NOT RESOLVED*",
                        channelInfo.inviteCode ? `*Invite:* ${channelInfo.inviteCode}` : "",
                        "*Note:* Channel JID could not be retrieved from WhatsApp metadata for this invite link.",
                      ]
                        .filter(Boolean)
                        .join("\n"),
                },
                { quoted: msg }
              );
              continue;
            }

            const targetJid =
              resolveTargetJid(quotedMsg, mentionedJids, parsedDirect.rawArgs) || chatId;
            await sock.sendMessage(
              chatId,
              { text: `*JID INFO*\n*Chat JID:* \`${chatId}\`\n*Target JID:* \`${targetJid}\`` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "tagadmin") {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "This command only works inside groups." },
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
                    ? `*GROUP ADMINS*\n*Note:* ${note}\n\n${jids
                        .map((j) => `- @${normalizeJidUser(j)}`)
                        .join("\n")}`
                    : "No group admins found.",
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
                { text: "Reply to a message with `.del` or `.delete`." },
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
                { text: `*MODE:* *${next}*\nOnly owner or allowed users can run commands.` },
                { quoted: msg }
              );
            } else if (arg === "public" || arg === "pub") {
              const next = setBotMode("PUBLIC");
              await sock.sendMessage(
                chatId,
                { text: `*MODE:* *${next}*\nCommands are open.` },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                {
                  text: `*CURRENT MODE:* *${getBotMode()}*\nUse \`.mode private\` or \`.mode public\`.`,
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
                  "*PONG*",
                  `*Latency:* ${latencyMs} ms`,
                  `*Uptime:* ${formatUptimeReadable(Date.now() - startTime)}`,
                  `*Mode:* ${getBotMode()}`,
                ].join("\n"),
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "time") {
            const nowStr = new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi" });
            await sock.sendMessage(chatId, { text: `*TIME (PKT):* *${nowStr}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "countdown") {
            const secs = Math.max(1, Math.min(60, Number(parsedDirect.args[0]) || 5));
            await sock.sendMessage(chatId, { text: `*COUNTDOWN:* *${secs}s*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "welcome") {
            const sub = String(parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "enable") {
              autoWelcomeEnabled = true;
              welcomeDisabledGroups.delete(chatId);
              await sock.sendMessage(
                chatId,
                { text: "*AUTO WELCOME ENABLED* for this group." },
                { quoted: msg }
              );
              continue;
            }
            if (sub === "off" || sub === "disable") {
              welcomeDisabledGroups.add(chatId);
              await sock.sendMessage(
                chatId,
                { text: "*AUTO WELCOME DISABLED* for this group." },
                { quoted: msg }
              );
              continue;
            }
            const targetJid =
              resolveTargetJid(quotedMsg, mentionedJids, "") || senderId || chatId;
            const customNote = String(parsedDirect.rawArgs || "").replace(/@\S+/g, "").trim();
            await sendGroupMemberWelcomeCard(sock, chatId, targetJid, msg, customNote);
            continue;
          }

          if (parsedDirect.command === "goodbye") {
            const sub = String(parsedDirect.args[0] || "").toLowerCase();
            if (sub === "on" || sub === "enable") {
              autoGoodbyeEnabled = true;
              goodbyeDisabledGroups.delete(chatId);
              await sock.sendMessage(
                chatId,
                { text: "*AUTO GOODBYE ENABLED* for this group." },
                { quoted: msg }
              );
              continue;
            }
            if (sub === "off" || sub === "disable") {
              goodbyeDisabledGroups.add(chatId);
              await sock.sendMessage(
                chatId,
                { text: "*AUTO GOODBYE DISABLED* for this group." },
                { quoted: msg }
              );
              continue;
            }
            const targetJid =
              resolveTargetJid(quotedMsg, mentionedJids, "") || senderId || chatId;
            const customNote = String(parsedDirect.rawArgs || "").replace(/@\S+/g, "").trim();
            await sendGroupMemberGoodbyeCard(sock, chatId, targetJid, msg, customNote);
            continue;
          }

          if (parsedDirect.command === "rules") {
            const meta = isGroup ? await fetchGroupMetaSafe(sock, chatId) : null;
            const gTitle = meta?.subject || "GROUP";
            await sock.sendMessage(
              chatId,
              {
                text: [
                  `*${String(gTitle).toUpperCase()} — RULES*`,
                  "",
                  "1. Respect all group members.",
                  "2. No spam or repeated flooding.",
                  "3. Do not share unauthorized group links.",
                  "4. Follow admin instructions.",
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
                  "*ADMIN REPORT*",
                  `*Reported By:* @${senderNum}`,
                  targetJid ? `*Target:* @${normalizeJidUser(targetJid)}` : "",
                  `*Reason:* ${reason}`,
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
                text: `*AFK SET*\n*User:* @${senderNum}\n*Reason:* ${reason}`,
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
                text: `*COMPLIMENT* ${targetJid ? `(@${normalizeJidUser(targetJid)})` : ""}\n\n${line}`,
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
                text: `*ROAST* ${targetJid ? `(@${normalizeJidUser(targetJid)})` : ""}\n\n${line}`,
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
                text: `*LOVE METER*\n*Target:* ${label}\n*Score:* *${score}%*`,
                mentions: targetJid ? [targetJid] : [],
              },
              { quoted: msg }
            );
            await sendLoveVoice(sock, chatId, msg).catch(() => {});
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
                text: `*IQ TEST*\n*User:* ${label}\n*Score:* *${iqVal}*`,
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
            await sock.sendMessage(chatId, { text: `*VIBE:* *${pickVibe}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "shayari") {
            const verse = SHAYARI_LIST[Math.floor(Math.random() * SHAYARI_LIST.length)];
            await sock.sendMessage(chatId, { text: `*SHAYARI*\n\n${verse}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "admins") {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "This command only works inside groups." },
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
                    ? `*GROUP ADMINS (${listLines.length})*\n\n${listLines.join("\n")}`
                    : "No group admins found.",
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
                { text: "This command only works inside groups." },
                { quoted: msg }
              );
              continue;
            }
            if (parsedDirect.command === "purgewarns") {
              for (const k of Array.from(groupWarnings.keys())) {
                if (k.startsWith(`${chatId}:`)) groupWarnings.delete(k);
              }
              await sock.sendMessage(chatId, { text: "*ALL GROUP WARNINGS CLEARED.*" }, { quoted: msg });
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
                  text: `*WARNINGS*\n*User:* @${targetNum}\n*Count:* *${currentCount}*`,
                  mentions: targetJid ? [targetJid] : [],
                },
                { quoted: msg }
              );
            } else if (parsedDirect.command === "resetwarn") {
              groupWarnings.set(mapKey, 0);
              await sock.sendMessage(
                chatId,
                {
                  text: `*WARNINGS RESET*\n*User:* @${targetNum}\n*Count:* *0*`,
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
                    "*WARNING*",
                    `*User:* @${targetNum}`,
                    `*Count:* *${nextCount}*`,
                    `*Reason:* ${reason}`,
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
                { text: "This command only works inside groups." },
                { quoted: msg }
              );
              continue;
            }
            const targetJid = resolveTargetJid(quotedMsg, mentionedJids, parsedDirect.rawArgs);
            if (!targetJid) {
              await sock.sendMessage(
                chatId,
                {
                  text: `Mention a user or reply to their message with \`.${parsedDirect.command}\`.`,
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
                    ? `*PROMOTED TO ADMIN:* @${normalizeJidUser(targetJid)}`
                    : `*DEMOTED FROM ADMIN:* @${normalizeJidUser(targetJid)}`,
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
                { text: "This command only works inside groups." },
                { quoted: msg }
              );
              continue;
            }
            const newSubject = String(parsedDirect.rawArgs || "").trim();
            if (!newSubject) {
              await sock.sendMessage(
                chatId,
                { text: "Provide a new group name, e.g. `.gname Shahzad VIP Group`." },
                { quoted: msg }
              );
              continue;
            }
            await sock.groupUpdateSubject(chatId, newSubject);
            await sock.sendMessage(
              chatId,
              { text: `*GROUP NAME UPDATED:* *${newSubject}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "gdesc") {
            if (!isGroup || typeof sock.groupUpdateDescription !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "This command only works inside groups." },
                { quoted: msg }
              );
              continue;
            }
            const newDesc = String(parsedDirect.rawArgs || "").trim();
            if (!newDesc) {
              await sock.sendMessage(
                chatId,
                { text: "Provide a new description, e.g. `.gdesc Welcome to our group`." },
                { quoted: msg }
              );
              continue;
            }
            await sock.groupUpdateDescription(chatId, newDesc);
            await sock.sendMessage(
              chatId,
              { text: "*GROUP DESCRIPTION UPDATED*" },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "invite") {
            if (!isGroup || typeof sock.groupInviteCode !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "This command only works inside groups." },
                { quoted: msg }
              );
              continue;
            }
            const code = await sock.groupInviteCode(chatId);
            await sock.sendMessage(
              chatId,
              { text: `*GROUP INVITE LINK*\nhttps://chat.whatsapp.com/${code}` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "lock" || parsedDirect.command === "unlock") {
            if (!isGroup || typeof sock.groupSettingUpdate !== "function") {
              await sock.sendMessage(
                chatId,
                { text: "This command only works inside groups." },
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
                    ? "*GROUP LOCKED:* Only admins can send messages."
                    : "*GROUP UNLOCKED:* All members can send messages.",
              },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "roll") {
            const maxVal = Math.max(2, Math.min(1000000, Number(parsedDirect.args[0]) || 100));
            const num = Math.floor(Math.random() * maxVal) + 1;
            await sock.sendMessage(chatId, { text: `*ROLL (1-${maxVal}):* *${num}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "rps") {
            const choice = String(parsedDirect.args[0] || "").toLowerCase();
            const valid = ["rock", "paper", "scissors"];
            if (!valid.includes(choice)) {
              await sock.sendMessage(
                chatId,
                { text: "Use `.rps rock`, `.rps paper`, or `.rps scissors`." },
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
                text: `*ROCK PAPER SCISSORS*\n*You:* ${choice}\n*Bot:* ${botPick}\n*Result:* *${outcome}*`,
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
                { text: "Ask a question, e.g. `.8ball Will I win today?`." },
                { quoted: msg }
              );
              continue;
            }
            const ans = EIGHT_BALL_ANSWERS[Math.floor(Math.random() * EIGHT_BALL_ANSWERS.length)];
            await sock.sendMessage(
              chatId,
              { text: `*8-BALL*\n*Question:* ${q}\n*Answer:* *${ans}*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "joke") {
            const j = JOKES_LIST[Math.floor(Math.random() * JOKES_LIST.length)];
            await sock.sendMessage(chatId, { text: `*JOKE*\n\n${j}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "motivate") {
            const mQuote = MOTIVATION_LIST[Math.floor(Math.random() * MOTIVATION_LIST.length)];
            await sock.sendMessage(chatId, { text: `*MOTIVATION*\n\n${mQuote}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "reverse") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "Enter text to reverse, e.g. `.reverse Shahzad`." },
                { quoted: msg }
              );
              continue;
            }
            const rev = Array.from(src).reverse().join("");
            await sock.sendMessage(chatId, { text: `*REVERSED*\n\n${rev}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "upper") {
            const src =
              String(parsedDirect.rawArgs || "").trim() || extractQuotedText(quotedMsg?.message);
            if (!src) {
              await sock.sendMessage(
                chatId,
                { text: "Enter text, e.g. `.upper hello world`." },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(
              chatId,
              { text: `*UPPERCASE*\n\n${src.toUpperCase()}` },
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
                { text: "Enter text, e.g. `.lower HELLO WORLD`." },
                { quoted: msg }
              );
              continue;
            }
            await sock.sendMessage(
              chatId,
              { text: `*LOWERCASE*\n\n${src.toLowerCase()}` },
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
                { text: "Enter text, e.g. `.len Shahzad MD`." },
                { quoted: msg }
              );
              continue;
            }
            const chars = Array.from(src).length;
            const words = src.trim().split(/\s+/).length;
            await sock.sendMessage(
              chatId,
              { text: `*TEXT LENGTH*\n*Characters:* *${chars}*\n*Words:* *${words}*` },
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
                { text: "Format: `.poll Question | Option 1 | Option 2`." },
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
                    { text: `*POLL:* *${question}*\n\n${optLines}` },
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
                { text: "Provide at least two choices, e.g. `.pick Tea | Coffee | Juice`." },
                { quoted: msg }
              );
              continue;
            }
            const picked = choices[Math.floor(Math.random() * choices.length)];
            await sock.sendMessage(chatId, { text: `*PICKED:* *${picked}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "ship") {
            if (!isGroup) {
              await sock.sendMessage(
                chatId,
                { text: "This command only works inside groups." },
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
                { text: "At least 2 participants are required in the group." },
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
                text: `*MATCH*\n*Pair:* @${normalizeJidUser(first)} & @${normalizeJidUser(
                  second
                )}\n*Compatibility:* *${pct}%*`,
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
              { text: `*RATING*\n*Topic:* ${topic}\n*Score:* *${score}/10*` },
              { quoted: msg }
            );
            continue;
          }

          if (parsedDirect.command === "fact") {
            const fact = FUN_FACTS[Math.floor(Math.random() * FUN_FACTS.length)];
            await sock.sendMessage(chatId, { text: `*FACT*\n\n${fact}` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "quote") {
            const qText = extractQuotedText(quotedMsg?.message);
            if (!qText) {
              await sock.sendMessage(
                chatId,
                { text: "Reply to a text message with `.q` or `.quote`." },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                { text: `*QUOTED TEXT*\n\n${qText}` },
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
                  "*CHAT & BOT INFO*",
                  "",
                  `*Title:* ${chatTitle}`,
                  `*Chat ID:* \`${chatId}\``,
                  isGroup ? `*Members:* ${memberCount}` : "",
                  `*Mode:* ${getBotMode()}`,
                  `*Uptime:* ${formatUptimeReadable(Date.now() - startTime)}`,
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
                { text: "Enter text to repeat, e.g. `.say Hello`." },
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
                { text: "Enter a valid expression, e.g. `.calc (25 + 15) * 2`." },
                { quoted: msg }
              );
            } else {
              await sock.sendMessage(
                chatId,
                {
                  text: `*CALCULATOR*\n*Expression:* ${parsedDirect.rawArgs}\n*Result:* *${ans}*`,
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "dice") {
            const roll = Math.floor(Math.random() * 6) + 1;
            await sock.sendMessage(chatId, { text: `*DICE:* *${roll}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "coin") {
            const side = Math.random() < 0.5 ? "HEADS" : "TAILS";
            await sock.sendMessage(chatId, { text: `*COIN:* *${side}*` }, { quoted: msg });
            continue;
          }

          if (parsedDirect.command === "vv" || parsedDirect.command === "viewone") {
            await handleRevealViewOnceDirect(sock, chatId, msg, quotedMsg || getQuotedFromMsg(msg));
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
                { text: "Enter a valid phone number, e.g. `.pair 923256326517`." },
                { quoted: msg }
              );
              continue;
            }

            try {
              const code = await requestRealWhatsAppPairingCode(targetPhone, { forceFresh: true });
              if (code === "ALREADY_CONNECTED") {
                await sock.sendMessage(
                  chatId,
                  {
                    text: [
                      "*ALREADY CONNECTED*",
                      `*Number:* +${targetPhone}`,
                      "This WhatsApp number is already linked to the bot.",
                    ].join("\n"),
                  },
                  { quoted: msg }
                );
              } else {
                await sendPairingCodeWithCopySupport(sock, chatId, msg, targetPhone, code);
              }
            } catch (pairErr) {
              await sock.sendMessage(
                chatId,
                {
                  text: `*Pairing Failed:* ${pairErr?.message || "Unable to generate pairing code."}`,
                },
                { quoted: msg }
              );
            }
            continue;
          }

          if (parsedDirect.command === "menu") {
            await sendSingleMenuReply(sock, chatId, msg, state);
            continue;
          }

          if (parsedDirect.command === "sticker" || parsedDirect.command === "vsticker") {
            await processMediaCommand(sock, chatId, msg, {
              tool: parsedDirect.command === "vsticker" ? "vs" : "s",
              quotedMsg: quotedMsg || getQuotedFromMsg(msg),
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

          const ranFallback = await executeFallbackCommandSafely(
            sock,
            chatId,
            msg,
            parsedDirect,
            state
          );
          if (ranFallback) continue;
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

        await sock
          .sendMessage(chatId, { react: { text: result.reactionEmoji || "⚡", key: msg.key } })
          .catch(() => {});

        if (result.type === "menu") {
          await sendSingleMenuReply(sock, chatId, msg, state);
          continue;
        }

        if (result.type === "owner_with_audio") {
          await sendOwnerReplyWithVoice(sock, chatId, msg, state);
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

function scheduleReconnectForNumber(cleanNumber, delayMs = 3000) {
  if (reconnectTimersByPhone.has(cleanNumber)) return;
  const timer = setTimeout(() => {
    reconnectTimersByPhone.delete(cleanNumber);
    startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
      lastConnectionError = err?.message || String(err);
      setSessionStatus(cleanNumber, "disconnected", { lastError: lastConnectionError });
    });
  }, delayMs);
  reconnectTimersByPhone.set(cleanNumber, timer);
}

async function startOrPairWhatsAppSession(
  phoneNumber,
  { wantCode = false, forceFresh = true } = {}
) {
  const cleanNumber = normalizePhone(phoneNumber);
  if (cleanNumber.length < 8 || cleanNumber.length > 15) {
    throw new Error("Enter a valid WhatsApp phone number with country code (8 to 15 digits).");
  }

  return withSessionLock(cleanNumber, async () => {
    const pendingTimer = reconnectTimersByPhone.get(cleanNumber);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      reconnectTimersByPhone.delete(cleanNumber);
    }

    const isNewSession = !activeSockets.has(cleanNumber) && !connectedNumbers.has(cleanNumber);
    if (isNewSession && activeSockets.size >= MAX_CONCURRENT_SESSIONS) {
      throw new Error(`Maximum concurrent session limit (${MAX_CONCURRENT_SESSIONS}) reached.`);
    }

    if (wantCode) {
      const now = Date.now();
      const lastReq = pairRateLimit.get(cleanNumber) || 0;
      if (now - lastReq < 4000) {
        throw new Error("Please wait 4 seconds before requesting another pairing code.");
      }
      pairRateLimit.set(cleanNumber, now);
    }

    const baileys = require("@whiskeysockets/baileys");
    const makeWASocket = baileys.default || baileys.makeWASocket;
    const {
      useMultiFileAuthState,
      fetchLatestBaileysVersion,
      DisconnectReason,
      makeCacheableSignalKeyStore,
    } = baileys;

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
        if (typeof existing.ws?.close === "function") existing.ws.close();
        existing.end(undefined);
      } catch {}
      activeSockets.delete(cleanNumber);
      setSessionStatus(cleanNumber, "disconnected");
    }

    const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
    const credsFile = path.join(sessionDir, "creds.json");
    let alreadyRegistered = false;
    try {
      if (fs.existsSync(credsFile)) {
        const parsedCreds = JSON.parse(fs.readFileSync(credsFile, "utf8"));
        alreadyRegistered = Boolean(parsedCreds?.registered);
      }
    } catch {}

    if (wantCode && forceFresh && !alreadyRegistered && fs.existsSync(sessionDir)) {
      fs.rmSync(sessionDir, { recursive: true, force: true });
    }
    fs.mkdirSync(sessionDir, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    setSessionStatus(cleanNumber, wantCode ? "pairing_pending" : "connecting", { lastError: null });

    const version = await getCachedBaileysVersion(fetchLatestBaileysVersion);
    const browserTuple = buildUniqueBrowserTuple(cleanNumber);

    const silentLogger = {
      level: "silent",
      trace: () => {},
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
      fatal: () => {},
      child: () => silentLogger,
    };

    const authConfig =
      typeof makeCacheableSignalKeyStore === "function"
        ? {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
          }
        : state;

    const genId = (socketGenerationByPhone.get(cleanNumber) || 0) + 1;
    socketGenerationByPhone.set(cleanNumber, genId);

    let resolveSocketReady;
    const socketReadyPromise = new Promise((resolve) => {
      resolveSocketReady = resolve;
    });

    const sock = makeWASocket({
      version,
      auth: authConfig,
      logger: silentLogger,
      printQRInTerminal: false,
      browser: browserTuple,
      qrTimeout: 60000,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 20000,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      generateHighQualityLinkPreview: false,
    });

    activeSockets.set(cleanNumber, sock);
    await attachSocketEvents(sock, cleanNumber);
    sock.ev.on("creds.update", async () => {
      await saveCreds();
      if (state?.creds?.registered) {
        registerSavedNumber(cleanNumber);
      }
    });

    sock.ev.on("connection.update", (update) => {
      if (socketGenerationByPhone.get(cleanNumber) !== genId) return;
      const { connection, lastDisconnect, qr } = update || {};
      if (qr || connection === "connecting") {
        resolveSocketReady(true);
      }
      if (connection === "open") {
        resolveSocketReady(true);
        lastConnectionError = null;
        antiLinkAutoEnabled = true;
        registerSavedNumber(cleanNumber);
        setSessionStatus(cleanNumber, "open", { lastError: null });
        console.log(
          `[ShahzadXMD] WhatsApp linked & open: +${cleanNumber} (Total: ${connectedNumbers.size})`
        );
      } else if (connection === "close") {
        resolveSocketReady(false);
        if (activeSockets.get(cleanNumber) === sock) {
          activeSockets.delete(cleanNumber);
        }
        const statusCode =
          lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
        const reasonText =
          lastDisconnect?.error?.message || `Disconnected (${statusCode || "unknown"})`;
        lastConnectionError = reasonText;
        console.log(`[ShahzadXMD] Socket closed (+${cleanNumber}):`, reasonText);

        if (statusCode === DisconnectReason?.loggedOut || statusCode === 401) {
          unregisterSavedNumber(cleanNumber);
          setSessionStatus(cleanNumber, "logged_out", { lastError: reasonText });
          fs.rmSync(sessionDir, { recursive: true, force: true });
          return;
        }

        setSessionStatus(cleanNumber, "disconnected", { lastError: reasonText });
        if (state?.creds?.registered) {
          const jitterDelay = 2500 + Math.floor(Math.random() * 2500);
          scheduleReconnectForNumber(cleanNumber, jitterDelay);
        }
      }
    });

    if (state?.creds?.registered) {
      registerSavedNumber(cleanNumber);
      return { code: "ALREADY_CONNECTED", status: sessionStatusByPhone.get(cleanNumber) };
    }
    if (!wantCode) {
      return { code: "STARTED", status: sessionStatusByPhone.get(cleanNumber) };
    }

    await withTimeout(socketReadyPromise, 15000, "Socket initialization timed out.").catch(() => {});
    await sleep(1200);

    if (sock.authState?.creds?.registered) {
      registerSavedNumber(cleanNumber);
      return { code: "ALREADY_CONNECTED", status: sessionStatusByPhone.get(cleanNumber) };
    }

    const rawCode = await withTimeout(
      sock.requestPairingCode(cleanNumber),
      25000,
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

async function requestRealWhatsAppPairingCode(phoneNumber, opts = {}) {
  const res = await startOrPairWhatsAppSession(phoneNumber, {
    wantCode: true,
    forceFresh: Boolean(opts.forceFresh ?? true),
  });
  return res.code;
}

async function restoreSavedSessions() {
  try {
    const candidatePhones = loadRegisteredNumbersRegistry();
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const phone = normalizePhone(entry.name);
      if (phone.length < 8) continue;

      const credsPath = path.join(SESSIONS_ROOT, entry.name, "creds.json");
      if (!fs.existsSync(credsPath)) continue;

      let isReg = false;
      try {
        const parsed = JSON.parse(fs.readFileSync(credsPath, "utf8"));
        isReg = Boolean(parsed?.registered);
      } catch {}

      if (isReg) {
        candidatePhones.add(phone);
      }
    }

    saveRegisteredNumbersRegistry(candidatePhones);

    const phonesList = Array.from(candidatePhones).slice(0, MAX_CONCURRENT_SESSIONS);
    const BATCH_SIZE = 15;
    for (let i = 0; i < phonesList.length; i += BATCH_SIZE) {
      const batch = phonesList.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map((phone) =>
          startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
            lastConnectionError = err?.message || String(err);
            setSessionStatus(phone, "disconnected", { lastError: lastConnectionError });
          })
        )
      );
      await sleep(600);
    }
  } catch (err) {
    lastConnectionError = err?.message || String(err);
  }
}

setInterval(() => {
  try {
    const regPhones = loadRegisteredNumbersRegistry();
    for (const phone of regPhones) {
      if (!activeSockets.has(phone) && !reconnectTimersByPhone.has(phone)) {
        const credsPath = path.join(SESSIONS_ROOT, phone, "creds.json");
        if (fs.existsSync(credsPath)) {
          scheduleReconnectForNumber(phone, 1500 + Math.floor(Math.random() * 2000));
        }
      }
    }
  } catch {}
}, 45000).unref();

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
    <div class="tag">NEON MATRIX • MULTI-SESSION ENGINE</div>
    <h1>SHAHZAD ZAKHMI 007</h1>
    <p class="sub">SHAHZAD MD — WhatsApp Pairing Portal (Capacity up to ${MAX_CONCURRENT_SESSIONS} Active Users)</p>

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
      <input id="phone" type="tel" autocomplete="off" placeholder="3067293211 or 923067293211" />
    </div>

    <button id="btn" type="button" class="btn-pair">⚡ Generate Pairing Code</button>
    <div id="out" class="result" style="display:none;"></div>

    <div class="footer-links">
      <a class="channel-btn" href="${getChannelUrl()}" target="_blank" rel="noopener noreferrer">
        Join WhatsApp Channel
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
      ownerNumber: getConfiguredOwnerNumber(),
      channelJid: getChannelJid(),
      connectedSessions: getConnectedSessionCount(),
      activeSockets: activeSockets.size,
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
      const result = await startOrPairWhatsAppSession(phone, { wantCode: true, forceFresh: true });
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
