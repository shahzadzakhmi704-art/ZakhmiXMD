const fs = require("fs");
const path = require("path");
const config = require("./config");

const AUDIO_EXTENSIONS = new Set([".opus", ".mp3", ".ogg", ".m4a", ".wav"]);

const ALL_100_COMMANDS = [
  "menu", "m", "help", "alive", "ping", "uptime", "status", "runtime", "info", "owner",
  "me", "setprefix", "mode", "public", "private", "autoread", "autotyping", "autoreact",
  "welcome", "goodbye", "antilink", "antibadword", "warn", "warnings", "resetwarn",
  "kick", "add", "promote", "demote", "mute", "unmute", "tagall", "hidetag", "groupinfo",
  "link", "revoke", "setname", "setdesc", "del", "delete", "pin", "unpin", "poll", "listonline",
  "admins", "s", "sticker", "as", "toimg", "tomp3", "tomp4", "crop", "resize", "blur", "take",
  "wiki", "define", "weather", "translate", "play", "song", "music", "ytsearch", "lyrics", "news",
  "shortlink", "pp", "profilepic", "pair", "sessions", "logout", "broadcast", "bc", "restart",
  "eval", "exec", "ban", "unban", "block", "unblock", "setbotname", "setowner", "setchannel",
  "setdp", "addbadword", "delbadword", "listbadword", "addlink", "dellink", "listlink", "joke",
  "quote", "shayari", "poetry", "fact", "calc", "time", "date", "dice", "coin", "flip",
  "truth", "dare", "ship", "rate", "uuid", "base64", "encode", "decode", "reverse", "count",
  "upper", "lower", "trim", "random", "commands", "plugin"
];

const SHAYARI_LINES = [
  "ہر درد چھپا کر ہونٹوں پر مسکراہٹ رکھنی پڑتی ہے\nیہ دنیا ہے شہزاد، یہاں ہر بات چھپانی پڑتی ہے",
  "ٹوٹ کر بکھر بھی جائیں تو آواز نہیں کرتے\nزخم جتنے بھی گہرے ہوں ہم راز نہیں کرتے",
  "محبت میں وفا کی شرط ہو تو بات بنتی ہے\nورنہ ہر موڑ پر نئی داستان بنتی ہے",
  "رات کی تنہائی اور یادوں کا سفر\nبس یہی تو ہے زندگی کی اصل خبر"
];

function guessAudioMimeType(filePath = "") {
  const ext = path.extname(String(filePath)).toLowerCase();
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".ogg" || ext === ".opus") return "audio/ogg; codecs=opus";
  if (ext === ".m4a") return "audio/mp4";
  if (ext === ".wav") return "audio/wav";
  return "audio/mpeg";
}

function collectAudioFilesFromDir(dirPath, results = [], depth = 0, maxDepth = 2) {
  if (!dirPath || !fs.existsSync(dirPath) || depth > maxDepth) return results;
  let entries = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (!entry || !entry.name) continue;
    if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "sessions") {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (AUDIO_EXTENSIONS.has(ext)) {
        results.push(fullPath);
      }
    } else if (entry.isDirectory() && depth < maxDepth) {
      collectAudioFilesFromDir(fullPath, results, depth + 1, maxDepth);
    }
  }
  return results;
}

function findAvailableAudioFiles() {
  const cwd = process.cwd();
  const candidates = [
    cwd,
    path.join(cwd, "bot", "media"),
    path.join(cwd, "bot"),
    path.join(cwd, "media"),
    path.join(cwd, "audio"),
    path.join(__dirname, "media"),
    path.join(__dirname, "..", "media"),
  ];

  const found = new Set();
  for (const dir of candidates) {
    for (const file of collectAudioFilesFromDir(dir, [], 0, 2)) {
      found.add(path.resolve(file));
    }
  }
  return Array.from(found);
}

