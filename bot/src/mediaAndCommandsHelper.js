const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.join(os.tmpdir(), "shahzad-helper-work");
fs.mkdirSync(TEMP_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LOVE_VOICE_FILE = "PTT-20261215-WA0015.opus";
const HACK_DONE_VOICE_FILE = "AUD-20261213-WA0063.opus";

function resolveLocalMedia(fileName) {
  if (!fileName) return null;
  const candidates = [
    path.join(process.cwd(), "bot/media", fileName),
    path.join(__dirname, "bot/media", fileName),
    path.join(process.cwd(), "media", fileName),
    path.join(__dirname, "media", fileName),
    path.join(process.cwd(), fileName),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function findHackVoicePath() {
  const candidates = [
    HACK_DONE_VOICE_FILE,
    "hack.opus",
    "hack.ogg",
    "hack.mp3",
    "AUD-20261212-WA0110.mp3",
    "AUD-20261212-WA0109.mp3",
  ];
  for (const name of candidates) {
    const found = resolveLocalMedia(name);
    if (found) return found;
  }
  const mediaDirs = [
    path.join(process.cwd(), "bot/media"),
    path.join(__dirname, "bot/media"),
    path.join(process.cwd(), "media"),
  ];
  for (const d of mediaDirs) {
    if (!fs.existsSync(d)) continue;
    const files = fs
      .readdirSync(d)
      .filter((f) => /\.(mp3|opus|ogg|m4a|wav)$/i.test(f));
    if (files.length > 0) return path.join(d, files[files.length - 1]);
  }
  return null;
}

async function sendLocalMediaFile(sock, chatId, msg, fileName, forcePtt = false) {
  const fullPath = resolveLocalMedia(fileName);
  if (!fullPath || !fs.existsSync(fullPath)) return false;

  const buf = fs.readFileSync(fullPath);
  if (!buf || buf.byteLength < 100) return false;

  const lower = fileName.toLowerCase();
  if (lower.endsWith(".mp4") || lower.endsWith(".mov") || lower.endsWith(".webm")) {
    await sock.sendMessage(
      chatId,
      { video: buf, mimetype: "video/mp4" },
      { quoted: msg }
    );
    return true;
  }

  const mimetype = lower.endsWith(".mp3")
    ? "audio/mpeg"
    : lower.endsWith(".opus") || lower.endsWith(".ogg")
    ? "audio/ogg; codecs=opus"
    : "audio/mp4";

  await sock.sendMessage(
    chatId,
    { audio: buf, mimetype, ptt: Boolean(forcePtt || mimetype.includes("ogg")) },
    { quoted: msg }
  );
  return true;
}

function unwrapMsg(msgObj) {
  if (!msgObj || typeof msgObj !== "object") return msgObj;
  if (msgObj.viewOnceMessageV2?.message) return unwrapMsg(msgObj.viewOnceMessageV2.message);
  if (msgObj.viewOnceMessageV2Extension?.message)
    return unwrapMsg(msgObj.viewOnceMessageV2Extension.message);
  if (msgObj.viewOnceMessage?.message) return unwrapMsg(msgObj.viewOnceMessage.message);
  if (msgObj.ephemeralMessage?.message) return unwrapMsg(msgObj.ephemeralMessage.message);
  if (msgObj.documentWithCaptionMessage?.message)
    return unwrapMsg(msgObj.documentWithCaptionMessage.message);
  if (msgObj.associatedChildMessage?.message)
    return unwrapMsg(msgObj.associatedChildMessage.message);
  if (msgObj.editedMessage?.message) return unwrapMsg(msgObj.editedMessage.message);
  return msgObj;
}

function collectAllNestedMessages(obj, out = [], depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 12) return out;
  out.push(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      collectAllNestedMessages(val, out, depth + 1);
    }
  }
  return out;
}

function normalizePhoneDigits(jidOrPhone = "") {
  return String(jidOrPhone).split(":")[0].split("@")[0].replace(/[^0-9]/g, "");
}

function getQuotedFromMsg(msg) {
  const raw = msg?.message;
  if (!raw) return null;
  const m = unwrapMsg(raw);
  const ctx =
    m.extendedTextMessage?.contextInfo ||
    m.imageMessage?.contextInfo ||
    m.videoMessage?.contextInfo ||
    m.audioMessage?.contextInfo ||
    m.stickerMessage?.contextInfo ||
    m.documentMessage?.contextInfo ||
    raw.extendedTextMessage?.contextInfo ||
    raw.imageMessage?.contextInfo ||
    raw.videoMessage?.contextInfo ||
    raw.audioMessage?.contextInfo ||
    raw.stickerMessage?.contextInfo ||
    null;
  if (!ctx?.quotedMessage) return null;
  return {
    key: {
      remoteJid: msg.key.remoteJid,
      id: ctx.stanzaId,
      participant: ctx.participant,
    },
    message: unwrapMsg(ctx.quotedMessage),
    rawQuotedMessage: ctx.quotedMessage,
  };
}

async function downloadMediaFromMsg(msgObj, keyInfo = null) {
  if (!msgObj) return null;
  const allNodes = collectAllNestedMessages(msgObj);
  const baileys = require("@whiskeysockets/baileys");
  const { downloadContentFromMessage, downloadMediaMessage } = baileys;

  const mediaKeys = [
    ["imageMessage", "image"],
    ["videoMessage", "video"],
    ["audioMessage", "audio"],
    ["stickerMessage", "sticker"],
    ["documentMessage", "document"],
  ];

  for (const node of allNodes) {
    for (const [prop, kind] of mediaKeys) {
      const content = node?.[prop];
      if (!content || typeof content !== "object") continue;

      if (typeof downloadContentFromMessage === "function") {
        try {
          const stream = await downloadContentFromMessage(content, kind);
          const chunks = [];
          for await (const ch of stream) {
            chunks.push(Buffer.isBuffer(ch) ? ch : Buffer.from(ch));
          }
          if (chunks.length > 0) {
            const buf = Buffer.concat(chunks);
            if (buf.length > 32) {
              return { buffer: buf, kind, content };
            }
          }
        } catch {}
      }

      if (typeof downloadMediaMessage === "function") {
        try {
          const fakeMsg = {
            key: keyInfo || { remoteJid: "status@broadcast", id: "vv-extract" },
            message: { [prop]: content },
          };
          const buf = await downloadMediaMessage(fakeMsg, "buffer", {});
          if (Buffer.isBuffer(buf) && buf.length > 32) {
            return { buffer: buf, kind, content };
          }
        } catch {}
      }
    }
  }

  return null;
}

async function stickerToImage(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const found = await downloadMediaFromMsg(
    q?.message || q?.rawQuotedMessage || msg?.message,
    q?.key || msg?.key
  );
  if (!found || found.kind !== "sticker") {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی اسٹیکر کا ریپلائی کر کے `.toimg` لکھیں۔" },
      { quoted: msg }
    );
    return true;
  }

  const dir = fs.mkdtempSync(path.join(TEMP_DIR, "stk-"));
  const inPath = path.join(dir, "in.webp");
  const outPath = path.join(dir, "out.png");
  try {
    fs.writeFileSync(inPath, found.buffer);
    await execFileAsync("ffmpeg", ["-y", "-i", inPath, "-vframes", "1", outPath], {
      timeout: 25000,
    });
    const imgBuf = fs.existsSync(outPath) ? fs.readFileSync(outPath) : found.buffer;
    await sock.sendMessage(
      chatId,
      { image: imgBuf, caption: "🖼️ *STICKER TO IMAGE*" },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return true;
}

async function revealViewOnce(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const sources = [
    q?.rawQuotedMessage,
    q?.message,
    msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage,
    msg?.message?.imageMessage?.contextInfo?.quotedMessage,
    msg?.message?.videoMessage?.contextInfo?.quotedMessage,
    msg?.message,
  ].filter(Boolean);

  let found = null;
  for (const src of sources) {
    const dl = await downloadMediaFromMsg(src, q?.key || msg?.key);
    if (dl && dl.buffer && dl.buffer.length > 32) {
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
    await sock.sendMessage(
      chatId,
      { image: found.buffer, caption: "👁️ *VIEW ONCE PHOTO UNLOCKED*" },
      { quoted: msg }
    );
  } else if (found.kind === "video") {
    await sock.sendMessage(
      chatId,
      { video: found.buffer, caption: "👁️ *VIEW ONCE VIDEO UNLOCKED*" },
      { quoted: msg }
    );
  } else if (found.kind === "audio") {
    const isPtt = Boolean(found.content?.ptt);
    const mime = found.content?.mimetype || (isPtt ? "audio/ogg; codecs=opus" : "audio/mpeg");
    await sock.sendMessage(
      chatId,
      { audio: found.buffer, mimetype: mime, ptt: isPtt },
      { quoted: msg }
    );
  } else {
    await sock.sendMessage(
      chatId,
      {
        document: found.buffer,
        mimetype: found.content?.mimetype || "application/octet-stream",
        fileName: found.content?.fileName || "viewonce-file",
      },
      { quoted: msg }
    );
  }
  return true;
}

async function numberedTagAll(sock, chatId, msg, rawArgs = "") {
  if (!chatId.endsWith("@g.us") || typeof sock.groupMetadata !== "function") {
    await sock.sendMessage(
      chatId,
      { text: "❌ یہ کمانڈ صرف گروپ میں کام کرتی ہے۔" },
      { quoted: msg }
    );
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
    const handle = String(jid).split("@")[0].split(":")[0];
    mentions.push(jid);
    lines.push(`${idx + 1}. ${phone ? `+${phone} ` : ""}@${handle}`);
  });

  if (mentions.length === 0) {
    await sock.sendMessage(
      chatId,
      { text: "⚠️ گروپ ممبران نہیں مل سکے۔" },
      { quoted: msg }
    );
    return true;
  }

  const note = String(rawArgs || "").trim();
  const outText = [
    `📣 *TAG ALL — ${String(meta?.subject || "GROUP").toUpperCase()}*`,
    note ? `• *Note:* ${note}` : "",
    `• *Members:* ${mentions.length}`,
    "",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");

  await sock.sendMessage(chatId, { text: outText, mentions }, { quoted: msg });
  return true;
}

async function fetchVideoBufferSafe(url, timeoutMs = 25000) {
  if (!url || typeof url !== "string") return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
      },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.byteLength > 16384 ? buf : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchMovieInfo(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      { text: "❌ مووی یا ٹریلر کا نام لکھیں، مثلاً:\n`.movie Jawan` یا `.movie Fast X`" },
      { quoted: msg }
    );
    return true;
  }

  const cleanQuery = query.replace(/\btrailer\b/gi, "").trim() || query;
  const searchUrls = [
    `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&limit=15`,
    `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&media=movie&entity=movie&limit=15`,
    `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&limit=10`,
  ];

  for (const url of searchUrls) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) continue;
      const json = await resp.json();
      const results = Array.isArray(json?.results) ? json.results : [];
      const item = results.find((r) => r.previewUrl) || results[0];
      if (!item || (!item.trackName && !item.collectionName)) continue;

      const title = item.trackName || item.collectionName;
      const director = item.artistName || "N/A";
      const year = item.releaseDate ? String(item.releaseDate).slice(0, 4) : "N/A";
      const genre = item.primaryGenreName || "Movie / Video";
      const desc = item.longDescription || item.shortDescription || "تفصیل دستیاب نہیں ہے۔";
      const poster = item.artworkUrl100
        ? String(item.artworkUrl100).replace("100x100bb", "600x600bb")
        : "";
      const previewVideoUrl = item.previewUrl || "";

      const caption = [
        `🎬 *MOVIE — ${title.toUpperCase()}*`,
        `• *Director:* ${director}`,
        `• *Year:* ${year}`,
        `• *Genre:* ${genre}`,
        "",
        desc,
      ].join("\n");

      if (previewVideoUrl) {
        const vidBuf = await fetchVideoBufferSafe(previewVideoUrl, 25000);
        if (vidBuf) {
          await sock.sendMessage(
            chatId,
            { video: vidBuf, mimetype: "video/mp4", caption },
            { quoted: msg }
          );
          return true;
        }
        const sentByUrl = await sock
          .sendMessage(
            chatId,
            { video: { url: previewVideoUrl }, mimetype: "video/mp4", caption },
            { quoted: msg }
          )
          .then(() => true)
          .catch(() => false);
        if (sentByUrl) return true;
      }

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
    } catch {}
  }

  await sock.sendMessage(
    chatId,
    {
      text: [
        `🎬 *MOVIE: ${query}*`,
        "• *Status:* اس نام کی مووی کلپ فی الحال دستیاب نہیں ہو سکی، براہِ کرم دوسرا نام آزمائیں۔",
      ].join("\n"),
    },
    { quoted: msg }
  );
  return true;
}

