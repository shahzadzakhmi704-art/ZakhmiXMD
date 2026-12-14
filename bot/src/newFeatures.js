const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.join(os.tmpdir(), "shahzad-new-features");
fs.mkdirSync(TEMP_DIR, { recursive: true });

const NEW_FEATURE_REACTIONS = {
  jid: "🆔",
  vv: "👁️",
  movie: "🎬",
  tiktok: "🎵",
  vsticker: "🔊",
  vs: "🔊",
  yt: "▶️",
  ig: "📸",
  weather: "🌤️",
  wiki: "📚",
  translate: "🌐",
  short: "🔗",
};

function unwrapAll(msgObj) {
  let cur = msgObj;
  for (let i = 0; i < 8 && cur && typeof cur === "object"; i += 1) {
    if (cur.viewOnceMessageV2?.message) cur = cur.viewOnceMessageV2.message;
    else if (cur.viewOnceMessageV2Extension?.message) cur = cur.viewOnceMessageV2Extension.message;
    else if (cur.viewOnceMessage?.message) cur = cur.viewOnceMessage.message;
    else if (cur.ephemeralMessage?.message) cur = cur.ephemeralMessage.message;
    else if (cur.documentWithCaptionMessage?.message) cur = cur.documentWithCaptionMessage.message;
    else break;
  }
  return cur;
}

function getQuotedFromMsg(msg) {
  const m = unwrapAll(msg?.message);
  const ctx =
    m?.extendedTextMessage?.contextInfo ||
    m?.imageMessage?.contextInfo ||
    m?.videoMessage?.contextInfo ||
    m?.audioMessage?.contextInfo ||
    m?.stickerMessage?.contextInfo ||
    msg?.message?.extendedTextMessage?.contextInfo ||
    null;

  if (!ctx?.quotedMessage) return null;
  return {
    key: {
      remoteJid: msg.key.remoteJid,
      id: ctx.stanzaId,
      participant: ctx.participant,
      fromMe: false,
    },
    message: unwrapAll(ctx.quotedMessage),
  };
}

async function downloadMediaFromAnyMessage(rawMsgObj) {
  const baileys = require("@whiskeysockets/baileys");
  const { downloadContentFromMessage } = baileys;
  if (typeof downloadContentFromMessage !== "function") return null;

  const m = unwrapAll(rawMsgObj);
  if (!m || typeof m !== "object") return null;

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

async function handleJidCommand(sock, chatId, msg, rawArgs) {
  const text = String(rawArgs || "").trim();
  const channelMatch = text.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/i);
  const groupMatch = text.match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/i);

  const lines = ["🆔 *JID & LINK INFO*"];
  lines.push(`• *Current Chat JID:* \`${chatId}\``);

  if (channelMatch?.[1]) {
    const code = channelMatch[1];
    lines.push(`• *Channel Invite Code:* \`${code}\``);
    lines.push(`• *Channel Link:* https://whatsapp.com/channel/${code}`);
    if (typeof sock.newsletterMetadata === "function") {
      try {
        const meta = await sock.newsletterMetadata("invite", code);
        if (meta?.id) lines.push(`• *Channel JID:* \`${meta.id}\``);
        if (meta?.name) lines.push(`• *Channel Name:* ${meta.name}`);
      } catch {}
    }
  }

  if (groupMatch?.[1]) {
    const gCode = groupMatch[1];
    lines.push(`• *Group Invite Code:* \`${gCode}\``);
    if (typeof sock.groupGetInviteInfo === "function") {
      try {
        const gInfo = await sock.groupGetInviteInfo(gCode);
        if (gInfo?.id) lines.push(`• *Group JID:* \`${gInfo.id}\``);
        if (gInfo?.subject) lines.push(`• *Group Name:* ${gInfo.subject}`);
      } catch {}
    }
  }

  const quoted = getQuotedFromMsg(msg);
  if (quoted?.key?.participant) {
    lines.push(`• *Quoted User JID:* \`${quoted.key.participant}\``);
  }

  await sock.sendMessage(chatId, { text: lines.join("\n") }, { quoted: msg });
}

