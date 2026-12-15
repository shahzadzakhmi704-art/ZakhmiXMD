const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

const execFileAsync = promisify(execFile);

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "zakhmi-fix-"));
}

function safeCleanup(dirPath) {
  try {
    if (dirPath && fs.existsSync(dirPath)) {
      fs.rmSync(dirPath, { recursive: true, force: true });
    }
  } catch {
    // ignore cleanup error
  }
}

/**
 * किसी भी quoted, viewOnce या ephemeral message में से असली media node निकालता है
 */
function unwrapMessageNode(msg) {
  let node = msg?.message || msg;
  const visited = new Set();

  while (node && typeof node === "object" && !visited.has(node)) {
    visited.add(node);

    if (node.viewOnceMessage?.message) {
      node = node.viewOnceMessage.message;
      continue;
    }
    if (node.viewOnceMessageV2?.message) {
      node = node.viewOnceMessageV2.message;
      continue;
    }
    if (node.viewOnceMessageV2Extension?.message) {
      node = node.viewOnceMessageV2Extension.message;
      continue;
    }
    if (node.ephemeralMessage?.message) {
      node = node.ephemeralMessage.message;
      continue;
    }
    if (node.documentWithCaptionMessage?.message) {
      node = node.documentWithCaptionMessage.message;
      continue;
    }
    break;
  }

  return node || {};
}

function extractQuotedOrCurrentMedia(msg) {
  const outer = unwrapMessageNode(msg);
  const contextInfo =
    outer?.extendedTextMessage?.contextInfo ||
    outer?.imageMessage?.contextInfo ||
    outer?.videoMessage?.contextInfo ||
    outer?.audioMessage?.contextInfo ||
    outer?.documentMessage?.contextInfo ||
    outer?.stickerMessage?.contextInfo ||
    {};

  const quotedRaw = contextInfo.quotedMessage
    ? { message: contextInfo.quotedMessage }
    : null;

  const candidates = [unwrapMessageNode(quotedRaw), outer];

  for (const container of candidates) {
    if (!container || typeof container !== "object") continue;

    if (container.imageMessage) {
      return { kind: "image", mediaMsg: container.imageMessage };
    }
    if (container.videoMessage) {
      return { kind: "video", mediaMsg: container.videoMessage };
    }
    if (container.audioMessage) {
      return {
        kind: "audio",
        mediaMsg: container.audioMessage,
        isPtt: Boolean(container.audioMessage.ptt),
      };
    }
  }

  return null;
}

async function downloadMediaToBuffer(mediaMsg, kind) {
  const streamType = kind === "image" ? "image" : kind === "video" ? "video" : "audio";
  const stream = await downloadContentFromMessage(mediaMsg, streamType);
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * View Once (.vv) — फोटो, वीडियो और वॉइस तीनों को बिना viewOnce लॉक के बाहर निकालता है
 */
async function handleViewOnceFix(sock, chatId, msg) {
  const found = extractQuotedOrCurrentMedia(msg);
  if (!found) {
    await sock.sendMessage(
      chatId,
      { text: "❌ किसी View Once फोटो, वीडियो या वॉइस मैसेज का रिप्लाई करके `.vv` लिखें।" },
      { quoted: msg }
    );
    return true;
  }

  const buffer = await downloadMediaToBuffer(found.mediaMsg, found.kind);
  const captionText = String(found.mediaMsg?.caption || "").trim();

  if (found.kind === "image") {
    await sock.sendMessage(
      chatId,
      {
        image: buffer,
        caption: captionText ? `🔓 *VIEW ONCE PHOTO*\n${captionText}` : "🔓 *VIEW ONCE PHOTO*",
      },
      { quoted: msg }
    );
    return true;
  }

  if (found.kind === "video") {
    await sock.sendMessage(
      chatId,
      {
        video: buffer,
        caption: captionText ? `🔓 *VIEW ONCE VIDEO*\n${captionText}` : "🔓 *VIEW ONCE VIDEO*",
      },
      { quoted: msg }
    );
    return true;
  }

  if (found.kind === "audio") {
    const mimetype = found.mediaMsg?.mimetype || (found.isPtt ? "audio/ogg; codecs=opus" : "audio/mpeg");
    await sock.sendMessage(
      chatId,
      {
        audio: buffer,
        mimetype,
        ptt: Boolean(found.isPtt),
      },
      { quoted: msg }
    );
    return true;
  }

  return false;
}

/**
 * Song / Voice Sticker (.vs) — वीडियो या ऑडियो से साफ आवाज़ वाला ऑडियो/स्टीकर तैयार करता है
 * नोट: मानक WhatsApp WebP स्टिकर में ऑडियो ट्रैक प्ले नहीं होता, इसलिए आवाज़ सुरक्षित रखने के लिए
 * इसे साफ Opus वॉइस/ऑडियो के रूप में या वीडियो/स्टीकर आउटपुٹ के साथ संभाला जाता है।
 */
async function handleSongStickerFix(sock, chatId, msg, args = []) {
  const found = extractQuotedOrCurrentMedia(msg);
  if (!found || (found.kind !== "video" && found.kind !== "audio")) {
    await sock.sendMessage(
      chatId,
      { text: "❌ किसी वीडियो या ऑडियो मैसेज का रिप्लाई करके `.vs` लिखें।" },
      { quoted: msg }
    );
    return true;
  }

  const modeArg = String(args[0] || "").toLowerCase();
  const maxSeconds = Math.min(25, Math.max(3, Number(args[1]) || 12));
  const tmpDir = makeTempDir();

  try {
    const rawBuffer = await downloadMediaToBuffer(found.mediaMsg, found.kind);
    const ext = found.kind === "video" ? "mp4" : "bin";
    const inputPath = path.join(tmpDir, `input.${ext}`);
    const outOggPath = path.join(tmpDir, "song_sticker.ogg");
    const outMp4Path = path.join(tmpDir, "song_clip.mp4");

    fs.writeFileSync(inputPath, rawBuffer);

    // आवाज़ निकालकर साफ OGG (Opus) में बदलें ताकि WhatsApp में "audio isn't available" न आए
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        inputPath,
        "-vn",
        "-t",
        String(maxSeconds),
        "-ac",
        "1",
        "-ar",
        "48000",
        "-c:a",
        "libopus",
        "-b:a",
        "64k",
        outOggPath,
      ],
      { timeout: 25000 }
    );

    const oggBuffer = fs.readFileSync(outOggPath);
    if (!oggBuffer || oggBuffer.length < 100) {
      throw new Error("Empty audio output");
    }

    if (modeArg === "video" && found.kind === "video") {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          inputPath,
          "-t",
          String(maxSeconds),
          "-vf",
          "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:black,fps=15",
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "96k",
          "-movflags",
          "+faststart",
          outMp4Path,
        ],
        { timeout: 25000 }
      );
      const mp4Buffer = fs.readFileSync(outMp4Path);
      await sock.sendMessage(
        chatId,
        {
          video: mp4Buffer,
          caption: `🎵 *SONG STICKER CLIP (${maxSeconds}s)*`,
        },
        { quoted: msg }
      );
      return true;
    }

    await sock.sendMessage(
      chatId,
      {
        audio: oggBuffer,
        mimetype: "audio/ogg; codecs=opus",
        ptt: true,
      },
      { quoted: msg }
    );
    return true;
  } catch {
    await sock.sendMessage(
      chatId,
      { text: "❌ सॉन्ग स्टिकर/ऑडियो प्रोसेस नहीं हो सका। कृपया छोटी वीडियो या ऑडियो फ़ाइल पर दोबारा `.vs` चलाएं।" },
      { quoted: msg }
    );
    return true;
  } finally {
    safeCleanup(tmpDir);
  }
}

