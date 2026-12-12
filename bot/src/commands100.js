const os = require("os");
const fs = require("fs");
const path = require("path");

const MENU_AUDIO_FILE = "AUD-20261212-WA0052.mp3";
const OWNER_AUDIO_FILE = "AUD-20261212-WA0051.mp3";
const OWNER_NUMBER = "+92 329 8538273";

const SHAYARI_AUDIOS = [
  "AUD-20261212-WA0031.opus",
  "AUD-20261212-WA0032.opus",
  "AUD-20261212-WA0033.opus",
  "AUD-20261212-WA0034.opus",
  "AUD-20261212-WA0035.opus",
  "AUD-20261212-WA0036.opus",
  "AUD-20261212-WA0037.opus",
  "AUD-20261212-WA0038.opus",
  "AUD-20261212-WA0039.opus",
  "AUD-20261212-WA0040.opus",
  "AUD-20261212-WA0041.opus",
  "AUD-20261212-WA0042.opus",
  "AUD-20261212-WA0043.opus",
  "AUD-20261212-WA0044.opus",
  "AUD-20261212-WA0045.opus",
  "AUD-20261212-WA0046.opus",
  "شہزاد_زخمی.MP3",
];

function getCandidateDirs() {
  return Array.from(
    new Set([
      process.cwd(),
      __dirname,
      path.resolve(__dirname, ".."),
      path.resolve(__dirname, "../.."),
      path.resolve(__dirname, "../../.."),
      path.join(process.cwd(), "bot"),
      path.join(process.cwd(), "bot", "media", "shayari_audio"),
      path.join(process.cwd(), "media", "shayari_audio"),
      path.join(__dirname, "media", "shayari_audio"),
    ])
  );
}

function findFileCaseInsensitive(dirPath, targetName) {
  try {
    if (!dirPath || !fs.existsSync(dirPath)) return null;
    const direct = path.join(dirPath, targetName);
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) {
      return direct;
    }
    const lowerTarget = String(targetName || "").toLowerCase();
    const entries = fs.readdirSync(dirPath);
    const matched = entries.find((name) => name.toLowerCase() === lowerTarget);
    if (matched) {
      const candidate = path.join(dirPath, matched);
      if (fs.statSync(candidate).isFile()) return candidate;
    }
  } catch (_) {
    // ignore read errors
  }
  return null;
}

function findAnyAudioFallback(excludeNames = []) {
  const blocked = new Set(excludeNames.map((n) => String(n || "").toLowerCase()));
  const dirs = getCandidateDirs();
  for (const dir of dirs) {
    try {
      if (!dir || !fs.existsSync(dir)) continue;
      const entries = fs.readdirSync(dir);
      const audioFiles = entries.filter((name) => {
        const lower = name.toLowerCase();
        if (blocked.has(lower)) return false;
        return (
          lower.endsWith(".opus") ||
          lower.endsWith(".mp3") ||
          lower.endsWith(".ogg") ||
          lower.endsWith(".m4a") ||
          lower.endsWith(".wav")
        );
      });
      if (audioFiles.length) {
        const chosen = audioFiles[Math.floor(Math.random() * audioFiles.length)];
        const full = path.join(dir, chosen);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return full;
        }
      }
    } catch (_) {
      // ignore read errors
    }
  }
  return null;
}

function resolveAudioPath(fileName, { allowFallback = false, excludeNames = [] } = {}) {
  const cleanName = String(fileName || "").trim();
  const dirs = getCandidateDirs();

  if (cleanName) {
    for (const dir of dirs) {
      const found = findFileCaseInsensitive(dir, cleanName);
      if (found) return found;
    }
  }

  if (allowFallback) {
    return findAnyAudioFallback(excludeNames);
  }

  return null;
}

function getAudioPayload(fileName, opts = {}) {
  const resolved = resolveAudioPath(fileName, opts);
  if (!resolved) return null;

  const isMp3 = resolved.toLowerCase().endsWith(".mp3");
  const mimetype = isMp3 ? "audio/mpeg" : "audio/ogg; codecs=opus";
  return {
    filePath: resolved,
    fileName: path.basename(resolved),
    audio: fs.readFileSync(resolved),
    mimetype,
    ptt: true,
  };
}

