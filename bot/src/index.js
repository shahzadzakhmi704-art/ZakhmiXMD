const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const { PersistentStore } = require("./store");
const {
  ALL_100_COMMANDS,
  buildMenuText,
  execute100Command,
} = require("./commands100");

const startTime = Date.now();
const store = new PersistentStore();

const activeSockets = new Map();
const connectedNumbers = new Set();
const pairRateLimit = new Map();
let lastConnectionError = null;

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
fs.mkdirSync(SESSIONS_ROOT, { recursive: true });

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getConnectedSessionCount() {
  return connectedNumbers.size;
}

function getActiveSessionNumbers() {
  return Array.from(connectedNumbers);
}

function parseCommand(rawText, prefix = store.getState().prefix || ".") {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(prefix)) return null;
  const body = trimmed.slice(prefix.length).trim();
  if (!body) return null;
  const parts = body.split(/\s+/);
  const command = parts[0].toLowerCase();
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();
  return { command, args, rawArgs, raw: trimmed };
}

function extractTextAndMedia(msg) {
  const m = msg?.message;
  if (!m) return { text: "", hasMedia: false, mediaType: null, quotedMsg: null };

  const contextInfo =
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.audioMessage?.contextInfo ||
    null;

  const quotedMsg = contextInfo?.quotedMessage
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
        message: contextInfo.quotedMessage,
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

  return { text: String(text || ""), hasMedia, mediaType, quotedMsg };
}

function checkModerationViolations({ text, chatId, senderNum, isGroup, isAdmin, isOwner }) {
  if (!isGroup || isAdmin || isOwner || !text) return null;
  const state = store.getState();

  if (state.toggles.antilink) {
    const urls = text.match(/https?:\/\/[^\s]+|www\.[^\s]+|chat\.whatsapp\.com\/[^\s]+/gi) || [];
    const disallowed = urls.filter((u) => {
      const lower = u.toLowerCase();
      return !state.allowedLinks.some((allow) => lower.includes(allow.toLowerCase()));
    });
    if (disallowed.length > 0) {
      const warn = store.addWarning(chatId, senderNum, 3);
      return {
        reason: "antilink",
        warnCount: warn.count,
        warnLimit: warn.limit,
        shouldKick: warn.exceeded,
      };
    }
  }

  if (state.toggles.antibadword && state.badWords.length > 0) {
    const lower = text.toLowerCase();
    const hit = state.badWords.find((w) => lower.includes(w));
    if (hit) {
      const warn = store.addWarning(chatId, senderNum, 3);
      return {
        reason: "antibadword",
        word: hit,
        warnCount: warn.count,
        warnLimit: warn.limit,
        shouldKick: warn.exceeded,
      };
    }
  }

  return null;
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
  const violation = checkModerationViolations({
    text,
    chatId,
    senderNum,
    isGroup,
    isAdmin,
    isOwner,
  });

  if (violation) {
    return {
      handled: true,
      type: "moderation_alert",
      to: chatId,
      violation,
      senderJid: senderId,
      text: `🛡️ Moderation alert (${violation.reason}) for @${senderNum}. Warning ${violation.warnCount}/${violation.warnLimit}.`,
      mentions: senderId ? [senderId] : [],
    };
  }

  const state = store.getState();
  const parsed = parseCommand(text, state.prefix || ".");
  if (!parsed) {
    return { handled: false };
  }

  return execute100Command({
    command: parsed.command,
    args: parsed.args,
    rawArgs: parsed.rawArgs,
    chatId,
    senderId,
    senderNum,
    isGroup,
    isOwner,
    isAdmin,
    groupMeta,
    quotedMsg,
    hasMedia,
    mediaType,
    store,
    runtime: {
      startTime,
      receivedAt,
      sessionNumber,
      socketConnected: connectedNumbers.size > 0,
      getConnectedSessionCount,
      getActiveSessionNumbers,
      lastError: lastConnectionError,
    },
  });
}

