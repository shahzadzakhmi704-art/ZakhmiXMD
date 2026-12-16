const fs = require("fs");
const path = require("path");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");

let config;
try {
  config = require("./config");
} catch {
  config = {
    botName: "Shahzad Zakhmi 007",
    logLevel: "silent",
    dataDir: path.join(process.cwd(), "data"),
    sessionsDir: path.join(process.cwd(), "sessions"),
    mediaDir: path.join(process.cwd(), "media"),
    autoReconnect: true,
    port: Number(process.env.PORT || 8080),
  };
}

let PersistentStore;
try {
  ({ PersistentStore } = require("./store"));
} catch {
  PersistentStore = class {
    constructor() {}
  };
}

let handleCommand;
try {
  ({ handleCommand } = require("./commands100"));
} catch {
  handleCommand = () => ({ handled: false });
}

const store = new PersistentStore();
const logger = pino({ level: config.logLevel || "silent" });

const socketsByPhone = new Map();
const sessionStatuses = new Map();
let primarySocket = null;
let primaryConnected = false;

function normalizePhone(raw = "") {
  return String(raw || "").replace(/[^0-9]/g, "").trim();
}

function getSessionDir(phone) {
  const baseDir = config.sessionsDir || path.join(process.cwd(), "sessions");
  return path.join(baseDir, `session_${normalizePhone(phone) || "primary"}`);
}

function setSessionStatus(phone, patch = {}) {
  const key = normalizePhone(phone) || "primary";
  const current = sessionStatuses.get(key) || {
    phone: key,
    status: "disconnected",
    connected: false,
    lastError: null,
    updatedAt: Date.now(),
  };
  const next = {
    ...current,
    ...patch,
    phone: key,
    updatedAt: Date.now(),
  };
  sessionStatuses.set(key, next);
  return next;
}

function getSessionStatus(phone) {
  const key = normalizePhone(phone) || "primary";
  const liveSock = socketsByPhone.get(key);
  const existing = sessionStatuses.get(key);
  if (liveSock && liveSock.user) {
    return setSessionStatus(key, {
      status: "connected",
      connected: true,
      lastError: null,
    });
  }
  return (
    existing || {
      phone: key,
      status: "not_found",
      connected: false,
      lastError: null,
      updatedAt: Date.now(),
    }
  );
}