const COMMAND_CATEGORIES = [
  {
    key: "main",
    title: "MAIN & STATUS",
    emoji: "👑",
    commands: ["menu", "m", "help", "ping", "alive", "plugin", "status", "uptime", "runtime", "owner"],
  },
  {
    key: "account",
    title: "ACCOUNT & PROFILE",
    emoji: "👤",
    commands: ["me", "profile", "dp", "jid", "id", "pair", "sessions", "logout", "mode", "users"],
  },
  {
    key: "group",
    title: "GROUP MANAGEMENT",
    emoji: "👥",
    commands: ["tagall", "hidetag", "tagadmins", "admins", "members", "groupinfo", "grouplink", "revoke", "setname", "setdesc"],
  },
  {
    key: "admin",
    title: "ADMIN TOOLS",
    emoji: "🛡️",
    commands: ["kick", "add", "promote", "demote", "warn", "warnings", "resetwarn", "mute", "unmute", "delete"],
  },
  {
    key: "security",
    title: "SECURITY & MODERATION",
    emoji: "🔒",
    commands: ["antilink", "antibadword", "antispam", "antiflood", "antivirus", "antifake", "addbadword", "delbadword", "badwordlist", "allowlink"],
  },
  {
    key: "auto",
    title: "AUTOMATIC FEATURES",
    emoji: "🤖",
    commands: ["welcome", "goodbye", "autoreact", "autoread", "autoreply", "antidelete", "antiview", "autosticker", "autotyping", "autobio"],
  },
  {
    key: "media",
    title: "STICKER & MEDIA",
    emoji: "🎨",
    commands: ["s", "sticker", "as", "toimg", "tomp4", "tomp3", "take", "crop", "resize", "blur"],
  },
  {
    key: "search",
    title: "MUSIC & SEARCH",
    emoji: "🎵",
    commands: ["play", "song", "music", "ytsearch", "lyrics", "weather", "translate", "wiki", "define", "news"],
  },
  {
    key: "owner",
    title: "OWNER SETTINGS",
    emoji: "⚙️",
    commands: ["public", "private", "allow", "disallow", "blockuser", "unblockuser", "settings", "setprefix", "setnamebot", "setowner"],
  },
  {
    key: "utility",
    title: "UTILITIES",
    emoji: "🧰",
    commands: ["calc", "time", "date", "count", "quote", "fact", "shortlink", "qr", "poll", "report"],
  },
];

const ALL_100_COMMANDS = COMMAND_CATEGORIES.flatMap((c) => c.commands);
const COMMAND_SET = new Set(ALL_100_COMMANDS);

const OWNER_ONLY_COMMANDS = new Set([
  "pair",
  "sessions",
  "logout",
  "mode",
  "users",
  "public",
  "private",
  "allow",
  "disallow",
  "blockuser",
  "unblockuser",
  "settings",
  "setprefix",
  "setnamebot",
  "setowner",
]);

const GROUP_ADMIN_COMMANDS = new Set([
  "tagall",
  "hidetag",
  "tagadmins",
  "grouplink",
  "revoke",
  "setname",
  "setdesc",
  "kick",
  "add",
  "promote",
  "demote",
  "warn",
  "resetwarn",
  "mute",
  "unmute",
  "delete",
  "antilink",
  "antibadword",
  "antispam",
  "antiflood",
  "antivirus",
  "antifake",
  "addbadword",
  "delbadword",
  "allowlink",
  "welcome",
  "goodbye",
  "poll",
]);

const QUOTES = [
  "Discipline turns short bursts of effort into lasting results.",
  "Keep your tools clean, your logs honest, and your errors clear.",
  "Small reliable steps beat complex broken shortcuts every time.",
];