async function attachSocketEvents(sock, cleanNumber) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        if (msg.message.reactionMessage) continue;
        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast") continue;

        const state = store.getState();
        if (state.toggles.autoread && typeof sock.readMessages === "function") {
          await sock.readMessages([msg.key]).catch(() => {});
        }
        if (state.toggles.autotyping && typeof sock.sendPresenceUpdate === "function") {
          await sock.sendPresenceUpdate("composing", chatId).catch(() => {});
        }

        const { text, hasMedia, mediaType, quotedMsg } = extractTextAndMedia(msg);
        if (!text.trim() && !hasMedia) continue;

        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup
          ? msg.key.participant || sock?.user?.id || chatId
          : msg.key.fromMe
          ? sock?.user?.id || chatId
          : chatId;

        const senderNum = normalizeJidUser(senderId);
        const configuredOwner = normalizeJidUser(config.ownerNumber || cleanNumber);
        const isOwner = Boolean(msg.key.fromMe || (senderNum && senderNum === configuredOwner));

        let groupMeta = {};
        let isAdmin = isOwner;

        if (isGroup && typeof sock.groupMetadata === "function") {
          try {
            groupMeta = await sock.groupMetadata(chatId);
            const match = (groupMeta?.participants || []).find((p) => normalizeJidUser(p.id) === senderNum);
            if (match && (match.admin === "admin" || match.admin === "superadmin")) {
              isAdmin = true;
            }
          } catch {
            // ignore metadata lookup failure
          }
        }

        const result = await handleIncomingMessage({
          text: text.trim(),
          senderId,
          chatId,
          isGroup,
          isOwner,
          isAdmin,
          groupMeta,
          quotedMsg,
          hasMedia,
          mediaType,
          sessionNumber: cleanNumber,
          receivedAt: Date.now(),
        });

        if (!result || !result.handled) continue;

        if (state.toggles.autoreact && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, { react: { text: "⚡", key: msg.key } }).catch(() => {});
        }

        if (result.type === "request_pairing" && result.phoneNumber) {
          try {
            const code = await requestRealWhatsAppPairingCode(result.phoneNumber);
            await sock.sendMessage(chatId, { text: `🔐 Pairing code for +${result.phoneNumber}: *${code}*` }, { quoted: msg });
          } catch (err) {
            await sock.sendMessage(chatId, { text: `❌ Pairing failed: ${err.message}` }, { quoted: msg });
          }
          continue;
        }

        if (result.type === "delete_message" && result.targetKey && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, { delete: result.targetKey }).catch(() => {});
          continue;
        }

        if (result.type === "group_participant_action" && isGroup && typeof sock.groupParticipantsUpdate === "function") {
          const opMap = { kick: "remove", add: "add", promote: "promote", demote: "demote" };
          await sock.groupParticipantsUpdate(chatId, [result.participantJid], opMap[result.action]).catch(() => {});
        }

        if (result.type === "group_announcement" && isGroup && typeof sock.groupSettingUpdate === "function") {
          await sock.groupSettingUpdate(chatId, result.announce ? "announcement" : "not_announcement").catch(() => {});
        }

        if (result.type === "group_set_name" && isGroup && typeof sock.groupUpdateSubject === "function") {
          await sock.groupUpdateSubject(chatId, result.subject).catch(() => {});
        }

        if (result.type === "group_set_desc" && isGroup && typeof sock.groupUpdateDescription === "function") {
          await sock.groupUpdateDescription(chatId, result.description).catch(() => {});
        }

        if (result.type === "group_invite" && isGroup && typeof sock.groupInviteCode === "function") {
          const inv = await sock.groupInviteCode(chatId);
          await sock.sendMessage(chatId, { text: `🔗 Group Link: https://chat.whatsapp.com/${inv}` }, { quoted: msg });
          continue;
        }

        if (result.type === "group_revoke" && isGroup && typeof sock.groupRevokeInvite === "function") {
          const inv = await sock.groupRevokeInvite(chatId);
          await sock.sendMessage(chatId, { text: `♻️ New Group Link: https://chat.whatsapp.com/${inv}` }, { quoted: msg });
          continue;
        }

        if (result.type === "poll_create" && isGroup && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, {
            poll: {
              name: result.question,
              values: result.options,
              selectableCount: 1,
            },
          });
          continue;
        }

        if (result.type === "image_url" && result.url && typeof sock.sendMessage === "function") {
          await sock.sendMessage(chatId, { image: { url: result.url }, caption: result.caption || "" }, { quoted: msg });
          continue;
        }

        if (result.text && typeof sock.sendMessage === "function") {
          await sock.sendMessage(
            chatId,
            {
              text: result.text,
              mentions: Array.isArray(result.mentions) ? result.mentions : undefined,
            },
            { quoted: msg }
          );
        }
      } catch (err) {
        lastConnectionError = err.message;
        console.error(`[ShahzadXMD] Error (${cleanNumber}):`, err.message);
      }
    }
  });
}

