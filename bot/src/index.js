const express = require("express");
const cors = require("cors");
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
    "👑✨ شہزاد زخمی 007 ✨👑",
    "",
    "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "",
    "💜 SHAHZAD MD 💜",
    "",
    "🌹 Welcome To My Official Bot 🌹",
    "",
    "🟢 Bot Status: Online",
    `⏰ Bot Uptime: ${formatUptime(Date.now() - startTime)}`,
    `👥 Total Users: ${totalUsers}`,
    `🔗 Active Sessions: ${activeSessions}`,
    `⚡ Total Commands: ${totalCommandsExecuted}`,
    `🌐 Server Status: ${serverStatus}`,
    `🔐 Public / Private Mode: ${mode}`,
    `💎 Version: ${config.version}`,
    "",
    "🌹 نام سے نہیں، اپنے انداز سے پہچانے جاتے ہیں",
    "👑 شہزاد زخمی جہاں جائیں، یاد رہ جاتے ہیں۔",
    "",
    "📢 Official WhatsApp Channel:",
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
      text: `🏓 Pong! ${config.botName} is active.`,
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
    text: `⚙️ کمانڈ "${config.prefix}${parsed.command}" موصول ہوئی۔ اگلے مرحلے میں اس کا ہینڈلر بھی شامل کر دیا جائے گا۔`,
    to: chatId,
  };
}