async function handleViewOnceEnhanced(sock, chatId, msg) {
  const quoted = getQuotedFromMsg(msg);
  const sources = [quoted?.message, msg?.message].filter(Boolean);
  let media = null;

  for (const s of sources) {
    const got = await downloadMediaFromAnyMessage(s);
    if (got?.buffer?.length > 50) {
      media = got;
      break;
    }
  }

  if (!media) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی View Once فوٹو، ویڈیو یا وائس کا ریپلائی کر کے `.vv` لکھیں۔" },
      { quoted: msg }
    );
    return;
  }

  if (media.kind === "image") {
    await sock.sendMessage(chatId, { image: media.buffer, caption: "👁️ *VIEW ONCE PHOTO*" }, { quoted: msg });
  } else if (media.kind === "video") {
    await sock.sendMessage(chatId, { video: media.buffer, caption: "👁️ *VIEW ONCE VIDEO*" }, { quoted: msg });
  } else if (media.kind === "audio") {
    const isPtt = Boolean(media.content?.ptt);
    const mime = media.content?.mimetype || (isPtt ? "audio/ogg; codecs=opus" : "audio/mpeg");
    await sock.sendMessage(chatId, { audio: media.buffer, mimetype: mime, ptt: isPtt }, { quoted: msg });
  } else {
    await sock.sendMessage(
      chatId,
      {
        document: media.buffer,
        mimetype: media.content?.mimetype || "application/octet-stream",
        fileName: media.content?.fileName || "viewonce-file",
      },
      { quoted: msg }
    );
  }
}

async function handleMovieCommand(sock, chatId, msg, rawArgs) {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      { text: "❌ مووی کا نام لکھیں، مثلاً:\n`.movie Animal Hindi Dubbed`" },
      { quoted: msg }
    );
    return;
  }

  const encoded = encodeURIComponent(query);
  const ytSearch = `https://www.youtube.com/results?search_query=${encoded}+full+movie`;
  const imdbSearch = `https://www.imdb.com/find/?q=${encoded}`;

  await sock.sendMessage(
    chatId,
    {
      text: [
        "🎬 *MOVIE SEARCH & LINKS*",
        `• *Movie:* *${query}*`,
        "",
        `▶️ *YouTube Movies:* ${ytSearch}`,
        `🎞️ *IMDb Info:* ${imdbSearch}`,
        "",
        "💡 *Tip:* اگر آپ کسی خاص ویب سائٹ/لنک کا ڈائریکٹ لنک چاہتے ہیں تو مووی کے ساتھ سال یا زبان بھی لکھ دیں۔",
      ].join("\n"),
    },
    { quoted: msg }
  );
}

async function handleTikTokCommand(sock, chatId, msg, rawArgs) {
  const urlMatch = String(rawArgs || "").match(/https?:\/\/[^\s]+/i);
  const ttUrl = urlMatch?.[0] || "";
  if (!ttUrl || !/tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com/i.test(ttUrl)) {
    await sock.sendMessage(
      chatId,
      { text: "❌ درست TikTok لنک لکھیں، مثلاً:\n`.tiktok https://vm.tiktok.com/xxxxxx/`" },
      { quoted: msg }
    );
    return;
  }

  try {
    const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(ttUrl)}`;
    const resp = await fetch(apiUrl);
    const json = await resp.json();
    const playUrl = json?.data?.play || json?.data?.hdplay || json?.data?.wmplay || "";
    const title = json?.data?.title || "TikTok Video";

    if (!playUrl) {
      await sock.sendMessage(
        chatId,
        { text: `⚠️ اس لنک سے ڈائریکٹ ویڈیو فیچ نہیں ہو سکی:\n${ttUrl}` },
        { quoted: msg }
      );
      return;
    }

    const vidResp = await fetch(playUrl);
    const arrBuf = await vidResp.arrayBuffer();
    const vidBuf = Buffer.from(arrBuf);

    if (vidBuf.length < 1024) {
      await sock.sendMessage(
        chatId,
        { text: `🎵 *TIKTOK VIDEO LINK*\n• *Title:* ${title}\n• *Direct:* ${playUrl}` },
        { quoted: msg }
      );
      return;
    }

    await sock.sendMessage(
      chatId,
      { video: vidBuf, caption: `🎵 *TIKTOK DOWNLOADER*\n📌 *${title}*` },
      { quoted: msg }
    );
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ TikTok ویڈیو ڈاؤن لوڈ کرنے میں مسئلہ آیا: ${err?.message || "network error"}` },
      { quoted: msg }
    );
  }
}

