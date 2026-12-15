const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.join(os.tmpdir(), "shahzad-helper-work");
fs.mkdirSync(TEMP_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function unwrapMsg(msgObj) {
  if (!msgObj || typeof msgObj !== "object") return msgObj;
  if (msgObj.viewOnceMessageV2?.message) return unwrapMsg(msgObj.viewOnceMessageV2.message);
  if (msgObj.viewOnceMessageV2Extension?.message)
    return unwrapMsg(msgObj.viewOnceMessageV2Extension.message);
  if (msgObj.viewOnceMessage?.message) return unwrapMsg(msgObj.viewOnceMessage.message);
  if (msgObj.ephemeralMessage?.message) return unwrapMsg(msgObj.ephemeralMessage.message);
  if (msgObj.documentWithCaptionMessage?.message)
    return unwrapMsg(msgObj.documentWithCaptionMessage.message);
  return msgObj;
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
    raw.extendedTextMessage?.contextInfo ||
    raw.imageMessage?.contextInfo ||
    raw.videoMessage?.contextInfo ||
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

async function downloadMediaFromMsg(msgObj) {
  if (!msgObj) return null;
  const unwrapped = unwrapMsg(msgObj);
  const candidatesToTry = [unwrapped, msgObj].filter(Boolean);
  const baileys = require("@whiskeysockets/baileys");
  const { downloadContentFromMessage, downloadMediaMessage } = baileys;

  for (const m of candidatesToTry) {
    if (typeof downloadContentFromMessage === "function") {
      const list = [
        [m.imageMessage, "image"],
        [m.videoMessage, "video"],
        [m.audioMessage, "audio"],
        [m.stickerMessage, "sticker"],
        [m.documentMessage, "document"],
      ];

      for (const [content, kind] of list) {
        if (!content) continue;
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
    }
  }

  if (typeof downloadMediaMessage === "function") {
    try {
      const fakeMsg = {
        key: { remoteJid: "status@broadcast", id: "vv-extract" },
        message: unwrapped,
      };
      const buf = await downloadMediaMessage(fakeMsg, "buffer", {});
      if (Buffer.isBuffer(buf) && buf.length > 32) {
        const kind = unwrapped.imageMessage
          ? "image"
          : unwrapped.videoMessage
          ? "video"
          : unwrapped.audioMessage
          ? "audio"
          : unwrapped.stickerMessage
          ? "sticker"
          : "document";
        const content =
          unwrapped.imageMessage ||
          unwrapped.videoMessage ||
          unwrapped.audioMessage ||
          unwrapped.stickerMessage ||
          unwrapped.documentMessage;
        return { buffer: buf, kind, content };
      }
    } catch {}
  }

  return null;
}

async function stickerToImage(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const found = await downloadMediaFromMsg(q?.message || q?.rawQuotedMessage || msg?.message);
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
  const sources = [q?.message, q?.rawQuotedMessage, msg?.message].filter(Boolean);
  let found = null;

  for (const src of sources) {
    const dl = await downloadMediaFromMsg(src);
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

async function searchMovieInfo(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      { text: "❌ مووی کا نام لکھیں، مثلاً:\n`.movie Jawan` یا `.movie Animal`" },
      { quoted: msg }
    );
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
        const director = item.artistName || "N/A";
        const year = item.releaseDate ? String(item.releaseDate).slice(0, 4) : "N/A";
        const genre = item.primaryGenreName || "Movie";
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
          const sentVid = await sock
            .sendMessage(
              chatId,
              { video: { url: previewVideoUrl }, caption },
              { quoted: msg }
            )
            .then(() => true)
            .catch(() => false);
          if (sentVid) return true;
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
      }
    }
  } catch {}

  await sock.sendMessage(
    chatId,
    {
      text: [
        `🎬 *MOVIE: ${query}*`,
        "• *Status:* اس نام کی مووی کلپ ابھی دستیاب نہیں ہو سکی، انگریزی نام سے کوشش کریں (مثلاً `.movie Jawan`)۔",
      ].join("\n"),
    },
    { quoted: msg }
  );
  return true;
}

async function voiceStickerPack(sock, chatId, msg, quotedMsg) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const dl = await downloadMediaFromMsg(q?.message || q?.rawQuotedMessage || msg?.message);
  if (!dl || !dl.buffer || dl.buffer.length < 32) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی ویڈیو، تصویر یا وائس کا ریپلائی کر کے `.vs` لکھیں۔" },
      { quoted: msg }
    );
    return true;
  }

  const dir = fs.mkdtempSync(path.join(TEMP_DIR, "vs-"));
  const inFile = path.join(dir, "input.bin");
  const outWebp = path.join(dir, "sticker.webp");
  const outAudio = path.join(dir, "voice.ogg");

  try {
    fs.writeFileSync(inFile, dl.buffer);

    if (dl.kind === "sticker") {
      await sock.sendMessage(chatId, { sticker: dl.buffer, mimetype: "image/webp" }, { quoted: msg });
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
      const webpBuf = fs.existsSync(outWebp) ? fs.readFileSync(outWebp) : dl.buffer;
      await sock.sendMessage(chatId, { sticker: webpBuf, mimetype: "image/webp" }, { quoted: msg });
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
      ).catch(() => {});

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
        { timeout: 35000 }
      ).catch(() => {});

      if (fs.existsSync(outAudio)) {
        const audioBuf = fs.readFileSync(outAudio);
        if (audioBuf.byteLength > 128) {
          await sock.sendMessage(
            chatId,
            { audio: audioBuf, mimetype: "audio/ogg; codecs=opus", ptt: true },
            { quoted: msg }
          );
        }
      }
      return true;
    }

    if (dl.kind === "audio") {
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", inFile, "-acodec", "libopus", "-b:a", "64k", outAudio],
        { timeout: 30000 }
      ).catch(() => {});
      const audBuf = fs.existsSync(outAudio) ? fs.readFileSync(outAudio) : dl.buffer;
      const mime = fs.existsSync(outAudio)
        ? "audio/ogg; codecs=opus"
        : dl.content?.mimetype || "audio/mpeg";
      await sock.sendMessage(chatId, { audio: audBuf, mimetype: mime, ptt: true }, { quoted: msg });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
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

  const steps = [
    `💻 *SHAHZAD ZAKHMI TERMINAL v7.0*\n\n\`\`\`\n[░░░░░░░░░░] 0%\nInitializing scan on ${targetLabel}...\n\`\`\`\n_(Prank Simulation)_`,
    `💻 *SHAHZAD ZAKHMI TERMINAL v7.0*\n\n\`\`\`\n[███░░░░░░░] 30%\nScanning virtual ports & packets...\nTarget: ${targetLabel}\n\`\`\`\n_(Prank Simulation)_`,
    `💻 *SHAHZAD ZAKHMI TERMINAL v7.0*\n\n\`\`\`\n[██████░░░░] 65%\nBypassing simulated firewall...\nInjecting dummy payload...\n\`\`\`\n_(Prank Simulation)_`,
    `💻 *SHAHZAD ZAKHMI TERMINAL v7.0*\n\n\`\`\`\n[█████████░] 90%\nCompiling simulated logs...\n\`\`\`\n_(Prank Simulation)_`,
    [
      "👾 *TERMINAL PRANK SCAN COMPLETE* 👾",
      "",
      `• *Target:* ${targetLabel}`,
      "• *Progress:* `[██████████] 100%`",
      "• *IP Node:* `192.168.0.77 (Simulated)`",
      "• *Status:* `PRANK COMPLETED SUCCESSFULLY`",
      "",
      "⚠️ _Note: Yeh sirf ek fun prank animation hai, kisi ka real data ya device access nahi kiya gaya._",
    ].join("\n"),
  ];

  const sent = await sock.sendMessage(chatId, { text: steps[0], mentions }, { quoted: msg });
  for (let i = 1; i < steps.length; i += 1) {
    await sleep(900);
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
  simulatedHackScan,
};
