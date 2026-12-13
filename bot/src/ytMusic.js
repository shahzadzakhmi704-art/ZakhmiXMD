const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);
const YT_TEMP_DIR = path.join(os.tmpdir(), "shahzad-007-yt");
fs.mkdirSync(YT_TEMP_DIR, { recursive: true });

const ytQueryCursor = new Map();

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
  if (!total) return "Live / Track";
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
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
    const resp = await fetch(searchUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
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

async function fetchYouTubeSongTrack(query) {
  const cleanQuery = String(query || "").trim();
  const key = cleanQuery.toLowerCase();
  const prevIdx = ytQueryCursor.get(key) || 0;

  const candidates = await searchYouTubeCandidates(cleanQuery);
  const picked =
    candidates.length > 0 ? candidates[prevIdx % candidates.length] : null;
  if (candidates.length > 0) {
    ytQueryCursor.set(key, prevIdx + 1);
  }

  const audio = picked ? await downloadYouTubeAudioBuffer(picked) : null;

  const title = picked?.title || cleanQuery;
  const channel = picked?.channel || "YouTube";
  const duration =
    picked?.durationLabel ||
    (picked?.durationSec ? formatDuration(picked.durationSec) : "Track");

  const lines = [
    "🎵 *YOUTUBE SONG* 🎵",
    `• *Title:* ${title}`,
    `• *Channel:* ${channel}`,
    `• *Duration:* ${duration}`,
    `• *Audio:* ${audio ? audio.sourceLabel : "Audio unavailable on server"}`,
  ];

  return {
    text: lines.join("\n"),
    imageUrl: picked?.thumbnail || null,
    audioBuffer: audio?.buffer || null,
    audioMimetype: audio?.mimetype || "audio/mpeg",
  };
}

module.exports = {
  fetchYouTubeSongTrack,
};
