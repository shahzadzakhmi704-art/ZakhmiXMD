const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const WORK_DIR = path.join(os.tmpdir(), "shahzad-addon-work");
fs.mkdirSync(WORK_DIR, { recursive: true });

function unwrapMessage(msgObj) {
  if (!msgObj || typeof msgObj !== "object") return msgObj;
  if (msgObj.viewOnceMessageV2?.message) return unwrapMessage(msgObj.viewOnceMessageV2.message);
  if (msgObj.viewOnceMessageV2Extension?.message)
    return unwrapMessage(msgObj.viewOnceMessageV2Extension.message);
  if (msgObj.viewOnceMessage?.message) return unwrapMessage(msgObj.viewOnceMessage.message);
  if (msgObj.ephemeralMessage?.message) return unwrapMessage(msgObj.ephemeralMessage.message);
  return msgObj;
}

function normalizePhoneDigits(jidOrPhone = "") {
  return String(jidOrPhone).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getQuotedMessage(msg) {
  const raw = msg?.message;
  if (!raw) return null;
  const m = unwrapMessage(raw);
  const ctx =
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.audioMessage?.contextInfo ||
    m.stickerMessage?.contextInfo ||
    raw.extendedTextMessage?.contextInfo ||
    null;
  if (!ctx?.quotedMessage) return null;
  return {
    key: {
      remoteJid: msg.key.remoteJid,
      id: ctx.stanzaId,
      participant: ctx.participant,
    },
    message: unwrapMessage(ctx.quotedMessage),
  };
}

async function downloadMediaBuffer(messageObj) {
  const m = unwrapMessage(messageObj);
  if (!m) return null;
  const baileys = require("@whiskeysockets/baileys");
  const { downloadContentFromMessage } = baileys;
  if (typeof downloadContentFromMessage !== "function") return null;

  const entries = [
    [m.imageMessage, "image"],
    [m.videoMessage, "video"],
    [m.audioMessage, "audio"],
    [m.stickerMessage, "sticker"],
    [m.documentMessage, "document"],
  ];

  for (const [content, kind] of entries) {
    if (!content) continue;
    const stream = await downloadContentFromMessage(content, kind);
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (chunks.length > 0) {
      return { buffer: Buffer.concat(chunks), kind, content };
    }
  }
  return null;
}

async function runViewOnce(sock, chatId, msg) {
  const quoted = getQuotedMessage(msg);
  const sources = [quoted?.message, msg?.message].filter(Boolean);
  let found = null;

  for (const src of sources) {
    const dl = await downloadMediaBuffer(src);
    if (dl && dl.buffer && dl.buffer.length > 64) {
      found = dl;
      break;
    }
  }

  if (!found) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی View Once تصویر، ویڈیو یا وائس کا ریپلائی کر کے `.vv` لکھیں۔" },
      { quoted: msg }
    );
    return true;
  }

  if (found.kind === "image") {
    await sock.sendMessage(chatId, { image: found.buffer, caption: "👁️ *VIEW ONCE PHOTO*" }, { quoted: msg });
  } else if (found.kind === "video") {
    await sock.sendMessage(chatId, { video: found.buffer, caption: "👁️ *VIEW ONCE VIDEO*" }, { quoted: msg });
  } else if (found.kind === "audio") {
    const isPtt = Boolean(found.content?.ptt);
    const mime = found.content?.mimetype || (isPtt ? "audio/ogg; codecs=opus" : "audio/mpeg");
    await sock.sendMessage(chatId, { audio: found.buffer, mimetype: mime, ptt: isPtt }, { quoted: msg });
  } else {
    await sock.sendMessage(
      chatId,
      {
        document: found.buffer,
        mimetype: found.content?.mimetype || "application/octet-stream",
        fileName: found.content?.fileName || "media-file",
      },
      { quoted: msg }
    );
  }
  return true;
}