const FACTS = [
  "WhatsApp multi-device sessions use Signal protocol keys to maintain end-to-end encryption.",
  "A persistent process manager like PM2 or systemd keeps long-running Node.js bots alive across reboots.",
  "Validating user input at every boundary prevents malformed commands and unexpected crashes.",
];

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${days}d ${hours}h ${mins}m ${secs}s`;
}

function formatRam() {
  const rssMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);
  const totalGb = (os.totalmem() / (1024 * 1024 * 1024)).toFixed(2);
  return `${rssMb} MB / ${totalGb} GB`;
}

function safeEvalMath(expr) {
  const clean = String(expr || "").replace(/\s+/g, "");
  if (!clean || !/^[0-9+\-*/().%^]+$/.test(clean)) {
    throw new Error("Only numbers and basic math operators (+ - * / % ^ ( )) are allowed.");
  }
  const normalized = clean.replace(/\^/g, "**");
  // eslint-disable-next-line no-new-func
  const fn = new Function(`"use strict"; return (${normalized});`);
  const val = fn();
  if (typeof val !== "number" || !Number.isFinite(val)) {
    throw new Error("Math expression did not evaluate to a finite number.");
  }
  return val;
}

function buildMenuText({
  botName = "Shahzad Zakhmi 007",
  ownerName = "Shahzad MD",
  prefix = ".",
  mode = "PUBLIC",
  uptimeMs = 0,
  connectedSessions = 0,
  socketConnected = false,
}) {
  const lines = [
    `👑 *SHAHZAD ZAKHMI 007* 👑`,
    `🤖 *Bot:* ${botName}`,
    `👤 *Owner:* ${ownerName}`,
    `⚡ *Prefix:* \`${prefix}\` | *Mode:* ${mode}`,
    `⏱️ *Uptime:* ${formatDuration(uptimeMs)}`,
    `🔌 *Socket:* ${socketConnected ? "Connected" : "Standby / Disconnected"} (${connectedSessions} active)`,
    `📊 *Total Commands:* ${ALL_100_COMMANDS.length}`,
    "════════════════════════════",
  ];

  for (const cat of COMMAND_CATEGORIES) {
    lines.push("");
    lines.push(`${cat.emoji} *${cat.title}*`);
    for (const cmd of cat.commands) {
      lines.push(`• ${prefix}${cmd}`);
    }
  }

  lines.push("");
  lines.push("════════════════════════════");
  lines.push("✨ *Powered by SHAHZAD ZAKHMI 007*");
  return lines.join("\n");
}

function checkPermission({ command, isOwner, isAdmin, senderNum, state }) {
  if (state.blockedUsers.includes(senderNum) && !isOwner) {
    return { allowed: false, reason: "🚫 You are blocked from using this bot." };
  }
  if (state.mode === "PRIVATE" && !isOwner && !state.allowedUsers.includes(senderNum)) {
    return { allowed: false, reason: "🔐 Bot is currently in PRIVATE mode. Only the owner can run commands." };
  }
  if (OWNER_ONLY_COMMANDS.has(command) && !isOwner) {
    return { allowed: false, reason: `👑 Command \`${command}\` is restricted to the bot owner.` };
  }
  if (GROUP_ADMIN_COMMANDS.has(command) && !isOwner && !isAdmin) {
    return { allowed: false, reason: `🛡️ Command \`${command}\` requires group admin or owner privileges.` };
  }
  return { allowed: true };
}

