const express = require("express");
const cors = require("cors");

let botModule = {};
try {
  botModule = require("./src/index");
} catch {
  try {
    botModule = require("../src/index");
  } catch {
    botModule = {};
  }
}

const app = express();
const PORT = Number(process.env.PORT || 8080);

app.use(cors());
app.use(express.json());

function cleanPhone(raw = "") {
  return String(raw || "").replace(/[^0-9]/g, "").trim();
}

app.get("/", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "ZakhmiXMD Pair Server",
    primaryConnected:
      typeof botModule.isPrimaryConnected === "function"
        ? botModule.isPrimaryConnected()
        : false,
    connectedSessions:
      typeof botModule.getConnectedSessionCount === "function"
        ? botModule.getConnectedSessionCount()
        : 0,
  });
});

app.post("/api/pair", async (req, res) => {
  try {
    const rawPhone = req.body?.phone || req.body?.phoneNumber || "";
    const phone = cleanPhone(rawPhone);

    if (phone.length < 8 || phone.length > 15) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid WhatsApp number with country code.",
      });
    }

    if (typeof botModule.requestRealWhatsAppPairingCode !== "function") {
      return res.status(500).json({
        success: false,
        message: "Pairing handler is not available on bot module.",
      });
    }

    const code = await botModule.requestRealWhatsAppPairingCode(phone);
    const session =
      typeof botModule.getSessionStatus === "function"
        ? botModule.getSessionStatus(phone)
        : {
            phone,
            status: code === "ALREADY_CONNECTED" ? "connected" : "pairing_pending",
            connected: code === "ALREADY_CONNECTED",
          };

    return res.status(200).json({
      success: true,
      code,
      pairingCode: code,
      session,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err?.message || "Failed to generate pairing code.",
    });
  }
});

app.get("/api/pair", (req, res) => {
  const phone = cleanPhone(req.query?.phone || "");
  if (!phone) {
    return res.status(400).json({
      success: false,
      message: "Phone parameter is required.",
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

app.get("/api/session/status", (req, res) => {
  const phone = cleanPhone(req.query?.phone || "");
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

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Pair server listening on port ${PORT}`);
});
