const MENU_THEMES = {
  neon: {
    top: "╔═══════════════════════════════╗",
    bot: "╚═══════════════════════════════╝",
    bar: "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  },
  royal: {
    top: "❖ ═══════════════════════════ ❖",
    bot: "❖ ═══════════════════════════ ❖",
    bar: "✦ ─────────────────────────── ✦",
  },
  dark: {
    top: "█▀▀▀▀▀▀▀ SHAHZAD XMD ▀▀▀▀▀▀▀█",
    bot: "█▄▄▄▄▄▄▄ 007 ENGINE ▄▄▄▄▄▄▄█",
    bar: "▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪",
  },
};

const COMMAND_ICONS = {
  menu: "📜",
  theme: "🎨",
  mode: "⚙️",
  ping: "🏓",
  alive: "💚",
  runtime: "⏱️",
  owner: "👑",
  pair: "🔐",
  react: "⚡",
  on: "🔒",
  off: "🔓",
  antilink: "🔗",
  tagall: "📣",
  hidetag: "📢",
  tagadmin: "👮",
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
  sticker: "🎨",
  vsticker: "🔊",
  toimg: "🖼️",
  mp3: "🎧",
  vv: "👁️",
  play: "🎵",
  song: "🎶",
  weather: "🌤️",
  wiki: "📖",
  translate: "🌐",
  tts: "🗣️",
  qr: "📱",
  calc: "🧮",
  password: "🔑",
  shayari: "🖋️",
  joke: "😄",
  fact: "💡",
  motivate: "🔥",
  love: "❤️",
  iq: "🧠",
  vibe: "✨",
  roast: "🔥",
  compliment: "🌸",
  dice: "🎲",
  coin: "🪙",
  roll: "🎯",
  rps: "✊",
  "8ball": "🎱",
  pick: "🎯",
  poll: "📊",
  ship: "💘",
  rate: "⭐",
  hack: "👾",
  movie: "🎬",
  define: "📘",
  short: "🔗",
  jid: "🆔",
  dp: "🖼️",
  info: "ℹ️",
  delete: "🗑️",
  say: "🗣️",
  reverse: "🔁",
  upper: "🔠",
  lower: "🔡",
  length: "📏",
  time: "🕰️",
  countdown: "⏳",
  welcome: "👋",
  goodbye: "👋",
  rules: "📌",
  report: "🚨",
  afk: "💤",
  quote: "💬",
};

function formatUptime(ms = 0) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}h ${m}m ${s}s`;
}

function buildDynamicMenu({
  commands = [],
  prefix = ".",
  mode = "PUBLIC",
  theme = "neon",
  botName = "Shahzad Zakhmi 007",
  ownerName = "Shahzad MD",
  uptimeMs = 0,
}) {
  const th = MENU_THEMES[theme] || MENU_THEMES.neon;
  const cmdLines = commands.map(
    (cmd) => `• *${prefix}${cmd}* ${COMMAND_ICONS[cmd] || "⚡"}`
  );

  return [
    th.top,
    `    ✦ *${String(botName).toUpperCase()}* (${String(theme).toUpperCase()}) ✦`,
    th.bot,
    "",
    `╭─ *BOT STATUS* ───────────────`,
    `│ 👑 *Owner*    : ${ownerName}`,
    `│ ⚡ *Commands* : ${commands.length}`,
    `│ ⏱️ *Uptime*   : ${formatUptime(uptimeMs)}`,
    `│ 🌐 *Mode*     : ${String(mode).toLowerCase()}`,
    `│ 🔣 *Prefix*   : ${prefix}`,
    `╰──────────────────────────────`,
    "",
    `📜 *COMMANDS LIST (${commands.length})*`,
    th.bar,
    ...cmdLines,
    th.bar,
    `🎨 *Themes:* .theme neon | royal | dark`,
    `⚡ *Created by Shahzad Zakhmi* 👑`,
  ].join("\n");
}

module.exports = {
  MENU_THEMES,
  COMMAND_ICONS,
  formatUptime,
  buildDynamicMenu,
};
