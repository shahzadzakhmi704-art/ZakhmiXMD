const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const { handleMeCommand } = require("./commands/me");
const { handleToggleCommand } = require("./commands/toggles");
const { handleModeCommand } = require("./commands/mode");
const { handleModerationCommand } = require("./commands/moderation");

const startTime = Date.now();
let totalCommandsExecuted = 0;

function formatUptime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function buildMainMenu({
  totalUsers = 0,
  activeSessions = 0,
  serverStatus = "Online",
  mode = config.defaultMode,
}) {
  return [
    "⚡ *ZAKHMI XMD* ⚡",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "",
    "• *Status:* Online",
    `• *Uptime:* ${formatUptime(Date.now() - startTime)}`,
    `• *Users:* ${totalUsers}`,
    `• *Active Sessions:* ${activeSessions}`,
    `• *Commands Used:* ${totalCommandsExecuted}`,
    `• *Mode:* ${mode}`,
    `• *Version:* ${config.version}`,
    "",
    "📢 *Official Channel:*",
    config.officialChannelUrl,
  ].join("\n");
}

function parseCommand(rawText, prefix = config.prefix) {
  if (!rawText || typeof rawText !== "string") return null;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(prefix)) return null;

  const withoutPrefix = trimmed.slice(prefix.length).trim();
  if (!withoutPrefix) return null;

  const parts = withoutPrefix.split(/\s+/);
  const command = parts[0].toLowerCase();
  const args = parts.slice(1);

  return { command, args, raw: trimmed };
}

async function handleIncomingMessage({
  text,
  senderId,
  chatId,
  isGroup = false,
  isOwner = false,
  isAdmin = false,
  groupMeta = {},
  stats = {},
  userSettings = {},
  modSettings = {},
}) {
  const parsed = parseCommand(text, config.prefix);
  if (!parsed) {
    return { handled: false };
  }

  totalCommandsExecuted += 1;

  if (parsed.command === "menu" || parsed.command === "m") {
    return {
      handled: true,
      type: "menu",
      imageUrl: config.officialDpUrl,
      channelJid: config.channelJid,
      channelUrl: config.officialChannelUrl,
      text: buildMainMenu(stats),
      to: chatId,
      senderId,
      isGroup,
    };
  }

  if (parsed.command === "ping") {
    return {
      handled: true,
      type: "text",
      text: `⚡ *${config.botName}* is active and running.`,
      to: chatId,
    };
  }

  if (parsed.command === "me") {
    return handleMeCommand({
      args: parsed.args,
      userSettings,
      chatId,
      senderId,
    });
  }

  const modeRes = await handleModeCommand({
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    userSettings,
  });
  if (modeRes && modeRes.handled) return modeRes;

  const toggleRes = await handleToggleCommand({
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
  });
  if (toggleRes && toggleRes.handled) return toggleRes;

  const modRes = await handleModerationCommand({
    command: parsed.command,
    args: parsed.args,
    chatId,
    senderId,
    isGroup,
    isOwner,
    isAdmin,
    groupMeta,
    modSettings,
  });
  if (modRes && modRes.handled) return modRes;

  return {
    handled: true,
    type: "text",
    text: `⚙️ کمانڈ *${config.prefix}${parsed.command}* موصول ہوئی۔`,
    to: chatId,
  };
}

// اصل WhatsApp / Baileys پیرنگ کوڈ فنکشن
async function requestRealWhatsAppPairingCode(phoneNumber) {
  const cleanNumber = String(phoneNumber || "").replace(/[^0-9]/g, "");
  if (!cleanNumber || cleanNumber.length < 8) {
    throw new Error("ملک کے کوڈ کے ساتھ درست واٹس ایپ نمبر لکھیں (مثلاً 923001234567)۔");
  }

  let baileys;
  try {
    baileys = require("@whiskeysockets/baileys");
  } catch {
    throw new Error(
      "اصل واٹس ایپ کنکشن کے لیے package.json میں @whiskeysockets/baileys انسٹال ہونا ضروری ہے۔"
    );
  }

  const makeWASocket = baileys.default || baileys.makeWASocket;
  const { useMultiFileAuthState, fetchLatestBaileysVersion } = baileys;

  const sessionDir = path.join(process.cwd(), "sessions", cleanNumber);
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: ["ZakhmiXMD", "Chrome", "1.0.0"],
  });

  sock.ev.on("creds.update", saveCreds);

  // تھوڑا انتظار تاکہ ساکٹ تیار ہو جائے
  await new Promise((resolve) => setTimeout(resolve, 1500));

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }

  const rawCode = await sock.requestPairingCode(cleanNumber);
  const formatted = String(rawCode || "").trim();
  if (!formatted) {
    throw new Error("واٹس ایپ سرور سے پیرنگ کوڈ نہیں مل سکا۔ دوبارہ کوشش کریں۔");
  }
  return formatted;
}

function createWebServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "ok",
      bot: config.botName || "ZakhmiXMD",
      version: config.version || "1.0.0",
      uptime: formatUptime(Date.now() - startTime),
    });
  });

  app.post("/api/pair", async (req, res) => {
    try {
      const { phone } = req.body || {};
      const code = await requestRealWhatsAppPairingCode(phone);

      if (code === "ALREADY_CONNECTED") {
        return res.json({
          success: true,
          code: "CONNECTED",
          message: "یہ نمبر پہلے سے واٹس ایپ کے ساتھ منسلک ہے۔",
        });
      }

      return res.json({
        success: true,
        code,
        message: "اصل پیرنگ کوڈ تیار ہو گیا ہے۔ واٹس ایپ میں Link with phone number میں لگائیں۔",
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "پیرنگ کوڈ بنانے میں مسئلہ پیش آیا۔",
      });
    }
  });

  app.get("/", (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="ur" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ZakhmiXMD — WhatsApp Pairing</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050b08;
      --panel: #0b1510;
      --card: rgba(13, 27, 20, 0.9);
      --border: rgba(34, 197, 94, 0.22);
      --text: #ecfdf5;
      --muted: #86a394;
      --green: #16a34a;
      --green-bright: #22c55e;
      --mint: #4ade80;
      --danger: #f87171;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      min-height: 100vh;
      font-family: 'Plus Jakarta Sans', 'Noto Nastaliq Urdu', sans-serif;
      background:
        radial-gradient(circle at 50% 0%, rgba(34, 197, 94, 0.18), transparent 45%),
        linear-gradient(180deg, var(--bg), var(--panel));
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
    }

    .box {
      width: 100%;
      max-width: 430px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 24px 20px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65);
    }

    .top-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(34, 197, 94, 0.12);
      border: 1px solid rgba(34, 197, 94, 0.28);
      color: var(--mint);
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 14px;
    }

    .pulse {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--green-bright);
      box-shadow: 0 0 10px var(--green-bright);
    }

    .brand-title {
      font-size: 24px;
      font-weight: 800;
      color: var(--text);
      margin-bottom: 6px;
    }

    .brand-sub {
      font-size: 13.5px;
      line-height: 2;
      color: var(--muted);
      margin-bottom: 20px;
    }

    .stats-row {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }

    .stat-box {
      background: rgba(5, 11, 8, 0.72);
      border: 1px solid rgba(34, 197, 94, 0.15);
      border-radius: 14px;
      padding: 12px;
      text-align: center;
    }

    .stat-val {
      font-size: 16px;
      font-weight: 800;
      color: var(--mint);
    }

    .stat-lbl {
      font-size: 11.5px;
      color: var(--muted);
      margin-top: 3px;
    }

    label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      color: var(--text);
      margin-bottom: 8px;
    }

    input[type="tel"] {
      width: 100%;
      direction: ltr;
      text-align: left;
      padding: 14px 15px;
      font-size: 16px;
      font-weight: 700;
      color: var(--text);
      background: rgba(5, 11, 8, 0.85);
      border: 1px solid rgba(34, 197, 94, 0.25);
      border-radius: 14px;
      outline: none;
      margin-bottom: 14px;
    }

    input[type="tel"]:focus {
      border-color: var(--green-bright);
      box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.16);
    }

    .btn-main {
      width: 100%;
      padding: 14px 16px;
      border: none;
      border-radius: 14px;
      font-family: inherit;
      font-size: 15px;
      font-weight: 800;
      color: #041209;
      background: linear-gradient(135deg, var(--green-bright), var(--mint));
      cursor: pointer;
    }

    .btn-main:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .status-msg {
      margin-top: 12px;
      font-size: 13px;
      line-height: 1.9;
      text-align: center;
      min-height: 20px;
    }

    .status-msg.err { color: var(--danger); }
    .status-msg.ok { color: var(--mint); }

    .code-panel {
      margin-top: 16px;
      padding: 16px;
      border-radius: 16px;
      background: rgba(5, 11, 8, 0.85);
      border: 1px dashed rgba(74, 222, 128, 0.45);
      display: none;
      text-align: center;
    }

    .code-panel.show { display: block; }

    .code-text {
      direction: ltr;
      font-size: 26px;
      font-weight: 800;
      letter-spacing: 4px;
      color: var(--mint);
      margin: 8px 0 12px;
      user-select: all;
    }

    .btn-copy {
      padding: 8px 14px;
      border-radius: 10px;
      border: 1px solid rgba(74, 222, 128, 0.3);
      background: rgba(34, 197, 94, 0.12);
      color: var(--text);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }

    .guide {
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid rgba(34, 197, 94, 0.14);
      font-size: 12.5px;
      line-height: 2;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <main class="box">
    <div class="top-pill">
      <span class="pulse"></span>
      <span>ZAKHMI XMD • LIVE</span>
    </div>

    <div class="brand-title">WhatsApp Pairing</div>
    <p class="brand-sub">
      ملک کے کوڈ کے ساتھ واٹس ایپ نمبر لکھیں اور براہِ راست پیرنگ کوڈ حاصل کریں۔
    </p>

    <div class="stats-row">
      <div class="stat-box">
        <div class="stat-val">Active</div>
        <div class="stat-lbl">Server Status</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">v${config.version || "1.0.0"}</div>
        <div class="stat-lbl">Bot Version</div>
      </div>
    </div>

    <form id="pairForm">
      <label for="phone">WhatsApp Number (مثال: 923001234567)</label>
      <input id="phone" type="tel" placeholder="923001234567" required />
      <button id="pairBtn" class="btn-main" type="submit">Generate Pairing Code</button>
    </form>

    <div id="statusMsg" class="status-msg"></div>

    <div id="codePanel" class="code-panel">
      <div style="font-size: 12.5px; color: var(--muted);">Pairing Code</div>
      <div id="codeText" class="code-text">---- ----</div>
      <button id="copyBtn" class="btn-copy" type="button">Copy Code</button>
    </div>

    <div class="guide">
      <div>1. ملک کے کوڈ کے ساتھ نمبر درج کریں۔</div>
      <div>2. کوڈ کاپی کر کے واٹس ایپ میں <b>Linked Devices &gt; Link with phone number</b> کھولیں۔</div>
      <div>3. کوڈ لگائیں اور کنکشن مکمل کریں۔</div>
    </div>
  </main>

  <script>
    const pairForm = document.getElementById("pairForm");
    const phoneInput = document.getElementById("phone");
    const pairBtn = document.getElementById("pairBtn");
    const statusMsg = document.getElementById("statusMsg");
    const codePanel = document.getElementById("codePanel");
    const codeText = document.getElementById("codeText");
    const copyBtn = document.getElementById("copyBtn");

    pairForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      statusMsg.textContent = "";
      statusMsg.className = "status-msg";
      codePanel.classList.remove("show");
      pairBtn.disabled = true;
      pairBtn.textContent = "Generating...";

      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phoneInput.value.trim() }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || "کوڈ نہیں بن سکا۔");
        }
        codeText.textContent = data.code;
        codePanel.classList.add("show");
        statusMsg.textContent = data.message;
        statusMsg.className = "status-msg ok";
      } catch (err) {
        statusMsg.textContent = err.message;
        statusMsg.className = "status-msg err";
      } finally {
        pairBtn.disabled = false;
        pairBtn.textContent = "Generate Pairing Code";
      }
    });

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codeText.textContent.trim());
        copyBtn.textContent = "Copied ✓";
        setTimeout(() => (copyBtn.textContent = "Copy Code"), 1500);
      } catch {
        copyBtn.textContent = "Copy manually";
      }
    });
  </script>
</body>
</html>`);
  });

  return app;
}

if (require.main === module) {
  const PORT = process.env.PORT || 8080;
  const app = createWebServer();
  console.log(`${config.botName} (${config.version}) initialized.`);
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

module.exports = {
  config,
  buildMainMenu,
  parseCommand,
  handleIncomingMessage,
  formatUptime,
  createWebServer,
  requestRealWhatsAppPairingCode,
};
