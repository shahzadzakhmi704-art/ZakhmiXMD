const config = require("./config");
const { handleMeCommand } = require("./commands/me");
const { handleToggleCommand } = require("./commands/toggles");
const { handleModeCommand } = require("./commands/mode");
const { handleModerationCommand } = require("./commands/moderation");

const startTime = Date.now();
let totalCommandsExecuted = 0;

function formatUptime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function buildMainMenu({
  totalUsers = 0,
  activeSessions = 0,
  serverStatus = "Online",
  mode = config.defaultMode,
}) {
  return [
    "👑✨ شہزاد زخمی 007 ✨👑",
    "",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "",
    "💜 SHAHZAD MD 💜",
    "",
    "🌹 Welcome To My Official Bot 🌹",
    "",
    "🟢 Bot Status: Online",
    `⏰ Bot Uptime: ${formatUptime(Date.now() - startTime)}`,
    `👥 Total Users: ${totalUsers}`,
    `🔗 Active Sessions: ${activeSessions}`,
    `⚡ Total Commands: ${totalCommandsExecuted}`,
    `🌐 Server Status: ${serverStatus}`,
    `🔐 Public / Private Mode: ${mode}`,
    `💎 Version: ${config.version}`,
    "",
    "🌹 نام سے نہیں، اپنے انداز سے پہچانے جاتے ہیں",
    "👑 شہزاد زخمی جہاں جائیں، یاد رہ جاتے ہیں۔",
    "",
    "📢 Official WhatsApp Channel:",
    config.officialChannelUrl,
  ].join("\n");
}

function parseCommand(rawText, prefix = config.prefix) {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(prefix)) return null;

  const withoutPrefix = trimmed.slice(prefix.length).trim();
  if (!withoutPrefix) return null;

  const parts = withoutPrefix.split(/\s+/);
  const command = parts[0].toLowerCase();
  const args = parts.slice(1);

  return { command, args, raw: trimmed };
}

async function handleIncomingMessage({
  text,
  senderId,
  chatId,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  stats = {},
  userSettings = {},
  modSettings = {},
}) {
  const parsed = parseCommand(text, config.prefix);
  if (!parsed) {
    return { handled: false };
  }

  totalCommandsExecuted += 1;

  if (parsed.command === "menu" || parsed.command === "m") {
    return {
      handled: true,
      type: "menu",
      imageUrl: config.officialDpUrl,
      channelJid: config.channelJid,
      channelUrl: config.officialChannelUrl,
      text: buildMainMenu(stats),
      to: chatId,
      senderId,
      isGroup,
    };
  }

  if (parsed.command === "ping") {
    return {
      handled: true,
      type: "text",
      text: `🏓 Pong! ${config.botName} is active.`,
      to: chatId,
    };
  }

  if (parsed.command === "me") {
    return handleMeCommand({
      args: parsed.args,
      userSettings,
      chatId,
      senderId,
    });
  }

  const modeRes = await handleModeCommand({
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    userSettings,
  });
  if (modeRes && modeRes.handled) return modeRes;

  const toggleRes = await handleToggleCommand({
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
  });
  if (toggleRes && toggleRes.handled) return toggleRes;

  const modRes = await handleModerationCommand({
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    isGroup,
    isOwner,
    isAdmin,
    groupMeta,
    modSettings,
  });
  if (modRes && modRes.handled) return modRes;

  return {
    handled: true,
    type: "text",
    text: `⚙️ کمانڈ "${config.prefix}${parsed.command}" موصول ہوئی۔ اگلے مرحلے میں اس کا ہینڈلر بھی شامل کر دیا جائے گا۔`,
    to: chatId,
  };
}

if (require.main === module) {
  console.log(`${config.botName} (${config.version}) initialized.`);
}

module.exports = {
  config,
  buildMainMenu,
  parseCommand,
  handleIncomingMessage,
  formatUptime,
};
