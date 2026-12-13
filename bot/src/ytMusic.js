const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const YT_TEMP_DIR = path.join(os.tmpdir(), "shahzad-007-yt");
fs.mkdirSync(YT_TEMP_DIR, { recursive: true });

const ytQueryCursor = new Map();

function withTimeout(promise, ms, label = "Request timed out") {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timerId));
}

function isValidAudioBuffer(buf, minBytes = 12288) {
  if (!buf || !Buffer.isBuffer(buf) || buf.byteLength < minBytes) return false;
  const head = buf.slice(0, 64).toString("utf8").trim().toLowerCase();
  if (head.startsWith("<!doctype") || head.startsWith("<html") || head.startsWith("{")) {
    return false;
  }
  return true;
}

function formatDuration(sec) {
  const total = Math.max(0, Math.floor(Number(sec || 0)));
  if (!total) return "Track";
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function convertToMp3IfPossible(inputBuffer, inExt = "m4a") {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inPath = path.join(YT_TEMP_DIR, `in_${id}.${inExt}`);
  const outPath = path.join(YT_TEMP_DIR, `out_${id}.mp3`);
  fs.writeFileSync(inPath, inputBuffer);
  try {
    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", inPath, "-vn", "-acodec", "libmp3lame", "-ab", "128k", outPath],
      { timeout: 30000 }
    );
    if (fs.existsSync(outPath) && fs.statSync(outPath).size >= 12288) {
      return { buffer: fs.readFileSync(outPath), mimetype: "audio/mpeg" };
    }
  } catch {
    // ffmpeg not installed or conversion failed; return original valid audio buffer
  } finally {
    fs.rmSync(inPath, { force: true });
    fs.rmSync(outPath, { force: true });
  }
  return {
    buffer: inputBuffer,
    mimetype: inExt === "mp3" ? "audio/mpeg" : "audio/mp4",
  };
}

async function downloadAudioFromUrl(url, timeoutMs = 15000) {
  if (!url || typeof url !== "string") return null;
  try {
    const resp = await withTimeout(
      fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        },
      }),
      timeoutMs,
      "Audio stream timeout"
    );
    if (!resp.ok) return null;
    const contentType = String(resp.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html") || contentType.includes("application/json")) {
      return null;
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (!isValidAudioBuffer(buf, 12288)) return null;
    const ext = contentType.includes("mpeg") || contentType.includes("mp3") ? "mp3" : "m4a";
    return await convertToMp3IfPossible(buf, ext);
  } catch {
    return null;
  }
}

async function searchYouTubeCandidates(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) return [];

  // 1) Try yt-dlp if installed on container
  try {
    const { stdout } = await execFileAsync(
      "yt-dlp",
      ["--dump-json", "--flat-playlist", "--no-warnings", `ytsearch8:${cleanQuery}`],
      { timeout: 25000, maxBuffer: 10 * 1024 * 1024 }
    );
    const items = String(stdout || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter((v) => v && (v.id || v.webpage_url || v.url));

    if (items.length > 0) {
      return items.map((v) => {
        const vid = String(v.id || "").trim();
        const url =
          v.webpage_url ||
          (String(v.url || "").startsWith("http")
            ? v.url
            : vid
            ? `https://www.youtube.com/watch?v=${vid}`
            : "");
        const thumbs = Array.isArray(v.thumbnails) ? v.thumbnails : [];
        const bestThumb = thumbs.length ? thumbs[thumbs.length - 1]?.url : v.thumbnail || null;
        return {
          id: vid,
          title: v.title || cleanQuery,
          channel: v.uploader || v.channel || "YouTube",
          durationSec: Number(v.duration || 0),
          url,
          thumbnail: bestThumb || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : null),
        };
      });
    }
  } catch {
    // fallback below
  }

  // 2) Fallback: scrape YouTube search results page directly
  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;
    const resp = await withTimeout(
      fetch(searchUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
      }),
      12000,
      "YouTube search timeout"
    );
    if (resp.ok) {
      const html = await resp.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
      if (match && match[1]) {
        const data = JSON.parse(match[1]);
        const contents =
          data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
        const found = [];
        for (const sec of contents) {
          const list = sec?.itemSectionRenderer?.contents || [];
          for (const entry of list) {
            const vr = entry?.videoRenderer;
            if (!vr?.videoId) continue;
            const vid = String(vr.videoId);
            const title =
              vr.title?.runs?.map((r) => r.text).join("") ||
              vr.title?.simpleText ||
              cleanQuery;
            const channel =
              vr.ownerText?.runs?.[0]?.text ||
              vr.longBylineText?.runs?.[0]?.text ||
              "YouTube";
            const lengthText = vr.lengthText?.simpleText || "";
            const thumbs = vr.thumbnail?.thumbnails || [];
            const thumb =
              (thumbs.length ? thumbs[thumbs.length - 1]?.url : null) ||
              `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
            found.push({
              id: vid,
              title,
              channel,
              durationLabel: lengthText || "Track",
              url: `https://www.youtube.com/watch?v=${vid}`,
              thumbnail: thumb,
            });
            if (found.length >= 8) break;
          }
          if (found.length >= 8) break;
        }
        if (found.length > 0) return found;
      }
    }
  } catch {
    // ignore
  }

  return [];
}