// یہاں اپنا اصلی WhatsApp / Baileys پیرنگ کوڈ جوڑیں
async function generatePairingCode(phoneNumber) {
  const cleanNumber = String(phoneNumber || "").replace(/[^0-9]/g, "");
  if (!cleanNumber || cleanNumber.length < 8) {
    throw new Error("براہ کرم ملک کے کوڈ کے ساتھ درست فون نمبر درج کریں۔");
  }

  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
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
      const code = await generatePairingCode(phone);
      return res.json({
        success: true,
        code,
        message: "پیرنگ کوڈ کامیابی سے تیار ہو گیا ہے۔",
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "کوڈ بنانے میں مسئلہ پیش آیا۔",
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
  <title>ZakhmiXMD — Pairing Code Generator</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-1: #060812;
      --bg-2: #0f162e;
      --card: rgba(17, 24, 48, 0.82);
      --border: rgba(255, 255, 255, 0.12);
      --text: #f6f8ff;
      --muted: #9aa7c9;
      --accent-1: #8b5cf6;
      --accent-2: #06b6d4;
      --success: #10b981;
      --danger: #f43f5e;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      min-height: 100vh;
      font-family: 'Plus Jakarta Sans', 'Noto Nastaliq Urdu', sans-serif;
      background:
        radial-gradient(circle at 18% 18%, rgba(139, 92, 246, 0.28), transparent 42%),
        radial-gradient(circle at 82% 82%, rgba(6, 182, 212, 0.22), transparent 44%),
        linear-gradient(155deg, var(--bg-1), var(--bg-2));
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      overflow-x: hidden;
    }

    .orb {
      position: fixed;
      border-radius: 50%;
      filter: blur(75px);
      pointer-events: none;
      z-index: 0;
      animation: floatOrb 8s ease-in-out infinite alternate;
    }

    .orb-1 {
      width: 240px;
      height: 240px;
      background: rgba(139, 92, 246, 0.26);
      top: -40px;
      right: -40px;
    }

    .orb-2 {
      width: 260px;
      height: 260px;
      background: rgba(6, 182, 212, 0.22);
      bottom: -60px;
      left: -50px;
      animation-delay: 2s;
    }

    @keyframes floatOrb {
      from { transform: translateY(0px) scale(1); }
      to { transform: translateY(18px) scale(1.08); }
    }

    .container {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 450px;
      background: var(--card);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      border: 1px solid var(--border);
      border-radius: 26px;
      padding: 28px 24px;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.58);
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(139, 92, 246, 0.16);
      border: 1px solid rgba(139, 92, 246, 0.35);
      font-size: 12px;
      font-weight: 700;
      color: #ddd6fe;
      margin-bottom: 14px;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--success);
      box-shadow: 0 0 10px var(--success);
    }

    h1 {
      font-size: 26px;
      font-weight: 800;
      background: linear-gradient(90deg, #ffffff, #c4b5fd, #67e8f9);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 8px;
    }

    .subtitle {
      font-size: 14px;
      line-height: 2;
      color: var(--muted);
      margin-bottom: 22px;
    }

    .field-label {
      display: block;
      font-size: 13px;
      font-weight: 700;
      color: #e2e8f0;
      margin-bottom: 8px;
    }

    input[type="tel"] {
      width: 100%;
      direction: ltr;
      text-align: left;
      padding: 15px 16px;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 1px;
      color: #fff;
      background: rgba(8, 12, 26, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px;
      outline: none;
      margin-bottom: 16px;
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    input[type="tel"]:focus {
      border-color: var(--accent-2);
      box-shadow: 0 0 0 4px rgba(6, 182, 212, 0.16);
    }

    .btn {
      width: 100%;
      padding: 15px 18px;
      border: none;
      border-radius: 16px;
      font-family: inherit;
      font-size: 15px;
      font-weight: 800;
      color: #fff;
      background: linear-gradient(135deg, var(--accent-1), var(--accent-2));
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      box-shadow: 0 12px 30px rgba(139, 92, 246, 0.35);
      transition: transform 0.15s ease, opacity 0.2s ease;
    }

    .btn:active {
      transform: scale(0.98);
    }

    .btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .spinner {
      width: 18px;
      height: 18px;
      border: 3px solid rgba(255, 255, 255, 0.3);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      display: none;
    }

    .loading .spinner {
      display: inline-block;
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }

    .result-card {
      margin-top: 20px;
      padding: 18px;
      border-radius: 18px;
      background: rgba(9, 14, 30, 0.86);
      border: 1px dashed rgba(6, 182, 212, 0.45);
      display: none;
      text-align: center;
    }

    .result-card.show {
      display: block;
      animation: fadeUp 0.28s ease;
    }

    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .code-display {
      direction: ltr;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: 5px;
      color: #67e8f9;
      margin: 10px 0 14px;
      user-select: all;
    }

    .copy-btn {
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.16);
      padding: 9px 16px;
      border-radius: 12px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }

    .copy-btn:hover {
      background: rgba(255, 255, 255, 0.15);
    }

    .msg {
      margin-top: 14px;
      font-size: 13px;
      line-height: 1.9;
      text-align: center;
      min-height: 20px;
    }

    .msg.error { color: var(--danger); }
    .msg.ok { color: var(--success); }

    .steps {
      margin-top: 22px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      font-size: 12.5px;
      line-height: 2.1;
      color: var(--muted);
    }

    .steps strong {
      color: #e2e8f0;
    }
  </style>
</head>
<body>
  <div class="orb orb-1"></div>
  <div class="orb orb-2"></div>

  <main class="container">
    <div class="badge">
      <span class="dot"></span>
      <span>ZakhmiXMD Server Online</span>
    </div>

    <h1>پیرنگ کوڈ جنریٹر</h1>
    <p class="subtitle">
      ملک کے کوڈ کے ساتھ اپنا واٹس ایپ نمبر لکھیں تاکہ فوری پیرنگ کوڈ تیار ہو سکے۔
    </p>

    <form id="pairForm">
      <label class="field-label" for="phone">واٹس ایپ نمبر (مثال: 923001234567)</label>
      <input
        id="phone"
        name="phone"
        type="tel"
        placeholder="+92 300 1234567"
        required
        autocomplete="tel"
      />

      <button id="submitBtn" class="btn" type="submit">
        <span class="spinner"></span>
        <span id="btnText">کوڈ بنائیں</span>
      </button>
    </form>

    <div id="msg" class="msg"></div>

    <div id="resultCard" class="result-card">
      <div style="font-size: 13px; color: var(--muted);">آپ کا پیرنگ کوڈ:</div>
      <div id="codeBox" class="code-display">---- ----</div>
      <button id="copyBtn" class="copy-btn" type="button">کوڈ کاپی کریں</button>
    </div>

    <div class="steps">
      <div><strong>1.</strong> نمبر درج کر کے <strong>کوڈ بنائیں</strong> دبائیں۔</div>
      <div><strong>2.</strong> کوڈ کاپی کر کے واٹس ایپ میں <strong>Link with phone number</strong> کھولیں۔</div>
      <div><strong>3.</strong> کوڈ لگائیں اور بوٹ جوڑ لیں۔</div>
    </div>
  </main>

  <script>
    const form = document.getElementById('pairForm');
    const phoneInput = document.getElementById('phone');
    const submitBtn = document.getElementById('submitBtn');
    const btnText = document.getElementById('btnText');
    const msgEl = document.getElementById('msg');
    const resultCard = document.getElementById('resultCard');
    const codeBox = document.getElementById('codeBox');
    const copyBtn = document.getElementById('copyBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msgEl.textContent = '';
      msgEl.className = 'msg';
      resultCard.classList.remove('show');

      submitBtn.disabled = true;
      submitBtn.classList.add('loading');
      btnText.textContent = 'کوڈ تیار ہو رہا ہے...';

      try {
        const res = await fetch('/api/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: phoneInput.value.trim() })
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          throw new Error(data.message || 'کچھ غلط ہو گیا۔');
        }

        codeBox.textContent = data.code;
        resultCard.classList.add('show');
        msgEl.textContent = data.message;
        msgEl.className = 'msg ok';
      } catch (err) {
        msgEl.textContent = err.message;
        msgEl.className = 'msg error';
      } finally {
        submitBtn.disabled = false;
        submitBtn.classList.remove('loading');
        btnText.textContent = 'کوڈ بنائیں';
      }
    });

    copyBtn.addEventListener('click', async () => {
      const text = codeBox.textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'کاپی ہو گیا ✓';
        setTimeout(() => {
          copyBtn.textContent = 'کوڈ کاپی کریں';
        }, 1800);
      } catch {
        copyBtn.textContent = 'دستی طور پر کاپی کریں';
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
};
