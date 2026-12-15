const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const {
  videoToWebpSticker,
  imageToWebpSticker,
  mediaToVoiceNote,
  createAndSendSoundSticker,
} = require("./soundStickerTool");

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.join(os.tmpdir(), "shahzad-helper-work");
fs.mkdirSync(TEMP_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const LOVE_VOICE_FILE = "PTT-20261215-WA0015.opus";
const HACK_DONE_VOICE_FILE = "AUD-20261213-WA0063.opus";
const STICKER_PACK_AUTHOR = "SHAHZAD MD";
const STICKER_PACK_NAME = "SHAHZAD ZAKHMI 007";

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

function unwrapMsg(msgObj, seen = new Set()) {
  if (!msgObj || typeof msgObj !== "object" || seen.has(msgObj)) return msgObj;
  seen.add(msgObj);

  const wrappers = [
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
    "viewOnceMessage",
    "ephemeralMessage",
    "documentWithCaptionMessage",
    "associatedChildMessage",
    "editedMessage",
  ];

  for (const key of wrappers) {
    if (msgObj[key]?.message && typeof msgObj[key].message === "object") {
      return unwrapMsg(msgObj[key].message, seen);
    }
  }
  return msgObj;
}

function collectAllNestedMessages(obj, out = [], depth = 0, seen = new Set()) {
  if (!obj || typeof obj !== "object" || depth > 24 || seen.has(obj)) return out;
  seen.add(obj);
  out.push(obj);
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      collectAllNestedMessages(val, out, depth + 1, seen);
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
  const allNodes = collectAllNestedMessages(raw);
  for (const node of allNodes) {
    const ctx = node?.contextInfo;
    if (ctx && ctx.quotedMessage && typeof ctx.quotedMessage === "object") {
      const unwrapped = unwrapMsg(ctx.quotedMessage);
      return {
        key: {
          remoteJid: msg.key?.remoteJid,
          fromMe: false,
          id: ctx.stanzaId || msg.key?.id,
          participant: ctx.participant || msg.key?.participant,
        },
        message: unwrapped,
        rawQuotedMessage: ctx.quotedMessage,
        stanzaId: ctx.stanzaId || "",
      };
    }
  }
  return null;
}

function hasAnyMediaNode(msgObj) {
  if (!msgObj || typeof msgObj !== "object") return false;
  const nodes = collectAllNestedMessages(msgObj);
  const props = ["imageMessage", "videoMessage", "audioMessage", "stickerMessage", "documentMessage"];
  return nodes.some((n) => props.some((p) => n && typeof n[p] === "object" && n[p] !== null));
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
    q?.rawQuotedMessage || q?.message || msg?.message,
    q?.key || msg?.key
  );
  if (!found || found.kind !== "sticker") {
    await sock.sendMessage(
      chatId,
      { text: "Reply to a sticker with `.toimg` to convert it into an image." },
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
      { image: imgBuf, caption: "*STICKER TO IMAGE*" },
      { quoted: msg }
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return true;
}

async function revealViewOnce(sock, chatId, msg, quotedMsg, recentViewOnceStore = null) {
  const q = quotedMsg || getQuotedFromMsg(msg);
  const sources = [
    q?.rawQuotedMessage,
    q?.message,
    msg?.message,
    unwrapMsg(msg?.message),
  ].filter(Boolean);

  let found = null;
  for (const src of sources) {
    const dl = await downloadMediaFromMsg(src, q?.key || msg?.key);
    if (dl && dl.buffer && dl.buffer.length > 32) {
      found = dl;
      break;
    }
  }

  if (!found && recentViewOnceStore) {
    let candidates = [];
    if (recentViewOnceStore instanceof Map) {
      const chatEntry = recentViewOnceStore.get(chatId);
      if (chatEntry) {
        candidates = Array.isArray(chatEntry) ? [...chatEntry] : [chatEntry];
      }
      for (const [, val] of recentViewOnceStore.entries()) {
        if (Array.isArray(val)) candidates.push(...val);
        else if (val) candidates.push(val);
      }
    } else if (typeof recentViewOnceStore.get === "function") {
      const single = recentViewOnceStore.get(chatId);
      if (single) candidates = [single];
    }

    if (q?.stanzaId) {
      candidates.sort((a, b) => {
        const aMatch = a?.key?.id === q.stanzaId ? 1 : 0;
        const bMatch = b?.key?.id === q.stanzaId ? 1 : 0;
        return bMatch - aMatch;
      });
    }

    for (const item of candidates) {
      if (!item?.message) continue;
      const dl = await downloadMediaFromMsg(item.message, item.key || q?.key || msg?.key);
      if (dl && dl.buffer && dl.buffer.length > 32) {
        found = dl;
        break;
      }
    }
  }

  if (!found) {
    await sock.sendMessage(
      chatId,
      {
        text: "View Once media could not be read. Reply directly to a View Once photo, video, or voice note with `.vv` or `.viewone`.",
      },
      { quoted: msg }
    );
    return true;
  }

  if (found.kind === "image") {
    await sock.sendMessage(
      chatId,
      { image: found.buffer, caption: "*VIEW ONCE PHOTO UNLOCKED*" },
      { quoted: msg }
    );
  } else if (found.kind === "video") {
    await sock.sendMessage(
      chatId,
      { video: found.buffer, caption: "*VIEW ONCE VIDEO UNLOCKED*" },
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
      { text: "This command only works inside groups." },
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
      { text: "No group participants found." },
      { quoted: msg }
    );
    return true;
  }

  const note = String(rawArgs || "").trim();
  const outText = [
    `*TAG ALL — ${String(meta?.subject || "GROUP").toUpperCase()}*`,
    note ? `*Note:* ${note}` : "",
    `*Members:* ${mentions.length}`,
    "",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");

  await sock.sendMessage(chatId, { text: outText, mentions }, { quoted: msg });
  return true;
}

function scoreMovieMatch(item, queryLower) {
  const title = String(item?.trackName || item?.collectionName || "").toLowerCase();
  const qTokens = queryLower
    .replace(/\b(movie|film|trailer|full|pakistani|indian|hindi|urdu|punjabi|hd)\b/gi, "")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  let score = 0;
  if (title === queryLower) score += 100;
  if (title.includes(queryLower)) score += 60;
  for (const tok of qTokens) {
    if (title.includes(tok)) score += 25;
  }
  if (item?.artworkUrl100) score += 10;
  return score;
}

async function searchMovieInfo(sock, chatId, msg, rawArgs = "") {
  const query = String(rawArgs || "").trim();
  if (!query) {
    await sock.sendMessage(
      chatId,
      {
        text: "Enter a movie name, e.g. `.movie Pushpa`, `.movie Jawan`, or `.movie Maula Jatt`.",
      },
      { quoted: msg }
    );
    return true;
  }

  const cleanQuery =
    query
      .replace(/\b(movie|film|trailer|full|pakistani|indian|hindi|urdu|punjabi|hd)\b/gi, "")
      .trim() || query;

  const queriesToTry = Array.from(new Set([cleanQuery, query]));
  let bestItem = null;
  let bestScore = -1;

  for (const qTerm of queriesToTry) {
    const urls = [
      `https://itunes.apple.com/search?term=${encodeURIComponent(qTerm)}&media=movie&entity=movie&limit=25`,
      `https://itunes.apple.com/search?term=${encodeURIComponent(qTerm)}&country=IN&media=movie&entity=movie&limit=25`,
      `https://itunes.apple.com/search?term=${encodeURIComponent(qTerm)}&country=GB&media=movie&entity=movie&limit=25`,
      `https://itunes.apple.com/search?term=${encodeURIComponent(qTerm)}&country=US&media=movie&entity=movie&limit=25`,
    ];

    for (const url of urls) {
      try {
        const resp = await fetch(url);
        if (!resp.ok) continue;
        const json = await resp.json();
        const results = Array.isArray(json?.results) ? json.results : [];
        for (const r of results) {
          if (!r?.trackName && !r?.collectionName) continue;
          const s = scoreMovieMatch(r, cleanQuery.toLowerCase());
          if (s > bestScore) {
            bestScore = s;
            bestItem = r;
          }
        }
      } catch {}
    }
  }

  if (bestItem && bestScore >= 10) {
    const title = bestItem.trackName || bestItem.collectionName;
    const director = bestItem.artistName || "N/A";
    const year = bestItem.releaseDate ? String(bestItem.releaseDate).slice(0, 4) : "N/A";
    const genre = bestItem.primaryGenreName || "Movie";
    const desc =
      bestItem.longDescription || bestItem.shortDescription || "Description not available.";
    const poster = bestItem.artworkUrl100
      ? String(bestItem.artworkUrl100).replace("100x100bb", "600x600bb")
      : "";

    const caption = [
      `*MOVIE — ${title.toUpperCase()}*`,
      `*Director:* ${director}`,
      `*Year:* ${year}`,
      `*Genre:* ${genre}`,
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

  try {
    const searchCandidates = [cleanQuery, `${cleanQuery} film`, `${cleanQuery} movie`];
    for (const term of searchCandidates) {
      const wikiResp = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`
      );
      if (!wikiResp.ok) continue;
      const wiki = await wikiResp.json();
      const extractText = String(wiki?.extract || "");
      const titleText = String(wiki?.title || cleanQuery);
      const isDisambig =
        /may refer to/i.test(extractText) || wiki?.type === "disambiguation";
      if (extractText && !isDisambig && !/not found/i.test(titleText)) {
        const caption = [
          `*MOVIE — ${titleText.toUpperCase()}*`,
          "",
          extractText,
        ].join("\n");
        const thumb = wiki?.thumbnail?.source || "";
        if (thumb) {
          await sock
            .sendMessage(chatId, { image: { url: thumb }, caption }, { quoted: msg })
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

  try {
    const wpSearchResp = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        `${cleanQuery} film`
      )}&format=json&origin=*`
    );
    if (wpSearchResp.ok) {
      const wpSearchJson = await wpSearchResp.json();
      const firstHit = wpSearchJson?.query?.search?.[0];
      if (firstHit?.title) {
        const sumResp = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(firstHit.title)}`
        );
        if (sumResp.ok) {
          const sumJson = await sumResp.json();
          if (sumJson?.extract) {
            const caption = [
              `*MOVIE — ${String(sumJson.title || firstHit.title).toUpperCase()}*`,
              "",
              sumJson.extract,
            ].join("\n");
            const thumb = sumJson?.thumbnail?.source || "";
            if (thumb) {
              await sock
                .sendMessage(chatId, { image: { url: thumb }, caption }, { quoted: msg })
                .catch(async () => {
                  await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
                });
            } else {
              await sock.sendMessage(chatId, { text: caption }, { quoted: msg });
            }
            return true;
          }
        }
      }
    }
  } catch {}

  await sock.sendMessage(
    chatId,
    {
      text: [
        `*MOVIE: ${query}*`,
        "*Status:* Could not fetch movie details right now. Try `.movie Pushpa: The Rise` or `.movie Jawan`.",
      ].join("\n"),
    },
    { quoted: msg }
  );
  return true;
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
      {
        text: [
          "*SOUND / VIDEO STICKER (`.vs` / `.sts`)*",
          "",
          "Reply to a *video*, *photo*, *sticker*, or *audio* with `.vs`.",
          "If media did not download, resend the video/photo directly and reply with `.vs`.",
        ].join("\n"),
      },
      { quoted: msg }
    );
    return true;
  }

  let extraAudioBuffer = null;
  if (dl.kind === "sticker") {
    const fallbackAudio = findHackVoicePath();
    if (fallbackAudio && fs.existsSync(fallbackAudio)) {
      extraAudioBuffer = fs.readFileSync(fallbackAudio);
    }
  }

  const sent = await createAndSendSoundSticker({
    sock,
    chatId,
    msg,
    mediaBuffer: dl.buffer,
    kind: dl.kind,
    extraAudioBuffer,
    packName: STICKER_PACK_NAME,
    authorName: STICKER_PACK_AUTHOR,
  });

  if (!sent) {
    await sock.sendMessage(
      chatId,
      { text: "Could not build sticker/audio from this media. Check `ffmpeg` on server." },
      { quoted: msg }
    );
  }
  return true;
}

async function sendLoveVoice(sock, chatId, msg) {
  return sendLocalMediaFile(sock, chatId, msg, LOVE_VOICE_FILE, true);
}

async function sendMenuMediaBundle() {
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
    ">> [SYSTEM_CORE] Initializing matrix link...",
    ">> [PORTS_SCAN] Checking TCP/UDP 22, 80, 443, 8080...",
    ">> [FIREWALL_SIM] Injecting virtual handshake packet...",
    ">> [PACKET_STREAM] 01010110 11001010 00111010 10100101...",
    ">> [CACHE_DUMP] Reading simulated memory blocks...",
    ">> [ROOT_SHELL] Granting virtual prank shell...",
    ">> [LOGS_WIPE] Scrubbing simulated trace logs...",
  ];

  const steps = [];
  const pcts = [12, 28, 45, 64, 82, 95, 100];

  for (let idx = 0; idx < pcts.length; idx += 1) {
    const pct = pcts[idx];
    const filled = Math.round(pct / 10);
    const bar = "#".repeat(filled) + "-".repeat(10 - filled);
    const scrollTape = tickerLines
      .slice(0, idx + 1)
      .slice(-4)
      .join("\n");

    steps.push(
      [
        "*SHAHZAD ZAKHMI HEAVY TERMINAL v9.9*",
        "----------------------------------------",
        `*Target:* ${targetLabel}`,
        `*Progress:* \`[${bar}] ${pct}%\``,
        "----------------------------------------",
        "```",
        scrollTape,
        "```",
        "_(Simulated Fun Prank — No real access)_",
      ].join("\n")
    );
  }

  steps.push(
    [
      "*HEAVY PRANK SCAN COMPLETE*",
      "----------------------------------------",
      `*Target:* ${targetLabel}`,
      "*Status:* `[##########] 100% — PRANK DONE`",
      "*Virtual IP:* `127.0.0.77 (Simulated)`",
      "*Audio:* Dispatching final prank voice...",
      "",
      "_Note: This is a simulated prank for fun only; no real data or account was accessed._",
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
  hasAnyMediaNode,
  downloadMediaFromMsg,
  stickerToImage,
  revealViewOnce,
  numberedTagAll,
  searchMovieInfo,
  voiceStickerPack,
  sendLoveVoice,
  sendMenuMediaBundle,
  simulatedHackScan,
  videoToWebpSticker,
  imageToWebpSticker,
  mediaToVoiceNote,
  createAndSendSoundSticker,
};