async function buildOpusSoundFile(inFile, outOpus, isVideo = false, maxSec = 30) {
  const safeSec = Math.min(30, Math.max(1, Number(maxSec) || 30));
  const args = isVideo
    ? [
        "-y",
        "-i",
        inFile,
        "-vn",
        "-t",
        String(safeSec),
        "-c:a",
        "libopus",
        "-ac",
        "1",
        "-ar",
        "48000",
        "-b:a",
        "64k",
        "-avoid_negative_ts",
        "make_zero",
        outOpus,
      ]
    : [
        "-y",
        "-i",
        inFile,
        "-t",
        String(safeSec),
        "-c:a",
        "libopus",
        "-ac",
        "1",
        "-ar",
        "48000",
        "-b:a",
        "64k",
        "-avoid_negative_ts",
        "make_zero",
        outOpus,
      ];

  await execFileAsync("ffmpeg", args, { timeout: 40000 }).catch(() => {});
  if (fs.existsSync(outOpus)) {
    const size = fs.statSync(outOpus).size;
    if (size > 200 && size <= 1024 * 1024) {
      return fs.readFileSync(outOpus);
    }
  }
  return null;
}

async function buildMp3FallbackAudio(inFile, outMp3, isVideo = false, maxSec = 30) {
  const safeSec = Math.min(30, Math.max(1, Number(maxSec) || 30));
  const args = isVideo
    ? [
        "-y",
        "-i",
        inFile,
        "-vn",
        "-t",
        String(safeSec),
        "-acodec",
        "libmp3lame",
        "-ab",
        "128k",
        outMp3,
      ]
    : [
        "-y",
        "-i",
        inFile,
        "-t",
        String(safeSec),
        "-acodec",
        "libmp3lame",
        "-ab",
        "128k",
        outMp3,
      ];

  await execFileAsync("ffmpeg", args, { timeout: 40000 }).catch(() => {});
  if (fs.existsSync(outMp3)) {
    const size = fs.statSync(outMp3).size;
    if (size > 200) {
      return fs.readFileSync(outMp3);
    }
  }
  return null;
}

