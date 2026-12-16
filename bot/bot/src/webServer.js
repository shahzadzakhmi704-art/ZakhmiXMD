const express = require("express");
const cors = require("cors");

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createWebServer({
  store,
  config = {},
  normalizePhone,
  startOrPairWhatsAppSession,
  getConnectedSessionCount,
  getMenuCommandCount,
  getChannelUrl,
  getStartTime = () => Date.now(),
  getLastError = () => null,
  setLastError = () => {},
  maxSessions = 1000,
}) {
  const app = express();
  const apiKey = process.env.PAIRING_API_KEY || config.pairApiKey || "";

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.use((err, req, res, next) => {
    if (err && (err.type === "entity.parse.failed" || err instanceof SyntaxError)) {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON body sent to server.",
      });
    }
    return next(err);
  });

  app.get("/", (req, res) => {
    const st = typeof store?.getState === "function" ? store.getState() : {};
    const botTitle = escapeHtml(st.botName || config.botName || "Shahzad Zakhmi 007");
    const ownerTitle = escapeHtml(st.ownerName || config.ownerName || "Shahzad MD");
    const channelUrl = escapeHtml(
      typeof getChannelUrl === "function"
        ? getChannelUrl()
        : config.officialChannelUrl || "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22"
    );
    const totalCmds =
      typeof getMenuCommandCount === "function" ? Number(getMenuCommandCount()) || 80 : 80;
    const cap = Number(maxSessions) || 1000;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${botTitle} — ${ownerTitle}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Courier New", Courier, monospace;
      background-color: #030704;
      background-image:
        linear-gradient(rgba(0, 255, 102, 0.05) 1px, transparent 1px),
        linear-gradient(90deg, rgba(0, 255, 102, 0.05) 1px, transparent 1px),
        radial-gradient(circle at top, rgba(0, 255, 102, 0.14), #030704 70%);
      background-size: 28px 28px, 28px 28px, 100% 100%;
      color: #dcfce7;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
    }
    .panel {
      width: 100%;
      max-width: 500px;
      background: rgba(6, 15, 10, 0.94);
      border: 1px solid rgba(0, 255, 102, 0.45);
      box-shadow: 0 0 28px rgba(0, 255, 102, 0.16), inset 0 0 18px rgba(0, 255, 102, 0.05);
      border-radius: 18px;
      padding: 24px;
    }
    .tag {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid rgba(0, 255, 102, 0.45);
      background: rgba(0, 255, 102, 0.09);
      color: #00ff66;
      font-size: 11px;
      font-weight: bold;
      margin-bottom: 6px;
    }
    h1 { margin: 0; font-size: 20px; color: #00ff66; }
    .sub { margin: 4px 0 0; color: #86efac; font-size: 12px; line-height: 1.5; }
    .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 16px 0; }
    .stat-box {
      background: rgba(2, 10, 5, 0.88);
      border: 1px solid rgba(0, 255, 102, 0.25);
      border-radius: 10px;
      padding: 10px 8px;
      text-align: center;
    }
    .stat-label { font-size: 10px; color: #86efac; }
    .stat-val { font-size: 14px; font-weight: bold; color: #00ff66; margin-top: 4px; }
    .form-row { display: grid; grid-template-columns: 116px 1fr; gap: 8px; margin-bottom: 12px; }
    select, input {
      width: 100%;
      padding: 12px;
      border-radius: 10px;
      border: 1px solid rgba(0, 255, 102, 0.35);
      background: #020905;
      color: #00ff66;
      font-family: inherit;
      font-size: 14px;
    }
    .btn-pair {
      width: 100%;
      padding: 13px;
      border: 1px solid #00ff66;
      border-radius: 10px;
      background: rgba(0, 255, 102, 0.16);
      color: #00ff66;
      font-family: inherit;
      font-weight: bold;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-pair:disabled { opacity: 0.6; cursor: not-allowed; }
    .result {
      margin-top: 14px;
      padding: 14px;
      border-radius: 10px;
      background: #020905;
      border: 1px solid rgba(0, 255, 102, 0.35);
      font-size: 13px;
      line-height: 1.55;
    }
    .code-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin: 10px 0;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px dashed rgba(0, 255, 102, 0.55);
      background: rgba(0, 255, 102, 0.06);
    }
    .code-val { font-size: 22px; font-weight: bold; letter-spacing: 3px; color: #00ff66; user-select: all; }
    .btn-copy {
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid #00ff66;
      background: rgba(0, 255, 102, 0.18);
      color: #00ff66;
      font-family: inherit;
      font-weight: bold;
      cursor: pointer;
      white-space: nowrap;
    }
    .details-list { margin: 6px 0 0; padding-left: 18px; color: #bbf7d0; font-size: 12px; }
    .err { color: #f87171; }
    .footer-links { margin-top: 16px; display: flex; gap: 10px; flex-wrap: wrap; }
    .channel-btn {
      flex: 1;
      text-align: center;
      text-decoration: none;
      padding: 11px 14px;
      border-radius: 10px;
      border: 1px solid rgba(250, 204, 21, 0.65);
      background: rgba(250, 204, 21, 0.12);
      color: #fde047;
      font-weight: bold;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="panel">
    <div class="tag">NEON MATRIX • BAILEYS ENGINE</div>
    <h1>${botTitle}</h1>
    <p class="sub">${ownerTitle} — WhatsApp Pairing Portal (Capacity up to ${cap} Sessions)</p>

    <div class="stats-grid">
      <div class="stat-box"><div class="stat-label">API Status</div><div id="stApi" class="stat-val">CHECKING</div></div>
      <div class="stat-box"><div class="stat-label">Sessions</div><div id="stSessions" class="stat-val">0</div></div>
      <div class="stat-box"><div class="stat-label">Commands</div><div id="stCmds" class="stat-val">${totalCmds}</div></div>
    </div>

    <div class="form-row">
      <select id="cc">
        <option value="92" selected>🇵🇰 +92</option>
        <option value="91">🇮🇳 +91</option>
        <option value="971">🇦🇪 +971</option>
        <option value="966">🇸🇦 +966</option>
        <option value="1">🇺🇸 +1</option>
        <option value="44">🇬🇧 +44</option>
      </select>
      <input id="phone" type="tel" autocomplete="off" placeholder="3256326517 or 923256326517" />
    </div>

    <button id="btn" type="button" class="btn-pair">⚡ Generate Pairing Code</button>
    <div id="out" class="result" style="display:none;"></div>

    <div class="footer-links">
      <a class="channel-btn" href="${channelUrl}" target="_blank" rel="noopener noreferrer">
        Join WhatsApp Channel
      </a>
    </div>
  </div>

  <script>
    let latestPairCode = "";

    function setOutputText(msg, isError) {
      const out = document.getElementById("out");
      if (!out) return;
      out.style.display = "block";
      out.innerHTML = "";
      const div = document.createElement("div");
      if (isError) div.className = "err";
      div.textContent = msg;
      out.appendChild(div);
    }

    function showPairCodeCard(phone, code) {
      const out = document.getElementById("out");
      if (!out) return;
      latestPairCode = String(code || "").trim();
      out.style.display = "block";
      out.innerHTML =
        '<div><b>Pairing Code Generated for +' + phone + ':</b></div>' +
        '<div class="code-box">' +
          '<span id="codeDisplay" class="code-val"></span>' +
          '<button id="copyBtn" type="button" class="btn-copy">Copy Code</button>' +
        '</div>' +
        '<ul class="details-list">' +
          '<li>Open WhatsApp &gt; <b>Linked Devices</b> &gt; <b>Link a Device</b>.</li>' +
          '<li>Select <b>Link with phone number instead</b> and enter the code above.</li>' +
          '<li>Code expires shortly—enter it promptly on the phone.</li>' +
        '</ul>';
      const codeEl = document.getElementById("codeDisplay");
      if (codeEl) codeEl.textContent = latestPairCode;

      const copyBtn = document.getElementById("copyBtn");
      if (copyBtn) {
        copyBtn.addEventListener("click", () => {
          if (navigator.clipboard && latestPairCode) {
            navigator.clipboard.writeText(latestPairCode).then(() => {
              copyBtn.textContent = "Copied ✓";
            }).catch(() => {});
          }
        });
      }
    }

    async function refreshHealth() {
      try {
        const r = await fetch("/health", { cache: "no-store" });
        const j = await r.json();
        const apiEl = document.getElementById("stApi");
        const sesEl = document.getElementById("stSessions");
        const cmdEl = document.getElementById("stCmds");
        if (apiEl) apiEl.textContent = r.ok && j.status === "ok" ? "ONLINE" : "DEGRADED";
        if (sesEl) sesEl.textContent = String(j.connectedSessions ?? 0);
        if (cmdEl && j.totalCommands) cmdEl.textContent = String(j.totalCommands);
      } catch {
        const apiEl = document.getElementById("stApi");
        if (apiEl) apiEl.textContent = "OFFLINE";
      }
    }

    function buildFullPhone() {
      const cc = String(document.getElementById("cc").value || "").replace(/[^0-9]/g, "");
      const raw = String(document.getElementById("phone").value || "").replace(/[^0-9]/g, "");
      if (!raw) return "";
      if (raw.startsWith(cc) && raw.length >= 10) return raw;
      if (raw.startsWith("0") && raw.length >= 10) return cc + raw.slice(1);
      return cc + raw;
    }

    async function pairNow() {
      const btn = document.getElementById("btn");
      const phone = buildFullPhone();
      if (phone.length < 8 || phone.length > 15) {
        setOutputText("Error: Enter a valid phone number (8-15 digits).", true);
        return;
      }
      if (btn) btn.disabled = true;
      setOutputText("Generating pairing code for +" + phone + "...", false);

      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, phoneNumber: phone })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          setOutputText("Error: " + (data.message || "Failed to generate pairing code."), true);
        } else if (data.alreadyLinked) {
          setOutputText(
            "Status: Already connected ✓ (+" + phone + "). Send .menu in WhatsApp to view commands.",
            false
          );
        } else {
          showPairCodeCard(phone, data.code || data.pairingCode || "");
        }
        refreshHealth();
      } catch (e) {
        setOutputText("Error: " + (e && e.message ? e.message : "Network error"), true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    const pairBtn = document.getElementById("btn");
    if (pairBtn) pairBtn.addEventListener("click", pairNow);
    refreshHealth();
  </script>
</body>
</html>`);
  });

  app.get("/health", (req, res) => {
    const st = typeof store?.getState === "function" ? store.getState() : {};
    res.status(200).json({
      status: "ok",
      botName: st.botName || config.botName || "Shahzad Zakhmi 007",
      ownerName: st.ownerName || config.ownerName || "Shahzad MD",
      connectedSessions:
        typeof getConnectedSessionCount === "function" ? getConnectedSessionCount() : 0,
      maxSessions: Number(maxSessions) || 1000,
      totalCommands:
        typeof getMenuCommandCount === "function" ? getMenuCommandCount() : 80,
      uptimeMs: Math.max(0, Date.now() - Number(getStartTime() || Date.now())),
      lastError: typeof getLastError === "function" ? getLastError() : null,
    });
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
      const phone =
        typeof normalizePhone === "function"
          ? normalizePhone(rawPhone)
          : String(rawPhone || "").replace(/[^0-9]/g, "");

      if (typeof startOrPairWhatsAppSession !== "function") {
        return res.status(500).json({
          success: false,
          message: "Pairing engine is not attached on server.",
        });
      }

      const result = await startOrPairWhatsAppSession(phone, { wantCode: true });
      return res.json({
        success: true,
        phone,
        code: result.code,
        pairingCode: result.code,
        alreadyLinked: result.code === "ALREADY_CONNECTED",
        instructions: [
          "Open WhatsApp on your phone and go to Linked Devices > Link a Device.",
          "Tap 'Link with phone number instead' and enter the pairing code.",
        ],
        session: result.status || null,
      });
    } catch (err) {
      const msg = err?.message || String(err) || "Pairing failed.";
      if (typeof setLastError === "function") setLastError(msg);
      return res.status(400).json({ success: false, message: msg });
    }
  });

  return app;
}

module.exports = {
  createWebServer,
  escapeHtml,
};
