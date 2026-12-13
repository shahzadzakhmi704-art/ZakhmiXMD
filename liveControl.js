const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function formatDuration(ms) {
  const sec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}h ${m}m ${s}s`;
}

async function checkBinaryInstalled(binName) {
  try {
    await execFileAsync("which", [binName], { timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

function cleanTempDirectories(dirs = []) {
  let removedFiles = 0;
  for (const dir of dirs) {
    if (!dir || !fs.existsSync(dir)) continue;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      try {
        if (entry.isFile()) {
          fs.rmSync(full, { force: true });
          removedFiles += 1;
        }
      } catch {
        // ignore cleanup error
      }
    }
  }
  return removedFiles;
}

async function handleLiveControlCommand({
  command,
  args = [],
  rawArgs = "",
  isOwner = false,
  store,
  startTime,
  tempDirs = [],
  getConnectedSessionCount,
  getLastError,
  getAntiDelete,
  setAntiDelete,
  getAntiLink,
  setAntiLink,
}) {
  if (!command) return null;

  if (command === "status" || command === "health") {
    const state = store.getState();
    const hasFfmpeg = await checkBinaryInstalled("ffmpeg");
    const hasYtDlp = await checkBinaryInstalled("yt-dlp");
    const sessions = typeof getConnectedSessionCount === "function" ? getConnectedSessionCount() : 0;
    const lastErr = typeof getLastError === "function" ? getLastError() : null;

    const lines = [
      "📊 *BOT LIVE STATUS*",
      `• *Bot:* ${state.botName}`,
      `• *Mode:* ${state.mode} | *Prefix:* ${state.prefix}`,
      `• *Uptime:* ${formatDuration(Date.now() - startTime)}`,
      `• *Connected Sessions:* ${sessions}`,
      `• *Anti-Delete:* ${typeof getAntiDelete === "function" && getAntiDelete() ? "ON" : "OFF"}`,
      `• *Anti-Link:* ${typeof getAntiLink === "function" && getAntiLink() ? "ON" : "OFF"}`,
      `• *ffmpeg:* ${hasFfmpeg ? "Ready ✅" : "Missing ❌"}`,
      `• *yt-dlp:* ${hasYtDlp ? "Ready ✅" : "Missing ❌"}`,
      lastErr ? `• *Last Error:* ${lastErr}` : "• *Last Error:* None ✅",
    ];
    return lines.join("\n");
  }

  if (!isOwner) {
    return "❌ یہ کنٹرول کمانڈ صرف بوٹ اونر کے لیے ہے۔";
  }

  if (command === "setprefix") {
    const nextPrefix = (args[0] || rawArgs || "").trim();
    if (!nextPrefix || nextPrefix.length > 3) {
      return "⚙️ استعمال: `.setprefix .` یا `.setprefix !`";
    }
    if (typeof store.setPrefix === "function") {
      store.setPrefix(nextPrefix);
    } else {
      store.state.prefix = nextPrefix;
    }
    return `✅ نیا پریفکس سیٹ ہو گیا: *${nextPrefix}*`;
  }

  if (command === "fix") {
    const cleaned = cleanTempDirectories(tempDirs);
    const hasFfmpeg = await checkBinaryInstalled("ffmpeg");
    const hasYtDlp = await checkBinaryInstalled("yt-dlp");
    return [
      "🛠️ *AUTO-FIX COMPLETED*",
      `• *Temp files cleared:* ${cleaned}`,
      `• *ffmpeg:* ${hasFfmpeg ? "OK ✅" : "Needs Dockerfile build ❌"}`,
      `• *yt-dlp:* ${hasYtDlp ? "OK ✅" : "Needs Dockerfile build ❌"}`,
    ].join("\n");
  }

  if (command === "restart") {
    setTimeout(() => {
      process.exit(0);
    }, 800);
    return "♻️ بوٹ ری اسٹارٹ ہو رہا ہے، چند سیکنڈ انتظار کریں...";
  }

  if (command === "toggle") {
    const target = (args[0] || "").toLowerCase();
    if (target === "antidelete" && typeof setAntiDelete === "function") {
      const next = !getAntiDelete();
      setAntiDelete(next);
      return `🛡️ Anti-Delete اب *${next ? "ON" : "OFF"}* ہے۔`;
    }
    if (target === "antilink" && typeof setAntiLink === "function") {
      const next = !getAntiLink();
      setAntiLink(next);
      return `🔗 Anti-Link اب *${next ? "ON" : "OFF"}* ہے۔`;
    }
    return "⚙️ استعمال: `.toggle antidelete` یا `.toggle antilink`";
  }

  return null;
}

module.exports = {
  handleLiveControlCommand,
};
