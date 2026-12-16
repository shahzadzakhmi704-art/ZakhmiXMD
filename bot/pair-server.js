const express = require("express");
const cors = require("cors");
const config = require("./src/config");
const {
  startBot,
  requestRealWhatsAppPairingCode,
  getConnectedSessionCount,
  getSessionStatus,
} = require("./src/index");

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

function isAuthorized(req) {
  if (!config.pairApiKey) return true;
  const headerKey =
    req.headers["x-api-key"] ||
    req.headers["authorization"]?.replace(/^Bearer\s+/i, "") ||
    "";
  return headerKey === config.pairApiKey;
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    botName: config.botName,
    version: config.version,
    channelJid: config.channelJid,
    officialChannelUrl: config.officialChannelUrl,
    connectedSessions: getConnectedSessionCount(),
  });
});

app.get("/api/session/status", (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ success: false, message: "Unauthorized request." });
  }
  const phone = String(req.query?.phone || "").replace(/[^0-9]/g, "").trim();
  if (!phone) {
    return res.status(400).json({ success: false, message: "Phone query parameter is required." });
  }
  const session = getSessionStatus(phone);
  return res.json({
    success: true,
    phone,
    session,
    connectedSessions: getConnectedSessionCount(),
  });
});

app.post("/api/pair", async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ success: false, message: "Unauthorized pairing request." });
  }

  try {
    const rawPhone = req.body?.phone || req.body?.phoneNumber || "";
    const cleanPhone = String(rawPhone).replace(/[^0-9]/g, "").trim();
    if (cleanPhone.length < 8 || cleanPhone.length > 15) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid phone number with country code.",
      });
    }

    const code = await requestRealWhatsAppPairingCode(cleanPhone);
    const session = getSessionStatus(cleanPhone);

    return res.json({
      success: true,
      phone: cleanPhone,
      code,
      pairingCode: code,
      session,
      connectedSessions: getConnectedSessionCount(),
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err?.message || "Failed to generate WhatsApp pairing code.",
    });
  }
});

const port = config.port || 8080;
app.listen(port, () => {
  console.log(`${config.botName} pairing server listening on port ${port}`);
  startBot().catch((err) => {
    console.error("Bot startup warning:", err?.message || err);
  });
});

module.exports = app;