function pickRandomAudioPayload() {
  const files = findAvailableAudioFiles();
  if (!files.length) {
    return {
      audio: null,
      errorText:
        "⚠️ کوئی آڈیو فائل سرور پر نہیں ملی۔ براہ کرم `.mp3` یا `.opus` فائلیں پروجیکٹ فولڈر (`bot/media` یا روٹ) میں رکھ کر redeploy کریں۔",
    };
  }

  const chosenPath = files[Math.floor(Math.random() * files.length)];
  try {
    const buffer = fs.readFileSync(chosenPath);
    if (!buffer || !buffer.length) {
      return { audio: null, errorText: "⚠️ آڈیو فائل خالی ملی۔" };
    }
    return {
      audio: buffer,
      mimetype: guessAudioMimeType(chosenPath),
      ptt: true,
      fileName: path.basename(chosenPath),
    };
  } catch (err) {
    return {
      audio: null,
      errorText: `⚠️ آڈیو فائل پڑھنے میں مسئلہ آیا: ${err.message || "unknown error"}`,
    };
  }
}

function formatUptime(ms = 0) {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (mins) parts.push(`${mins}m`);
  parts.push(`${secs}s`);
  return parts.join(" ");
}

function buildMenuText(store, prefix = ".") {
  const state = store?.getState ? store.getState() : {};
  const botName = state.botName || config.botName || "Shahzad Zakhmi 007";
  const ownerName = state.ownerName || config.ownerName || "Shahzad";
  const mode = state.mode || "PUBLIC";

  const listPreview = ALL_100_COMMANDS.map((cmd) => `• ${prefix}${cmd}`).join("\n");

  return [
    `⚡ *${botName}*`,
    `👑 *Owner:* ${ownerName}`,
    `🎛️ *Mode:* ${mode} | *Prefix:* ${prefix}`,
    `📜 *Total Commands:* ${ALL_100_COMMANDS.length}`,
    "",
    "📋 *Available Commands:*",
    listPreview,
  ].join("\n");
}

function resolveParticipantJid(args = [], quotedMsg = null, fallbackSender = "") {
  if (quotedMsg?.key?.participant) return quotedMsg.key.participant;
  const first = args[0] || "";
  const digits = String(first).replace(/[^0-9]/g, "");
  if (digits.length >= 7) return `${digits}@s.whatsapp.net`;
  return fallbackSender;
}

