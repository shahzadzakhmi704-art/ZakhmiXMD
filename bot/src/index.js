const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const meCmd = require("./commands/me");
const togglesCmd = require("./commands/toggles");
const modeCmd = require("./commands/mode");
const moderationCmd = require("./commands/moderation");

const startTime = Date.now();
let totalCommandsExecuted = 0;

// ہر نمبر کے لیے فعال ساکٹس کا میپ
const activeSockets = new Map();
// ایک ہی کنکشن میں ڈپلیکیٹ ایکٹو میسج روکنے کے لیے
const sentActiveNotice = new Set();

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
fs.mkdirSync(SESSIONS_ROOT, { recursive: true });

function countStoredSessions() {
  try {
    if (!fs.existsSync(SESSIONS_ROOT)) return 0;
    return fs
      .readdirSync(SESSIONS_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory()).length;
  } catch {
    return 0;
  }
}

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
  activeSessions = countStoredSessions(),
  serverStatus = "Online",
  mode = "Public",
}) {
  return [
    "👑✨ *SHAHZAD ZAKHMI 007* ✨👑",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "",
    "💜 *ZAKHMI XMD BOT* 💜",
    "🌹 *Welcome To Official Bot Menu* 🌹",
    "",
    "╭───〔 *BOT STATUS* 〕───╮",
    "│ 🟢 *Status:* Online",
    `│ ⏰ *Uptime:* ${formatUptime(Date.now() - startTime)}`,
    `│ 👥 *Total Users:* ${totalUsers}`,
    `│ 🔗 *Active Sessions:* ${activeSessions}`,
    `│ ⚡ *Commands Used:* ${totalCommandsExecuted}`,
    `│ 🌐 *Server:* ${serverStatus}`,
    `│ 🔐 *Mode:* ${mode}`,
    `│ 💎 *Version:* ${config.version || "1.0.0"}`,
    "╰──────────────────────╯",
    "",
    "🌹 *نام سے نہیں، اپنے انداز سے پہچانے جاتے ہیں*",
    "👑 *شہزاد زخمی جہاں جائیں، یاد رہ جاتے ہیں۔*",
    "",
    "📢 *Official Channel:*",
    config.officialChannelUrl || "",
  ].join("\n");
}