async function startOrPairWhatsAppSession(phoneNumber, { wantCode = false } = {}) {
  const cleanNumber = normalizePhone(phoneNumber);
  if (cleanNumber.length < 8 || cleanNumber.length > 15) {
    throw new Error("Enter a valid WhatsApp phone number with country code (8 to 15 digits).");
  }

  if (wantCode) {
    const now = Date.now();
    const lastReq = pairRateLimit.get(cleanNumber) || 0;
    if (now - lastReq < 15000) {
      throw new Error("Please wait 15 seconds before requesting another pairing code for this number.");
    }
    pairRateLimit.set(cleanNumber, now);
  }

  const baileys = require("@whiskeysockets/baileys");
  const makeWASocket = baileys.default || baileys.makeWASocket;
  const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = baileys;

  const existing = activeSockets.get(cleanNumber);
  if (existing) {
    try {
      existing.ev.removeAllListeners();
      existing.end(undefined);
    } catch {
      // ignore close error
    }
    activeSockets.delete(cleanNumber);
    connectedNumbers.delete(cleanNumber);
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
  await attachSocketEvents(sock, cleanNumber);
  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update || {};
    if (connection === "open") {
      connectedNumbers.add(cleanNumber);
      lastConnectionError = null;
      console.log(`[ShahzadXMD] Session connected for +${cleanNumber}`);
    } else if (connection === "close") {
      connectedNumbers.delete(cleanNumber);
      activeSockets.delete(cleanNumber);
      const code = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
      lastConnectionError = lastDisconnect?.error?.message || `Disconnected (code ${code || "unknown"})`;
      if (code !== DisconnectReason?.loggedOut && sock.authState?.creds?.registered) {
        startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
          lastConnectionError = err.message;
        });
      }
    }
  });

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }

  if (!wantCode) {
    return "STARTED";
  }

  await new Promise((resolve) => setTimeout(resolve, 1500));
  const rawCode = await sock.requestPairingCode(cleanNumber);
  const cleanCode = String(rawCode || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!cleanCode) {
    throw new Error("WhatsApp did not return a pairing code.");
  }
  return cleanCode.length === 8 ? `${cleanCode.slice(0, 4)}-${cleanCode.slice(4)}` : cleanCode;
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  return startOrPairWhatsAppSession(phoneNumber, { wantCode: true });
}

function restoreSavedSessions() {
  try {
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const phone = normalizePhone(entry.name);
      if (phone.length >= 8) {
        startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
          lastConnectionError = err.message;
        });
      }
    }
  } catch (err) {
    lastConnectionError = err.message;
  }
}

function createWebServer() {
  const app = express();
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
  <title>Shahzad Zakhmi 007 — WhatsApp Pairing</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      font-family: Arial, sans-serif;
      background: #0b1020;
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #131b33;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 18px;
      padding: 24px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.45);
    }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p { margin: 0 0 18px; color: #94a3b8; font-size: 13px; }
    input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid rgba(255,255,255,0.16);
      background: #0b1020;
      color: #fff;
      font-size: 15px;
      margin-bottom: 12px;
    }
    button {
      width: 100%;
      padding: 12px;
      border: 0;
      border-radius: 10px;
      background: #2563eb;
      color: #fff;
      font-weight: bold;
      font-size: 15px;
      cursor: pointer;
    }
    .result {
      margin-top: 16px;
      padding: 12px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.9);
      font-size: 14px;
      word-break: break-word;
    }
    .code {
      font-size: 22px;
      font-weight: bold;
      letter-spacing: 3px;
      color: #38bdf8;
      margin-top: 6px;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Shahzad Zakhmi 007</h1>
    <p>Enter WhatsApp number with country code (e.g. 923001234567)</p>
    <input id="phone" type="tel" placeholder="923001234567" />
    <button id="btn" onclick="pairNow()">Generate Pairing Code</button>
    <div id="out" class="result" style="display:none;"></div>
  </div>
  <script>
    async function pairNow() {
      const phone = document.getElementById("phone").value.trim();
      const out = document.getElementById("out");
      const btn = document.getElementById("btn");
      out.style.display = "block";
      out.innerHTML = "Requesting pairing code...";
      btn.disabled = true;
      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, phoneNumber: phone })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          out.innerHTML = "Error: " + (data.message || data.error || "Failed");
        } else if (data.alreadyLinked) {
          out.innerHTML = "Status: Already connected!";
        } else {
          out.innerHTML = "Pairing Code:<div class='code'>" + (data.code || data.pairingCode) + "</div>";
        }
      } catch (e) {
        out.innerHTML = "Network error: " + e.message;
      } finally {
        btn.disabled = false;
      }
    }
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
      version: config.version,
      mode: st.mode,
      totalCommands: ALL_100_COMMANDS.length,
      connectedSessions: getConnectedSessionCount(),
      uptimeMs: Date.now() - startTime,
      lastError: lastConnectionError,
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      if (config.pairApiKey) {
        const provided = String(req.headers["x-api-key"] || "");
        if (provided !== config.pairApiKey) {
          return res.status(401).json({ success: false, message: "Unauthorized pairing request." });
        }
      }

      const rawPhone = req.body?.phoneNumber || req.body?.phone || "";
      const phone = normalizePhone(rawPhone);
      if (phone.length < 8 || phone.length > 15) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid WhatsApp number with country code (8 to 15 digits).",
        });
      }

      const code = await requestRealWhatsAppPairingCode(phone);
      if (code === "ALREADY_CONNECTED") {
        return res.json({
          success: true,
          alreadyLinked: true,
          pairingCode: null,
          code: "CONNECTED",
          connectedSessions: getConnectedSessionCount(),
          message: "This WhatsApp account is already linked and active.",
        });
      }

      return res.json({
        success: true,
        alreadyLinked: false,
        pairingCode: code,
        code,
        connectedSessions: getConnectedSessionCount(),
        message: "Pairing code generated. Enter it in WhatsApp > Linked Devices.",
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "Failed to generate pairing code.",
      });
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