async function handleVideoWithVoice25s(sock, chatId, msg) {
  const quoted = getQuotedFromMsg(msg);
  const sources = [quoted?.message, msg?.message].filter(Boolean);
  let vidMedia = null;

  for (const s of sources) {
    const got = await downloadMediaFromAnyMessage(s);
    if (got && got.kind === "video" && got.buffer?.length > 100) {
      vidMedia = got;
      break;
    }
  }

  if (!vidMedia) {
    await sock.sendMessage(
      chatId,
      { text: "❌ کسی ویڈیو کا ریپلائی کر کے `.vsticker` یا `.vs` لکھیں (زیادہ سے زیادہ 25 سیکنڈ کی ویڈیو + آواز کے ساتھ)۔" },
      { quoted: msg }
    );
    return;
  }

  const workDir = fs.mkdtempSync(path.join(TEMP_DIR, "v25-"));
  const inPath = path.join(workDir, "input.mp4");
  const outVidPath = path.join(workDir, "clip25.mp4");
  const outAudPath = path.join(workDir, "voice25.mp3");

  try {
    fs.writeFileSync(inPath, vidMedia.buffer);

    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inPath, "-t", "25", "-c:v", "libx264", "-preset", "fast", "-crf", "28", "-c:a", "aac", outVidPath],
      { timeout: 45000 }
    );

    const vidBuf = fs.readFileSync(outVidPath);
    await sock.sendMessage(
      chatId,
      { video: vidBuf, caption: "🔊 *25s VIDEO CLIP (WITH SOUND)*" },
      { quoted: msg }
    );

    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inPath, "-t", "25", "-vn", "-acodec", "libmp3lame", "-ab", "128k", outAudPath],
      { timeout: 30000 }
    ).catch(() => {});

    if (fs.existsSync(outAudPath)) {
      const audBuf = fs.readFileSync(outAudPath);
      if (audBuf.length > 512) {
        await sock.sendMessage(chatId, { audio: audBuf, mimetype: "audio/mpeg", ptt: false }, { quoted: msg });
      }
    }
  } catch (err) {
    await sock.sendMessage(
      chatId,
      { text: `❌ 25 سیکنڈ ویڈیو/آواز بنانے میں مسئلہ آیا: ${err?.message || "ffmpeg error"}` },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function handleExtraWebCommands(sock, chatId, msg, cmd, args, rawArgs) {
  if (cmd === "yt") {
    const q = String(rawArgs || "").trim();
    if (!q) {
      await sock.sendMessage(chatId, { text: "❌ لکھیں: `.yt <search topic>`" }, { quoted: msg });
      return true;
    }
    await sock.sendMessage(
      chatId,
      { text: `▶️ *YOUTUBE SEARCH*\n• *Query:* ${q}\n🔗 https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "ig") {
    const mUrl = String(rawArgs || "").match(/https?:\/\/[^\s]+/i)?.[0];
    if (!mUrl) {
      await sock.sendMessage(chatId, { text: "❌ انسٹاگرام لنک لکھیں: `.ig <link>`" }, { quoted: msg });
      return true;
    }
    await sock.sendMessage(
      chatId,
      { text: `📸 *INSTAGRAM LINK READY*\n• *Link:* ${mUrl}` },
      { quoted: msg }
    );
    return true;
  }

  if (cmd === "weather") {
    const city = String(rawArgs || "").trim() || "Lahore";
    try {
      const r = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`);
      const data = await r.json();
      const cur = data?.current_condition?.[0];
      if (!cur) throw new Error("No weather data");
      await sock.sendMessage(
        chatId,
        {
          text: [
            `🌤️ *WEATHER — ${city.toUpperCase()}*`,
            `• *Temp:* ${cur.temp_C}°C / ${cur.temp_F}°F`,
            `• *Condition:* ${cur.weatherDesc?.[0]?.value || "N/A"}`,
            `• *Humidity:* ${cur.humidity}%`,
            `• *Wind:* ${cur.windspeedKmph} km/h`,
          ].join("\n"),
        },
        { quoted: msg }
      );
    } catch {
      await sock.sendMessage(chatId, { text: `❌ ${city} کا موسم فی الحال نہیں مل سکا۔` }, { quoted: msg });
    }
    return true;
  }

  if (cmd === "wiki") {
    const topic = String(rawArgs || "").trim();
    if (!topic) {
      await sock.sendMessage(chatId, { text: "❌ لکھیں: `.wiki <topic>`" }, { quoted: msg });
      return true;
    }
    try {
      const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`);
      const d = await r.json();
      if (!d?.extract) throw new Error("Not found");
      await sock.sendMessage(
        chatId,
        { text: `📚 *WIKIPEDIA — ${d.title}*\n\n${String(d.extract).slice(0, 900)}` },
        { quoted: msg }
      );
    } catch {
      await sock.sendMessage(chatId, { text: `❌ "${topic}" کی معلومات نہیں مل سکیں۔` }, { quoted: msg });
    }
    return true;
  }

  if (cmd === "translate") {
    const targetLang = String(args[0] || "ur").toLowerCase();
    const srcText = args.slice(1).join(" ").trim();
    if (!srcText) {
      await sock.sendMessage(
        chatId,
        { text: "❌ لکھیں: `.translate ur Hello how are you`" },
        { quoted: msg }
      );
      return true;
    }
    try {
      const api = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(srcText)}&langpair=en|${encodeURIComponent(targetLang)}`;
      const r = await fetch(api);
      const j = await r.json();
      const out = j?.responseData?.translatedText || "";
      await sock.sendMessage(chatId, { text: `🌐 *TRANSLATION (${targetLang.toUpperCase()})*\n\n${out}` }, { quoted: msg });
    } catch {
      await sock.sendMessage(chatId, { text: "❌ ترجمہ کرنے میں مسئلہ آیا۔" }, { quoted: msg });
    }
    return true;
  }

  if (cmd === "short") {
    const longUrl = String(rawArgs || "").match(/https?:\/\/[^\s]+/i)?.[0];
    if (!longUrl) {
      await sock.sendMessage(chatId, { text: "❌ لنک لکھیں: `.short https://example.com`" }, { quoted: msg });
      return true;
    }
    try {
      const r = await fetch(`https://is.gd/create.php?format=simple&url=${encodeURIComponent(longUrl)}`);
      const shortUrl = (await r.text()).trim();
      await sock.sendMessage(chatId, { text: `🔗 *SHORT LINK*\n\n${shortUrl}` }, { quoted: msg });
    } catch {
      await sock.sendMessage(chatId, { text: "❌ لنک شارٹ نہیں ہو سکا۔" }, { quoted: msg });
    }
    return true;
  }

  return false;
}

async function runNewFeaturesIfMatched(sock, chatId, msg, text, prefix = ".") {
  const trimmed = String(text || "").trim();
  if (!trimmed.startsWith(prefix)) return false;

  const body = trimmed.slice(prefix.length).trim();
  if (!body) return false;

  const parts = body.split(/\s+/);
  const cmd = String(parts[0] || "").toLowerCase();
  const args = parts.slice(1);
  const rawArgs = body.slice(parts[0].length).trim();

  if (
    cmd !== "jid" &&
    cmd !== "vv" &&
    cmd !== "movie" &&
    cmd !== "tiktok" &&
    cmd !== "vsticker" &&
    cmd !== "vs" &&
    cmd !== "yt" &&
    cmd !== "ig" &&
    cmd !== "weather" &&
    cmd !== "wiki" &&
    cmd !== "translate" &&
    cmd !== "short"
  ) {
    return false;
  }

  const emoji = NEW_FEATURE_REACTIONS[cmd] || "⚡";
  if (typeof sock.sendMessage === "function" && msg?.key) {
    await sock.sendMessage(chatId, { react: { text: emoji, key: msg.key } }).catch(() => {});
  }

  if (cmd === "jid") {
    await handleJidCommand(sock, chatId, msg, rawArgs);
    return true;
  }
  if (cmd === "vv") {
    await handleViewOnceEnhanced(sock, chatId, msg);
    return true;
  }
  if (cmd === "movie") {
    await handleMovieCommand(sock, chatId, msg, rawArgs);
    return true;
  }
  if (cmd === "tiktok") {
    await handleTikTokCommand(sock, chatId, msg, rawArgs);
    return true;
  }
  if (cmd === "vsticker" || cmd === "vs") {
    await handleVideoWithVoice25s(sock, chatId, msg);
    return true;
  }

  return handleExtraWebCommands(sock, chatId, msg, cmd, args, rawArgs);
}

module.exports = {
  runNewFeaturesIfMatched,
  NEW_FEATURE_REACTIONS,
};
