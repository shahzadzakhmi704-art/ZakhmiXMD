try {
  require("dotenv").config();
} catch (_) {
  // dotenv is optional if environment variables are already injected by the host
}

const config = {
  botName: process.env.BOT_NAME || "Shahzad Zakhmi 007",
  ownerName: process.env.OWNER_NAME || "Shahzad MD",
  ownerNumber: process.env.OWNER_NUMBER || "923256326517",
  dashboardName: process.env.DASHBOARD_NAME || "Shahzad MD",
  prefix: (process.env.BOT_PREFIX || ".").trim() || ".",
  version: process.env.BOT_VERSION || "007 V1.0",
  defaultMode: (process.env.DEFAULT_MODE || "PUBLIC").toUpperCase() === "PRIVATE" ? "PRIVATE" : "PUBLIC",
  officialChannelUrl:
    process.env.OFFICIAL_CHANNEL_URL ||
    "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z",
  officialDpUrl:
    process.env.OFFICIAL_DP_URL ||
    "https://raw.githubusercontent.com/shahzadzakhmi704-art/EMMYHENZ-V1/refs/heads/main/file_0000000059b481fabc23573e8a45dfd1.png",
  channelJid: process.env.CHANNEL_JID || "120363431725172035@newsletter",
  databaseUrl: process.env.DATABASE_URL || "",
  redisUrl: process.env.REDIS_URL || "",
  pairApiKey: process.env.PAIR_API_KEY || "",
  port: Number(process.env.PORT || 8080),
};

module.exports = config;