function parseCommand(rawText, prefix = config.prefix || ".") {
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

function getCommandReactionEmoji(command = "") {
  const cmd = String(command || "").toLowerCase();
  if (cmd === "menu" || cmd === "m") return "👑";
  if (cmd === "ping") return "⚡";
  if (cmd === "me") return "👤";
  if (cmd === "mode" || cmd === "public" || cmd === "private") return "🔐";
  if (cmd === "toggle" || cmd === "toggles" || cmd === "on" || cmd === "off") return "🎛️";
  if (
    cmd === "ban" ||
    cmd === "kick" ||
    cmd === "warn" ||
    cmd === "mute" ||
    cmd === "unmute" ||
    cmd === "promote" ||
    cmd === "demote" ||
    cmd === "del" ||
    cmd === "delete"
  ) {
    return "🛡️";
  }
  return "✨";
}

async function runCommandHandler(mod, payload) {
  if (!mod) return null;
  const fn =
    typeof mod === "function"
      ? mod
      : mod.handleMeCommand ||
        mod.handleToggleCommand ||
        mod.handleModeCommand ||
        mod.handleModerationCommand ||
        mod.default;
  if (typeof fn !== "function") return null;
  return await fn(payload);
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
  const parsed = parseCommand(text, config.prefix || ".");
  if (!parsed) {
    return { handled: false };
  }

  totalCommandsExecuted += 1;
  const reactionEmoji = getCommandReactionEmoji(parsed.command);

  if (parsed.command === "menu" || parsed.command === "m") {
    return {
      handled: true,
      type: "menu",
      reactionEmoji,
      imageUrl: config.officialDpUrl,
      channelJid: config.channelJid,
      channelUrl: config.officialChannelUrl,
      text: buildMainMenu({
        ...stats,
        activeSessions: countStoredSessions(),
      }),
      to: chatId,
      senderId,
      isGroup,
    };
  }

  if (parsed.command === "ping") {
    return {
      handled: true,
      type: "text",
      reactionEmoji,
      text: `⚡ *${config.botName || "ZakhmiXMD"}* is active and running.`,
      to: chatId,
    };
  }

  if (parsed.command === "me") {
    const meRes = await runCommandHandler(meCmd, {
      args: parsed.args,
      userSettings,
      chatId,
      senderId,
    });
    if (meRes) {
      return { ...meRes, handled: true, reactionEmoji: meRes.reactionEmoji || reactionEmoji };
    }
  }

  const modeRes = await runCommandHandler(modeCmd, {
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    userSettings,
  });
  if (modeRes && modeRes.handled) {
    return { ...modeRes, reactionEmoji: modeRes.reactionEmoji || reactionEmoji };
  }

  const toggleRes = await runCommandHandler(togglesCmd, {
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
  });
  if (toggleRes && toggleRes.handled) {
    return { ...toggleRes, reactionEmoji: toggleRes.reactionEmoji || reactionEmoji };
  }

  const modRes = await runCommandHandler(moderationCmd, {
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
  if (modRes && modRes.handled) {
    return { ...modRes, reactionEmoji: modRes.reactionEmoji || reactionEmoji };
  }

  return {
    handled: true,
    type: "text",
    reactionEmoji,
    text: `⚙️ کمانڈ *${config.prefix || "."}${parsed.command}* موصول ہوئی۔`,
    to: chatId,
  };
}

function extractMessageText(msg) {
  const m = msg?.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    ""
  );
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function buildForwardContextInfo(result = {}) {
  const info = {
    isForwarded: true,
    forwardingScore: 999,
  };
  if (result.channelUrl || config.officialChannelUrl) {
    info.externalAdReply = {
      title: config.botName || "ZakhmiXMD",
      body: "Shahzad Zakhmi 007 • Official Bot",
      mediaType: 1,
      thumbnailUrl: result.imageUrl || config.officialDpUrl || "",
      sourceUrl: result.channelUrl || config.officialChannelUrl || "",
      renderLargerThumbnail: true,
    };
  }
  return info;
}

async function sendBotActiveNotice(sock, cleanNumber) {
  const noticeKey = `${cleanNumber}:${sock?.user?.id || ""}`;
  if (sentActiveNotice.has(noticeKey)) return;
  sentActiveNotice.add(noticeKey);

  const selfUserId = sock?.user?.id;
  const targetJid = selfUserId
    ? `${normalizeJidUser(selfUserId)}@s.whatsapp.net`
    : `${cleanNumber}@s.whatsapp.net`;

  const activeText = [
    "🟢 *ZAKHMI XMD BOT ACTIVE*",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "",
    `• *Number:* +${cleanNumber}`,
    `• *Version:* ${config.version || "1.0.0"}`,
    "• *Status:* Connected & Active",
    "",
    "اب آپ اپنے نمبر، کسی بھی چیٹ یا گروپ میں کمانڈ استعمال کر سکتے ہیں۔",
  ].join("\n");

  const dpUrl = config.officialDpUrl;
  if (dpUrl && typeof dpUrl === "string" && dpUrl.startsWith("http")) {
    try {
      await sock.sendMessage(targetJid, {
        image: { url: dpUrl },
        caption: activeText,
        contextInfo: buildForwardContextInfo({ imageUrl: dpUrl }),
      });
      return;
    } catch (err) {
      console.error(`[ZakhmiXMD] DP send failed for ${cleanNumber}:`, err.message);
    }
  }

  try {
    await sock.sendMessage(targetJid, {
      text: activeText,
      contextInfo: buildForwardContextInfo({}),
    });
  } catch (err) {
    console.error(`[ZakhmiXMD] Active message failed for ${cleanNumber}:`, err.message);
  }
}

async function attachMessageListener(sock, cleanNumber) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify" && type !== "append") return;
    if (!Array.isArray(messages)) return;

    for (const msg of messages) {
      try {
        if (!msg?.message || !msg?.key) continue;
        // اپنے ہی بوٹ کے بھیجے ہوئے جوابات پر لُوپ روکنے کے لیے
        if (msg.message.reactionMessage) continue;

        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast") continue;

        const text = extractMessageText(msg).trim();
        if (!text) continue;

        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup
          ? msg.key.participant || sock?.user?.id || chatId
          : msg.key.fromMe
          ? sock?.user?.id || chatId
          : chatId;

        const senderNum = normalizeJidUser(senderId);
        const ownerNum = normalizeJidUser(config.ownerNumber || cleanNumber);
        const isOwner = Boolean(
          msg.key.fromMe || (senderNum && senderNum === ownerNum)
        );

        let groupMeta = {};
        let isAdmin = isOwner;

        if (isGroup && typeof sock.groupMetadata === "function") {
          try {
            groupMeta = await sock.groupMetadata(chatId);
            const participants = groupMeta?.participants || [];
            const match = participants.find(
              (p) => normalizeJidUser(p.id) === senderNum
            );
            if (match && (match.admin === "admin" || match.admin === "superadmin")) {
              isAdmin = true;
            }
          } catch {
            // ignore groupMetadata error
          }
        }

        const result = await handleIncomingMessage({
          text,
          senderId,
          chatId,
          isGroup,
          isOwner,
          isAdmin,
          groupMeta,
        });

        if (!result || !result.handled) continue;

        // کمانڈ والے میسج پر ایموجی ری ایکٹ لگائیں
        if (result.reactionEmoji) {
          try {
            await sock.sendMessage(chatId, {
              react: {
                text: result.reactionEmoji,
                key: msg.key,
              },
            });
          } catch {
            // ignore reaction error
          }
        }

        const forwardCtx = buildForwardContextInfo(result);

        if (result.type === "menu" && result.imageUrl) {
          try {
            await sock.sendMessage(
              chatId,
              {
                image: { url: result.imageUrl },
                caption: result.text,
                contextInfo: forwardCtx,
              },
              { quoted: msg }
            );
            continue;
          } catch {
            // اگر تصویر نہ آئے تو متن فارورڈ اسٹائل کے ساتھ بھیج دیں
          }
        }

        await sock.sendMessage(
          chatId,
          {
            text: result.text,
            contextInfo: forwardCtx,
          },
          { quoted: msg }
        );
      } catch (err) {
        console.error(
          `[ZakhmiXMD] Message handling error (${cleanNumber}):`,
          err.message
        );
      }
    }
  });
}

