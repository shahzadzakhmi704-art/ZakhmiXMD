const express = require("express");
const cors = require("cors");
const config = require("./src/config");
const botModule = require("./src/index");
const {
  requestRealWhatsAppPairingCode,
  getConnectedSessionCount,
} = botModule;

const app = express();
const PORT = Number(process.env.PORT || config.port || 8080);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    bot: config.botName,
    connectedSessions: getConnectedSessionCount(),
  });
});

app.get("/api/session/status", (req, res) => {
  const phone = String(req.query?.phone || "").replace(/[^0-9]/g, "").trim();
  if (!phone) {
    return res.status(400).json({
      success: false,
      message: "Phone query parameter is required.",
    });
  }

  const session =
    typeof botModule.getSessionStatus === "function"
      ? botModule.getSessionStatus(phone)
      : { phone, status: "unknown", connected: false };

  return res.status(200).json({
    success: true,
    session,
  });
});

app.post("/api/pair", async (req, res) => {
  try {
    if (config.pairApiKey) {
      const key = String(req.headers["x-api-key"] || "");
      if (key !== config.pairApiKey) {
        return res
          .status(401)
          .json({ success: false, message: "Invalid API key." });
      }
    }

    const phone = String(req.body?.phoneNumber || req.body?.phone || "").replace(
      /[^0-9]/g,
      ""
    );
    if (phone.length < 8 || phone.length > 15) {
      return res.status(400).json({
        success: false,
        message:
          "Please enter a valid WhatsApp number with country code (8 to 15 digits).",
      });
    }

    const code = await requestRealWhatsAppPairingCode(phone);
    if (code === "ALREADY_CONNECTED") {
      return res.json({
        success: true,
        alreadyLinked: true,
        pairingCode: null,
        code: "CONNECTED",
        message: "This number is already paired and connected.",
      });
    }

    return res.json({
      success: true,
      alreadyLinked: false,
      pairingCode: code,
      code,
      message: "Pairing code generated from WhatsApp socket.",
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || "Could not generate pairing code.",
    });
  }
});

if (require.main === module) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Pair server running on port ${PORT}`);
  });
}

module.exports = app;
