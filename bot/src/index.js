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
const { handleLiveControlCommand } = require("./liveControl");
const { getSongTrack } = require("./ytMusic");
const { buildStickerBuffer } = require("./stickerMaker");

const startTime = Date.now();
const store = new PersistentStore();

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
  "mode",
  "public",
  "private",
  "allow",
  "disallow",
  "blockuser",
  "unblockuser",
  "users",
]);

const SESSIONS_ROOT = path.join(process.cwd(), "sessions");
fs.mkdirSync(SESSIONS_ROOT, { recursive: true });

const socketsByPhone = new Map();
const sessionStatusByPhone = new Map();
const sessionLocksByPhone = new Map();
let lastConnectionError = null;

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

function normalizeJidUser(jid = "") {
  return String(jid).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getConfiguredOwnerNumber() {
  return normalizePhone(
    process.env.OWNER_NUMBER || store.getState()?.ownerNumber || config.ownerNumber || ""
  );
}

function isRealOwner(senderNum) {
  const ownerNum = getConfiguredOwnerNumber();
  return Boolean(ownerNum && senderNum && senderNum === ownerNum);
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
  return next;
}

function getConnectedSessionCount() {
  let count = 0;
  for (const info of sessionStatusByPhone.values()) {
    if (info.connected) count += 1;
  }
  return count;
}

function getActiveSessionNumbers() {
  const list = [];
  for (const [phone, info] of sessionStatusByPhone.entries()) {
    if (info.connected) list.push(phone);
  }
  return list;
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

function withTimeout(promise, ms, label = "Operation timed out") {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timerId));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function attachSocketEvents(sock, phone) {
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages || []) {
      try {
        if (!msg?.message || !msg?.key) continue;
        const chatId = msg.key.remoteJid;
        if (!chatId || chatId === "status@broadcast") continue;

        const isGroup = chatId.endsWith("@g.us");
        const senderId = isGroup ? msg.key.participant || "" : chatId;
        const senderNum = normalizeJidUser(senderId);
        const owner = isRealOwner(senderNum);

        const state = store.getState();
        const blocked = new Set(state.blockedUsers || []);
        const allowed = new Set(state.allowedUsers || []);

        if (blocked.has(senderNum) && !owner) continue;
        if (state.mode === "PRIVATE" && !owner && !allowed.has(senderNum)) continue;

        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          msg.message.imageMessage?.caption ||
          msg.message.videoMessage?.caption ||
          "";

        const parsed = parseCommand(text, state.prefix || ".");
        if (!parsed) continue;
        if (OWNER_ONLY_COMMANDS.has(parsed.command) && !owner) continue;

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
            isAdmin: owner,
            store,
            setBotMode: (m) => store.setMode(m),
            getBotMode: () => store.getState().mode,
          });
          if (liveRes?.handled && liveRes.text) {
            await sock.sendMessage(chatId, { text: liveRes.text }, { quoted: msg });
            continue;
          }
        }

        if (parsed.command === "play" || parsed.command === "song" || parsed.command === "music" || parsed.command === "ytsearch") {
          const track = await getSongTrack(parsed.rawArgs);
          await sock.sendMessage(chatId, { text: track.text }, { quoted: msg });
          if (track.ok && track.audioBuffer) {
            await sock.sendMessage(
              chatId,
              { audio: track.audioBuffer, mimetype: track.audioMimetype || "audio/mpeg", ptt: false },
              { quoted: msg }
            );
          }
          continue;
        }

        if (parsed.command === "sticker" || parsed.command === "s" || parsed.command === "as") {
          const baileys = require("@whiskeysockets/baileys");
          const downloadContentFromMessage = baileys.downloadContentFromMessage;
          const imgMsg = msg.message.imageMessage || msg.message.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage;
          const vidMsg = msg.message.videoMessage || msg.message.extendedTextMessage?.contextInfo?.quotedMessage?.videoMessage;
          const target = imgMsg || vidMsg;
          const kind = imgMsg ? "image" : vidMsg ? "video" : null;
          if (!target || !kind || typeof downloadContentFromMessage !== "function") {
            await sock.sendMessage(chatId, { text: "Reply to an image or video with `.s` or `.sticker`." }, { quoted: msg });
            continue;
          }
          const stream = await downloadContentFromMessage(target, kind);
          const chunks = [];
          for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          const webp = await buildStickerBuffer(Buffer.concat(chunks), kind);
          await sock.sendMessage(chatId, { sticker: webp, mimetype: "image/webp" }, { quoted: msg });
          continue;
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
          isAdmin: owner,
          store,
          runtime: {
            startTime,
            sessionNumber: phone,
            ownerNumber: getConfiguredOwnerNumber(),
            socketConnected: getConnectedSessionCount() > 0,
            getConnectedSessionCount,
            getActiveSessionNumbers,
            lastError: lastConnectionError,
          },
        });

        if (cmdRes?.handled && cmdRes.text) {
          await sock.sendMessage(chatId, { text: cmdRes.text }, { quoted: msg });
        }
      } catch (err) {
        lastConnectionError = err?.message || String(err);
      }
    }
  });
}

