const fs = require("fs");
const path = require("path");
const config = require("./config");
const { PersistentStore } = require("./store");

const defaultStore = new PersistentStore();

const MENU_AUDIO_FILE = process.env.MENU_AUDIO_FILE || "menu.mp3";
const OWNER_AUDIO_FILE = process.env.OWNER_AUDIO_FILE || "owner.mp3";

const SHAYARI_AUDIOS = String(process.env.SHAYARI_AUDIOS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const COMMAND_LIST = [
  "menu", "help", "ping", "alive", "owner", "pair", "jid", "me", "mode", "prefix",
  "status", "info", "stats", "uptime", "runtime", "version", "channel", "link", "dp", "cp",
  "desc", "logo", "emoji", "setmenu", "resetmenu", "voice", "tagvoice", "tagall", "hidetag", "rules",
  "setrules", "warn", "unwarn", "warncount", "kick", "ban", "unban", "block", "unblock", "promote",
  "demote", "mute", "unmute", "antilink", "setlink", "delink", "badword", "addbadword", "delbadword", "slowmode",
  "welcome", "goodbye", "setwelcome", "setgoodbye", "adminprotect", "ownerprotect", "trackadds", "topadds", "audit", "perm",
  "allow", "deny", "revoke", "tutorial", "guide", "cmdinfo", "allcmds", "searchcmd", "sticker", "s",
  "toimg", "mp3", "tts", "say", "shayari", "sad", "attitude", "saraiki", "urdu", "quote",
  "joke", "fact", "calc", "time", "date", "weather", "news", "yt", "ytmp3", "ytmp4",
  "tiktok", "ig", "fb", "igdl", "fbdl", "vv", "viewonce", "delete", "del", "pairstatus",
  "sessions", "reconnect", "restart", "shutdown", "setbotname", "setowner", "backup", "restore", "pingdb", "test"
];

function resolveMediaFile(fileName, options = {}) {
  const exclude = Array.isArray(options.exclude) ? options.exclude.filter(Boolean) : [];
  const searchDirs = [
    config.mediaDir,
    path.resolve(process.cwd(), "bot", "media"),
    path.resolve(process.cwd(), "media"),
    process.cwd(),
  ];

  const candidates = [];
  if (fileName) {
    if (path.isAbsolute(fileName) && fs.existsSync(fileName)) {
      return fileName;
    }
    candidates.push(fileName);
  }

  for (const dir of searchDirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      for (const f of candidates) {
        const full = path.join(dir, f);
        if (fs.existsSync(full) && fs.statSync(full).isFile() && !exclude.includes(path.basename(full))) {
          return full;
        }
      }
      const files = fs
        .readdirSync(dir)
        .filter((name) => /\.(opus|mp3|m4a|ogg|wav)$/i.test(name))
        .filter((name) => !exclude.includes(name))
        .map((name) => path.join(dir, name))
        .filter((full) => fs.statSync(full).isFile());
      if (files.length > 0) {
        return files[Math.floor(Math.random() * files.length)];
      }
    } catch {
      // Ignore unreadable directory
    }
  }
  return null;
}

function loadAudio(fileName, options = {}) {
  const fullPath = resolveMediaFile(fileName, options);
  if (!fullPath) return null;
  const ext = path.extname(fullPath).toLowerCase();
  const mimetype =
    ext === ".opus"
      ? "audio/ogg; codecs=opus"
      : ext === ".ogg"
      ? "audio/ogg"
      : ext === ".m4a"
      ? "audio/mp4"
      : ext === ".wav"
      ? "audio/wav"
      : "audio/mpeg";
  const ptt = ext === ".opus" || ext === ".ogg";
  return {
    audioPath: fullPath,
    fileName: path.basename(fullPath),
    mimetype,
    ptt,
  };
}

function formatMenuText(prefix, botName, ownerName) {
  const grouped = [];
  const chunkSize = 20;
  for (let i = 0; i < COMMAND_LIST.length; i += chunkSize) {
    const part = COMMAND_LIST.slice(i, i + chunkSize)
      .map((c) => `${prefix}${c}`) .join(", "); grouped.push(`*Section ${i / chunkSize + 1}:* ${part}`); }  return [ `*${botName}* (${config.version})`, `Owner: *${ownerName}*`,
    `Total Commands: *${COMMAND_LIST.length}*`, `Channel: ${config.officialChannelUrl}`,
    `Channel JID: ${config.channelJid}`, "", ...grouped, ].join("\n"); }  function extractTargetUser(args = [], mentioned = [], quotedSender = "") { if (Array.isArray(mentioned) && mentioned.length > 0) return mentioned[0]; if (quotedSender) return quotedSender; const raw = String(args[0] \vert{}\vert{} "").replace(/[^0-9]/g, ""); return raw ? `${raw}@s.whatsapp.net` : "";
}

function isOwnerSender(senderId = "", fromMe = false) {
  if (fromMe) return true;
  const num = String(senderId || "").split("@")[0].replace(/[^0-9]/g, "");
  if (!num) return false;
  return config.ownerNumbers.includes(num);
}

function handleCommand(input = {}, store = defaultStore) {
  const state = store.getState();
  const prefix = String(input.prefix || state.prefix || config.prefix || ".");
  const rawText = String(input.text || input.body || "").trim();
  const chatId = String(input.chatId || input.from || "unknown@s.whatsapp.net");
  const senderId = String(input.senderId || input.sender || "");
  const fromMe = Boolean(input.fromMe);
  const mentioned = Array.isArray(input.mentioned) ? input.mentioned : [];
  const quotedSender = String(input.quotedSender || "");

  if (!rawText.startsWith(prefix)) {
    return { handled: false, reason: "no_prefix" };
  }

  const withoutPrefix = rawText.slice(prefix.length).trim();
  if (!withoutPrefix) {
    return { handled: false, reason: "empty_command" };
  }

  const parts = withoutPrefix.split(/\s+/);
  const cmd = String(parts[0] || "").toLowerCase();
  const args = parts.slice(1);
  const argText = withoutPrefix.slice(parts[0].length).trim();

  if (state.mode === "PRIVATE" && !isOwnerSender(senderId, fromMe)) {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `🔒 Bot currently *PRIVATE* mode mein