// ہر صارف کے نمبر کے لیے الگ WhatsApp / Baileys ساکٹ اور پیرنگ کوڈ
async function startOrPairWhatsAppSession(phoneNumber, { wantCode = false } = {}) {
  const cleanNumber = String(phoneNumber || "").replace(/[^0-9]/g, "");
  if (!cleanNumber || cleanNumber.length < 8) {
    throw new Error(
      "ملک کے کوڈ کے ساتھ درست واٹس ایپ نمبر لکھیں (مثلاً 923001234567)۔"
    );
  }

  let baileys;
  try {
    baileys = require("@whiskeysockets/baileys");
  } catch {
    throw new Error(
      "اصل واٹس ایپ کنکشن کے لیے package.json میں @whiskeysockets/baileys انسٹال ہونا ضروری ہے۔"
    );
  }

  const makeWASocket = baileys.default || baileys.makeWASocket;
  const {
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    DisconnectReason,
  } = baileys;

  const existingSock = activeSockets.get(cleanNumber);
  if (existingSock) {
    try {
      existingSock.ev.removeAllListeners();
      existingSock.end(undefined);
    } catch {
      // ignore cleanup error
    }
    activeSockets.delete(cleanNumber);
  }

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
  attachMessageListener(sock, cleanNumber);

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update || {};
    if (connection === "open") {
      console.log(`[ZakhmiXMD] WhatsApp linked & online for ${cleanNumber}`);
      await sendBotActiveNotice(sock, cleanNumber);
    } else if (connection === "close") {
      const statusCode =
        lastDisconnect?.error?.output?.statusCode ||
        lastDisconnect?.error?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason?.loggedOut;

      activeSockets.delete(cleanNumber);
      sentActiveNotice.delete(`${cleanNumber}:${sock?.user?.id || ""}`);

      if (shouldReconnect && sock.authState?.creds?.registered) {
        console.log(`[ZakhmiXMD] Reconnecting session for ${cleanNumber}...`);
        startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
          console.error(
            `[ZakhmiXMD] Reconnect failed for ${cleanNumber}:`,
            err.message
          );
        });
      } else if (statusCode === DisconnectReason?.loggedOut) {
        console.log(`[ZakhmiXMD] Session logged out for ${cleanNumber}`);
      }
    }
  });

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }

  if (!wantCode) {
    return "STARTED";
  }

  await new Promise((resolve) => setTimeout(resolve, 2000));

  const rawCode = await sock.requestPairingCode(cleanNumber);
  const formatted = String(rawCode || "")
    .replace(/[^A-Z0-9]/gi, "")
    .toUpperCase();

  if (!formatted) {
    throw new Error("واٹس ایپ سرور سے پیرنگ کوڈ نہیں مل سکا۔ دوبارہ کوشش کریں۔");
  }

  return formatted.length === 8
    ? `${formatted.slice(0, 4)}-${formatted.slice(4)}`
    : formatted;
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  return startOrPairWhatsAppSession(phoneNumber, { wantCode: true });
}