async function downloadYouTubeAudioBuffer(candidate) {
  if (!candidate?.url) return null;
  const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const outTemplate = path.join(YT_TEMP_DIR, `yt_${tag}.%(ext)s`);

  try {
    await execFileAsync(
      "yt-dlp",
      [
        "-f",
        "bestaudio[ext=m4a]/bestaudio/best",
        "--extract-audio",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "128K",
        "--no-playlist",
        "--no-warnings",
        "-o",
        outTemplate,
        candidate.url,
      ],
      { timeout: 60000 }
    );

    const files = fs
      .readdirSync(YT_TEMP_DIR)
      .filter((f) => f.startsWith(`yt_${tag}.`));
    for (const f of files) {
      const full = path.join(YT_TEMP_DIR, f);
      try {
        const buf = fs.readFileSync(full);
        if (isValidAudioBuffer(buf, 16384)) {
          const lower = f.toLowerCase();
          return {
            buffer: buf,
            mimetype: lower.endsWith(".mp3")
              ? "audio/mpeg"
              : lower.endsWith(".ogg")
              ? "audio/ogg"
              : "audio/mp4",
            sourceLabel: "YouTube Audio",
          };
        }
      } finally {
        fs.rmSync(full, { force: true });
      }
    }
  } catch {
    const leftovers = fs
      .readdirSync(YT_TEMP_DIR)
      .filter((f) => f.startsWith(`yt_${tag}.`));
    for (const f of leftovers) {
      fs.rmSync(path.join(YT_TEMP_DIR, f), { force: true });
    }
  }

  return null;
}

async function fetchFallbackAudioTrack(query, preferredTitle = "") {
  const terms = [preferredTitle, query].map((s) => String(s || "").trim()).filter(Boolean);

  for (const term of terms) {
    try {
      const apiUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=1`;
      const resp = await withTimeout(fetch(apiUrl), 10000, "Music fallback timeout");
      if (!resp.ok) continue;
      const json = await resp.json();
      const item = Array.isArray(json?.results) ? json.results[0] : null;
      if (!item?.previewUrl) continue;

      const dl = await downloadAudioFromUrl(item.previewUrl, 15000);
      if (dl?.buffer) {
        return {
          title: item.trackName || preferredTitle || query,
          channel: item.artistName || "Music Track",
          duration: item.trackTimeMillis ? formatDuration(Math.floor(item.trackTimeMillis / 1000)) : "Track",
          imageUrl: item.artworkUrl100 ? String(item.artworkUrl100).replace("100x100bb", "600x600bb") : null,
          audioBuffer: dl.buffer,
          audioMimetype: dl.mimetype || "audio/mpeg",
          sourceLabel: "Music Audio",
        };
      }
    } catch {
      // try next term
    }
  }

  return null;
}

async function fetchYouTubeSongTrack(query) {
  const cleanQuery = String(query || "").trim();
  const key = cleanQuery.toLowerCase();
  const prevIdx = ytQueryCursor.get(key) || 0;

  const candidates = await searchYouTubeCandidates(cleanQuery);
  const picked = candidates.length > 0 ? candidates[prevIdx % candidates.length] : null;
  if (candidates.length > 0) {
    ytQueryCursor.set(key, prevIdx + 1);
  }

  let audio = picked ? await downloadYouTubeAudioBuffer(picked) : null;
  let fallbackMeta = null;

  if (!audio) {
    fallbackMeta = await fetchFallbackAudioTrack(cleanQuery, picked?.title || "");
    if (fallbackMeta?.audioBuffer) {
      audio = {
        buffer: fallbackMeta.audioBuffer,
        mimetype: fallbackMeta.audioMimetype,
        sourceLabel: fallbackMeta.sourceLabel,
      };
    }
  }

  const title = picked?.title || fallbackMeta?.title || cleanQuery;
  const channel = picked?.channel || fallbackMeta?.channel || "YouTube";
  const duration =
    picked?.durationLabel ||
    (picked?.durationSec ? formatDuration(picked.durationSec) : null) ||
    fallbackMeta?.duration ||
    "Track";

  const lines = [
    "🎵 *YOUTUBE SONG* 🎵",
    `• *Title:* ${title}`,
    `• *Channel:* ${channel}`,
    `• *Duration:* ${duration}`,
    `• *Audio:* ${audio ? audio.sourceLabel : "Audio unavailable on server"}`,
  ];

  return {
    text: lines.join("\n"),
    imageUrl: picked?.thumbnail || fallbackMeta?.imageUrl || null,
    audioBuffer: audio?.buffer || null,
    audioMimetype: audio?.mimetype || "audio/mpeg",
  };
}

module.exports = {
  fetchYouTubeSongTrack,
};