async function sendSoundStickerOrFallback(sock, chatId, msg, stickerBuf, soundBuf, fallbackMp3Buf = null) {
  if (stickerBuf && soundBuf) {
    const sentSoundSticker = await sock
      .sendMessage(
        chatId,
        {
          sticker: stickerBuf,
          sound: soundBuf,
        },
        { quoted: msg }
      )
      .then(() => true)
      .catch(() => false);

    if (sentSoundSticker) return true;
  }

  if (stickerBuf) {
    await sock
      .sendMessage(chatId, { sticker: stickerBuf, mimetype: "image/webp" }, { quoted: msg })
      .catch(() => {});
  }

  if (soundBuf) {
    await sock.sendMessage(
      chatId,
      { audio: soundBuf, mimetype: "audio/ogg; codecs=opus", ptt: true },
      { quoted: msg }
    );
    return true;
  }

  if (fallbackMp3Buf) {
    await sock.sendMessage(
      chatId,
      { audio: fallbackMp3Buf, mimetype: "audio/mpeg", ptt: false },
      { quoted: msg }
    );
    return true;
  }

  return false;
}

async function voiceStickerPack(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const dl = await downloadMediaFromMsg(
    q?.rawQuotedMessage || q?.message || msg?.message,
    q?.key || msg?.key
  );
  if (!dl || !dl.buffer || dl.buffer.length < 32) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی ویڈیو، تصویر، اسٹیکر یا وائس کا ریپلائی کر کے `.vs` لکھیں (30 سیکنڈ تک)۔" },
      { quoted: msg }
    );
    return true;
  }

  const dir = fs.mkdtempSync(path.join(TEMP_DIR, "vs-"));
  const inFile = path.join(dir, "input.bin");
  const outWebp = path.join(dir, "sticker.webp");
  const outOpus = path.join(dir, "sound.ogg");
  const outMp3 = path.join(dir, "sound.mp3");

  try {
    fs.writeFileSync(inFile, dl.buffer);

    if (dl.kind === "sticker") {
      const fallbackAudio = findHackVoicePath();
      let soundBuf = null;
      let mp3Buf = null;
      if (fallbackAudio && fs.existsSync(fallbackAudio)) {
        soundBuf = await buildOpusSoundFile(fallbackAudio, outOpus, false, 30);
        if (!soundBuf) {
          mp3Buf = await buildMp3FallbackAudio(fallbackAudio, outMp3, false, 30);
        }
      }
      await sendSoundStickerOrFallback(sock, chatId, msg, dl.buffer, soundBuf, mp3Buf);
      return true;
    }

    if (dl.kind === "image") {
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
      ).catch(() => {});
      const webpBuf =
        fs.existsSync(outWebp) && fs.statSync(outWebp).size > 200
          ? fs.readFileSync(outWebp)
          : null;
      if (webpBuf) {
        await sock.sendMessage(chatId, { sticker: webpBuf, mimetype: "image/webp" }, { quoted: msg });
      } else {
        await sock.sendMessage(
          chatId,
          { text: "❌ اس تصویر کا اسٹیکر تیار نہیں ہو سکا۔" },
          { quoted: msg }
        );
      }
      return true;
    }

    if (dl.kind === "video") {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          inFile,
          "-t",
          "10",
          "-vf",
          "scale=512:512:force_original_aspect_ratio=decrease,fps=12",
          "-vcodec",
          "libwebp",
          "-loop",
          "0",
          outWebp,
        ],
        { timeout: 40000 }
      ).catch(() => {});

      const webpBuf =
        fs.existsSync(outWebp) && fs.statSync(outWebp).size > 300
          ? fs.readFileSync(outWebp)
          : null;
      const soundBuf = await buildOpusSoundFile(inFile, outOpus, true, 30);
      const mp3Buf = soundBuf ? null : await buildMp3FallbackAudio(inFile, outMp3, true, 30);

      const sent = await sendSoundStickerOrFallback(
        sock,
        chatId,
        msg,
        webpBuf,
        soundBuf,
        mp3Buf
      );
      if (!sent) {
        await sock.sendMessage(
          chatId,
          { text: "❌ اس ویڈیو سے ساؤنڈ اسٹیکر یا 30 سیکنڈ کی آڈیو تیار نہیں ہو سکی۔" },
          { quoted: msg }
        );
      }
      return true;
    }

    if (dl.kind === "audio") {
      const soundBuf = await buildOpusSoundFile(inFile, outOpus, false, 30);
      const mp3Buf = soundBuf ? null : await buildMp3FallbackAudio(inFile, outMp3, false, 30);
      if (soundBuf) {
        await sock.sendMessage(
          chatId,
          { audio: soundBuf, mimetype: "audio/ogg; codecs=opus", ptt: true },
          { quoted: msg }
        );
      } else if (mp3Buf) {
        await sock.sendMessage(
          chatId,
          { audio: mp3Buf, mimetype: "audio/mpeg", ptt: false },
          { quoted: msg }
        );
      } else {
        await sock.sendMessage(
          chatId,
          { text: "❌ یہ آڈیو 30 سیکنڈ تک درست فارمیٹ میں کنورٹ نہیں ہو سکی۔" },
          { quoted: msg }
        );
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return true;
}

async function sendLoveVoice(sock, chatId, msg) {
  return sendLocalMediaFile(sock, chatId, msg, LOVE_VOICE_FILE, true);
}

async function sendMenuMediaBundle() {
  // مینیو کے ساتھ صرف سیٹ کردہ مینیو آڈیو ہی بھیجی جائے گی، اضافی وائس/ویڈیو نہیں۔
  return true;
}

async function simulatedHackScan(sock, chatId, msg, rawArgs = "", quotedMsg = null, mentionedJids = []) {
  const targetJid =
    (Array.isArray(mentionedJids) && mentionedJids[0]) ||
    quotedMsg?.key?.participant ||
    "";
  const targetLabel = targetJid
    ? `@${normalizePhoneDigits(targetJid)}`
    : String(rawArgs || "").trim() || "TARGET_SYSTEM";
  const mentions = targetJid ? [targetJid] : [];

  const tickerLines = [
    "▶ [SYSTEM_CORE] Initializing matrix link...",
    "▶ [PORTS_SCAN] Checking TCP/UDP 22, 80, 443, 8080...",
    "▶ [FIREWALL_SIM] Injecting virtual handshake packet...",
    "▶ [PACKET_STREAM] 01010110 11001010 00111010 10100101...",
    "▶ [CACHE_DUMP] Reading simulated memory blocks...",
    "▶ [ROOT_SHELL] Granting virtual prank shell...",
    "▶ [LOGS_WIPE] Scrubbing simulated trace logs...",
  ];

  const steps = [];
  const pcts = [12, 28, 45, 64, 82, 95, 100];

  for (let idx = 0; idx < pcts.length; idx += 1) {
    const pct = pcts[idx];
    const filled = Math.round(pct / 10);
    const bar = "█".repeat(filled) + "░".repeat(10 - filled);
    const scrollTape = tickerLines
      .slice(0, idx + 1)
      .slice(-4)
      .join("\n");

    steps.push(
      [
        "☠️ *SHAHZAD ZAKHMI HEAVY TERMINAL v9.9* ☠️",
        "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
        `🎯 *Target:* ${targetLabel}`,
        `📊 *Progress:* \`[${bar}] ${pct}%\``,
        "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
        "```",
        scrollTape,
        "```",
        "⚠️ _(Simulated Fun Prank — No real access)_",
      ].join("\n")
    );
  }

  steps.push(
    [
      "👾 *HEAVY PRANK SCAN COMPLETE* 👾",
      "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
      `• *Target:* ${targetLabel}`,
      "• *Status:* `[██████████] 100% — PRANK DONE`",
      "• *Virtual IP:* `127.0.0.77 (Simulated)`",
      "• *Audio:* Dispatching final prank voice...",
      "",
      "⚠️ _Note: Yeh sirf ek fun prank simulation hai, kisi ka real data ya account access nahi kiya gaya._",
    ].join("\n")
  );

  const sent = await sock.sendMessage(chatId, { text: steps[0], mentions }, { quoted: msg });
  for (let i = 1; i < steps.length; i += 1) {
    await sleep(750);
    if (sent?.key) {
      await sock
        .sendMessage(chatId, { text: steps[i], edit: sent.key, mentions })
        .catch(async () => {
          if (i === steps.length - 1) {
            await sock.sendMessage(chatId, { text: steps[i], mentions }, { quoted: msg });
          }
        });
    }
  }

  await sleep(600);
  const voiceFile = findHackVoicePath();
  if (voiceFile && fs.existsSync(voiceFile)) {
    const vBuf = fs.readFileSync(voiceFile);
    if (vBuf && vBuf.byteLength > 100) {
      const lower = voiceFile.toLowerCase();
      const mime = lower.endsWith(".mp3")
        ? "audio/mpeg"
        : lower.endsWith(".opus") || lower.endsWith(".ogg")
        ? "audio/ogg; codecs=opus"
        : "audio/mp4";
      await sock.sendMessage(chatId, { audio: vBuf, mimetype: mime, ptt: true }, { quoted: msg });
    }
  }

  return true;
}

module.exports = {
  unwrapMsg,
  getQuotedFromMsg,
  downloadMediaFromMsg,
  stickerToImage,
  revealViewOnce,
  numberedTagAll,
  searchMovieInfo,
  voiceStickerPack,
  sendLoveVoice,
  sendMenuMediaBundle,
  simulatedHackScan,
};
