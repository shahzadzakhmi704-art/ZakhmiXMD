const express = require("express");
const cors = require("cors");

let config = {};
try {
  config = require("./src/config");
} catch {
  config = {};
}

let botModule = {};
try {
  botModule = require("./src/index");
} catch (err) {
  console.error("Warning: failed to load ./src/index:", err?.message || err);
  botModule = {};
}

const app = express();
const PORT = Number(process.env.PORT || config.port || 8080);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

function cleanPhone(raw = "") {
  return String(raw || "").replace(/[^0-9]/g, "").trim();
}

app.get("/health", (_req, res) => {
  const connectedSessions =
    typeof botModule.getConnectedSessionCount === "function"
      ? botModule.getConnectedSessionCount()
      : 0;
  res.status(200).json({
    ok: true,
    bot: config.botName || "ZakhmiXMD",
    connectedSessions,
  });
});

app.get("/", (_req, res) => {
  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SHAHZAD ZAKHMI 007 — Pairing</title>
  <style>
    body { margin:0; font-family: monospace; background:#09090b; color:#86efac; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:16px; }
    .card { width:100%; max-width:420px; border:1px solid rgba(34,197,94,0.4); border-radius:16px; padding:20px; background:#000; }
    input, button { width:100%; padding:10px; margin-top:10px; border-radius:8px; border:1px solid rgba(34,197,94,0.4); background:#09090b; color:#86efac; box-sizing:border-box; }
    button { background:rgba(34,197,94,0.2); font-weight:bold; cursor:pointer; }
    .code { font-size:24px; letter-spacing:4px; margin-top:12px; color:#4ade80; font-weight:bold; }
    .msg { margin-top:10px; font-size:13px; color:#bbf7d0; }
    .err { margin-top:10px; font-size:13px; color:#f87171; }
  </style>
</head>
<body>
  <div class="card">
    <h2>SHAHZAD ZAKHMI 007</h2>
    <div>WhatsApp Pairing Server (Port ${PORT})</div>
    <input id="phone" type="tel" placeholder="923256326517" />
    <button id="btn" type="button">Generate Pairing Code</button>
    <div id="codeBox" class="code"></div>
    <div id="msgBox" class="msg"></div>
    <div id="errBox" class="err"></div>
  </div>
  <script>
    const btn = document.getElementById("btn");
    const phoneEl = document.getElementById("phone");
    const codeBox = document.getElementById("codeBox");
    const msgBox = document.getElementById("msgBox");
    const errBox = document.getElementById("errBox");

    btn.addEventListener("click", async () => {
      codeBox.textContent = "";
      msgBox.textContent = "";
      errBox.textContent = "";
      const phone = (phoneEl.value || "").replace(/[^0-9]/g, "");
      if (phone.length < 8 || phone.length > 15) {
        errBox.textContent = "Please enter a valid number with country code.";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Generating...";
      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, phoneNumber: phone })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          errBox.textContent = data.message || "Failed to generate pairing code.";
        } else {
          codeBox.textContent = data.code || data.pairingCode || "";
          msgBox.textContent = data.message || "Enter this code in WhatsApp Linked Devices.";
        }
      } catch (e) {
        errBox.textContent = e.message || "Network error.";
      } finally {
        btn.disabled = false;
        btn.textContent = "Generate Pairing Code";
      }
    });
  </script>
</body>
</html>`);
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

    const phone = cleanPhone(req.body?.phoneNumber || req.body?.phone || "");
    if (phone.length < 8 || phone.length > 15) {
      return res.status(400).json({
        success: false,
        message:
          "Please enter a valid WhatsApp number with country code (8 to 15 digits).",
      });
    }

    if (typeof botModule.requestRealWhatsAppPairingCode !== "function") {
      return res.status(500).json({
        success: false,
        message: "Pairing handler is not available on bot module.",
      });
    }

    const code = await botModule.requestRealWhatsAppPairingCode(phone);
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
      message: err?.message || "Could not generate pairing code.",
    });
  }
});

if (require.main === module) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Pair server running on port ${PORT}`);
  });
}

module.exports = app;
