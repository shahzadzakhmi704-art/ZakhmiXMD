const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const YT_TEMP_ROOT = path.join(os.tmpdir(), "shahzad-007-yt");
fs.mkdirSync(YT_TEMP_ROOT, { recursive: true });

function withTimeout(promise, ms, label = "Operation timed out") {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timerId));
}

function formatDuration(sec) {
  const total = Math.max(0, Math.floor(Number(sec || 0)));
  if (!total) return "Track";
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function fetchFromYtDlp(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return null;

  const clientModes = [
    ["--extractor-args", "youtube:player_client=android"],
    ["--extractor-args", "youtube:player_client=ios"],
    ["--extractor-args", "youtube:player_client=web"],
    [],
  ];

  for (const extraArgs of clientModes) {
    let info = null;
    try {
      const { stdout } = await execFileAsync(
        "yt-dlp",
        [
          ...extraArgs,
          "--no-check-certificates",
          "--dump-json",
          "--no-playlist",
          "--no-warnings",
          `ytsearch1:${cleanQuery}`,
        ],
        { timeout: 25000, maxBuffer: 10 * 1024 * 1024 }
      );
      const firstLine = String(stdout || "").split(/\r?\n/).find((l) => l.trim());
      if (firstLine) info = JSON.parse(firstLine);
    } catch {
      continue;
    }

    const url = info?.webpage_url || (info?.id ? `https://www.youtube.com/watch?v=${info.id}` : null);
    if (!url) continue;

    const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const outTemplate = path.join(YT_TEMP_ROOT, `song_${tag}.%(ext)s`);

    try {
      await execFileAsync(
        "yt-dlp",
        [
          ...extraArgs,
          "--no-check-certificates",
          "-f",
          "bestaudio/best",
          "--extract-audio",
          "--audio-format",
          "mp3",
          "--audio-quality",
          "128K",
          "--no-playlist",
          "--no-warnings",
          "-o",
          outTemplate,
          url,
        ],
        { timeout: 90000 }
      );

      const files = fs.readdirSync(YT_TEMP_ROOT).filter((f) => f.startsWith(`song_${tag}.`));
      for (const f of files) {
        const fullPath = path.join(YT_TEMP_ROOT, f);
        try {
          const buf = fs.readFileSync(fullPath);
          if (Buffer.isBuffer(buf) && buf.byteLength > 24576) {
            return {
              title: info?.title || cleanQuery,
              channel: info?.uploader || info?.channel || "YouTube",
              duration: info?.duration ? formatDuration(info.duration) : "Full Track",
              audioBuffer: buf,
              audioMimetype: f.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : "audio/mp4",
            };
          }
        } finally {
          fs.rmSync(fullPath, { force: true });
        }
      }
    } catch {
      const leftovers = fs.readdirSync(YT_TEMP_ROOT).filter((f) => f.startsWith(`song_${tag}.`));
      for (const f of leftovers) fs.rmSync(path.join(YT_TEMP_ROOT, f), { force: true });
    }
  }

  return null;
}

async function fetchFromMusicApi(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return null;
  try {
    const apiUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&media=music&entity=song&limit=1`;
    const resp = await withTimeout(fetch(apiUrl), 10000, "Music search timeout");
    if (!resp.ok) return null;
    const data = await resp.json();
    const item = Array.isArray(data?.results) ? data.results[0] : null;
    if (!item?.previewUrl) return null;

    const audResp = await withTimeout(fetch(item.previewUrl), 15000, "Audio fetch timeout");
    if (!audResp.ok) return null;
    const buf = Buffer.from(await audResp.arrayBuffer());
    if (!Buffer.isBuffer(buf) || buf.byteLength < 8192) return null;

    return {
      title: item.trackName || cleanQuery,
      channel: item.artistName || "Music Track",
      duration: item.trackTimeMillis ? formatDuration(Math.floor(item.trackTimeMillis / 1000)) : "Track",
      audioBuffer: buf,
      audioMimetype: "audio/mp4",
    };
  } catch {
    return null;
  }
}

async function getSongTrack(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    return {
      audioBuffer: null,
      text: "❌ گانے کا نام لکھیں، مثلاً: `.play saraiki song`",
    };
  }

  const ytTrack = await fetchFromYtDlp(cleanQuery);
  if (ytTrack?.audioBuffer) {
    return {
      ...ytTrack,
      text: [
        "🎧 *FULL AUDIO SONG*",
        "",
        `📌 *Title*    : ${ytTrack.title}`,
        `⏱️ *Duration* : ${ytTrack.duration}`,
        `📺 *Channel*  : ${ytTrack.channel}`,
        `📥 *Status*   : Sent ✓`,
      ].join("\n"),
    };
  }

  const fallback = await fetchFromMusicApi(cleanQuery);
  if (fallback?.audioBuffer) {
    return {
      ...fallback,
      text: [
        "🎧 *AUDIO SONG*",
        "",
        `📌 *Title*    : ${fallback.title}`,
        `⏱️ *Duration* : ${fallback.duration}`,
        `📺 *Artist*   : ${fallback.channel}`,
        `📥 *Status*   : Sent ✓ (Fallback)`,
      ].join("\n"),
    };
  }

  return {
    audioBuffer: null,
    text: [
      "🎧 *AUDIO SONG*",
      "",
      `📌 *Title*  : ${cleanQuery}`,
      `📥 *Status* : پورا سونگ ڈاؤنلوڈ نہیں ہو سکا`,
    ].join("\n"),
  };
}

module.exports = { getSongTrack };