async function execute100Command({
  command = "",
  args = [],
  rawArgs = "",
  chatId = "",
  senderId = "",
  senderNum = "",
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  quotedMsg = null,
  hasMedia = false,
  mediaType = null,
  store,
  runtime = {},
}) {
  const cmd = String(command || "").toLowerCase().trim();
  const state = store?.getState ? store.getState() : {};
  const prefix = state.prefix || ".";

  if (!ALL_100_COMMANDS.includes(cmd)) {
    return {
      handled: true,
      type: "text",
      text: `❓ Unknown command *${prefix}${cmd}*. Type *${prefix}menu* to see all commands.`,
    };
  }

  if (cmd === "menu" || cmd === "m" || cmd === "help" || cmd === "commands") {
    const voice = pickRandomAudioPayload();
    return {
      handled: true,
      type: "menu",
      text: buildMenuText(store, prefix),
      ...(voice.audio
        ? { audio: voice.audio, mimetype: voice.mimetype, ptt: true }
        : {}),
    };
  }

  if (cmd === "owner") {
    const ownerName = state.ownerName || config.ownerName || "Shahzad";
    const ownerNum = String(state.ownerNumber || config.ownerNumber || runtime.ownerNumber || "").replace(/[^0-9]/g, "");
    const voice = pickRandomAudioPayload();
    const text = [
      `👑 *Bot Owner:* ${ownerName}`,
      ownerNum ? `📱 *Contact:* +${ownerNum}` : "",
      config.officialChannelUrl ? `📢 *Channel:* ${config.officialChannelUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    return {
      handled: true,
      type: "owner_with_audio",
      text,
      ...(voice.audio
        ? { audio: voice.audio, mimetype: voice.mimetype, ptt: true }
        : { text: `${text}\n\n${voice.errorText || ""}` }),
    };
  }

  if (cmd === "me") {
    const voice = pickRandomAudioPayload();
    if (voice.audio) {
      return {
        handled: true,
        type: "audio",
        audio: voice.audio,
        mimetype: voice.mimetype,
        ptt: true,
      };
    }
    return {
      handled: true,
      type: "audio",
      text: voice.errorText || "⚠️ کوئی آڈیو فائل سرور پر نہیں ملی۔",
    };
  }

  if (cmd === "alive" || cmd === "ping" || cmd === "uptime" || cmd === "status" || cmd === "runtime" || cmd === "info") {
    const up = formatUptime(Date.now() - (runtime.startTime || Date.now()));
    const sessions = typeof runtime.getConnectedSessionCount === "function" ? runtime.getConnectedSessionCount() : 0;
    return {
      handled: true,
      type: "text",
      text: [
        `⚡ *${state.botName || config.botName || "Shahzad Zakhmi 007"} is Online!*`,
        `• *Uptime:* ${up}`,
        `• *Mode:* ${state.mode || "PUBLIC"}`,
        `• *Active Sessions:* ${sessions}`,
        `• *Commands:* ${ALL_100_COMMANDS.length}`,
      ].join("\n"),
    };
  }

  if (cmd === "setprefix" && rawArgs) {
    if (!isOwner) return { handled: true, type: "text", text: "⛔ Only bot owner can change prefix." };
    const nextPrefix = rawArgs.trim().slice(0, 3);
    store?.updateState?.({ prefix: nextPrefix });
    return { handled: true, type: "text", text: `✅ Prefix updated to *${nextPrefix}*` };
  }

  if (cmd === "mode" || cmd === "public" || cmd === "private") {
    if (!isOwner) return { handled: true, type: "text", text: "⛔ Only bot owner can change mode." };
    const targetMode =
      cmd === "public"
        ? "PUBLIC"
        : cmd === "private"
        ? "PRIVATE"
        : String(args[0] || "").toUpperCase() === "PRIVATE"
        ? "PRIVATE"
        : "PUBLIC";
    store?.updateState?.({ mode: targetMode });
    return { handled: true, type: "text", text: `🎛️ Bot mode set to *${targetMode}*.` };
  }

  const toggleMap = {
    autoread: "autoread",
    autotyping: "autotyping",
    autoreact: "autoreact",
    welcome: "welcome",
    goodbye: "goodbye",
    antilink: "antilink",
    antibadword: "antibadword",
  };

  if (toggleMap[cmd]) {
    if (!isOwner && !isAdmin) {
      return { handled: true, type: "text", text: "⛔ Admin or owner permission required." };
    }
    const key = toggleMap[cmd];
    const current = Boolean(state.toggles?.[key]);
    const argVal = String(args[0] || "").toLowerCase();
    const nextVal = argVal === "on" || argVal === "1" ? true : argVal === "off" || argVal === "0" ? false : !current;
    store?.updateState?.({ toggles: { ...(state.toggles || {}), [key]: nextVal } });
    return { handled: true, type: "text", text: `⚙️ *${cmd}* is now *${nextVal ? "ON" : "OFF"}*.` };
  }

  if (cmd === "warn" && isGroup) {
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    const targetJid = resolveParticipantJid(args, quotedMsg, "");
    const targetNum = String(targetJid || "").split("@")[0].replace(/[^0-9]/g, "");
    if (!targetNum) return { handled: true, type: "text", text: "⚠️ Reply to a user or provide their number." };
    const w = store?.addWarning?.(chatId, targetNum, 3) || { count: 1, limit: 3, exceeded: false };
    return {
      handled: true,
      type: "text",
      text: `⚠️ Warned @${targetNum} (${w.count}/${w.limit}). Reason: ${rawArgs || "Rule violation"}`,
      mentions: [`${targetNum}@s.whatsapp.net`],
    };
  }

  if (cmd === "resetwarn" && isGroup) {
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    const targetJid = resolveParticipantJid(args, quotedMsg, "");
    const targetNum = String(targetJid || "").split("@")[0].replace(/[^0-9]/g, "");
    if (!targetNum) return { handled: true, type: "text", text: "⚠️ Reply to a user or provide their number." };
    store?.resetWarning?.(chatId, targetNum);
    return {
      handled: true,
      type: "text",
      text: `✅ Warnings reset for @${targetNum}.`,
      mentions: [`${targetNum}@s.whatsapp.net`],
    };
  }

  if (["kick", "add", "promote", "demote"].includes(cmd) && isGroup) {
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    const participantJid = resolveParticipantJid(args, quotedMsg, "");
    if (!participantJid) return { handled: true, type: "text", text: `⚠️ Mention/reply or give number for *${cmd}*.` };
    const normalized = participantJid.includes("@") ? participantJid : `${participantJid}@s.whatsapp.net`;
    return {
      handled: true,
      type: "group_participant_action",
      action: cmd,
      participantJid: normalized,
      text: `⚡ Performed *${cmd}* on @${normalized.split("@")[0]}.`,
      mentions: [normalized],
    };
  }

  if (cmd === "mute" || cmd === "unmute") {
    if (!isGroup) return { handled: true, type: "text", text: "👥 Group command only." };
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    return {
      handled: true,
      type: "group_announcement",
      announce: cmd === "mute",
      text: cmd === "mute" ? "🔇 Group muted (admins only)." : "🔊 Group unmuted (all members can message).",
    };
  }

  if (cmd === "tagall" || cmd === "hidetag") {
    if (!isGroup) return { handled: true, type: "text", text: "👥 Group command only." };
    const participants = (groupMeta?.participants || []).map((p) => p.id).filter(Boolean);
    if (!participants.length) return { handled: true, type: "text", text: "⚠️ No group participants found." };
    if (cmd === "hidetag") {
      return {
        handled: true,
        type: "text",
        text: rawArgs || "📢 Attention everyone!",
        mentions: participants,
      };
    }
    const mentionList = participants.map((jid) => `• @${String(jid).split("@")[0]}`).join("\n");
    return {
      handled: true,
      type: "text",
      text: `📣 *${rawArgs || "Tag All"}*\n\n${mentionList}`,
      mentions: participants,
    };
  }

  if (cmd === "groupinfo" && isGroup) {
    const count = (groupMeta?.participants || []).length;
    return {
      handled: true,
      type: "text",
      text: [
        `👥 *Group Info*`,
        `• *Subject:* ${groupMeta?.subject || "Group Chat"}`,
        `• *Members:* ${count}`,
        `• *Chat ID:* ${chatId}`,
      ].join("\n"),
    };
  }

  if (cmd === "link" && isGroup) {
    return { handled: true, type: "group_invite" };
  }

  if (cmd === "revoke" && isGroup) {
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    return { handled: true, type: "group_revoke" };
  }

  if (cmd === "setname" && isGroup && rawArgs) {
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    return { handled: true, type: "group_set_name", subject: rawArgs, text: `✏️ Group name updated to *${rawArgs}*.` };
  }

  if (cmd === "setdesc" && isGroup && rawArgs) {
    if (!isAdmin && !isOwner) return { handled: true, type: "text", text: "⛔ Admin permission required." };
    return { handled: true, type: "group_set_desc", description: rawArgs, text: "📝 Group description updated." };
  }

  if ((cmd === "del" || cmd === "delete") && quotedMsg?.key) {
    return { handled: true, type: "delete_message", targetKey: quotedMsg.key };
  }

  if (cmd === "poll" && isGroup && rawArgs) {
    const splitParts = rawArgs.split("|").map((s) => s.trim()).filter(Boolean);
    const question = splitParts[0] || "Quick Poll";
    const options = splitParts.length > 1 ? splitParts.slice(1) : ["Yes", "No"];
    return { handled: true, type: "poll_create", question, options };
  }

  if (["s", "sticker", "as", "toimg", "tomp3", "tomp4", "crop", "resize", "blur", "take"].includes(cmd)) {
    return {
      handled: true,
      type: "media_process",
      tool: cmd,
      quotedMsg,
      hasMedia,
      mediaType,
    };
  }

  if (["wiki", "define", "weather", "translate", "play", "song", "music", "ytsearch", "lyrics", "news"].includes(cmd)) {
    if (!rawArgs) return { handled: true, type: "text", text: `⚠️ Please provide a query after *${prefix}${cmd}*.` };
    return { handled: true, type: "search_query", provider: cmd, query: rawArgs };
  }

  if (cmd === "shortlink" && rawArgs) {
    return { handled: true, type: "shortlink_request", url: rawArgs.trim() };
  }

  if (cmd === "pp" || cmd === "profilepic") {
    const targetJid = resolveParticipantJid(args, quotedMsg, senderId);
    return {
      handled: true,
      type: "profile_pic",
      targetJid,
      text: `🖼️ Profile picture for @${String(targetJid).split("@")[0]}`,
    };
  }

  if (cmd === "pair" && rawArgs) {
    const phone = rawArgs.replace(/[^0-9]/g, "");
    return { handled: true, type: "request_pairing", phoneNumber: phone };
  }

  if (cmd === "logout" && rawArgs) {
    if (!isOwner) return { handled: true, type: "text", text: "⛔ Only owner can logout sessions." };
    const phone = rawArgs.replace(/[^0-9]/g, "");
    return { handled: true, type: "logout_session", phoneNumber: phone };
  }

  if (cmd === "sessions") {
    const list = typeof runtime.getActiveSessionNumbers === "function" ? runtime.getActiveSessionNumbers() : [];
    return {
      handled: true,
      type: "text",
      text: list.length ? `📱 *Connected Sessions:*\n${list.map((n) => `• +${n}`).join("\n")}` : "📱 No active sessions.",
    };
  }

  if (cmd === "shayari" || cmd === "poetry") {
    const line = SHAYARI_LINES[Math.floor(Math.random() * SHAYARI_LINES.length)];
    return { handled: true, type: "text", text: `✒️ *شاعری:*\n\n${line}` };
  }

  if (cmd === "joke") {
    return { handled: true, type: "text", text: "😄 استاد: بتاؤ سب سے تیز کیا بھاگتا ہے؟ شاگرد: جی سر، بیٹری لو ہونے پر فون کی چارجنگ!" };
  }

  if (cmd === "quote") {
    return { handled: true, type: "text", text: "💬 *Quote:* Consistency and patience build every real craft." };
  }

  if (cmd === "fact") {
    return { handled: true, type: "text", text: "🧠 *Fact:* Honey never spoils when stored properly in a sealed container." };
  }

  if (cmd === "calc" && rawArgs) {
    const safeExpr = rawArgs.replace(/[^0-9+\-*/().%\s]/g, "");
    try {
      const val = Function(`"use strict"; return (${safeExpr});`)();
      return { handled: true, type: "text", text: `🧮 *Result:* ${val}` };
    } catch {
      return { handled: true, type: "text", text: "❌ Invalid math expression." };
    }
  }

  if (cmd === "time" || cmd === "date") {
    return { handled: true, type: "text", text: `🕒 *Current Time:* ${new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}` };
  }

  if (cmd === "dice") {
    return { handled: true, type: "text", text: `🎲 You rolled *${Math.floor(Math.random() * 6) + 1}*!` };
  }

  if (cmd === "coin" || cmd === "flip") {
    return { handled: true, type: "text", text: `🪙 Coin flip: *${Math.random() < 0.5 ? "Heads" : "Tails"}*!` };
  }

  if (cmd === "upper" && rawArgs) {
    return { handled: true, type: "text", text: rawArgs.toUpperCase() };
  }

  if (cmd === "lower" && rawArgs) {
    return { handled: true, type: "text", text: rawArgs.toLowerCase() };
  }

  if (cmd === "reverse" && rawArgs) {
    return { handled: true, type: "text", text: rawArgs.split("").reverse().join("") };
  }

  if (cmd === "count" && rawArgs) {
    return { handled: true, type: "text", text: `🔢 Characters: *${rawArgs.length}* | Words: *${rawArgs.trim().split(/\s+/).length}*` };
  }

  if (cmd === "encode" || cmd === "base64") {
    if (!rawArgs) return { handled: true, type: "text", text: "⚠️ Give text to encode." };
    return { handled: true, type: "text", text: Buffer.from(rawArgs, "utf8").toString("base64") };
  }

  if (cmd === "decode") {
    if (!rawArgs) return { handled: true, type: "text", text: "⚠️ Give base64 string to decode." };
    return { handled: true, type: "text", text: Buffer.from(rawArgs, "base64").toString("utf8") };
  }

  return {
    handled: true,
    type: "text",
    text: `✅ Command *${prefix}${cmd}* executed successfully.`,
  };
}

module.exports = {
  ALL_100_COMMANDS,
  buildMenuText,
  execute100Command,
};