async function startOrPairWhatsAppSession(phoneNumber, { wantCode = false } = {}) {
  const cleanNumber = normalizePhone(phoneNumber);
  if (cleanNumber.length < 8 || cleanNumber.length > 15) {
    throw new Error("Enter a valid phone number with country code (8 to 15 digits).");
  }

  return withSessionLock(cleanNumber, async () => {
    const baileys = require("@whiskeysockets/baileys");
    const makeWASocket = baileys.default || baileys.makeWASocket;
    const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers } = baileys;

    const existing = socketsByPhone.get(cleanNumber);
    if (existing && !wantCode) {
      const currentInfo = sessionStatusByPhone.get(cleanNumber);
      if (currentInfo?.connected) {
        return { code: "ALREADY_CONNECTED", status: currentInfo };
      }
    }

    if (existing) {
      try {
        existing.ev.removeAllListeners();
        existing.end(undefined);
      } catch {}
      socketsByPhone.delete(cleanNumber);
    }

    const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
    fs.mkdirSync(sessionDir, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    setSessionStatus(cleanNumber, wantCode ? "pairing_pending" : "connecting", { lastError: null });

    const { version } = await withTimeout(
      fetchLatestBaileysVersion(),
      15000,
      "Timed out while fetching WhatsApp version."
    );

    const browserTuple =
      typeof Browsers?.ubuntu === "function"
        ? Browsers.ubuntu("Chrome")
        : ["Ubuntu", "Chrome", "20.0.04"];

    const sock = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false,
      browser: browserTuple,
      qrTimeout: 60000,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });

    socketsByPhone.set(cleanNumber, sock);
    await attachSocketEvents(sock, cleanNumber);
    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", (update) => {
      const { connection, lastDisconnect } = update || {};
      if (connection === "open") {
        lastConnectionError = null;
        setSessionStatus(cleanNumber, "open", { lastError: null });
      } else if (connection === "close") {
        if (socketsByPhone.get(cleanNumber) === sock) {
          socketsByPhone.delete(cleanNumber);
        }
        const statusCode =
          lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
        const reasonText = lastDisconnect?.error?.message || `Closed (${statusCode || "unknown"})`;
        lastConnectionError = reasonText;

        if (statusCode === DisconnectReason?.loggedOut) {
          setSessionStatus(cleanNumber, "logged_out", { lastError: reasonText });
          return;
        }

        setSessionStatus(cleanNumber, "disconnected", { lastError: reasonText });
        if (state?.creds?.registered) {
          setTimeout(() => {
            startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
              lastConnectionError = err?.message || String(err);
              setSessionStatus(cleanNumber, "disconnected", { lastError: lastConnectionError });
            });
          }, 3000);
        }
      }
    });

    if (state?.creds?.registered) {
      return { code: "ALREADY_CONNECTED", status: sessionStatusByPhone.get(cleanNumber) };
    }
    if (!wantCode) {
      return { code: "STARTED", status: sessionStatusByPhone.get(cleanNumber) };
    }

    await sleep(1500);
    const rawCode = await withTimeout(
      sock.requestPairingCode(cleanNumber),
      20000,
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

async function requestRealWhatsAppPairingCode(phoneNumber) {
  const res = await startOrPairWhatsAppSession(phoneNumber, { wantCode: true });
  return res.code;
}

function restoreSavedSessions() {
  try {
    const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const phone = normalizePhone(entry.name);
      if (phone.length >= 8) {
        startOrPairWhatsAppSession(phone, { wantCode: false }).catch((err) => {
          lastConnectionError = err?.message || String(err);
          setSessionStatus(phone, "disconnected", { lastError: lastConnectionError });
        });
      }
    }
  } catch (err) {
    lastConnectionError = err?.message || String(err);
  }
}

function createWebServer() {
  const app = express();
  const apiKey = process.env.PAIRING_API_KEY || "";

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (req, res) => {
    const st = store.getState();
    res.status(200).json({
      status: "ok",
      botName: st.botName,
      ownerName: st.ownerName,
      connectedSessions: getConnectedSessionCount(),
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
      const result = await startOrPairWhatsAppSession(phone, { wantCode: true });
      return res.json({
        success: true,
        phone,
        code: result.code,
        pairingCode: result.code,
        alreadyLinked: result.code === "ALREADY_CONNECTED",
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
  createWebServer,
  requestRealWhatsAppPairingCode,
  startOrPairWhatsAppSession,
  getConnectedSessionCount,
};