function getConnectedSessionCount() {
  let count = 0;
  for (const [, sock] of socketsByPhone.entries()) {
    if (sock && sock.user) count += 1;
  }
  if (count === 0 && primarySocket && primarySocket.user) {
    return 1;
  }
  return count;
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
    m.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

function extractMentioned(msg) {
  const m = msg?.message;
  return (
    m?.extendedTextMessage?.contextInfo?.mentionedJid ||
    m?.imageMessage?.contextInfo?.mentionedJid ||
    m?.videoMessage?.contextInfo?.mentionedJid ||
    []
  );
}

function extractQuotedSender(msg) {
  const m = msg?.message;
  return m?.extendedTextMessage?.contextInfo?.participant || "";
}

async function deliverCommandResult(sock, result) {
  if (!sock || !result || !result.handled || !result.to) return;

  if (result.type === "audio" && result.audioPath && fs.existsSync(result.audioPath)) {
    const audioBuffer = fs.readFileSync(result.audioPath);
    await sock.sendMessage(result.to, {
      audio: audioBuffer,
      mimetype: result.mimetype || "audio/mpeg",
      ptt: Boolean(result.ptt),
      mentions: Array.isArray(result.mentions) ? result.mentions : [],
    });
    return;
  }

  if (result.text) {
    await sock.sendMessage(result.to, {
      text: result.text,
      mentions: Array.isArray(result.mentions) ? result.mentions : [],
    });
  }
}

async function createWhatsAppSession(phone = "primary", options = {}) {
  const cleanPhone = normalizePhone(phone) || "primary";
  const sessionDir = getSessionDir(cleanPhone);
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  let version;
  try {
    const latest = await fetchLatestBaileysVersion();
    version = latest.version;
  } catch {
    version = undefined;
  }

  const sock = makeWASocket({
    ...(version ? { version } : {}),
    logger,
    auth: state,
    printQRInTerminal: false,
    browser: [config.botName || "Shahzad Zakhmi 007", "Chrome", "1.0.0"],
  });

  socketsByPhone.set(cleanPhone, sock);
  if (!primarySocket) {
    primarySocket = sock;
  }

  setSessionStatus(cleanPhone, {
    status: state.creds?.registered ? "connecting" : "pairing_pending",
    connected: Boolean(state.creds?.registered && sock.user),
    lastError: null,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "open") {
      if (cleanPhone === "primary" || sock === primarySocket) {
        primaryConnected = true;
      }
      setSessionStatus(cleanPhone, {
        status: "connected",
        connected: true,
        lastError: null,
      });
    } else if (connection === "close") {
      if (cleanPhone === "primary" || sock === primarySocket) {
        primaryConnected = false;
      }
      const statusCode =
        lastDisconnect?.error?.output?.statusCode ||
        lastDisconnect?.error?.statusCode ||
        null;
      const loggedOut = statusCode === DisconnectReason.loggedOut;

      setSessionStatus(cleanPhone, {
        status: loggedOut ? "logged_out" : "disconnected",
        connected: false,
        lastError: lastDisconnect?.error?.message || null,
      });

      if (!loggedOut && config.autoReconnect !== false) {
        setTimeout(() => {
          createWhatsAppSession(cleanPhone).catch(() => {});
        }, 5000);
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages = [], type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      if (!msg?.message || msg.key?.remoteJid === "status@broadcast") continue;
      const chatId = msg.key.remoteJid;
      const fromMe = Boolean(msg.key.fromMe);
      const senderId = fromMe
        ? sock.user?.id || `${cleanPhone}@s.whatsapp.net`
        : msg.key.participant || chatId;
      const text = extractMessageText(msg);
      if (!text) continue;

      const result = handleCommand(
        {
          text,
          chatId,
          senderId,
          fromMe,
          mentioned: extractMentioned(msg),
          quotedSender: extractQuotedSender(msg),
        },
        store
      );

      if (result && result.handled) {
        if (result.action === "PAIR_REQUEST" && result.phone) {
          try {
            const code = await requestRealWhatsAppPairingCode(result.phone);
            await sock.sendMessage(chatId, {
              text: [
                "*WHATSAPP PAIRING CODE*",
                "",
                `Number: +${result.phone}`,
                `Code: *${code}*`,
                "",
                "1. Open WhatsApp on the target phone",
                "2. Go to Linked Devices > Link a Device",
                "3. Tap Link with phone number instead",
                `4. Enter code: ${code}`,
              ].join("\n"),
            });
          } catch (err) {
            await sock.sendMessage(chatId, {
              text: `❌ Pairing failed: ${err.message || "Could not generate code."}`,
            });
          }
        } else {
          await deliverCommandResult(sock, result);
        }
      }
    }
  });

  if (options.requestPairingFor && !state.creds?.registered && cleanPhone !== "primary") {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const rawCode = await sock.requestPairingCode(cleanPhone);
    const formattedCode = String(rawCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    const displayCode =
      formattedCode.length === 8
        ? `${formattedCode.slice(0, 4)}-${formattedCode.slice(4)}`
        : formattedCode;
    setSessionStatus(cleanPhone, {
      status: "pairing_pending",
      connected: false,
      lastError: null,
    });
    return displayCode;
  }

  return sock;
}

async function requestRealWhatsAppPairingCode(phoneNumber) {
  const cleanPhone = normalizePhone(phoneNumber);
  if (cleanPhone.length < 8 || cleanPhone.length > 15) {
    throw new Error("Please enter a valid WhatsApp number with country code (8 to 15 digits).");
  }

  const existingSock = socketsByPhone.get(cleanPhone);
  if (existingSock && existingSock.user) {
    setSessionStatus(cleanPhone, {
      status: "connected",
      connected: true,
      lastError: null,
    });
    return "ALREADY_CONNECTED";
  }

  const code = await createWhatsAppSession(cleanPhone, { requestPairingFor: cleanPhone });
  return code;
}

function loadPairServerIfPresent() {
  const candidates = [
    path.join(process.cwd(), "pair-server.js"),
    path.join(process.cwd(), "bot", "pair-server.js"),
    path.join(__dirname, "..", "pair-server.js"),
    path.join(process.cwd(), "pair server.js"),
    path.join(process.cwd(), "bot", "pair server.js"),
    path.join(__dirname, "..", "pair server.js"),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      require(file);
      return true;
    }
  }
  return false;
}

async function startBot() {
  fs.mkdirSync(config.dataDir || path.join(process.cwd(), "data"), { recursive: true });
  fs.mkdirSync(config.sessionsDir || path.join(process.cwd(), "sessions"), { recursive: true });
  fs.mkdirSync(config.mediaDir || path.join(process.cwd(), "media"), { recursive: true });

  if (require.main === module) {
    loadPairServerIfPresent();
  }

  createWhatsAppSession("primary").catch((err) => {
    console.error("Primary session error:", err?.message || err);
  });

  try {
    const sessionsDir = config.sessionsDir || path.join(process.cwd(), "sessions");
    const entries = fs.readdirSync(sessionsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith("session_") && entry.name !== "session_primary") {
        const subPhone = normalizePhone(entry.name.replace(/^session_/, ""));
        if (subPhone) {
          createWhatsAppSession(subPhone).catch(() => {});
        }
      }
    }
  } catch {
    // Ignore session scan errors
  }
}

if (require.main === module) {
  startBot().catch((err) => {
    console.error("Failed to start bot:", err);
  });
}

module.exports = {
  startBot,
  createWhatsAppSession,
  requestRealWhatsAppPairingCode,
  getConnectedSessionCount,
  getSessionStatus,
  isPrimaryConnected: () => primaryConnected,
};
