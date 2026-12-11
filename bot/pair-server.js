const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason,
} = require("@whiskeysockets/baileys");

let botModule = null;
try {
  botModule = require("./src/index.js");
} catch (err) {
  console.warn("[pair-server] Could not load ./src/index.js yet:", err.message);
}

const app = express();
const PORT = Number(process.env.PORT || 3001);
const STORAGE_ROOT = path.resolve(process.env.SESSION_STORAGE_DIR || "./sessions");
const PAIR_API_KEY = (process.env.PAIR_API_KEY || "").trim();

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS policy"));
    },
  })
);
app.use(express.json({ limit: "64kb" }));

if (!fs.existsSync(STORAGE_ROOT)) {
  fs.mkdirSync(STORAGE_ROOT, { recursive: true });
}

const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;

function checkRateLimit(clientKey) {
  const now = Date.now();
  const entry = rateLimitMap.get(clientKey);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(clientKey, { windowStart: now, count: 1 });
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  entry.count += 1;
  return true;
}

function isAuthorized(req) {
  if (!PAIR_API_KEY) {
    return true;
  }
  const headerKey = String(req.headers["x-api-key"] || "").trim();
  const authHeader = String(req.headers.authorization || "").trim();
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  return headerKey === PAIR_API_KEY || bearerToken === PAIR_API_KEY;
}

function normalizePhone(input) {
  return String(input || "").replace(/[^0-9]/g, "");
}

function getSessionPath(phoneNumber) {
  return path.join(STORAGE_ROOT, `wa_${phoneNumber}`);
}

async function dispatchIncomingMessage(sock, upsert) {
  if (!botModule || !upsert || !Array.isArray(upsert.messages)) return;
  for (const msg of upsert.messages) {
    if (!msg || !msg.message) continue;
    try {
      if (typeof botModule === "function") {
        await botModule(sock, msg, upsert);
      } else if (typeof botModule.handleMessage === "function") {
        await botModule.handleMessage(sock, msg);
      } else if (typeof botModule.onMessage === "function") {
        await botModule.onMessage(sock, msg);
      } else if (typeof botModule.processMessage === "function") {
        await botModule.processMessage(sock, msg);
      }
    } catch (err) {
      console.error("[pair-server] Error passing incoming message to bot/src/index.js:", err.message);
    }
  }
}

const activeSockets = new Map();

async function createOrGetSocket(phoneNumber, { allowRestart = true } = {}) {
  const sessionDir = getSessionPath(phoneNumber);
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    auth: state,
    printQRInTerminal: false,
    browser: ["Shahzad MD", "Chrome", "1.0.0"],
  });

  activeSockets.set(phoneNumber, sock);
  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("messages.upsert", async (upsert) => {
    await dispatchIncomingMessage(sock, upsert);
  });

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === "open") {
      console.log(`[pair-server] WhatsApp connection opened for session ${sessionDir}`);
    } else if (connection === "close") {
      activeSockets.delete(phoneNumber);
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut && allowRestart;
      console.log(
        `[pair-server] Connection closed for ${sessionDir} (status=${statusCode || "unknown"}, reconnect=${shouldReconnect})`
      );
      if (shouldReconnect) {
        setTimeout(() => {
          createOrGetSocket(phoneNumber, { allowRestart: true }).catch((err) => {
            console.error("[pair-server] Reconnect failed:", err.message);
          });
        }, 2000);
      }
    }
  });

  return sock;
}

async function restoreSavedSessions() {
  if (!fs.existsSync(STORAGE_ROOT)) return;
  const entries = fs.readdirSync(STORAGE_ROOT, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith("wa_")) continue;
    const phoneNumber = entry.name.slice(3);
    const credsFile = path.join(STORAGE_ROOT, entry.name, "creds.json");
    if (fs.existsSync(credsFile)) {
      console.log(`[pair-server] Restoring saved session ${entry.name}`);
      createOrGetSocket(phoneNumber, { allowRestart: true }).catch((err) => {
        console.error(`[pair-server] Failed to restore ${entry.name}:`, err.message);
      });
    }
  }
}

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "Shahzad Zakhmi 007 Pairing Backend",
    activeSessions: activeSockets.size,
  });
});

app.post("/api/pair", async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: "Unauthorized pairing request." });
  }

  const clientIp = String(req.headers["x-forwarded-for"] || req.ip || "unknown");
  const phoneNumber = normalizePhone(req.body?.phoneNumber || req.body?.phone);

  if (phoneNumber.length < 8 || phoneNumber.length > 15) {
    return res
      .status(400)
      .json({ error: "Invalid phone number. Include country code (8 to 15 digits)." });
  }

  if (!checkRateLimit(`${clientIp}:${phoneNumber}`)) {
    return res.status(429).json({ error: "Too many pairing requests. Please wait and retry." });
  }

  try {
    const sock = await createOrGetSocket(phoneNumber, { allowRestart: true });

    if (sock.authState?.creds?.registered) {
      return res.status(409).json({
        alreadyLinked: true,
        error: "This phone number already has a linked session on the server.",
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 1500));
    const rawCode = await sock.requestPairingCode(phoneNumber);
    const pairingCode = String(rawCode || "").trim();

    if (!pairingCode) {
      return res.status(502).json({
        error: "WhatsApp did not return a pairing code. Try again.",
      });
    }

    return res.json({
      ok: true,
      pairingCode,
      message: "Pairing code generated.",
    });
  } catch (err) {
    console.error("[pair-server] Pairing error:", err.message);
    return res.status(502).json({
      error: err?.message || "Failed to request pairing code from WhatsApp.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`[pair-server] Listening on port ${PORT}`);
  restoreSavedSessions().catch((err) => {
    console.error("[pair-server] Session restore error:", err.message);
  });
});
