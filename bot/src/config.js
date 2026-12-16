const path = require("path");

const envBool = (val, fallback = false) => {
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(val).trim().toLowerCase());
};

const envNum = (val, fallback) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const ownerNumbers = String(process.env.OWNER_NUMBERS || process.env.OWNER_NUMBER || "")
  .split(",")
  .map((s) => s.replace(/[^0-9]/g, "").trim())
  .filter(Boolean);

const config = {
  botName: String(process.env.BOT_NAME || "Shahzad Zakhmi 007").trim(),
  ownerName: String(process.env.OWNER_NAME || "Shahzad MD").trim(),
  dashboardName: String(process.env.DASHBOARD_NAME || "Shahzad MD").trim(),
  prefix: String(process.env.BOT_PREFIX || ".").trim() || ".",
  version: String(process.env.BOT_VERSION || "007 V1.0").trim(),
  defaultMode: String(process.env.DEFAULT_MODE || "PUBLIC").trim().toUpperCase() === "PRIVATE"
    ? "PRIVATE"
    : "PUBLIC",

  officialChannelUrl: String(
    process.env.OFFICIAL_CHANNEL_URL || "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22"
  ).trim(),
  officialDpUrl: String(
    process.env.OFFICIAL_DP_URL ||
      "https://raw.githubusercontent.com/shahzadzakhmi704-art/ZakhmiXMD/refs/heads/main/design_03_panel_2.png"
  ).trim(),
  channelJid: String(process.env.CHANNEL_JID || "120363412390960714@newsletter").trim(),

  port: envNum(process.env.PORT, 8080),
  pairApiKey: String(process.env.PAIR_API_KEY || process.env.PAIRING_API_KEY || "").trim(),

  databaseUrl: String(process.env.DATABASE_URL || "").trim(),
  redisUrl: String(process.env.REDIS_URL || "").trim(),
  whatsappApiKey: String(process.env.WHATSAPP_API_KEY || "").trim(),
  whatsappPhoneNumberId: String(process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
  openaiApiKey: String(process.env.OPENAI_API_KEY || "").trim(),

  ownerNumbers,
  dataDir: path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data")),
  sessionsDir: path.resolve(process.env.SESSIONS_DIR || path.join(process.cwd(), "sessions")),
  mediaDir: path.resolve(process.env.MEDIA_DIR || path.join(process.cwd(), "bot", "media")),
  autoReconnect: envBool(process.env.AUTO_RECONNECT, true),
  logLevel: String(process.env.LOG_LEVEL || "silent").trim(),
};

module.exports = config;