async function runNumberedTagAll(sock, chatId, msg, rawArgs = "") {
  if (!chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") {
    await sock.sendMessage(chatId, { text: "❌ یہ کمانڈ صرف گروپ میں کام کرتی ہے۔" }, { quoted: msg });
    return true;
  }

  const meta = await sock.groupMetadata(chatId).catch(() => null);
  const participants = Array.isArray(meta?.participants) ? meta.participants : [];
  const mentions = [];
  const lines = [];

  participants.forEach((p, idx) => {
    const jid = p?.id || p?.jid || p?.lid;
    if (!jid) return;
    const phone = normalizePhoneDigits(p?.jid || p?.id || p?.lid);
    const tagUser = String(jid).split("@")[0].split(":")[0];
    mentions.push(jid);
    lines.push(`${idx + 1}. ${phone ? `+${phone} ` : ""}@${tagUser}`);
  });

  if (mentions.length === 0) {
    await sock.sendMessage(chatId, { text: "⚠️ گروپ ممبران نہیں مل سکے۔" }, { quoted: msg });
    return true;
  }

  const note = String(rawArgs || "").trim();
  const text = [
    `📣 *TAG ALL — ${String(meta?.subject || "GROUP").toUpperCase()}*`,
    note ? `• *Note:* ${note}` : "",
    `• *Total:* ${mentions.length}`,
    "",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");

  await sock.sendMessage(chatId, { text, mentions }, { quoted: msg });
  return true;
}

async function runMovieSearch(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(chatId, { text: "❌ مووی کا نام لکھیں، مثلاً: `.movie Animal`" }, { quoted: msg });
    return true;
  }

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&limit=1`;
    const resp = await fetch(url);
    if (resp.ok) {
      const json = await resp.json();
      const item = Array.isArray(json?.results) ? json.results[0] : null;
      if (item && (item.trackName || item.collectionName)) {
        const title = item.trackName || item.collectionName;
        const year = item.releaseDate ? String(item.releaseDate).slice(0, 4) : "N/A";
        const genre = item.primaryGenreName || "Movie";
        const desc = item.longDescription || item.shortDescription || "تفصیل دستیاب نہیں ہے۔";
        const poster = item.artworkUrl100 ? String(item.artworkUrl100).replace("100x100bb", "600x600bb") : "";
        const caption = [
          `🎬 *${title.toUpperCase()}*`,
          `• *Year:* ${year}`,
          `• *Genre:* ${genre}`,
          "",
          desc,
        ].join("\n");

        if (poster) {
          await sock
            .sendMessage(chatId, { image: { url: poster }, caption }, { quoted: msg })
            .catch(async () => {
              await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
            });
        } else {
          await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
        }
        return true;
      }
    }
  } catch {}

  await sock.sendMessage(chatId, { text: `🎬 *MOVIE:* *${query}*\n• *Status:* فی الحال ریکارڈ نہیں ملا۔` }, { quoted: msg });
  return true;
}

async function runVoiceSticker(sock, chatId, msg) {
  const quoted = getQuotedMessage(msg);
  const dl = await downloadMediaBuffer(quoted?.message || msg?.message);
  if (!dl || !dl.buffer || dl.buffer.length < 64) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی تصویر، ویڈیو یا وائس/آڈیو کا ریپلائی کر کے `.vs` لکھیں۔" },
      { quoted: msg }
    );
    return true;
  }

  const dir = fs.mkdtempSync(path.join(WORK_DIR, "vs-"));
  const inFile = path.join(dir, "input.bin");
  const outWebp = path.join(dir, "sticker.webp");
  const outAudio = path.join(dir, "voice.ogg");

  try {
    fs.writeFileSync(inFile, dl.buffer);

    if (dl.kind === "sticker") {
      await sock.sendMessage(chatId, { sticker: dl.buffer, mimetype: "image/webp" }, { quoted: msg });
    } else if (dl.kind === "image") {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          inFile,
          "-vf",
          "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
          "-vcodec",
          "libwebp",
          outWebp,
        ],
        { timeout: 30000 }
      );
      const webpBuf = fs.existsSync(outWebp) ? fs.readFileSync(outWebp) : dl.buffer;
      await sock.sendMessage(chatId, { sticker: webpBuf, mimetype: "image/webp" }, { quoted: msg });
    } else if (dl.kind === "video") {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          inFile,
          "-t",
          "6",
          "-vf",
          "scale=512:512:force_original_aspect_ratio=decrease,fps=12",
          "-vcodec",
          "libwebp",
          "-loop",
          "0",
          outWebp,
        ],
        { timeout: 40000 }
      );
      if (fs.existsSync(outWebp)) {
        await sock.sendMessage(
          chatId,
          { sticker: fs.readFileSync(outWebp), mimetype: "image/webp" },
          { quoted: msg }
        );
      }
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", inFile, "-vn", "-acodec", "libopus", "-b:a", "64k", outAudio],
        { timeout: 30000 }
      ).catch(() => {});
      if (fs.existsSync(outAudio)) {
        await sock.sendMessage(
          chatId,
          { audio: fs.readFileSync(outAudio), mimetype: "audio/ogg; codecs=opus", ptt: true },
          { quoted: msg }
        );
      }
    } else if (dl.kind === "audio") {
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", inFile, "-acodec", "libopus", "-b:a", "64k", outAudio],
        { timeout: 30000 }
      ).catch(() => {});
      const audBuf = fs.existsSync(outAudio) ? fs.readFileSync(outAudio) : dl.buffer;
      const mime = fs.existsSync(outAudio) ? "audio/ogg; codecs=opus" : dl.content?.mimetype || "audio/mpeg";
      await sock.sendMessage(chatId, { audio: audBuf, mimetype: mime, ptt: true }, { quoted: msg });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return true;
}

async function runHackDemo(sock, chatId, msg, rawArgs = "") {
  const target = String(rawArgs || "").trim() || "DEMO_TARGET";
  await sock.sendMessage(
    chatId,
    {
      text: [
        "👾 *SIMULATED SCAN REPORT*",
        `• *Target:* ${target}`,
        "• *Note:* Simulated demo scan only (no external device accessed).",
        "• *Status:* Completed",
      ].join("\n"),
    },
    { quoted: msg }
  );
  return true;
}

async function handleAddonCommand(sock, chatId, msg, text = "", prefix = ".") {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith(prefix)) return false;
  const body = trimmed.slice(prefix.length).trim();
  if (!body) return false;
  const parts = body.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const rawArgs = body.slice(parts[0].length).trim();

  if (cmd === "vv") return runViewOnce(sock, chatId, msg);
  if (cmd === "tagall" || cmd === "tg") return runNumberedTagAll(sock, chatId, msg, rawArgs);
  if (cmd === "movie" || cmd === "mv") return runMovieSearch(sock, chatId, msg, rawArgs);
  if (cmd === "vs" || cmd === "vsticker") return runVoiceSticker(sock, chatId, msg);
  if (cmd === "hack" || cmd === "dh") return runHackDemo(sock, chatId, msg, rawArgs);

  if (cmd === "pass" || cmd === "password") {
    const len = Math.max(6, Math.min(28, Number(parts[1]) || 12));
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#%*";
    let pw = "";
    for (let i = 0; i < len; i += 1) pw += chars[Math.floor(Math.random() * chars.length)];
    await sock.sendMessage(chatId, { text: `🔑 *PASSWORD:* \`${pw}\`` }, { quoted: msg });
    return true;
  }

  return false;
}

module.exports = {
  handleAddonCommand,
  runViewOnce,
  runNumberedTagAll,
  runMovieSearch,
  runVoiceSticker,
  runHackDemo,
};
