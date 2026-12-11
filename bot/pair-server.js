const express = require("express");
const cors = require("cors");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;

app.get("/health", (req, res) => {
  res.json({ ok: true, bot: "Shahzad Zakhmi 007" });
});

app.post("/pair", async (req, res) => {
  try {
    const rawPhone = String(req.body?.phone || "");
    const phone = rawPhone.replace(/[^0-9]/g, "");

    if (phone.length < 8) {
      return res.status(400).json({ error: "Invalid phone number with country code." });
    }

    const sessionDir = `./auth_session_${phone}`;
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      logger: pino({ level: "silent" }),
      auth: state,
      printQRInTerminal: false,
      browser: ["Shahzad MD", "Chrome", "1.0.0"],
    });

    sock.ev.on("creds.update", saveCreds);

    if (!sock.authState.creds.registered) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const code = await sock.requestPairingCode(phone);
      return res.json({ ok: true, phone, code });
    }

    return res.json({ ok: true, phone, message: "Session already registered." });
  } catch (err) {
    return res.status(500).json({
      error: "Failed to request WhatsApp pairing code.",
      details: err && err.message ? err.message : "Unknown error",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Pairing server running on port ${PORT}`);
});