/**
 * Movie (.movie) — query से सटीक मैच खोजता है; गलत या बेमेल रिज़ल्ट नहीं भेजता
 */
async function handleMovieFix(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      { text: "❌ मूवी का नाम लिखें: `.movie Jawan` या `.movie Fast X`" },
      { quoted: msg }
    );
    return true;
  }

  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  try {
    const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=movie&entity=movie&limit=10`;
    const res = await fetch(searchUrl);
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];

    const matched = results.find((item) => {
      const title = String(item?.trackName || "").toLowerCase();
      if (!title) return false;
      if (title.includes(query.toLowerCase())) return true;
      return tokens.length > 0 && tokens.every((tok) => title.includes(tok));
    });

    if (!matched) {
      await sock.sendMessage(
        chatId,
        { text: `❌ *"${query}"* नाम की सही मूवी जानकारी या ट्रेलर उपलब्ध नहीं मिला।` },
        { quoted: msg }
      );
      return true;
    }

    const lines = [
      "🎬 *MOVIE DETAILS*",
      `• *Title:* ${matched.trackName}`,
      matched.primaryGenreName ? `• *Genre:* ${matched.primaryGenreName}` : null,
      matched.releaseDate ? `• *Release:* ${String(matched.releaseDate).slice(0, 10)}` : null,
      matched.longDescription
        ? `• *Plot:* ${String(matched.longDescription).slice(0, 220)}...`
        : null,
    ].filter(Boolean);

    if (matched.previewUrl) {
      await sock.sendMessage(
        chatId,
        {
          video: { url: matched.previewUrl },
          caption: lines.join("\n"),
        },
        { quoted: msg }
      );
    } else {
      await sock.sendMessage(chatId, { text: lines.join("\n") }, { quoted: msg });
    }
    return true;
  } catch {
    await sock.sendMessage(
      chatId,
      { text: `❌ *"${query}"* के लिए मूवी सर्च पूरा नहीं हो सका।` },
      { quoted: msg }
    );
    return true;
  }
}

async function runMediaAndMovieFix(sock, chatId, msg, text, prefix = ".") {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith(prefix)) return false;

  const body = trimmed.slice(prefix.length).trim();
  if (!body) return false;

  const parts = body.split(/\s+/);
  const cmd = String(parts[0] || "").toLowerCase();
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();

  if (cmd === "vv" || cmd === "viewonce") {
    return handleViewOnceFix(sock, chatId, msg);
  }
  if (cmd === "vs" || cmd === "vsticker" || cmd === "songsticker") {
    return handleSongStickerFix(sock, chatId, msg, args);
  }
  if (cmd === "movie" || cmd === "film") {
    return handleMovieFix(sock, chatId, msg, rawArgs);
  }

  return false;
}

module.exports = {
  runMediaAndMovieFix,
  handleViewOnceFix,
  handleSongStickerFix,
  handleMovieFix,
};