async function execute100Command({
  command,
  args = [],
  rawArgs = "",
  chatId,
  senderId,
  senderNum = "",
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  quotedMsg = null,
  hasMedia = false,
  mediaType = null,
  mediaBuffer = null,
  store,
  runtime = {},
}) {
  const cmd = String(command || "").toLowerCase();
  if (!COMMAND_SET.has(cmd)) {
    return { handled: false };
  }

  const state = store.getState();
  const perm = checkPermission({ command: cmd, isOwner, isAdmin, senderNum, state });
  if (!perm.allowed) {
    return { handled: true, type: "text", to: chatId, text: perm.reason };
  }

  store.incrementCommandCount(cmd);

  const prefix = state.prefix || ".";
  const botName = state.botName || "Shahzad Zakhmi 007";
  const ownerName = state.ownerName || "Shahzad MD";
  const ownerNumber = runtime.ownerNumber || OWNER_NUMBER;
  const uptimeMs = Date.now() - (runtime.startTime || Date.now());
  const connectedSessions = typeof runtime.getConnectedSessionCount === "function"
    ? runtime.getConnectedSessionCount()
    : 0;
  const socketConnected = Boolean(runtime.socketConnected);

  // 1-10 MAIN & STATUS
  if (cmd === "menu" || cmd === "m" || cmd === "help") {
    const menuAudio = getAudioPayload(MENU_AUDIO_FILE, { allowFallback: false });
    return {
      handled: true,
      type: "menu",
      to: chatId,
      text: buildMenuText({
        botName,
        ownerName,
        prefix,
        mode: state.mode,
        uptimeMs,
        connectedSessions,
        socketConnected,
      }),
      ...(menuAudio
        ? {
            audio: menuAudio.audio,
            mimetype: menuAudio.mimetype,
            ptt: menuAudio.ptt,
            fileName: menuAudio.fileName,
          }
        : {}),
    };
  }

  if (cmd === "ping") {
    const t0 = runtime.receivedAt || Date.now();
    const latency = Math.max(1, Date.now() - t0);
    return { handled: true, type: "text", to: chatId, text: `⚡ *Pong!* Response time: ${latency} ms` };
  }

  if (cmd === "alive" || cmd === "runtime") {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `🟢 *${botName}* is alive!\n⏱️ Runtime: ${formatDuration(uptimeMs)}\n💾 RAM: ${formatRam()}`,
    };
  }

  if (cmd === "uptime") {
    return { handled: true, type: "text", to: chatId, text: `⏱️ *Uptime:* ${formatDuration(uptimeMs)}` };
  }

  if (cmd === "plugin" || cmd === "status") {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: [
        `🩺 *${botName} — System Status*`,
        `• *Process:* Running (PID ${process.pid})`,
        `• *WhatsApp Socket:* ${socketConnected ? "Connected" : "Not Connected"}`,
        `• *Connected Sessions:* ${connectedSessions}`,
        `• *Mode:* ${state.mode} | *Prefix:* \`${prefix}\``,
        `• *Uptime:* ${formatDuration(uptimeMs)}`,
        `• *RAM Usage:* ${formatRam()}`,
        `• *Storage:* Persistent JSON (${path.basename(store.filePath)})`,
        `• *Last Error:* ${runtime.lastError || "None"}`,
      ].join("\n"),
    };
  }

  if (cmd === "owner") {
    const ownerAudio = getAudioPayload(OWNER_AUDIO_FILE, { allowFallback: false });
    const ownerText = [
      `👑 *OWNER DETAILS*`,
      `• *Owner Name:* ${ownerName}`,
      `• *Owner Number:* ${ownerNumber}`,
      `• *Bot Name:* ${botName}`,
    ].join("\n");

    return {
      handled: true,
      type: ownerAudio ? "owner_with_audio" : "text",
      to: chatId,
      text: ownerText,
      ownerName,
      ownerNumber,
      ...(ownerAudio
        ? {
            audio: ownerAudio.audio,
            mimetype: ownerAudio.mimetype,
            ptt: ownerAudio.ptt,
            fileName: ownerAudio.fileName,
          }
        : {}),
    };
  }

  // 11-20 ACCOUNT & PROFILE
  if (cmd === "me") {
    const pickedFile = SHAYARI_AUDIOS.length
      ? SHAYARI_AUDIOS[Math.floor(Math.random() * SHAYARI_AUDIOS.length)]
      : "";
    const audioPayload = getAudioPayload(pickedFile, {
      allowFallback: true,
      excludeNames: [MENU_AUDIO_FILE, OWNER_AUDIO_FILE],
    });

    if (!audioPayload) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `⚠️ Audio file not found: \`${pickedFile}\``,
      };
    }

    return {
      handled: true,
      type: "audio",
      to: chatId,
      fileName: audioPayload.fileName,
      audio: audioPayload.audio,
      mimetype: audioPayload.mimetype,
      ptt: audioPayload.ptt,
      mentions: senderId ? [senderId] : [],
    };
  }

  if (cmd === "profile") {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `🪪 *Profile Info*\n• *Number:* +${senderNum || "unknown"}\n• *Chat:* ${isGroup ? "Group" : "Private"}\n• *Bot Mode:* ${state.mode}`,
    };
  }

  if (cmd === "dp") {
    const targetJid = quotedMsg?.key?.participant || quotedMsg?.key?.remoteJid || senderId;
    return {
      handled: true,
      type: "profile_pic",
      targetJid,
      to: chatId,
      text: `🖼️ Fetching profile picture for @${String(targetJid || "").split("@")[0]}...`,
    };
  }

  if (cmd === "jid") {
    return { handled: true, type: "text", to: chatId, text: `🆔 *Chat JID:* \`${chatId}\`` };
  }

  if (cmd === "id") {
    return { handled: true, type: "text", to: chatId, text: `🆔 *Sender JID:* \`${senderId}\`` };
  }

  if (cmd === "pair") {
    const num = String(args[0] || "").replace(/[^0-9]/g, "");
    if (num.length < 8 || num.length > 15) {
      return { handled: true, type: "text", to: chatId, text: `📲 Usage: \`${prefix}pair 923001234567\`` };
    }
    if (isGroup) {
      return { handled: true, type: "text", to: chatId, text: "🔒 For security, send `.pair <number>` in a private chat with the bot." };
    }
    return {
      handled: true,
      type: "request_pairing",
      phoneNumber: num,
      to: chatId,
      text: `🔄 Requesting real WhatsApp pairing code for +${num}...`,
    };
  }

  if (cmd === "sessions") {
    const list = typeof runtime.getActiveSessionNumbers === "function" ? runtime.getActiveSessionNumbers() : [];
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `📱 *Connected Sessions (${list.length}):*\n${list.length ? list.map((n) => `• +${n}`).join("\n") : "No live sockets connected."}`,
    };
  }

  if (cmd === "logout") {
    const targetNum = String(args[0] || runtime.sessionNumber || "").replace(/[^0-9]/g, "");
    if (!targetNum) {
      return { handled: true, type: "text", to: chatId, text: `⚠️ Specify a session number: \`${prefix}logout 923001234567\`` };
    }
    return {
      handled: true,
      type: "logout_session",
      phoneNumber: targetNum,
      to: chatId,
      text: `🚪 Logging out session +${targetNum}...`,
    };
  }

  if (cmd === "mode") {
    const nextMode = String(args[0] || "").toUpperCase();
    if (nextMode !== "PUBLIC" && nextMode !== "PRIVATE") {
      return { handled: true, type: "text", to: chatId, text: `🔐 Usage: \`${prefix}mode public\` or \`${prefix}mode private\`` };
    }
    store.setMode(nextMode);
    return { handled: true, type: "text", to: chatId, text: `🔐 Bot mode updated to *${nextMode}*.` };
  }

  if (cmd === "users") {
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: [
        "👥 *Access Control Lists*",
        `✅ Allowed (${state.allowedUsers.length}): ${state.allowedUsers.length ? state.allowedUsers.join(", ") : "None"}`,
        `🚫 Blocked (${state.blockedUsers.length}): ${state.blockedUsers.length ? state.blockedUsers.join(", ") : "None"}`,
      ].join("\n"),
    };
  }

  // 21-30 GROUP MANAGEMENT
  if (["tagall", "hidetag", "tagadmins", "admins", "members", "groupinfo", "grouplink", "revoke", "setname", "setdesc"].includes(cmd)) {
    if (!isGroup) {
      return { handled: true, type: "text", to: chatId, text: "⚠️ This command only works inside a WhatsApp group." };
    }
    const participants = Array.isArray(groupMeta.participants) ? groupMeta.participants : [];
    const adminIds = participants
      .filter((p) => p.admin === "admin" || p.admin === "superadmin" || p.isAdmin)
      .map((p) => p.id)
      .filter(Boolean);
    const allIds = participants.map((p) => p.id).filter(Boolean);

    if (cmd === "admins") {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `🛡️ *Group Admins (${adminIds.length}):*\n${adminIds.map((id) => `• @${id.split("@")[0]}`).join("\n") || "None"}`,
        mentions: adminIds,
      };
    }

    if (cmd === "members") {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `👥 *Total Members:* ${allIds.length}`,
      };
    }

    if (cmd === "groupinfo") {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: [
          "📌 *Group Information*",
          `• *Subject:* ${groupMeta.subject || "Group"}`,
          `• *Members:* ${allIds.length}`,
          `• *Admins:* ${adminIds.length}`,
          `• *JID:* \`${chatId}\``,
        ].join("\n"),
      };
    }

    if (cmd === "tagall" || cmd === "hidetag") {
      const msgBody = rawArgs || "Attention everyone!";
      const mentionLines = allIds
        .map((id, idx) => {
          const num = String(id).split("@")[0].split(":")[0];
          return `${idx + 1}. @${num}`;
        })
        .join("\n");
      const mentionText = cmd === "hidetag" ? "" : `\n\n${mentionLines}`;
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `📣 *${groupMeta.subject || "Group"}*\n💬 ${msgBody}${mentionText}`,
        mentions: allIds,
      };
    }

    if (cmd === "tagadmins") {
      const msgBody = rawArgs || "Admins attention!";
      const adminLines = adminIds
        .map((id, idx) => {
          const num = String(id).split("@")[0].split(":")[0];
          return `${idx + 1}. @${num}`;
        })
        .join("\n");
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `🛡️ *Admins Notice*\n💬 ${msgBody}\n\n${adminLines}`,
        mentions: adminIds,
      };
    }

    if (cmd === "grouplink") {
      return { handled: true, type: "group_invite", to: chatId, text: "🔗 Fetching group invite link..." };
    }

    if (cmd === "revoke") {
      return { handled: true, type: "group_revoke", to: chatId, text: "♻️ Revoking group invite link..." };
    }

    if (cmd === "setname") {
      if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `✏️ Usage: \`${prefix}setname New Group Name\`` };
      return { handled: true, type: "group_set_name", subject: rawArgs, to: chatId, text: `✏️ Updating group name to *${rawArgs}*...` };
    }

    if (cmd === "setdesc") {
      if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `📝 Usage: \`${prefix}setdesc New description\`` };
      return { handled: true, type: "group_set_desc", description: rawArgs, to: chatId, text: "📝 Updating group description..." };
    }
  }

  // 31-40 ADMIN TOOLS
  if (["kick", "add", "promote", "demote", "warn", "warnings", "resetwarn", "mute", "unmute", "delete"].includes(cmd)) {
    if (cmd === "warnings") {
      const chatWarns = state.warnings[chatId] || {};
      const entries = Object.entries(chatWarns);
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: entries.length
          ? `⚠️ *Warnings in this chat:*\n${entries.map(([u, c]) => `• ${u}: ${c}`).join("\n")}`
          : "✅ No warnings recorded in this chat.",
      };
    }

    if (!isGroup && cmd !== "delete") {
      return { handled: true, type: "text", to: chatId, text: "⚠️ This admin tool is for groups." };
    }

    const mentioned = quotedMsg?.key?.participant || (args[0] ? `${args[0].replace(/[^0-9]/g, "")}@s.whatsapp.net` : "");
    const targetClean = mentioned.replace(/[^0-9]/g, "");

    if (cmd === "warn") {
      if (!targetClean) return { handled: true, type: "text", to: chatId, text: `⚠️ Reply to a user or pass a number: \`${prefix}warn 923001234567\`` };
      const res = store.addWarning(chatId, targetClean, 3);
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `⚠️ Warning *${res.count}/${res.limit}* issued to @${targetClean}${res.exceeded ? " (Limit reached)" : ""}.`,
        mentions: [`${targetClean}@s.whatsapp.net`],
      };
    }

    if (cmd === "resetwarn") {
      store.resetWarnings(chatId, targetClean || "");
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: targetClean ? `♻️ Warnings reset for ${targetClean}.` : "♻️ All warnings reset for this chat.",
      };
    }

    if (cmd === "delete") {
      if (!quotedMsg?.key) {
        return { handled: true, type: "text", to: chatId, text: `🗑️ Reply to a message with \`${prefix}delete\` to delete it.` };
      }
      return { handled: true, type: "delete_message", targetKey: quotedMsg.key, to: chatId, text: "🗑️ Deleting message..." };
    }

    if (["kick", "add", "promote", "demote"].includes(cmd)) {
      if (!targetClean) {
        return { handled: true, type: "text", to: chatId, text: `⚙️ Usage: \`${prefix}${cmd} 923001234567\` (or reply to user)` };
      }
      return {
        handled: true,
        type: "group_participant_action",
        action: cmd,
        participantJid: `${targetClean}@s.whatsapp.net`,
        to: chatId,
        text: `⚙️ Executing *${cmd}* for +${targetClean}...`,
      };
    }

    if (cmd === "mute" || cmd === "unmute") {
      const announce = cmd === "mute";
      store.updateGroupConfig(chatId, { muted: announce });
      return {
        handled: true,
        type: "group_announcement",
        announce,
        to: chatId,
        text: announce ? "🔇 Muting group (admins only)..." : "🔊 Unmuting group (all members can message)...",
      };
    }
  }

  // 41-50 SECURITY & MODERATION
  const securityToggleMap = {
    antilink: "antilink",
    antibadword: "antibadword",
    antispam: "antispam",
    antiflood: "antiflood",
    antivirus: "antivirus",
    antifake: "antifake",
  };

  if (Object.prototype.hasOwnProperty.call(securityToggleMap, cmd)) {
    const sub = String(args[0] || "").toLowerCase();
    if (sub !== "on" && sub !== "off") {
      return { handled: true, type: "text", to: chatId, text: `🛡️ Usage: \`${prefix}${cmd} on\` or \`${prefix}${cmd} off\`` };
    }
    const val = store.setToggle(securityToggleMap[cmd], sub === "on");
    return { handled: true, type: "text", to: chatId, text: `🛡️ *${cmd}* is now *${val ? "ON" : "OFF"}*.` };
  }

  if (cmd === "addbadword") {
    if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `🛡️ Usage: \`${prefix}addbadword <word>\`` };
    const w = store.addBadWord(rawArgs);
    return { handled: true, type: "text", to: chatId, text: `✅ Added \`${w}\` to bad word list.` };
  }

  if (cmd === "delbadword") {
    if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `🗑️ Usage: \`${prefix}delbadword <word>\`` };
    const w = store.delBadWord(rawArgs);
    return { handled: true, type: "text", to: chatId, text: `🗑️ Removed \`${w}\` from bad word list.` };
  }

  if (cmd === "badwordlist") {
    const list = state.badWords;
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `📜 *Bad Words (${list.length}):*\n${list.length ? list.map((w) => `• ${w}`).join("\n") : "None configured."}`,
    };
  }

  if (cmd === "allowlink") {
    if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `🔗 Usage: \`${prefix}allowlink example.com\`` };
    const p = store.addAllowedLink(rawArgs);
    return { handled: true, type: "text", to: chatId, text: `✅ Allowed link pattern added: \`${p}\`` };
  }

  // 51-60 AUTOMATIC FEATURES
  const autoToggleMap = {
    welcome: "welcome",
    goodbye: "goodbye",
    autoreact: "autoreact",
    autoread: "autoread",
    autoreply: "autoreply",
    antidelete: "antidelete",
    antiview: "antiview",
    autosticker: "autosticker",
    autotyping: "autotyping",
    autobio: "autobio",
  };

  if (Object.prototype.hasOwnProperty.call(autoToggleMap, cmd)) {
    const sub = String(args[0] || "").toLowerCase();
    if (sub !== "on" && sub !== "off") {
      return { handled: true, type: "text", to: chatId, text: `🤖 Usage: \`${prefix}${cmd} on\` or \`${prefix}${cmd} off\`` };
    }
    const val = store.setToggle(autoToggleMap[cmd], sub === "on");
    return { handled: true, type: "text", to: chatId, text: `🤖 *${cmd}* is now *${val ? "ON" : "OFF"}*.` };
  }

  // 61-70 STICKER & MEDIA
  if (["s", "sticker", "as", "toimg", "tomp4", "tomp3", "take", "crop", "resize", "blur"].includes(cmd)) {
    if (!hasMedia && !quotedMsg?.message) {
      return {
        handled: true,
        type: "text",
        to: chatId,
        text: `🎨 Send or reply to media (image/video/audio/sticker) to use \`${prefix}${cmd}\`.`,
      };
    }
    return {
      handled: true,
      type: "media_process",
      tool: cmd,
      args,
      quotedMsg,
      mediaType,
      mediaBuffer,
      to: chatId,
      text: `🎨 Processing media with \`${prefix}${cmd}\`...`,
    };
  }

  // 71-80 MUSIC & SEARCH
  if (["play", "song", "music", "ytsearch", "lyrics", "weather", "translate", "wiki", "define", "news"].includes(cmd)) {
    if (!rawArgs) {
      return { handled: true, type: "text", to: chatId, text: `🔎 Usage: \`${prefix}${cmd} <query>\`` };
    }
    return {
      handled: true,
      type: "search_query",
      provider: cmd,
      query: rawArgs,
      args,
      to: chatId,
      text: `🔎 Searching *${cmd}* for: *${rawArgs}*...`,
    };
  }

  // 81-90 OWNER SETTINGS
  if (cmd === "public") {
    store.setMode("PUBLIC");
    return { handled: true, type: "text", to: chatId, text: "🌐 Bot switched to *PUBLIC* mode." };
  }

  if (cmd === "private") {
    store.setMode("PRIVATE");
    return { handled: true, type: "text", to: chatId, text: "🔒 Bot switched to *PRIVATE* mode." };
  }

  if (cmd === "allow") {
    const u = store.allowUser(args[0]);
    return { handled: true, type: "text", to: chatId, text: `✅ Allowed user +${u}.` };
  }

  if (cmd === "disallow") {
    const u = store.disallowUser(args[0]);
    return { handled: true, type: "text", to: chatId, text: `⛔ Disallowed user +${u}.` };
  }

  if (cmd === "blockuser") {
    const u = store.blockUser(args[0]);
    return { handled: true, type: "text", to: chatId, text: `🚫 Blocked user +${u}.` };
  }

  if (cmd === "unblockuser") {
    const u = store.unblockUser(args[0]);
    return { handled: true, type: "text", to: chatId, text: `🔓 Unblocked user +${u}.` };
  }

  if (cmd === "settings") {
    const activeToggles = Object.entries(state.toggles)
      .filter(([, v]) => v)
      .map(([k]) => k);
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: [
        "⚙️ *Current Bot Settings*",
        `• *Name:* ${botName}`,
        `• *Owner:* ${ownerName}`,
        `• *Prefix:* \`${prefix}\``,
        `• *Mode:* ${state.mode}`,
        `• *Enabled Toggles:* ${activeToggles.length ? activeToggles.join(", ") : "None"}`,
      ].join("\n"),
    };
  }

  if (cmd === "setprefix") {
    const p = store.setPrefix(args[0]);
    return { handled: true, type: "text", to: chatId, text: `⚡ Prefix updated to \`${p}\`.` };
  }

  if (cmd === "setnamebot") {
    const n = store.setBotName(rawArgs);
    return { handled: true, type: "text", to: chatId, text: `🤖 Bot name updated to *${n}*.` };
  }

  if (cmd === "setowner") {
    const o = store.setOwnerName(rawArgs);
    return { handled: true, type: "text", to: chatId, text: `👤 Owner name updated to *${o}*.` };
  }

  // 91-100 UTILITIES
  if (cmd === "calc") {
    if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `🧮 Usage: \`${prefix}calc 25 * 4 + 10\`` };
    try {
      const result = safeEvalMath(rawArgs);
      return { handled: true, type: "text", to: chatId, text: `🧮 \`${rawArgs}\` = *${result}*` };
    } catch (err) {
      return { handled: true, type: "text", to: chatId, text: `❌ ${err.message}` };
    }
  }

  if (cmd === "time") {
    return { handled: true, type: "text", to: chatId, text: `🕒 *Current Time (UTC):* ${new Date().toUTCString()}` };
  }

  if (cmd === "date") {
    const now = new Date();
    return { handled: true, type: "text", to: chatId, text: `📅 *Date:* ${now.toISOString().slice(0, 10)}` };
  }

  if (cmd === "count") {
    const targetText = rawArgs || quotedMsg?.message?.conversation || quotedMsg?.message?.extendedTextMessage?.text || "";
    if (!targetText) {
      return { handled: true, type: "text", to: chatId, text: `🔢 Usage: \`${prefix}count hello world\`` };
    }
    const words = targetText.trim().split(/\s+/).filter(Boolean).length;
    return {
      handled: true,
      type: "text",
      to: chatId,
      text: `🔢 *Characters:* ${targetText.length} | *Words:* ${words}`,
    };
  }

  if (cmd === "quote") {
    const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    return { handled: true, type: "text", to: chatId, text: `💬 *Quote:* "${q}"` };
  }

  if (cmd === "fact") {
    const f = FACTS[Math.floor(Math.random() * FACTS.length)];
    return { handled: true, type: "text", to: chatId, text: `💡 *Fact:* ${f}` };
  }

  if (cmd === "shortlink") {
    const url = String(args[0] || "").trim();
    if (!/^https?:\/\//i.test(url)) {
      return { handled: true, type: "text", to: chatId, text: `🔗 Usage: \`${prefix}shortlink https://example.com\`` };
    }
    return {
      handled: true,
      type: "shortlink_request",
      url,
      to: chatId,
      text: `🔗 Shortening URL: ${url}...`,
    };
  }

  if (cmd === "qr") {
    if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `📱 Usage: \`${prefix}qr https://example.com\`` };
    const encoded = encodeURIComponent(rawArgs);
    return {
      handled: true,
      type: "image_url",
      url: `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encoded}`,
      caption: `📱 QR Code generated for: ${rawArgs}`,
      to: chatId,
    };
  }

  if (cmd === "poll") {
    if (!isGroup) {
      return { handled: true, type: "text", to: chatId, text: "📊 Polls can only be created inside groups." };
    }
    const parts = rawArgs.split("|").map((s) => s.trim()).filter(Boolean);
    if (parts.length < 3) {
      return { handled: true, type: "text", to: chatId, text: `📊 Usage: \`${prefix}poll Question? | Option 1 | Option 2\`` };
    }
    return {
      handled: true,
      type: "poll_create",
      question: parts[0],
      options: parts.slice(1, 12),
      to: chatId,
    };
  }

  if (cmd === "report") {
    if (!rawArgs) return { handled: true, type: "text", to: chatId, text: `📝 Usage: \`${prefix}report <issue description>\`` };
    store.addReport({ senderId, chatId, details: rawArgs });
    return { handled: true, type: "text", to: chatId, text: "✅ Your report has been recorded for the bot owner." };
  }

  return { handled: false };
}

module.exports = {
  MENU_AUDIO_FILE,
  OWNER_AUDIO_FILE,
  OWNER_NUMBER,
  SHAYARI_AUDIOS,
  COMMAND_CATEGORIES,
  ALL_100_COMMANDS,
  COMMAND_SET,
  OWNER_ONLY_COMMANDS,
  GROUP_ADMIN_COMMANDS,
  buildMenuText,
  checkPermission,
  execute100Command,
  safeEvalMath,
};