function restoreSavedSessions() {
  try {
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const phone = entry.name.replace(/[^0-9]/g, "");
      if (phone.length >= 8) {
        startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
          console.error(`[ZakhmiXMD] Could not restore ${phone}:`, err.message);
        });
      }
    }
  } catch (err) {
    console.error("[ZakhmiXMD] Session restore scan failed:", err.message);
  }
}

function createWebServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      bot: config.botName || "ZakhmiXMD",
      version: config.version || "1.0.0",
      activeSessions: countStoredSessions(),
      uptime: formatUptime(Date.now() - startTime),
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      const { phone } = req.body || {};
      const code = await requestRealWhatsAppPairingCode(phone);

      if (code === "ALREADY_CONNECTED") {
        return res.json({
          success: true,
          code: "CONNECTED",
          activeSessions: countStoredSessions(),
          message: "یہ نمبر پہلے سے واٹس ایپ کے ساتھ منسلک اور فعال ہے۔",
        });
      }

      return res.json({
        success: true,
        code,
        activeSessions: countStoredSessions(),
        message:
          "کوڈ تیار ہو گیا ہے۔ فوراً واٹس ایپ میں Linked Devices > Link with phone number میں لگائیں۔",
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "پیرنگ کوڈ بنانے میں مسئلہ پیش آیا۔",
      });
    }
  });

  app.get("/", (req, res) => {
    const sessionCount = countStoredSessions();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="ur" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ZakhmiXMD — Public Pairing</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-dark: #050811;
      --bg-mid: #0c1326;
      --glass: rgba(14, 22, 44, 0.84);
      --line: rgba(124, 58, 237, 0.3);
      --cyan-line: rgba(34, 211, 238, 0.42);
      --text: #f8fafc;
      --muted: #94a3b8;
      --v1: #7c3aed;
      --v2: #06b6d4;
      --ok: #34d399;
      --err: #fb7185;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      min-height: 100vh;
      font-family: 'Plus Jakarta Sans', 'Noto Nastaliq Urdu', sans-serif;
      background:
        radial-gradient(circle at 14% 16%, rgba(124, 58, 237, 0.32), transparent 42%),
        radial-gradient(circle at 86% 84%, rgba(6, 182, 212, 0.25), transparent 44%),
        linear-gradient(155deg, var(--bg-dark), var(--bg-mid));
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      overflow-x: hidden;
    }

    .glow {
      position: fixed;
      border-radius: 50%;
      filter: blur(80px);
      pointer-events: none;
      z-index: 0;
    }

    .glow-a {
      width: 240px;
      height: 240px;
      background: rgba(124, 58, 237, 0.26);
      top: -50px;
      right: -50px;
    }

    .glow-b {
      width: 250px;
      height: 250px;
      background: rgba(6, 182, 212, 0.22);
      bottom: -60px;
      left: -50px;
    }

    .frame {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 440px;
      background: var(--glass);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      border: 1px solid var(--line);
      border-radius: 28px;
      padding: 26px 22px;
      box-shadow: 0 25px 75px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }

    .header-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 16px;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 13px;
      border-radius: 999px;
      background: rgba(124, 58, 237, 0.18);
      border: 1px solid rgba(167, 139, 250, 0.35);
      font-size: 12px;
      font-weight: 700;
      color: #e9d5ff;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ok);
      box-shadow: 0 0 10px var(--ok);
    }

    .ver-tag {
      font-size: 12px;
      font-weight: 700;
      color: #67e8f9;
      background: rgba(6, 182, 212, 0.12);
      border: 1px solid rgba(103, 232, 249, 0.25);
      padding: 5px 11px;
      border-radius: 999px;
    }

    .title {
      font-size: 25px;
      font-weight: 800;
      background: linear-gradient(90deg, #ffffff, #d8b4fe, #67e8f9);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 6px;
    }

    .desc {
      font-size: 13.5px;
      line-height: 2;
      color: var(--muted);
      margin-bottom: 18px;
    }

    .meta-row {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }

    .meta-card {
      background: rgba(6, 10, 22, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 16px;
      padding: 12px;
      text-align: center;
    }

    .meta-num {
      font-size: 16px;
      font-weight: 800;
      color: #67e8f9;
    }

    .meta-lbl {
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 2px;
    }

    .input-wrap label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      color: #e2e8f0;
      margin-bottom: 8px;
    }

    input[type="tel"] {
      width: 100%;
      direction: ltr;
      text-align: left;
      padding: 15px 16px;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 1px;
      color: #fff;
      background: rgba(6, 10, 22, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.22);
      border-radius: 16px;
      outline: none;
      margin-bottom: 15px;
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    input[type="tel"]:focus {
      border-color: #22d3ee;
      box-shadow: 0 0 0 4px rgba(34, 211, 238, 0.15);
    }

    .submit-btn {
      width: 100%;
      padding: 15px 18px;
      border: none;
      border-radius: 16px;
      font-family: inherit;
      font-size: 15px;
      font-weight: 800;
      color: #fff;
      background: linear-gradient(135deg, var(--v1), var(--v2));
      cursor: pointer;
      box-shadow: 0 14px 32px rgba(124, 58, 237, 0.35);
      transition: transform 0.15s ease, opacity 0.2s ease;
    }

    .submit-btn:active { transform: scale(0.98); }
    .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }

    .feedback {
      margin-top: 13px;
      font-size: 13px;
      line-height: 1.9;
      text-align: center;
      min-height: 20px;
    }

    .feedback.err { color: var(--err); }
    .feedback.ok { color: var(--ok); }

    .code-box {
      margin-top: 16px;
      padding: 18px;
      border-radius: 18px;
      background: rgba(6, 10, 22, 0.88);
      border: 1px dashed var(--cyan-line);
      display: none;
      text-align: center;
    }

    .code-box.show { display: block; }

    .code-digits {
      direction: ltr;
      font-size: 27px;
      font-weight: 800;
      letter-spacing: 5px;
      color: #67e8f9;
      margin: 10px 0 14px;
      user-select: all;
    }

    .copy-action {
      padding: 9px 16px;
      border-radius: 12px;
      border: 1px solid rgba(103, 232, 249, 0.3);
      background: rgba(6, 182, 212, 0.14);
      color: #fff;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }

    .steps {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.09);
      font-size: 12.5px;
      line-height: 2.1;
      color: var(--muted);
    }

    .steps b { color: #e2e8f0; }
  </style>
</head>
<body>
  <div class="glow glow-a"></div>
  <div class="glow glow-b"></div>

  <main class="frame">
    <div class="header-top">
      <div class="chip">
        <span class="dot"></span>
        <span>ZakhmiXMD • Public</span>
      </div>
      <div class="ver-tag">v${config.version || "1.0.0"}</div>
    </div>

    <div class="title">پبلک پیرنگ پورٹل</div>
    <p class="desc">
      کوئی بھی صارف اپنا واٹس ایپ نمبر درج کر کے اپنا الگ سیشن اور پیرنگ کوڈ حاصل کر سکتا ہے۔
    </p>

    <div class="meta-row">
      <div class="meta-card">
        <div id="sessionCount" class="meta-num">${sessionCount}</div>
        <div class="meta-lbl">Saved Sessions</div>
      </div>
      <div class="meta-card">
        <div class="meta-num">Public</div>
        <div class="meta-lbl">Access Mode</div>
      </div>
    </div>

    <form id="pairForm" class="input-wrap">
      <label for="phone">واٹس ایپ نمبر (مثال: 923001234567)</label>
      <input id="phone" type="tel" placeholder="923001234567" required />
      <button id="submitBtn" class="submit-btn" type="submit">پیرنگ کوڈ بنائیں</button>
    </form>

    <div id="feedback" class="feedback"></div>

    <div id="codeBox" class="code-box">
      <div style="font-size: 12.5px; color: var(--muted);">آپ کا پیرنگ کوڈ</div>
      <div id="codeDigits" class="code-digits">---- ----</div>
      <button id="copyBtn" class="copy-action" type="button">کوڈ کاپی کریں</button>
    </div>

    <div class="steps">
      <div><b>1.</b> ملک کے کوڈ کے ساتھ نمبر درج کریں (بغیر + کے)۔</div>
      <div><b>2.</b> واٹس ایپ میں <b>Linked Devices &gt; Link with phone number</b> کھولیں۔</div>
      <div><b>3.</b> کوڈ لگائیں—ہر یوزر کا سیشن الگ محفوظ رہے گا۔</div>
    </div>
  </main>

  <script>
    const pairForm = document.getElementById("pairForm");
    const phoneInput = document.getElementById("phone");
    const submitBtn = document.getElementById("submitBtn");
    const feedback = document.getElementById("feedback");
    const codeBox = document.getElementById("codeBox");
    const codeDigits = document.getElementById("codeDigits");
    const copyBtn = document.getElementById("copyBtn");
    const sessionCountEl = document.getElementById("sessionCount");

    pairForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      feedback.textContent = "";
      feedback.className = "feedback";
      codeBox.classList.remove("show");
      submitBtn.disabled = true;
      submitBtn.textContent = "کوڈ تیار ہو رہا ہے...";

      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phoneInput.value.trim() }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || "کوڈ نہیں بن سکا۔");
        }
        codeDigits.textContent = data.code;
        codeBox.classList.add("show");
        feedback.textContent = data.message;
        feedback.className = "feedback ok";
        if (typeof data.activeSessions === "number" && sessionCountEl) {
          sessionCountEl.textContent = String(data.activeSessions);
        }
      } catch (err) {
        feedback.textContent = err.message;
        feedback.className = "feedback err";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "پیرنگ کوڈ بنائیں";
      }
    });

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codeDigits.textContent.trim());
        copyBtn.textContent = "کاپی ہو گیا ✓";
        setTimeout(() => (copyBtn.textContent = "کوڈ کاپی کریں"), 1600);
      } catch {
        copyBtn.textContent = "دستی کاپی کریں";
      }
    });
  </script>
</body>
</html>`);
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || 8080;
  const app = createWebServer();
  console.log(`${config.botName} (${config.version}) initialized.`);
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on port ${PORT}`);
    restoreSavedSessions();
  });
}

module.exports = {
  config,
  buildMainMenu,
  parseCommand,
  handleIncomingMessage,
  formatUptime,
  createWebServer,
  requestRealWhatsAppPairingCode,
  startOrPairWhatsAppSession,
};
